import type { SubscriptionStatus } from "./budgetWarning.js";
import { median } from "./costReport.js";

/**
 * Ricavo atteso, incassato e margine di una casa (UGOMKT-7, ADR-135/136). **Funzioni pure**: niente database, niente rete.
 *
 * Cose da non confondere, e il codice le tiene separate:
 *  - il ricavo **ATTESO** è il prezzo del piano, solo per un abbonamento `active` (una configurazione, non un
 *    pagamento); l'**INCASSATO** è ciò che l'operatore ha **registrato** come ricevuto: nessun pagamento è verificato da
 *    una banca o da un fornitore, e il report lo dice;
 *  - il **costo è solo il costo variabile dei modelli**: niente server, backup, banda, persone né commissioni di
 *    pagamento, quindi il margine **sovrastima** la redditività reale;
 *  - il **prezzo è per casa e per mese, IVA esclusa**; il costo in euro lo calcola il chiamante (`convertDaily`, con il
 *    cambio in vigore ogni giorno) e arriva qui già convertito;
 *  - il mese **in corso** si confronta alla pari: il prezzo si proporziona ai giorni trascorsi (`prorate`), e **non si
 *    estrapola** niente.
 *
 * Senza piano o senza cambio **non si calcola niente** e si dice quale manca: mai una cifra inventata.
 */

export type MarginState = "ok" | "no_plan" | "no_rate" | "not_active";

export interface HouseMargin {
  state: MarginState;
  planPriceEur: number | null;
  /** il prezzo del piano se l'abbonamento è `active` (proporzionato, nel mese in corso), altrimenti 0 */
  expectedRevenueEur: number;
  /** ciò che l'operatore ha registrato come ricevuto per il mese (ricevute − storni); mai proporzionato */
  collectedEur: number;
  costEur: number | null;
  /** può essere NEGATIVO; `null` se non si può calcolare. Sul ricavo ATTESO */
  marginEur: number | null;
  /** margine sul ricavo atteso; `null` con ricavo 0 (mai una divisione per zero) */
  marginPct: number | null;
  /** incassato − costo: il margine su ciò che è stato registrato; `null` senza costo in euro */
  collectedMarginEur: number | null;
  /** atteso − incassato: positivo = manca incasso, negativo = incassato più dell'atteso; `null` senza piano */
  gapEur: number | null;
  /** abbonamento `active` con un prezzo e NIENTE di registrato per un mese COMPLETO (mai per quello in corso) */
  activeUnpaid: boolean;
  /** vero se il ricavo atteso è proporzionato ai giorni trascorsi (mese in corso) */
  prorated: boolean;
}

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;

export function houseMargin(input: {
  planPriceEur: number | null;
  subscriptionStatus: SubscriptionStatus;
  /** il costo variabile della casa nel mese, in euro già convertiti; `null` se manca il cambio */
  costEur: number | null;
  /** ricevute − storni registrati per il mese; 0 se niente */
  collectedEur?: number;
  /** solo per il mese in corso: il prezzo vale `elapsedDays ÷ daysInMonth` (oggi compreso) */
  prorate?: { elapsedDays: number; daysInMonth: number };
}): HouseMargin {
  const { planPriceEur, subscriptionStatus, costEur, prorate } = input;
  const collectedEur = round6(input.collectedEur ?? 0);
  const prorated = prorate !== undefined;
  const base = { planPriceEur, collectedEur, prorated, costEur };
  const collectedMarginEur = costEur === null ? null : round6(collectedEur - costEur);
  if (planPriceEur === null) {
    return {
      ...base,
      state: "no_plan",
      expectedRevenueEur: 0,
      marginEur: null,
      marginPct: null,
      collectedMarginEur,
      gapEur: null,
      activeUnpaid: false,
    };
  }
  const full = subscriptionStatus === "active" ? planPriceEur : 0;
  const expectedRevenueEur = prorate === undefined ? full : round6((full * prorate.elapsedDays) / prorate.daysInMonth);
  const gapEur = round6(expectedRevenueEur - collectedEur);
  const activeUnpaid = subscriptionStatus === "active" && collectedEur === 0 && prorate === undefined;
  if (costEur === null) {
    return { ...base, state: "no_rate", expectedRevenueEur, marginEur: null, marginPct: null, collectedMarginEur, gapEur, activeUnpaid };
  }
  const marginEur = round6(expectedRevenueEur - costEur);
  return {
    ...base,
    state: subscriptionStatus === "active" ? "ok" : "not_active",
    expectedRevenueEur,
    marginEur,
    marginPct: expectedRevenueEur === 0 ? null : Math.round((marginEur / expectedRevenueEur) * 1000) / 10,
    collectedMarginEur,
    gapEur,
    activeUnpaid,
  };
}

export interface InstallationMargin {
  houses: number;
  /** case di cui si conosce il costo in euro e il piano (cioè `ok` o `not_active`) */
  computable: number;
  expectedRevenueEur: number;
  collectedEur: number;
  costEur: number;
  /** ricavo atteso − costo sulle case calcolabili: le non `active` portano il loro costo senza ricavo */
  marginEur: number;
  /** incassato − costo sulle stesse case */
  collectedMarginEur: number;
  /** case `active` con un prezzo e niente di registrato (solo mesi completi) */
  housesActiveUnpaid: number;
  housesInLoss: number;
  /** minimo, mediana e massimo del margine per casa, sulle case `ok`: mai un id */
  perHouse: { min: number; median: number; max: number } | null;
}

export function installationMargin(houses: readonly HouseMargin[]): InstallationMargin {
  const computable = houses.filter((entry) => entry.marginEur !== null && entry.costEur !== null);
  const paying = computable.filter((entry) => entry.state === "ok").map((entry) => entry.marginEur ?? 0);
  const expectedRevenueEur = round6(computable.reduce((sum, entry) => sum + entry.expectedRevenueEur, 0));
  const collectedEur = round6(computable.reduce((sum, entry) => sum + entry.collectedEur, 0));
  const costEur = round6(computable.reduce((sum, entry) => sum + (entry.costEur ?? 0), 0));
  return {
    houses: houses.length,
    computable: computable.length,
    expectedRevenueEur,
    collectedEur,
    costEur,
    marginEur: round6(expectedRevenueEur - costEur),
    collectedMarginEur: round6(collectedEur - costEur),
    housesActiveUnpaid: houses.filter((entry) => entry.activeUnpaid).length,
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

/** Giorni del mese `YYYY-MM` (28–31). */
export function daysInMonth(month: string): number {
  const [year = 0, mm = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, mm, 0)).getUTCDate();
}

export interface RatePoint {
  /** quanti euro per 1 dollaro */
  eurPerUsd: number;
  /** il giorno a cui il tasso si riferisce (`AAAA-MM-GG`) */
  rateDate: string;
}

export interface DailyConversion {
  /** `null` se non c'è nessun tasso */
  costEur: number | null;
  /** quanti tassi diversi sono stati usati */
  ratesUsed: number;
  /** il tasso più vecchio, in giorni, rispetto al giorno di spesa che ha convertito (0 se tutti dello stesso giorno) */
  maxStaleDays: number;
  /** giorni di spesa precedenti al primo tasso salvato: convertiti con il primo tasso disponibile, e dichiarati */
  daysBeforeFirstRate: number;
}

const DAY_MS = 86_400_000;
const dayNumber = (day: string): number => Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

/**
 * Converte la spesa in dollari giorno per giorno, con **il tasso in vigore quel giorno**: l'ultimo con `rateDate` ≤
 * giorno. Un solo tasso per tutto il mese sbaglia ogni volta che il tasso si muove. È sempre il tasso di
 * RIFERIMENTO dell'operatore (non quello che una banca ha applicato) e la sua precisione dipende da quanto spesso lo
 * si aggiorna: per questo si restituisce anche quanto era vecchio il tasso usato. I giorni anteriori al primo tasso
 * non hanno un tasso «in vigore»: usano il primo disponibile e vengono contati, mai nascosti.
 */
export function convertDaily(
  days: readonly { date: string; costUsd: number }[],
  history: readonly RatePoint[],
): DailyConversion {
  const sorted = [...history].sort((a, b) => (a.rateDate < b.rateDate ? -1 : a.rateDate > b.rateDate ? 1 : 0));
  const first = sorted[0];
  if (first === undefined) return { costEur: null, ratesUsed: 0, maxStaleDays: 0, daysBeforeFirstRate: 0 };
  const used = new Set<RatePoint>();
  let total = 0;
  let maxStale = 0;
  let before = 0;
  for (const day of days) {
    const inForce = [...sorted].reverse().find((rate) => rate.rateDate <= day.date);
    const rate = inForce ?? first;
    if (inForce === undefined) before += 1;
    else maxStale = Math.max(maxStale, dayNumber(day.date) - dayNumber(inForce.rateDate));
    used.add(rate);
    total += day.costUsd * rate.eurPerUsd;
  }
  return { costEur: round6(total), ratesUsed: used.size, maxStaleDays: maxStale, daysBeforeFirstRate: before };
}
