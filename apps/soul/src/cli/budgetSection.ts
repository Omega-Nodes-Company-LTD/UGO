import {
  SUBSCRIPTION_STATUSES,
  asSubscriptionStatus,
  budgetStatus,
  monthOf,
  resolveWarning,
  warningApplies,
  type DaySpend,
} from "@ugo/memory";
import { z } from "zod";

/**
 * Abbonamenti, budget del mese e avvisi, nel file dei numeri (UGOMKT-7). Parte pura, niente database.
 *
 * **Aggiunta, non cambio**: sono campi OPZIONALI di `numbers.json` (schema 1), quindi un file scritto
 * prima continua a leggersi e `ugo cfo` non si rompe. Lo stato dell'abbonamento è una configurazione
 * amministrativa, non la prova di un pagamento: qui si CONTA per stato, non si calcola nessun ricavo.
 * Nessun id e nessuna etichetta di piano esce di qui (sono testo libero): solo conteggi.
 */

export const houseConfigSchema = z.object({
  accountId: z.string().min(1),
  subscriptionStatus: z.string(),
  monthlyBudgetUsd: z.number().nonnegative().nullable(),
  warningEnabled: z.boolean().nullable(),
  warningScope: z.string().nullable(),
  warningDays: z.number().int().nullable(),
  /** ADR-135: il prezzo mensile (IVA esclusa) del piano della casa; mai il codice né l'etichetta del piano */
  planPriceEur: z.number().positive().nullable().optional(),
});
export type HouseConfig = z.infer<typeof houseConfigSchema>;

export const budgetFields = {
  /** quante case per stato di abbonamento */
  subscriptions: z.record(z.string(), z.number().int()).optional(),
  budgets: z
    .object({
      housesWithMonthlyBudget: z.number().int(),
      /** case che hanno già finito il budget del mese in corso */
      housesExhausted: z.number().int(),
      /** case che, a questo ritmo, lo finiscono entro la loro soglia (una STIMA, non una garanzia) */
      housesProjected: z.number().int(),
      /** di queste, quelle per cui l'avviso VALE (acceso, e nell'ambito scelto) */
      housesAlerting: z.number().int(),
    })
    .optional(),
  warning: z
    .object({ defaultDays: z.number().int(), housesDisabled: z.number().int(), housesRestrictedToActive: z.number().int() })
    .optional(),
};

export interface BudgetSection {
  subscriptions: Record<string, number>;
  budgets: { housesWithMonthlyBudget: number; housesExhausted: number; housesProjected: number; housesAlerting: number };
  warning: { defaultDays: number; housesDisabled: number; housesRestrictedToActive: number };
}

export function buildBudgetSection(
  configs: readonly HouseConfig[],
  days: readonly (DaySpend & { accountId: string })[],
  today: string,
  defaultDays: number,
): BudgetSection {
  const subscriptions = Object.fromEntries(SUBSCRIPTION_STATUSES.map((status) => [status, 0]));
  const budgets = { housesWithMonthlyBudget: 0, housesExhausted: 0, housesProjected: 0, housesAlerting: 0 };
  const warning = { defaultDays, housesDisabled: 0, housesRestrictedToActive: 0 };
  const thisMonth = monthOf(today);

  for (const house of configs) {
    const status = asSubscriptionStatus(house.subscriptionStatus);
    subscriptions[status] = (subscriptions[status] ?? 0) + 1;
    const config = resolveWarning(
      { enabled: house.warningEnabled, scope: house.warningScope, days: house.warningDays },
      defaultDays,
    );
    if (!config.enabled) warning.housesDisabled += 1;
    if (config.scope === "active_subscriptions") warning.housesRestrictedToActive += 1;

    if (house.monthlyBudgetUsd === null) continue;
    budgets.housesWithMonthlyBudget += 1;
    const mine = days.filter((day) => day.accountId === house.accountId && monthOf(day.date) === thisMonth && day.costUsd > 0);
    const result = budgetStatus({
      monthlyBudgetUsd: house.monthlyBudgetUsd,
      spentUsd: mine.reduce((sum, day) => sum + day.costUsd, 0),
      today,
      firstSpendDay: mine.map((day) => day.date).sort()[0] ?? null,
      thresholdDays: config.days,
    });
    if (result.state === "exhausted") budgets.housesExhausted += 1;
    if (result.state === "projected") budgets.housesProjected += 1;
    if ((result.state === "exhausted" || result.state === "projected") && warningApplies(config, status)) {
      budgets.housesAlerting += 1;
    }
  }
  return { subscriptions, budgets, warning };
}
