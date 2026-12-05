import { typicalGosinoReadiness } from "@ugo/memory";
import { MIN_GOSINO_MONTHS, type Numbers } from "./costReport.js";

/**
 * «Un domestico tipico, un mese normale, col piano base» (UGOMKT-19, criterio 1). Il giudizio è di
 * `typicalGosinoReadiness` (pura); qui si sceglie da dove prendere prezzo e cambio e si scrive la pagina.
 *
 * Il prezzo e il cambio vengono dal blocco `commercial` (ADR-135: listino e cambio nel database); in un file più
 * vecchio, dal blocco `pricing` (ADR-134). Se manca qualcosa la sezione **dice cosa** e non dimostra niente.
 */
export function renderHunger(out: string[], numbers: Numbers): void {
  out.push("## Un domestico tipico, un mese normale, col piano base");
  out.push("");
  const verdict = typicalGosinoReadiness({
    gosinoMonths: numbers.gosinoMonths,
    minGosinoMonths: MIN_GOSINO_MONTHS,
    p90CostUsd: numbers.perGosinoMonth.p90Usd,
    eurPerUsd: numbers.commercial?.rate?.eurPerUsd ?? numbers.pricing.eurPerUsd,
    basePlanPriceEur: numbers.commercial?.basePlanPriceEur ?? numbers.pricing.monthlyPriceEur,
  });
  if (!verdict.demonstrated) {
    out.push(`**Non dimostrato**: ${verdict.reasons.join("; ")}.`);
    out.push("");
    out.push(
      "Finché non c'è, l'esenzione dalla fame di un abbonato (ADR-142) non ha una cifra che dica quanto costa: non si afferma che un domestico tipico stia nel piano base.",
    );
    out.push("");
    return;
  }
  out.push(
    `Il 90° percentile di un gosino-mese costa **${verdict.costEur.toFixed(2)} €** di soli modelli, contro un piano base di **${verdict.priceEur.toFixed(2)} €** ` +
      `(IVA esclusa, il più basso fra i piani assegnati): ${(verdict.costShare * 100).toFixed(1)}% del prezzo. ` +
      (verdict.covered
        ? "Il costo **sta dentro** il prezzo: l'esenzione dalla fame di un abbonato non costa più di quanto paga."
        : "Il costo **supera** il prezzo: un abbonato al piano base costerebbe più di quanto paga, e l'esenzione dalla fame ne amplifica la perdita."),
  );
  out.push("");
  out.push(
    "> Solo il costo variabile dei modelli (niente server, banda, persone, commissioni) e solo i gosino-mesi con almeno una chiamata: dice che l'esenzione non regala margine negativo, non che il piano sia redditizio.",
  );
  out.push("");
}
