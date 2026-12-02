/**
 * Gli avvisi di costo e l'abbonamento (UGOMKT-7). **Funzioni pure**: niente database, niente rete.
 *
 * Tre cose che qui restano separate di proposito:
 *  - lo **stato dell'abbonamento** è una configurazione amministrativa, non la prova di un
 *    pagamento (nessun pagamento è implementato) e non si deduce mai da uso o costo;
 *  - il **budget mensile** è indipendente dall'abbonamento, e **solo avvisa**: l'unico tetto che
 *    ferma le chiamate resta quello giornaliero (`llmClient`);
 *  - la **proiezione** è una stima lineare sulla media del mese in corso, non una garanzia.
 */

export const SUBSCRIPTION_STATUSES = ["none", "trial", "active", "suspended", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const WARNING_SCOPES = ["all_installations", "active_subscriptions"] as const;
export type WarningScope = (typeof WARNING_SCOPES)[number];

export interface WarningConfig {
  enabled: boolean;
  scope: WarningScope;
  /** quanti giorni: a questa soglia un esaurimento stimato diventa un avviso */
  days: number;
}

/**
 * Ciò che la casa ha deciso, con il default dove non ha deciso nulla: acceso, a tutte le
 * installazioni, soglia dell'ambiente (3). Un valore non riconosciuto torna al default invece di
 * far cadere la lettura: una colonna mai configurata non deve rompere nessuna installazione.
 */
export function resolveWarning(
  raw: { enabled: boolean | null; scope: string | null; days: number | null },
  defaultDays: number,
): WarningConfig {
  const scope = WARNING_SCOPES.find((candidate) => candidate === raw.scope) ?? "all_installations";
  return { enabled: raw.enabled ?? true, scope, days: raw.days ?? defaultDays };
}

/** Vero se gli avvisi valgono per questa casa. Spento non avvisa mai; `active_subscriptions` solo se `active`. */
export function warningApplies(config: WarningConfig, status: SubscriptionStatus): boolean {
  if (!config.enabled) return false;
  return config.scope === "all_installations" || status === "active";
}

export function asSubscriptionStatus(value: string): SubscriptionStatus {
  return SUBSCRIPTION_STATUSES.find((candidate) => candidate === value) ?? "none";
}

/**
 * `none` = nessun budget mensile (nessun avviso di esaurimento). `exhausted` = il residuo è finito.
 * `projected` = a questo passo finisce entro la soglia. `healthy` = altrimenti, anche senza spesa.
 */
export type BudgetState = "none" | "healthy" | "projected" | "exhausted";

export interface BudgetStatus {
  state: BudgetState;
  monthlyBudgetUsd: number | null;
  spentUsd: number;
  /** può essere NEGATIVO: sforato, e il pannello deve poterlo dire */
  remainingUsd: number | null;
  /** giorni al ritmo attuale; `null` senza una spesa su cui stimare */
  projectedDaysLeft: number | null;
  /** su quanti giorni è calcolata la media: un mese appena iniziato ha poca storia */
  basedOnDays: number;
}

const DAY_MS = 86_400_000;
const parse = (day: string): number => {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return Date.UTC(year, month - 1, date);
};

export function budgetStatus(input: {
  monthlyBudgetUsd: number | null;
  /** la spesa del mese in corso della casa */
  spentUsd: number;
  /** oggi, nel fuso della casa (`YYYY-MM-DD`) */
  today: string;
  /** il primo giorno del mese in corso con una spesa; `null` se non ce n'è */
  firstSpendDay: string | null;
  thresholdDays: number;
}): BudgetStatus {
  const { monthlyBudgetUsd, spentUsd, today, firstSpendDay, thresholdDays } = input;
  const base = { monthlyBudgetUsd, spentUsd, remainingUsd: null, projectedDaysLeft: null, basedOnDays: 0 };
  if (monthlyBudgetUsd === null) return { ...base, state: "none" };

  const remainingUsd = Math.round((monthlyBudgetUsd - spentUsd) * 1e6) / 1e6;
  if (remainingUsd <= 0) return { ...base, state: "exhausted", remainingUsd };
  // niente spesa, o storia mancante: non c'è un ritmo, e dividere per zero sarebbe un numero inventato
  if (spentUsd <= 0 || firstSpendDay === null) return { ...base, state: "healthy", remainingUsd };

  const basedOnDays = Math.max(1, Math.floor((parse(today) - parse(firstSpendDay)) / DAY_MS) + 1);
  const projectedDaysLeft = Math.round((remainingUsd / (spentUsd / basedOnDays)) * 10) / 10;
  return {
    ...base,
    state: projectedDaysLeft <= thresholdDays ? "projected" : "healthy",
    remainingUsd,
    projectedDaysLeft,
    basedOnDays,
  };
}
