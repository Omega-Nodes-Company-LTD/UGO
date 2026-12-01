import { createContext, Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { ADMIN_SCRIPT } from "./script.js";
import { COSTS_JS } from "./script/costs.js";

/**
 * Il riquadro «Quanto costa davvero un gosino» ESEGUITO, non solo letto (UGOMKT-7).
 *
 * Il pannello è una stringa servita, senza build: `script.test.ts` prova che compila e che ogni id
 * esiste nel markup, ma non che il riquadro dica la cosa giusta. Qui si esegue `renderCosts` su dati
 * di forma vera, con la VERA `escape` del pannello (estratta dallo script) sopra un `document` minimo
 * che si comporta come il browser: `textContent` → `innerHTML` neutralizza `<`, `>` e `&`.
 */

const fakeDocument = {
  createElement: () => {
    let text = "";
    return {
      set textContent(value: string) {
        text = value;
      },
      get innerHTML() {
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      },
    };
  },
};

interface View {
  alert: string;
  table: string;
  note: string;
}

function loadRender(): (report: unknown) => View {
  const escapeSource = /function escape\(value\) \{[\s\S]*?\n\}/.exec(ADMIN_SCRIPT)?.[0];
  expect(escapeSource, "escape() del pannello è sparita o è stata rinominata").toBeDefined();
  const context = createContext({
    document: fakeDocument,
    $: () => ({ addEventListener: () => undefined, value: "6" }),
    usd: (n: number) => "$" + n.toFixed(2),
    section: () => undefined,
    call: () => undefined,
  });
  return new Script(`${escapeSource ?? ""}\n${COSTS_JS}\n; renderCosts`).runInContext(context) as (
    report: unknown,
  ) => View;
}

const month = (overrides: Record<string, unknown> = {}) => ({
  month: "2026-11",
  gosini: 3,
  totalUsd: 1.0301,
  meanUsd: 0.343367,
  medianUsd: 0.06,
  p90Usd: 0.9501,
  maxUsd: 0.9501,
  byCategory: { chat: 0.95, voice: 0, embeddings: 0.0001, dictation: 0.01, vision: 0.02, other: 0.05 },
  perGosino: [
    { gosinoId: "g1", name: "Ugo", totalUsd: 0.9501 },
    { gosinoId: "g2", name: "Nino", totalUsd: 0.06 },
  ],
  ...overrides,
});

const report = (overrides: Record<string, unknown> = {}) => ({
  from: "2026-06-01",
  dailyCapUsd: 0.4,
  capAlertDays: 3,
  months: [month()],
  caps: [],
  ...overrides,
});

describe("renderCosts — il riquadro dei costi reali", () => {
  const render = loadRender();

  it("mostra media, mediana e le categorie che hanno speso, non quelle a zero", () => {
    const view = render(report());
    expect(view.table).toContain("$0.3434"); // media, a quattro decimali
    expect(view.table).toContain("$0.0600"); // mediana
    expect(view.table).toContain("chat $0.9500");
    expect(view.table).toContain("altro $0.0500");
    expect(view.table).not.toContain("voce"); // spesa zero: non compare
  });

  it("l'avviso compare solo quando i giorni a tetto raggiungono la soglia, e dice quali giorni", () => {
    const quiet = render(report({ caps: [{ month: "2026-11", cappedDays: ["2026-11-02"], threshold: 3, alert: false }] }));
    expect(quiet.alert).toBe("");
    expect(quiet.table).toContain("1 giorni a tetto (sotto la soglia di 3)");

    const loud = render(
      report({ caps: [{ month: "2026-11", cappedDays: ["2026-11-02", "2026-11-05"], threshold: 2, alert: true }] }),
    );
    expect(loud.alert).toContain("Rischia di restare senza parole");
    expect(loud.alert).toContain("$0.40");
    expect(loud.alert).toContain("il 02, 05");
  });

  it("con una creatura sola dice che media e mediana coincidono, con più d'una spiega la differenza", () => {
    const single = render(report({ months: [month({ gosini: 1, perGosino: [{ gosinoId: "g1", name: "Ugo", totalUsd: 0.5 }] })] }));
    expect(single.note).toContain("lo stesso numero");
    expect(render(report()).note).toContain("la mediana è quella di mezzo");
  });

  it("senza spesa non inventa una tabella", () => {
    const view = render(report({ months: [] }));
    expect(view.table).toContain("Nessuna spesa registrata");
    expect(view.alert).toBe("");
  });

  it("il nome di una creatura è scelto da una persona: non entra nel markup come markup", () => {
    const hostile = "<img src=x onerror=alert(1)>";
    const view = render(report({ months: [month({ perGosino: [{ gosinoId: "g1", name: hostile, totalUsd: 1 }] })] }));
    expect(view.table).not.toContain("<img");
    expect(view.table).toContain("&lt;img");
  });

  it("una creatura senza nome non lascia un buco", () => {
    const view = render(report({ months: [month({ perGosino: [{ gosinoId: "g1", name: "", totalUsd: 1 }] })] }));
    expect(view.table).toContain("una creatura");
  });
});
