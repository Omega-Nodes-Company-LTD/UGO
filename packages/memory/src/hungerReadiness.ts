/**
 * «Un gosino domestico tipico non va in fame in un mese normale col piano base» (UGOMKT-19, criterio 1):
 * il giudizio, come funzione **pura**. Non misura niente: riceve ciò che UGOMKT-7 ha misurato e dice se
 * basta per affermarlo — e **si rifiuta** quando non basta, perché è proprio il caso in cui un numero
 * inventato sembrerebbe una dimostrazione.
 *
 * «Non va in fame» qui vuol dire: il costo variabile di un gosino-mese **tipico** (il 90° percentile, non la
 * media, che dei pochi che spendono tanto non si accorge) sta dentro il prezzo del piano base. È il significato
 * più debole possibile: non include server, banda, persone né commissioni, quindi dice che l'esenzione dalla fame
 * di un abbonato (ADR-142) **non costa più di quanto l'abbonato paga**, non che il piano sia redditizio.
 */

export interface ReadinessInput {
  /** gosino-mesi misurati dal `budget_ledger` (un gosino con almeno una riga nel mese) */
  gosinoMonths: number;
  /** il campione minimo sotto cui il CFO dice «indicazione, non base per un prezzo» */
  minGosinoMonths: number;
  /** costo variabile, in dollari, del 90° percentile dei gosino-mesi */
  p90CostUsd: number;
  /** euro per un dollaro (tasso di riferimento); `null` = non impostato */
  eurPerUsd: number | null;
  /** il prezzo mensile, IVA esclusa, del piano base; `null` = nessun piano assegnato */
  basePlanPriceEur: number | null;
}

export type Readiness =
  | { demonstrated: false; reasons: string[] }
  | { demonstrated: true; covered: boolean; costEur: number; priceEur: number; costShare: number };

export function typicalGosinoReadiness(input: ReadinessInput): Readiness {
  const reasons: string[] = [];
  if (input.gosinoMonths < input.minGosinoMonths) {
    reasons.push(
      `campione insufficiente: ${String(input.gosinoMonths)} gosino-mesi misurati, il minimo è ${String(input.minGosinoMonths)}`,
    );
  }
  if (input.basePlanPriceEur === null || !(input.basePlanPriceEur > 0)) {
    reasons.push("nessun piano base con un prezzo (listino vuoto o nessun piano assegnato)");
  }
  if (input.eurPerUsd === null || !(input.eurPerUsd > 0)) {
    reasons.push("nessun tasso di cambio impostato");
  }
  if (!(input.p90CostUsd >= 0) || !Number.isFinite(input.p90CostUsd)) {
    reasons.push("il costo misurato non è un numero valido");
  }
  if (reasons.length > 0 || input.basePlanPriceEur === null || input.eurPerUsd === null) {
    return { demonstrated: false, reasons };
  }
  const costEur = input.p90CostUsd * input.eurPerUsd;
  const costShare = costEur / input.basePlanPriceEur;
  return { demonstrated: true, covered: costEur <= input.basePlanPriceEur, costEur, priceEur: input.basePlanPriceEur, costShare };
}
