import { describe, expect, it } from "vitest";
import {
  capReports,
  categoryOf,
  mean,
  median,
  monthOf,
  p90,
  summariseMonths,
  windowStart,
  type ConfiguredModels,
  type SpendByModel,
} from "./costReport.js";

const MODELS: ConfiguredModels = {
  chat: "deepseek/deepseek-v4-flash",
  voice: "elevenlabs/eleven-v4",
  embeddings: "openai/text-embedding-3-small",
  dictation: "openai/gpt-4o-mini-transcribe",
  vision: "mistralai/mistral-small-3.2-24b-instruct",
};

const row = (gosinoId: string, month: string, model: string, costUsd: number): SpendByModel => ({
  gosinoId,
  month,
  model,
  costUsd,
});

describe("categoryOf — la categoria si legge dal modello configurato", () => {
  it("ogni modello configurato va nella sua categoria", () => {
    expect(categoryOf(MODELS.chat, MODELS)).toBe("chat");
    expect(categoryOf(MODELS.voice, MODELS)).toBe("voice");
    expect(categoryOf(MODELS.embeddings, MODELS)).toBe("embeddings");
    expect(categoryOf(MODELS.dictation, MODELS)).toBe("dictation");
    expect(categoryOf(MODELS.vision, MODELS)).toBe("vision");
  });

  it("un modello fuori elenco (storico, cambiato) è «other», non sparisce", () => {
    expect(categoryOf("anthropic/claude-haiku-vecchio", MODELS)).toBe("other");
  });

  it("due categorie sullo stesso modello: vince la prima dell'ordine dichiarato", () => {
    expect(categoryOf("m", { ...MODELS, chat: "m", vision: "m" })).toBe("chat");
  });
});

describe("monthOf, media, mediana, p90", () => {
  it("il mese è il prefisso del giorno della casa", () => {
    expect(monthOf("2026-11-30")).toBe("2026-11");
  });

  it("media e mediana di un campione vuoto sono 0, non NaN", () => {
    expect(mean([])).toBe(0);
    expect(median([])).toBe(0);
    expect(p90([])).toBe(0);
  });

  it("mediana dispari = il centrale, pari = la media dei due centrali", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("la mediana non si lascia trascinare da un valore enorme, la media sì", () => {
    expect(median([1, 1, 1, 100])).toBe(1);
    expect(mean([1, 1, 1, 100])).toBe(25.75);
  });

  it("p90 è il rango più vicino", () => {
    expect(p90([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe(9);
    expect(p90([7])).toBe(7);
  });

  it("i decimali del registro non si sporcano (0.1 + 0.2)", () => {
    expect(mean([0.1, 0.2])).toBe(0.15);
  });
});

describe("summariseMonths — un riepilogo per mese, dal più recente", () => {
  it("media, mediana e totale per gosino-mese, con le categorie", () => {
    const summary = summariseMonths(
      [
        row("g1", "2026-11", MODELS.chat, 0.3),
        row("g1", "2026-11", MODELS.voice, 0.1),
        row("g2", "2026-11", MODELS.chat, 0.2),
        row("g3", "2026-11", MODELS.embeddings, 0.0001),
        row("g1", "2026-10", MODELS.chat, 0.5),
      ],
      MODELS,
    );
    expect(summary.map((month) => month.month)).toEqual(["2026-11", "2026-10"]);
    const november = summary[0];
    expect(november?.gosini).toBe(3);
    // g1 = 0.4, g2 = 0.2, g3 = 0.0001
    expect(november?.totalUsd).toBe(0.6001);
    expect(november?.medianUsd).toBe(0.2);
    expect(november?.meanUsd).toBe(0.200033);
    expect(november?.maxUsd).toBe(0.4);
    expect(november?.byCategory).toEqual({
      chat: 0.5,
      voice: 0.1,
      embeddings: 0.0001,
      dictation: 0,
      vision: 0,
      other: 0,
    });
    expect(november?.perGosino[0]).toEqual({ gosinoId: "g1", totalUsd: 0.4 });
  });

  it("con un numero pari di gosini la mediana è la media dei due centrali", () => {
    const [month] = summariseMonths(
      [row("a", "2026-11", MODELS.chat, 1), row("b", "2026-11", MODELS.chat, 2), row("c", "2026-11", MODELS.chat, 3), row("d", "2026-11", MODELS.chat, 10)],
      MODELS,
    );
    expect(month?.medianUsd).toBe(2.5);
    expect(month?.meanUsd).toBe(4);
  });

  it("nessun dollaro sparisce: la somma delle categorie è il totale, anche con un modello ignoto", () => {
    const [month] = summariseMonths(
      [row("g1", "2026-11", MODELS.chat, 0.25), row("g1", "2026-11", "modello/ignoto", 0.75)],
      MODELS,
    );
    const sum = Object.values(month?.byCategory ?? {}).reduce((a, b) => a + b, 0);
    expect(sum).toBe(month?.totalUsd);
    expect(month?.byCategory.other).toBe(0.75);
  });

  it("un gosino con una riga a costo zero conta come gosino del mese (ha chiamato)", () => {
    const [month] = summariseMonths([row("g1", "2026-11", MODELS.chat, 0), row("g2", "2026-11", MODELS.chat, 0.4)], MODELS);
    expect(month?.gosini).toBe(2);
    expect(month?.medianUsd).toBe(0.2);
  });

  it("senza righe non c'è nessun mese da raccontare", () => {
    expect(summariseMonths([], MODELS)).toEqual([]);
  });
});

describe("capReports — i giorni in cui la casa ha toccato il tetto", () => {
  const day = (date: string, costUsd: number) => ({ date, costUsd });

  it("un giorno è «a tetto» quando la spesa raggiunge il tetto, non solo quando lo supera", () => {
    const [report] = capReports([day("2026-11-03", 0.5), day("2026-11-04", 0.4999)], 0.5, 3);
    expect(report?.cappedDays).toEqual(["2026-11-03"]);
  });

  it("più righe dello stesso giorno si sommano", () => {
    const [report] = capReports([day("2026-11-03", 0.3), day("2026-11-03", 0.3)], 0.5, 1);
    expect(report?.cappedDays).toEqual(["2026-11-03"]);
  });

  it("l'avviso scatta alla soglia, non prima", () => {
    const days = [day("2026-11-01", 1), day("2026-11-02", 1), day("2026-11-03", 1)];
    expect(capReports(days, 1, 3)[0]?.alert).toBe(true);
    expect(capReports(days.slice(0, 2), 1, 3)[0]?.alert).toBe(false);
  });

  it("i mesi si tengono separati, dal più recente", () => {
    const reports = capReports([day("2026-10-30", 1), day("2026-11-01", 1)], 1, 1);
    expect(reports.map((report) => report.month)).toEqual(["2026-11", "2026-10"]);
  });

  it("un giorno senza spesa non è mai a tetto, nemmeno con tetto zero", () => {
    expect(capReports([day("2026-11-03", 0)], 0, 1)).toEqual([]);
  });

  it("nessun giorno a tetto, nessun rapporto", () => {
    expect(capReports([day("2026-11-03", 0.1)], 0.5, 3)).toEqual([]);
  });
});

describe("windowStart — dove comincia la finestra di mesi", () => {
  it("con un mese è il primo del mese in corso", () => {
    expect(windowStart("2026-11-30", 1)).toBe("2026-11-01");
  });

  it("con sei mesi sono i cinque precedenti e questo, anche a cavallo d'anno", () => {
    expect(windowStart("2026-11-30", 6)).toBe("2026-06-01");
    expect(windowStart("2026-02-10", 6)).toBe("2025-09-01");
    expect(windowStart("2026-01-31", 2)).toBe("2025-12-01");
  });
});
