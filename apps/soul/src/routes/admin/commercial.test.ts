import { createContext, Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { ADMIN_PAGE } from "./page.js";
import { ADMIN_SCRIPT } from "./script.js";
import { COMMERCIAL_JS } from "./script/commercial.js";

/**
 * Il listino, il cambio e il margine nel pannello, ESEGUITI (UGOMKT-7, ADR-135): `renderMargin`, `renderPlans`,
 * `renderRate` e `planOptions` sono pure, con la VERA `escape` del pannello sopra un `document` minimo. I numeri
 * (piano 30 €, cambio 0,5) sono di PROVA: non sono il prezzo né il cambio del progetto.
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

interface Pure {
  renderMargin: (report: unknown) => string;
  renderPlans: (plans: unknown[]) => string;
  renderRate: (latest: unknown) => string;
  planOptions: (plans: unknown[], current: string | null) => string;
}

function load(): Pure {
  const escapeSource = /function escape\(value\) \{[\s\S]*?\n\}/.exec(ADMIN_SCRIPT)?.[0];
  expect(escapeSource, "escape() del pannello è sparita").toBeDefined();
  const context = createContext({
    document: fakeDocument,
    $: () => ({ addEventListener: () => undefined, value: "" }),
    usdFine: (n: number) => "$" + n.toFixed(4),
    call: () => undefined,
    say: () => undefined,
    loadCosts: () => undefined,
  });
  return new Script(
    `${escapeSource ?? ""}\n${COMMERCIAL_JS}\n; ({ renderMargin, renderPlans, renderRate, planOptions })`,
  ).runInContext(context) as Pure;
}

const month = (overrides: Record<string, unknown> = {}) => ({
  month: "2026-11",
  provisional: false,
  state: "ok",
  costUsd: 10,
  costEur: 5,
  planPriceEur: 30,
  expectedRevenueEur: 30,
  marginEur: 25,
  marginPct: 83.3,
  ...overrides,
});
const commercial = (overrides: Record<string, unknown> = {}) => ({
  plan: { code: "base", label: "Base", monthlyPriceEur: 30, active: true },
  rate: { eurPerUsd: 0.5, rateDate: "2026-12-01", source: "manual", ageDays: 1 },
  lastCompleteMonth: month(),
  currentMonth: month({ month: "2026-12", provisional: true, costUsd: 4, costEur: 2, marginEur: 28, marginPct: 93.3 }),
  basis: "ricavo atteso non incassato; solo costo variabile",
  ...overrides,
});

describe("renderMargin", () => {
  const { renderMargin } = load();

  it("senza `commercial` (chi non è operatore) non scrive niente: nemmeno un titolo", () => {
    expect(renderMargin({ months: [] })).toBe("");
  });

  it("piano, cambio con data ed età, i due mesi, e il mese in corso è dichiarato provvisorio", () => {
    const html = renderMargin({ commercial: commercial() });
    expect(html).toContain("Base (base): € 30.00 al mese, IVA esclusa");
    expect(html).toContain("1 $ = 0.5 €, riferito al 2026-12-01 (1 giorni fa, inserito a mano)");
    expect(html).toContain("Ultimo mese completo 2026-11");
    expect(html).toContain("margine € 25.00");
    expect(html).toContain("(83.3%)");
    expect(html).toContain("Mese in corso 2026-12");
    expect(html).toContain("provvisorio: la spesa è parziale");
    expect(html).toContain("ricavo atteso non incassato");
  });

  it("margine negativo in rosso", () => {
    const html = renderMargin({ commercial: commercial({ lastCompleteMonth: month({ marginEur: -3, marginPct: -10 }) }) });
    expect(html).toContain('class="err"');
  });

  it("senza piano, senza cambio, abbonamento non attivo: dice cosa manca e NON scrive un margine", () => {
    const noPlan = renderMargin({
      commercial: commercial({
        plan: null,
        lastCompleteMonth: month({ state: "no_plan", marginEur: null, marginPct: null }),
        currentMonth: month({ month: "2026-12", provisional: true, state: "no_plan", marginEur: null, marginPct: null }),
      }),
    });
    expect(noPlan).toContain("nessun piano assegnato");
    expect(noPlan).toContain("questa casa non ha un piano");
    expect(noPlan).not.toContain("margine €");

    const noRate = renderMargin({
      commercial: commercial({
        rate: null,
        lastCompleteMonth: month({ state: "no_rate", costEur: null, marginEur: null, marginPct: null }),
        currentMonth: month({ month: "2026-12", provisional: true, state: "no_rate", costEur: null, marginEur: null, marginPct: null }),
      }),
    });
    expect(noRate).toContain("nessun cambio impostato");
    expect(noRate).toContain("manca il cambio");
    expect(noRate).not.toContain("margine €");

    const idle = renderMargin({
      commercial: commercial({ lastCompleteMonth: month({ state: "not_active", expectedRevenueEur: 0, marginEur: -5, marginPct: null }) }),
    });
    // l'apostrofo esce scritto come entità: è `escape` che lavora
    expect(idle).toContain("non è attivo: il ricavo atteso è 0");
    expect(idle).toContain("margine € -5.00");
  });

  it("il nome e il codice di un piano li ha scritti una persona: non entrano nel markup come markup", () => {
    const hostile = "<img src=x onerror=alert(1)>";
    const html = renderMargin({
      commercial: commercial({ plan: { code: "base", label: hostile, monthlyPriceEur: 30, active: true } }),
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("un piano disattivato ma ancora assegnato si vede come tale", () => {
    expect(renderMargin({ commercial: commercial({ plan: { code: "vecchio", label: "Vecchio", monthlyPriceEur: 10, active: false } }) })).toContain(
      "piano disattivato",
    );
  });
});

describe("listino e cambio", () => {
  const { renderPlans, renderRate, planOptions } = load();

  it("un listino vuoto lo dice: i prezzi li decide l'operatore, nessuno è precreato", () => {
    expect(renderPlans([])).toContain("il listino parte vuoto");
  });

  it("elenca i piani con il prezzo IVA esclusa, e l'escape vale anche qui", () => {
    const html = renderPlans([
      { code: "base", label: "Base", monthlyPriceEur: 30, active: true },
      { code: "x", label: "<b>x</b>", monthlyPriceEur: 9.5, active: false },
    ]);
    expect(html).toContain("€ 30.00");
    expect(html).toContain("disattivato");
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x");
  });

  it("senza cambio: lo dice. Con cambio: valore, data, età e fonte", () => {
    expect(renderRate(null)).toContain("senza, il margine non si calcola");
    expect(renderRate({ eurPerUsd: 0.916842, rateDate: "2026-12-01", source: "ecb", ageDays: 3 })).toContain("BCE, tasso di riferimento");
  });

  it("la tendina dell'abbonamento offre solo i piani attivi (più quello già assegnato) e «nessuno»", () => {
    const plans = [
      { code: "base", label: "Base", monthlyPriceEur: 30, active: true },
      { code: "vecchio", label: "Vecchio", monthlyPriceEur: 10, active: false },
    ];
    const none = planOptions(plans, null);
    expect(none).toContain('value="">nessuno');
    expect(none).toContain('value="base"');
    expect(none).not.toContain('value="vecchio"');
    expect(planOptions(plans, "vecchio")).toContain('value="vecchio"');
  });
});

describe("il blocco dell'operatore nel markup", () => {
  it("nasce nascosto e non offre controlli finché lo script non lo mostra", () => {
    expect(ADMIN_PAGE).toMatch(/id="commercial-box"[^>]*hidden/u);
  });

  it("nessuna chiamata diretta: il listino e il cambio passano da call()", () => {
    expect(COMMERCIAL_JS).not.toMatch(/\bfetch\(/u);
    expect(COMMERCIAL_JS).toContain('call("/v1/plans"');
    expect(COMMERCIAL_JS).toContain('call("/v1/exchange-rate"');
  });
});
