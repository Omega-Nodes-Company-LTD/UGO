import { accounts, type DbClient } from "@ugo/db";
import { SUBSCRIPTION_STATUSES } from "@ugo/memory";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AuditLogger } from "../services/auditLog.js";
import type { PreHandler } from "./guard.js";
import { inAccount } from "./scope.js";

/**
 * `PUT /v1/account/subscription` — lo stato dell'abbonamento di una casa (UGOMKT-7).
 *
 * **È una configurazione amministrativa, non la prova di un pagamento**: nessun pagamento, fattura
 * o addebito esiste in UGO, e `active` non vuol dire «pagato». Per questo non la cambia chi
 * amministra la casa (un cliente potrebbe mettersi `active` da solo), ma solo l'operatore
 * dell'installazione — quello con un token senza casa. Non si deduce mai da uso o costo.
 *
 * La casa si indica con `?account=` come ovunque (con più case senza indicazione: 400, «Which house?»).
 */

const bodyShape = z
  .object({
    status: z.enum(SUBSCRIPTION_STATUSES),
    /** un'etichetta libera, senza una gestione dei piani dietro; `null` la toglie */
    plan: z.string().trim().min(1).max(60).nullable().optional(),
  })
  .strict();

export function registerSubscriptionRoute(
  app: FastifyInstance,
  deps: { db: DbClient; guard: PreHandler; audit?: AuditLogger },
): void {
  app.put("/v1/account/subscription", { preHandler: deps.guard }, async (request, reply) => {
    const tenant = request.tenant;
    // solo l'operatore: un token di casa (owner o no) vede lo stato ma non lo cambia
    if (tenant?.role !== "operator" || tenant.accountId !== null) {
      return reply
        .code(403)
        .type("application/problem+json")
        .send({ type: "about:blank", title: "Forbidden", status: 403 });
    }
    const parsed = bodyShape.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).type("application/problem+json").send({
        type: "about:blank",
        title: "Invalid subscription",
        status: 400,
        detail: z.prettifyError(parsed.error),
      });
    }
    const { status, plan } = parsed.data;
    const accountId = await inAccount(
      deps.db,
      request,
      reply,
      { requireAdmin: true },
      async (db, id) => {
        await db
          .update(accounts)
          .set({ subscriptionStatus: status, ...(plan !== undefined && { subscriptionPlan: plan }) })
          .where(eq(accounts.id, id));
        return id;
      },
    );
    if (accountId === undefined) return reply;
    // senza `accountId`: fuori dalla transazione della casa, sotto `ugo_app` la riga attribuita a una casa viene scartata
    // in silenzio dal WITH CHECK del giornale (e l'errore si inghiotte fuori da una transazione): un buco. La casa è `resourceId`.
    await deps.audit?.record({
      verb: "account_subscription_set",
      outcome: "ok",
      actor: tenant,
      resourceType: "account",
      resourceId: accountId,
    });
    return reply.send({
      ok: true,
      status,
      note: "configurazione amministrativa: non è la prova di un pagamento",
    });
  });
}
