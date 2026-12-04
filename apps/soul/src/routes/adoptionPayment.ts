import { withMarket, type DbClient } from "@ugo/db";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AdoptionPaymentService, type SettleOutcome } from "../services/adoptionPayment.js";
import { AdoptionService } from "../services/adoptionService.js";
import type { AuditLogger } from "../services/auditLog.js";
import { isCollectorCall } from "../services/collectorAuth.js";
import { guardBreeding } from "./breeding.js";
import type { PreHandler } from "./guard.js";
import { accountScope } from "./scope.js";

/**
 * Il pagamento di un'adozione (ADR-084, ADR-138): **una sola porta, due modi di
 * bussare**.
 *
 *  - l'allevamento, col suo token, che dice «ho visto i soldi» e porta un
 *    riferimento (bonifico, ricevuta);
 *  - l'incassatore automatico, col suo segreto di macchina, che porta l'id
 *    dell'incasso, l'importo e la valuta.
 *
 * Il secondo non ha una casa: non parla per un allevamento, parla per un
 * incasso. Per questo le due strade sono corpi diversi e `.strict()` sul
 * secondo: un corpo «a metà» è un errore, non un'interpretazione.
 */

const manualSchema = z.object({ riferimento: z.string().min(1).max(200) });

const collectedSchema = z
  .object({
    /** opaco: l'id dell'incasso presso chi incassa. Mai un nome, mai un IBAN */
    providerRef: z.string().regex(/^[A-Za-z0-9_.:/-]{1,120}$/u),
    amountCents: z.number().int().positive(),
    currency: z.string().regex(/^[A-Z]{3}$/u),
  })
  .strict();

export interface AdoptionPaymentDeps {
  db: DbClient;
  guard: PreHandler;
  audit?: AuditLogger;
  /** ADR-138: il segreto dell'incassatore; assente = si paga solo a mano */
  collectorToken?: string | undefined;
}

export function registerAdoptionPaymentRoute(app: FastifyInstance, deps: AdoptionPaymentDeps): void {
  // chi porta il segreto dell'incassatore non ha un token di casa: passa da qui,
  // tutti gli altri dalla guardia di sempre
  const gate: PreHandler = async (request, reply) => {
    if (isCollectorCall(request, deps.collectorToken)) return;
    await deps.guard(request, reply);
  };

  const answer = (reply: FastifyReply, outcome: SettleOutcome): FastifyReply => {
    switch (outcome.kind) {
      case "paid":
        return reply.send({ status: "pagata" });
      case "replayed":
        return reply.send({ status: outcome.status, replayed: true });
      case "missing":
        return reply.status(404).send({ error: "non esiste" });
      case "no-price":
        return reply
          .status(422)
          .send({ error: "senza prezzo", detail: "il prezzo è da concordare: si segna a mano" });
      case "mismatch":
        return reply
          .status(409)
          .send({ error: "importo diverso", detail: "importo o valuta non sono quelli congelati alla prenotazione" });
      case "ref-used":
        return reply.status(409).send({ error: "incasso già usato", detail: "quel riferimento paga un'altra pratica" });
      case "wrong-state":
        return reply.status(409).send({
          error: `non è prenotata: è ${outcome.status}`,
          // il denaro è arrivato su una pratica chiusa: qualcuno deve restituirlo
          ...(outcome.status === "annullata" && { daRimborsare: true }),
        });
    }
  };

  const collected = async (request: FastifyRequest, reply: FastifyReply, id: string): Promise<FastifyReply> => {
    const parsed = collectedSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: "invalid body" });
    const outcome = await withMarket(deps.db, (db) => new AdoptionPaymentService(db).settle(id, parsed.data));
    // il giornale: l'id della pratica e l'esito, mai l'importo né il riferimento
    await deps.audit?.record({
      verb: "adoption_paid",
      outcome: outcome.kind === "paid" || outcome.kind === "replayed" ? "ok" : "denied",
      resourceType: "adoption",
      resourceId: id,
    });
    return answer(reply, outcome);
  };

  const manual = async (request: FastifyRequest, reply: FastifyReply, id: string): Promise<FastifyReply> => {
    const parsed = manualSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: "invalid body" });
    const accountId = await accountScope(deps.db, request, reply, { requireAdmin: true });
    if (accountId === undefined) return reply;
    if (!(await guardBreeding(deps.db, accountId, "alleva", reply))) return reply;

    const done = await withMarket(deps.db, async (db) => {
      const adoptions = new AdoptionService(db);
      const pratica = await adoptions.ofKennel(accountId, id);
      if (pratica === undefined) return "missing" as const;
      if (!(await adoptions.markPaid(id, parsed.data.riferimento))) return { was: pratica.status };
      return "paid" as const;
    });
    if (done === "missing") return reply.status(404).send({ error: "non esiste" });
    if (done !== "paid") return reply.status(409).send({ error: `non è prenotata: è ${done.was}` });
    await deps.audit?.record({ verb: "adoption_paid", outcome: "ok", resourceType: "adoption", resourceId: id });
    return reply.send({ status: "pagata" });
  };

  app.post("/v1/adozioni/:id/pagamento", { preHandler: gate }, async (request, reply) => {
    const { id } = request.params as { id: string };
    // un id che non è un uuid non è una pratica: 404, non un errore di Postgres
    if (!z.uuid().safeParse(id).success) return reply.status(404).send({ error: "non esiste" });
    return isCollectorCall(request, deps.collectorToken)
      ? collected(request, reply, id)
      : manual(request, reply, id);
  });
}
