import { subscriptionPlans, withOperator, type DbClient } from "@ugo/db";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AuditLogger, AuditVerb } from "../services/auditLog.js";
import {
  inHouseAsOperator,
  readLifecycle,
  requestCancel,
  startTrial,
  withdraw,
  type LifecycleConfig,
} from "../services/subscriptionLifecycle.js";
import type { PreHandler } from "./guard.js";
import { accountScope } from "./scope.js";

/**
 * Il ciclo dell'abbonamento visto dalla casa (ADR-139): la prova, la disdetta, il recesso. Registrato
 * **solo con `UGO_PAYMENTS=on`**: spento, queste rotte non esistono (404) e lo stato dell'abbonamento
 * resta la configurazione dell'operatore di ADR-133.
 *
 * Nessuna di queste rotte rende un abbonamento `active`: lo fa solo un evento dell'incassatore
 * (`subscriptionEvents.ts`). Il titolare può aprire la propria prova (una volta), chiedere la disdetta e
 * recedere; non può dichiararsi «pagato».
 */

const trialBody = z.object({ plan: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/u) }).strict();
const emptyBody = z.object({}).strict();

export function registerSubscriptionLifecycleRoutes(
  app: FastifyInstance,
  deps: { db: DbClient; guard: PreHandler; audit?: AuditLogger; config: LifecycleConfig },
): void {
  const { config } = deps;

  // senza `accountId`: fuori dalla transazione della casa il giornale scarta in silenzio una riga attribuita a una casa
  const record = (verb: AuditVerb, accountId: string): Promise<void> | undefined =>
    deps.audit?.record({ verb, outcome: "ok", resourceType: "account", resourceId: accountId });

  const scope = (request: FastifyRequest, reply: FastifyReply, admin: boolean) =>
    accountScope(deps.db, request, reply, admin ? { requireAdmin: true } : {});
  const bad = (reply: FastifyReply, detail: string) =>
    reply.code(400).type("application/problem+json").send({ type: "about:blank", title: "Invalid body", status: 400, detail });

  app.get("/v1/account/subscription", { preHandler: deps.guard }, async (request, reply) => {
    const accountId = await scope(request, reply, false);
    if (accountId === undefined) return reply;
    const lifecycle = await inHouseAsOperator(deps.db, accountId, (tx) => readLifecycle(tx, accountId, config));
    if (lifecycle === undefined) return reply.code(404).send({ error: "non esiste" });
    return reply.send({ ...lifecycle, trialDays: config.trialDays, withdrawalDays: config.withdrawalDays });
  });

  // la scelta del piano per la prova: codice e nome degli ATTIVI, mai il prezzo (è dell'operatore, ADR-135).
  // La legge qualunque token valido: chi apre la prova deve poter scegliere, e non c'è niente da nascondere
  app.get("/v1/account/subscription/plans", { preHandler: deps.guard }, async (_request, reply) => {
    const rows = await withOperator(deps.db, (tx) =>
      tx
        .select({ code: subscriptionPlans.code, label: subscriptionPlans.label })
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.active, true))
        .orderBy(asc(subscriptionPlans.code)),
    );
    return reply.send({ plans: rows });
  });

  app.post("/v1/account/subscription/trial", { preHandler: deps.guard }, async (request, reply) => {
    const parsed = trialBody.safeParse(request.body);
    if (!parsed.success) return bad(reply, z.prettifyError(parsed.error));
    const accountId = await scope(request, reply, true);
    if (accountId === undefined) return reply;
    const outcome = await inHouseAsOperator(deps.db, accountId, (tx) => startTrial(tx, accountId, parsed.data.plan, config));
    if (outcome.kind === "unknown-plan") return bad(reply, "il piano non esiste nel listino o è disattivato");
    if (outcome.kind === "not-available") {
      return reply.code(409).send({
        error: outcome.usedBefore ? "la prova è già stata usata" : `la prova non si apre da «${outcome.status}»`,
      });
    }
    await record("subscription_trial_started", accountId);
    return reply.code(201).send({ status: "trial", trialEndsAt: outcome.trialEndsAt, trialDays: config.trialDays });
  });

  app.post("/v1/account/subscription/cancel", { preHandler: deps.guard }, async (request, reply) => {
    if (!emptyBody.safeParse(request.body ?? {}).success) return bad(reply, "il corpo è vuoto");
    const accountId = await scope(request, reply, true);
    if (accountId === undefined) return reply;
    const outcome = await inHouseAsOperator(deps.db, accountId, (tx) => requestCancel(tx, accountId));
    if (outcome.kind === "not-active") return reply.code(409).send({ error: `non c'è un abbonamento attivo: è ${outcome.status}` });
    if (outcome.kind === "requested") await record("subscription_cancel_requested", accountId);
    // la disdetta non ferma niente adesso: resta attivo fino alla fine del periodo pagato
    return reply.send({ cancelAtPeriodEnd: true, alreadyRequested: outcome.kind === "already" });
  });

  app.post("/v1/account/subscription/withdraw", { preHandler: deps.guard }, async (request, reply) => {
    if (!emptyBody.safeParse(request.body ?? {}).success) return bad(reply, "il corpo è vuoto");
    const accountId = await scope(request, reply, true);
    if (accountId === undefined) return reply;
    const outcome = await inHouseAsOperator(deps.db, accountId, (tx) => withdraw(tx, accountId, config));
    if (outcome.kind === "not-active") return reply.code(409).send({ error: `non c'è un abbonamento attivo da cui recedere: è ${outcome.status}` });
    if (outcome.kind === "window-closed") {
      return reply.code(409).send({
        error: `il recesso era possibile entro ${String(config.withdrawalDays)} giorni dal primo pagamento`,
        endedOn: outcome.endedAt.toISOString().slice(0, 10),
      });
    }
    await record("subscription_withdrawn", accountId);
    // il rimborso lo fa chi incassa: il sistema lo segnala, non lo esegue
    return reply.send({ status: "cancelled", refundDue: true });
  });
}
