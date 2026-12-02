import type { Numbers } from "./costReport.js";

const n = (value: number): string => String(value);

/**
 * Ricavo atteso e redditività (ADR-135). **Atteso, non incassato**: nessun pagamento esiste. Solo il costo
 * variabile dei modelli, quindi la redditività è sovrastimata. Il margine non si calcola senza piano o cambio.
 */
export function renderCommercial(out: string[], commercial: NonNullable<Numbers["commercial"]>, generatedAt: string): void {
  out.push("## Ricavo atteso, incassato e redditività");
  out.push("");
  if (!commercial.computed) {
    out.push(`**Non calcolato**, in attesa di configurazione commerciale: ${commercial.reasons.join("; ")}.`);
    out.push("");
    return;
  }
  const rate = commercial.rate;
  out.push(
    `Ultimo mese completo: **${commercial.month ?? "?"}**. ${n(commercial.housesActive)} case su ${n(commercial.houses)} hanno un abbonamento \`active\` ` +
      `(una **configurazione**, non la prova di un pagamento); ${n(commercial.housesWithPlan)} hanno un piano assegnato.`,
  );
  out.push("");
  out.push("| ricavo atteso (€) | incassato, registrato (€) | costo variabile (€) | redditività sull'atteso (€) | redditività sull'incassato (€) | case in perdita |");
  out.push("|---|---|---|---|---|---|");
  out.push(
    `| ${commercial.expectedRevenueEur.toFixed(2)} | ${commercial.collectedEur.toFixed(2)} | ${commercial.costEur.toFixed(2)} | ${commercial.marginEur.toFixed(2)} | ${commercial.collectedMarginEur.toFixed(2)} | ${n(commercial.housesInLoss)} |`,
  );
  out.push("");
  out.push(
    `Case \`active\` con un prezzo e **niente registrato** per il mese: ${n(commercial.housesActiveUnpaid)}. ` +
      "L'**incassato** è ciò che l'operatore ha registrato (ricevute meno storni): **non è verificato da una banca o da un fornitore**.",
  );
  out.push("");
  if (commercial.perHouse !== null) {
    out.push(
      `Margine per casa (solo case con abbonamento attivo, sull'atteso): minimo ${commercial.perHouse.min.toFixed(2)} €, mediana ${commercial.perHouse.median.toFixed(2)} €, massimo ${commercial.perHouse.max.toFixed(2)} €.`,
    );
    out.push("");
  }
  if (rate !== null) {
    const days = Math.max(0, Math.floor((Date.parse(generatedAt.slice(0, 10)) - Date.parse(rate.rateDate)) / 86_400_000));
    out.push(
      `Cambio: il costo in dollari è convertito **giorno per giorno** con il tasso in vigore quel giorno. L'ultimo tasso salvato è ${n(rate.eurPerUsd)} euro per 1 dollaro, ` +
        `riferito al ${rate.rateDate} (${n(days)} giorni prima di questo report, fonte: ${rate.source === "ecb" ? "BCE, tasso di riferimento" : "inserito a mano"}). ` +
        `Il tasso più vecchio usato per convertire una spesa aveva ${n(commercial.conversion.maxStaleDays)} giorni` +
        (commercial.conversion.daysBeforeFirstRate > 0
          ? `; ${n(commercial.conversion.daysBeforeFirstRate)} giorni di spesa precedevano il primo tasso salvato e sono stati convertiti con quello`
          : "") +
        ". È un tasso di **riferimento**, non quello che una banca ha applicato: la precisione dipende da quanto spesso viene aggiornato.",
    );
    out.push("");
  }
  out.push(
    "> Il ricavo atteso è il prezzo IVA esclusa del piano, solo per gli abbonamenti `active`. Il costo è **solo il costo variabile dei modelli**: " +
      "non include server, backup, banda, persone né commissioni di pagamento, quindi la redditività è **sovrastimata**.",
  );
  out.push("");
}
