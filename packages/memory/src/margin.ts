import type { SubscriptionStatus } from "./budgetWarning.js";
import { median } from "./costReport.js";

/**
 * Ricavo atteso e margine di una casa (UGOMKT-7, ADR-135). **Funzioni pure**: niente database, niente rete.
 *
 * Tre cose da non confondere, e il codice le tiene separate:
 *  - il **ricavo è ATTESO, non incassato**: nessun pagamento esiste (ADR-133), e `active` è una configurazione.
 *    Vale il prezzo del piano solo per un abbonamento `active`; per ogni altro stato vale 0;
 *  - il **costo è solo il costo variabile dei modelli** (il registro del salvadanaio): niente server, backup,
 *    banda, persone né commissioni di pagamento, quindi il margine **sovrastima** la redditività reale;
 *  - il **prezzo è per casa e per mese, IVA esclusa**, il costo è in dollari e il cambio è quello dell'operatore.
 *
 * Senza piano o senza cambio **non si calcola niente** e si dice quale manca: mai una cifra inventata.
 */

export type MarginState = "ok" | "no_plan" | "no_rate" | "not_active";

export interface HouseMargin {
  state: MarginState;
  planPriceEur: number | null;
  /** il prezzo del piano se l'abbonamento è `active`, altrimenti 0 */
  expectedRevenueEur: number;
  costEur: number | null;
  /** può essere NEGATIVO; `null` se non si può calcolare */
  marginEur: number | null;
  /** margine sul ricavo atteso; `null` con ricavo 0 (mai una divisione per zero) */
  marginPct: number | null;
}

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;

export function houseMargin(input: {
  planPriceEur: number | null;
  subscriptionStatus: SubscriptionStatus;
  /** il costo variabile della casa nel mese, in dollari */
  costUsd: number;
  eurPerUsd: number | null;
}): HouseMargin {
  const { planPriceEur, subscriptionStatus, costUsd, eurPerUsd } = input;
  const costEur = eurPerUsd === null ? null : round6(costUsd * eurPerUsd);
  if (planPriceEur === null) {
    return { state: "no_plan", planPriceEur, expectedRevenueEur: 0, costEur, marginEur: null, marginPct: null };
  }
  const expectedRevenueEur = subscriptionStatus === "active" ? planPriceEur : 0;
  if (costEur === null) {
    return { state: "no_rate", planPriceEur, expectedRevenueEur, costEur, marginEur: null, marginPct: null };
  }
  const marginEur = round6(expectedRevenueEur - costEur);
  return {
    state: subscriptionStatus === "active" ? "ok" : "not_active",
    planPriceEur,
    expectedRevenueEur,
    costEur,
    marginEur,
    marginPct: expectedRevenueEur === 0 ? null : Math.round((marginEur / expectedRevenueEur) * 1000) / 10,
  };
}

export interface InstallationMargin {
  houses: number;
  /** case di cui si conosce il costo in euro e il piano (cioè `ok` o `not_active`) */
  computable: number;
  expectedRevenueEur: number;
  costEur: number;
  /** ricavo atteso − costo sulle case calcolabili: le non `active` portano il loro costo senza ricavo */
  marginEur: number;
  housesInLoss: number;
  /** minimo, mediana e massimo del margine per casa, sulle case `ok`: mai un id */
  perHouse: { min: number; median: number; max: number } | null;
}

export function installationMargin(houses: readonly HouseMargin[]): InstallationMargin {
  const computable = houses.filter((entry) => entry.marginEur !== null && entry.costEur !== null);
  const paying = computable.filter((entry) => entry.state === "ok").map((entry) => entry.marginEur ?? 0);
  const expectedRevenueEur = round6(computable.reduce((sum, entry) => sum + entry.expectedRevenueEur, 0));
  const costEur = round6(computable.reduce((sum, entry) => sum + (entry.costEur ?? 0), 0));
  return {
    houses: houses.length,
    computable: computable.length,
    expectedRevenueEur,
    costEur,
    marginEur: round6(expectedRevenueEur - costEur),
    housesInLoss: computable.filter((entry) => (entry.marginEur ?? 0) < 0).length,
    perHouse:
      paying.length === 0 ? null : { min: Math.min(...paying), median: median(paying), max: Math.max(...paying) },
  };
}

/** Il mese prima di `YYYY-MM`: l'ultimo mese COMPLETO quando `month` è quello in corso. */
export function previousMonth(month: string): string {
  const [year = 0, mm = 1] = month.split("-").map(Number);
  return mm === 1 ? `${String(year - 1)}-12` : `${String(year)}-${String(mm - 1).padStart(2, "0")}`;
}
