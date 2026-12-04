import { withMarket, type DbClient } from "@ugo/db";
import type { FastifyInstance } from "fastify";
import { AdoptionPaymentService } from "../services/adoptionPayment.js";
import type { AuditLogger } from "../services/auditLog.js";
import { FailureLimiter } from "../services/failureLimiter.js";
import { mapStripeEvent, verifyStripeSignature } from "../services/stripeWebhook.js";

/**
 * `POST /v1/webhooks/stripe` (ADR-140): Stripe dice a UGO che un'adozione è stata pagata.
 *
 * **Si difende da sola con la firma** (come la reception, ADR-127): non ha un token di casa, e il muro del web la lascia
 * passare per questo. Esiste solo con `STRIPE_WEBHOOK_SECRET` in configurazione; senza, la rotta non c'è (404).
 *
 * Il corpo si legge **grezzo**: la firma è sui byte che Stripe ha mandato, e un JSON riletto e riscritto non è più
 * quello. Per questo la rotta vive in un contesto suo, con un parser che non tocca il testo.
 *
 * Le risposte, pensate per i tentativi di Stripe (che ripete finché non riceve un 2xx):
 *  - **firma assente o sbagliata, evento illeggibile**: 400. Stripe riprova, ed è giusto: è un errore da vedere;
 *  - **evento che non ci riguarda**: 200 (nessuna ragione di riprovare);
 *  - **rifiuto per ragioni di affari** (importo diverso dal prezzo, pratica annullata…): 200 con l'esito, **e una riga nel
 *    giornale**: riprovare non lo cambierebbe, e chi deve guardarlo è una persona. Il rimborso non lo fa UGO.
 */
export function registerStripeWebhookRoute(
  app: FastifyInstance,
  deps: { db: DbClient; audit?: AuditLogger; secret: string; now?: () => number },
): void {
  void app.register((scope, _options, done) => {
    scope.addContentTypeParser("application/json", { parseAs: "string" }, (_request, body, next) => {
      next(null, body);
    });
    // i fallimenti per indirizzo: 20 firme sbagliate in un minuto, poi 429 finché la finestra non scade
    const failures = new FailureLimiter(20, 60_000);
    scope.post("/v1/webhooks/stripe", async (request, reply) => {
      const raw = typeof request.body === "string" ? request.body : "";
      const header = request.headers["stripe-signature"];
      const now = deps.now?.() ?? Date.now();
      const wait = failures.blockedFor(request.ip, now);
      if (wait !== null) return reply.code(429).header("retry-after", String(wait)).send({ error: "troppi tentativi" });
      if (!verifyStripeSignature(raw, typeof header === "string" ? header : undefined, deps.secret, Math.floor(now / 1000))) {
        failures.recordFailure(request.ip, now);
        await deps.audit?.record({ verb: "denied", outcome: "denied", resourceType: "route", resourceId: request.url });
        return reply.code(400).send({ error: "firma non valida" });
      }
      let body: unknown;
      try {
        body = JSON.parse(raw) as unknown;
      } catch {
        return reply.code(400).send({ error: "evento illeggibile" });
      }
      const action = mapStripeEvent(body);
      if (action.kind === "invalid") {
        await deps.audit?.record({ verb: "denied", outcome: "denied", resourceType: "route", resourceId: request.url });
        return reply.code(400).send({ error: action.reason });
      }
      if (action.kind === "ignored") return reply.send({ received: true, ignored: true });

      const outcome = await withMarket(deps.db, (db) => new AdoptionPaymentService(db).settle(action.adoptionId, action.payment));
      // il giornale: l'id della pratica e l'esito, mai l'importo né il riferimento dell'incasso
      await deps.audit?.record({
        verb: "adoption_paid",
        outcome: outcome.kind === "paid" || outcome.kind === "replayed" ? "ok" : "denied",
        resourceType: "adoption",
        resourceId: action.adoptionId,
      });
      return reply.send({ received: true, outcome: outcome.kind });
    });
    done();
  });
}
