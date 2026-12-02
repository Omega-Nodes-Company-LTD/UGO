import type { DbClient } from "@ugo/db";
import type { ConfiguredModels } from "@ugo/memory";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { readCostReport } from "../services/costReportService.js";
import type { PreHandler } from "./guard.js";
import { inAccount } from "./scope.js";

/**
 * `GET /v1/costs` — quanto costa davvero ogni gosino, mese per mese (UGOMKT-7).
 *
 * Numeri e id, mai contenuti. È della casa che chiede: media e mediana sono sulle SUE creature, e
 * con una sola creatura coincidono (il pannello lo dice). Solo l'amministratore: la spesa di una
 * casa dice quando è sveglia e quanto parla, come `/v1/stats`.
 */

export interface CostsDeps {
  db: DbClient;
  guard: PreHandler;
  models: ConfiguredModels;
  /** il tetto di processo (`UGO_DAILY_BUDGET_USD`) se la casa non ne ha uno suo */
  dailyBudgetUsd: number;
  /** quanti giorni a tetto in un mese fanno scattare l'avviso (`UGO_CAP_ALERT_DAYS`) */
  capAlertDays: number;
  timezone: string;
}

const MAX_MONTHS = 24;
const queryShape = z.object({ months: z.coerce.number().int().min(1).max(MAX_MONTHS).default(6) });

export function registerCostRoutes(app: FastifyInstance, deps: CostsDeps): void {
  app.get("/v1/costs", { preHandler: deps.guard }, async (request, reply) => {
    const parsed = queryShape.safeParse(request.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: "invalid query", detail: `months: da 1 a ${String(MAX_MONTHS)}` });
    }
    // il giorno della casa (ADR-050): il registro scrive le date nel suo fuso
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: deps.timezone }).format(new Date());
    const report = await inAccount(deps.db, request, reply, { requireAdmin: true }, (db, accountId) =>
      readCostReport(db, accountId, {
        months: parsed.data.months,
        models: deps.models,
        defaultDailyCapUsd: deps.dailyBudgetUsd,
        capAlertDays: deps.capAlertDays,
        today,
      }),
    );
    // `undefined` = la risposta problem è già partita (scope)
    if (report === undefined) return reply;
    // solo l'operatore dell'installazione cambia lo stato dell'abbonamento: il pannello mostra il
    // selettore solo a lui (il server lo rifiuta comunque agli altri, con un 403)
    const tenant = request.tenant ?? null;
    const canEdit = tenant !== null && tenant.role === "operator" && tenant.accountId === null;
    return reply.send({ ...report, subscription: { ...report.subscription, canEdit } });
  });
}
