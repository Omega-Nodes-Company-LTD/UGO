import type { DbClient } from "@ugo/db";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { monthOf, previousMonth, type ConfiguredModels } from "@ugo/memory";
import { buildCommercial, readCommercialInputs, readDailyCosts } from "../services/commercialView.js";
import { readCostReport } from "../services/costReportService.js";
import { isInstallationOperator } from "../services/tenantAuth.js";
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
    // solo l'operatore dell'installazione cambia lo stato dell'abbonamento e VEDE il margine (ADR-135): il
    // proprietario di una casa vede il suo costo, mai prezzi né margini, e il campo non esiste per lui
    const operator = isInstallationOperator(request.tenant);
    const found = await inAccount(deps.db, request, reply, { requireAdmin: true }, async (db, accountId) => ({
      report: await readCostReport(db, accountId, {
        months: parsed.data.months,
        models: deps.models,
        defaultDailyCapUsd: deps.dailyBudgetUsd,
        capAlertDays: deps.capAlertDays,
        today,
      }),
      costs: operator ? await readDailyCosts(db, accountId, [previousMonth(monthOf(today)), monthOf(today)]) : undefined,
      accountId,
    }));
    // `undefined` = la risposta problem è già partita (scope)
    if (found === undefined) return reply;
    const { report, costs, accountId } = found;
    const body = { ...report, subscription: { ...report.subscription, canEdit: operator } };
    if (costs === undefined) return reply.send(body);
    // il listino, il cambio e le ricevute sono dell'operatore: si leggono nel contesto operatore, fuori dalla casa
    const inputs = await readCommercialInputs(deps.db, accountId, report.subscription.plan, [
      previousMonth(monthOf(today)),
      monthOf(today),
    ]);
    return reply.send({
      ...body,
      commercial: buildCommercial({ status: report.subscription.status, inputs, costs, today }),
    });
  });
}
