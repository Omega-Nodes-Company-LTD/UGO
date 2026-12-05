import { renderCommercial } from "./cfoCommercial.js";
import { renderHunger } from "./cfoHunger.js";
import { MIN_GOSINO_MONTHS, numbersSchema, type Numbers } from "./costReport.js";

/**
 * Il CFO (UGOMKT-7): legge `numbers.json` e dice cosa costa DAVVERO un gosino, con i limiti.
 *
 * Fa solo ciò che i dati sostengono. Non c'è un prezzo in nessuna parte del progetto, quindi il
 * margine si calcola SOLO se `pricing.monthlyPriceEur` e `pricing.eurPerUsd` sono valorizzati; altrimenti
 * lo dice e non inventa. E si rifiuta di leggere un file non misurato: le stime vecchie (PROGETTO §6)
 * non si ripresentano come un dato.
 */

export class CfoRefusal extends Error {
  public constructor(public readonly reasons: string[]) {
    super("numbers.json non è misurato: il CFO non presenta stime come dati");
    this.name = "CfoRefusal";
  }
}

const usd = (value: number): string => `$${value.toFixed(4)}`;
const n = (value: number): string => String(value);
const pct = (value: number): string => `${(value * 100).toFixed(1)}%`;

const LABEL: Record<string, string> = {
  chat: "chat (e sogno)",
  voice: "voce",
  embeddings: "embedding",
  dictation: "dettatura",
  vision: "visione",
  other: "altro (modelli non più in uso)",
};

export function parseNumbers(raw: string): Numbers {
  return numbersSchema.parse(JSON.parse(raw));
}

/** Markdown del riepilogo. Lancia `CfoRefusal` se i numeri non sono misurati. */
export function renderCfo(numbers: Numbers): string {
  if (!numbers.measured) throw new CfoRefusal(numbers.unmeasuredReasons);

  const { perGosinoMonth: per, dailyCap: cap } = numbers;
  const out: string[] = [];
  out.push("# CFO — costo variabile reale per gosino");
  out.push("");
  out.push(
    `Generato da \`numbers.json\` il ${numbers.generatedAt.slice(0, 10)}. Fonte: \`budget_ledger\` (costo dichiarato dal fornitore, mai un listino). ` +
      `Finestra: da ${numbers.window.from}, ${n(numbers.window.months)} mesi. ${n(numbers.houses)} case, ${n(numbers.gosinoMonths)} gosino-mesi. Valuta: dollari.`,
  );
  out.push("");

  if (!numbers.sufficient) {
    out.push(
      `> **Campione insufficiente** (${n(numbers.gosinoMonths)} gosino-mesi, il minimo è ${n(MIN_GOSINO_MONTHS)}): le cifre sotto sono un'indicazione, ` +
        "non una base per fissare un prezzo.",
    );
    out.push("");
  }

  out.push("## Per gosino, al mese");
  out.push("");
  out.push("| media | mediana | 90° percentile | massimo |");
  out.push("|---|---|---|---|");
  out.push(`| ${usd(per.meanUsd)} | ${usd(per.medianUsd)} | ${usd(per.p90Usd)} | ${usd(per.maxUsd)} |`);
  out.push("");
  out.push(
    "La media è il totale diviso i gosino-mesi; la mediana è il gosino di mezzo. Se sono lontane, pochi gosini spendono molto più degli altri e la media da sola ingannerebbe.",
  );
  out.push("");

  out.push("## Dove va la spesa");
  out.push("");
  out.push("| categoria | quota del totale | media per gosino-mese |");
  out.push("|---|---|---|");
  for (const key of Object.keys(LABEL)) {
    out.push(`| ${LABEL[key] ?? key} | ${pct(numbers.categoryShare[key] ?? 0)} | ${usd(numbers.categoryMeanPerGosinoMonthUsd[key] ?? 0)} |`);
  }
  out.push("");
  out.push("Il sogno usa il modello della chat: nel registro si confonde con essa, quindi «chat» include la notte.");
  out.push("");

  out.push("## Quanto margine lascia il tetto");
  out.push("");
  const monthlyCeiling = cap.defaultUsd * 30;
  out.push(
    `Il tetto di processo è ${usd(cap.defaultUsd)} al giorno, cioè al più ${usd(monthlyCeiling)} al mese per casa. ` +
      `Una casa media ne usa il ${pct(monthlyCeiling === 0 ? 0 : per.meanUsd / monthlyCeiling)}, ` +
      `il 90° percentile il ${pct(monthlyCeiling === 0 ? 0 : per.p90Usd / monthlyCeiling)}, ` +
      `la più cara il ${pct(monthlyCeiling === 0 ? 0 : per.maxUsd / monthlyCeiling)}.`,
  );
  out.push("");
  out.push(
    `${n(cap.housesOverAlertThreshold)} case su ${n(numbers.houses)} hanno toccato il tetto giornaliero per almeno ${n(cap.capAlertDays)} giorni in un mese ` +
      `(${n(cap.housesWithOwnCap)} case hanno un tetto proprio).`,
  );
  out.push("");

  if (numbers.subscriptions !== undefined && numbers.budgets !== undefined && numbers.warning !== undefined) {
    out.push("## Budget mensili, abbonamenti e avvisi");
    out.push("");
    const { subscriptions: subs, budgets, warning } = numbers;
    out.push(
      `Abbonamenti (una **configurazione amministrativa**, non la prova di un pagamento: nessun pagamento è implementato): ` +
        Object.entries(subs)
          .map(([status, count]) => `${status} ${n(count)}`)
          .join(", ") +
        ".",
    );
    out.push("");
    out.push(
      `${n(budgets.housesWithMonthlyBudget)} case su ${n(numbers.houses)} hanno un budget mensile configurato (avvisa soltanto: il tetto giornaliero è l'unico che ferma le chiamate). ` +
        `Nel mese in corso ${n(budgets.housesExhausted)} l'hanno esaurito e ${n(budgets.housesProjected)} lo esauriscono, a questo ritmo, entro la loro soglia ` +
        `(una **stima**, non una garanzia); per ${n(budgets.housesAlerting)} l'avviso vale.`,
    );
    out.push("");
    out.push(
      `Avvisi: soglia di default ${n(warning.defaultDays)} giorni; ${n(warning.housesDisabled)} case li hanno spenti, ` +
        `${n(warning.housesRestrictedToActive)} li limitano agli abbonamenti attivi (di default valgono per tutte).`,
    );
    out.push("");
  }

  if (numbers.commercial !== undefined) renderCommercial(out, numbers.commercial, numbers.generatedAt);

  renderHunger(out, numbers);

  out.push("## Proiezione (lineare, non una previsione)");
  out.push("");
  out.push("| gosini | al mese, media | al mese, 90° percentile |");
  out.push("|---|---|---|");
  for (const count of [1, 10, 100]) {
    out.push(`| ${n(count)} | ${usd(per.meanUsd * count)} | ${usd(per.p90Usd * count)} |`);
  }
  out.push("");

  out.push("## Margine");
  out.push("");
  const { monthlyPriceEur, eurPerUsd } = numbers.pricing;
  if (numbers.commercial !== undefined && monthlyPriceEur === null && eurPerUsd === null) {
    // un file scritto dopo ADR-135: il prezzo è per CASA e viene dal listino, non da un valore per gosino
    out.push(
      "**Non calcolato** per gosino: dal listino (ADR-135) il prezzo è **per casa**, e ricavo atteso e redditività sono nella " +
        "sezione «Ricavo atteso e redditività», in attesa di configurazione commerciale se piani e cambio non ci sono. " +
        "Il costo operativo reale qui sopra resta valido.",
    );
  } else if (monthlyPriceEur === null || eurPerUsd === null) {
    out.push(
      "**Non calcolato**, in attesa di configurazione commerciale: mancano `pricing.monthlyPriceEur` e `pricing.eurPerUsd` in `numbers.json`. " +
        "Nessuno dei due è configurato, e non li invento: nessun margine, ricavo o redditività è calcolato. Il costo operativo reale qui sopra resta valido.",
    );
  } else {
    const costEur = per.meanUsd * eurPerUsd;
    const p90Eur = per.p90Usd * eurPerUsd;
    out.push(
      `Prezzo ${monthlyPriceEur.toFixed(2)} € al mese, cambio ${n(eurPerUsd)}: costo medio ${costEur.toFixed(4)} €, ` +
        `margine ${(monthlyPriceEur - costEur).toFixed(2)} € (${pct((monthlyPriceEur - costEur) / monthlyPriceEur)}); ` +
        `sul 90° percentile ${(monthlyPriceEur - p90Eur).toFixed(2)} € (${pct((monthlyPriceEur - p90Eur) / monthlyPriceEur)}).`,
    );
  }
  out.push("");

  out.push("## Cosa questo non dice");
  out.push("");
  out.push("- Solo il costo **variabile** dei modelli: niente server, backup, banda, persone.");
  out.push("- Un gosino-mese è un gosino con almeno una chiamata nel mese: chi dorme non entra nella media.");
  out.push("- Il numero vale per i mesi e le case della finestra: con poca storia non è un «mese normale».");
  return out.join("\n") + "\n";
}
