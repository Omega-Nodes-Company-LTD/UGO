import type { DbClient } from "@ugo/db";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AuditLogger } from "../services/auditLog.js";
import { isCollectorCall } from "../services/collectorAuth.js";
import { applyEvent, subscriptionEventSchema } from "../services/subscriptionEvents.js";

/**
 * `POST /v1/subscription-events` (ADR-139): gli eventi di pagamento dell'incassatore.
 *
 * **Solo il segreto dell'incassatore**: nessun token di casa e nessun token di operatore la apre. Un
 * titolare che potesse dire «pagato» a se stesso renderebbe `active` una parola (ADR-133). Il muro
 * del web lascia passare il segreto su questa rotta; qui lo si ricontrolla, perché in sviluppo
 * (nessun segreto configurato) ogni richiesta ha già un contesto di operatore e non basterebbe.
 */
export function registerSubscriptionEventRoute(
  app: FastifyInstance,
  deps: { db: DbClient; audit?: AuditLogger; collectorToken?: string | undefined },
): void {
  app.post("/v1/subscription-events", async (request, reply) => {
    if (!isCollectorCall(request, deps.collectorToken)) {
      return reply
        .code(401)
        .type("application/problem+json")
        .send({ type: "about:blank", title: "Unauthorized", status: 401 });
    }
    const parsed = subscriptionEventSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .type("application/problem+json")
        .send({ type: "about:blank", title: "Invalid event", status: 400, detail: z.prettifyError(parsed.error) });
    }
    const outcome = await applyEvent(deps.db, parsed.data);
    // il giornale: la casa e l'esito, mai l'importo né il riferimento né l'id dell'evento
    await deps.audit?.record({
      verb: "subscription_event",
      outcome: outcome.kind === "unknown-account" ? "denied" : "ok",
      resourceType: "account",
      resourceId: parsed.data.accountId,
    });
    if (outcome.kind === "unknown-account") return reply.code(404).send({ error: "non esiste" });
    return reply.send(outcome.kind === "replayed" ? { replayed: true } : { applied: true });
  });
}
