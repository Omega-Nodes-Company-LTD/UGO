import { createContext, Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { ADMIN_SCRIPT } from "./script.js";
import { COSTS_JS } from "./script/costs.js";
import { LIFECYCLE_JS } from "./script/lifecycle.js";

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
  status: string;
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

describe("renderCosts — abbonamento, budget del mese e avviso", () => {
  const render = loadRender();
  const full = (overrides: Record<string, unknown> = {}) =>
    report({
      subscription: { status: "none", plan: null, canEdit: false },
      budget: {
        state: "healthy",
        monthlyBudgetUsd: 10,
        spentUsd: 2,
        remainingUsd: 8,
        projectedDaysLeft: 40,
        basedOnDays: 10,
        alert: false,
      },
      warning: { enabled: true, scope: "all_installations", days: 3, applies: true },
      pricing: { configured: false, note: "margine in attesa di configurazione commerciale" },
      ...overrides,
    });

  it("un resoconto del vecchio formato (senza i campi nuovi) si legge ancora, senza stato", () => {
    expect(render(report()).status).toBe("");
  });

  it("budget sano: dice residuo e stima, e che la stima non è una garanzia", () => {
    const { status } = render(full());
    expect(status).toContain("Budget del mese");
    expect(status).toContain("residuo $8.00");
    expect(status).toContain("circa 40 giorni");
    expect(status).toContain("non una garanzia");
    expect(status).not.toContain('class="err"');
  });

  it("esaurimento previsto: in rosso, con la soglia", () => {
    const { status } = render(
      full({ budget: { state: "projected", monthlyBudgetUsd: 10, spentUsd: 9, remainingUsd: 1, projectedDaysLeft: 1.1, basedOnDays: 10, alert: true } }),
    );
    expect(status).toContain('class="err"');
    expect(status).toContain("Rischia di finire entro 3 giorni");
  });

  it("budget sforato: il residuo negativo si legge come sforamento, e il mensile non ferma niente", () => {
    const { status } = render(
      full({ budget: { state: "exhausted", monthlyBudgetUsd: 10, spentUsd: 12.5, remainingUsd: -2.5, projectedDaysLeft: null, basedOnDays: 0, alert: true } }),
    );
    expect(status).toContain("sforato di $2.50");
    expect(status).toContain("non ferma le chiamate");
  });

  it("senza budget mensile non c'è nessun avviso di esaurimento, e lo dice", () => {
    const { status } = render(full({ budget: { state: "none", monthlyBudgetUsd: null, spentUsd: 0, remainingUsd: null, projectedDaysLeft: null, basedOnDays: 0, alert: false } }));
    expect(status).toContain("Nessun budget mensile impostato");
    expect(status).not.toContain("Budget del mese");
  });

  it("zero spesa: nessuna stima inventata", () => {
    const { status } = render(full({ budget: { state: "healthy", monthlyBudgetUsd: 10, spentUsd: 0, remainingUsd: 10, projectedDaysLeft: null, basedOnDays: 0, alert: false } }));
    expect(status).toContain("Nessuna spesa su cui stimare");
  });

  it("ambito, soglia e il motivo per cui gli avvisi non valgono qui", () => {
    const off = render(full({ warning: { enabled: false, scope: "all_installations", days: 3, applies: false } })).status;
    expect(off).toContain("Avvisi spenti");
    expect(off).toContain("Per questa casa non valgono");
    const restricted = render(full({ warning: { enabled: true, scope: "active_subscriptions", days: 5, applies: false } })).status;
    expect(restricted).toContain("solo agli abbonamenti attivi");
    expect(restricted).toContain("soglia 5 giorni");
    expect(restricted).toContain("l'abbonamento non è attivo");
  });

  it("l'abbonamento è dichiarato una configurazione, non un pagamento, e il margine non ha una cifra", () => {
    const { status } = render(full({ subscription: { status: "active", plan: "base", canEdit: false } }));
    expect(status).toContain("attivo");
    expect(status).toContain("non la prova di un pagamento");
    expect(status).toContain("Margine: margine in attesa di configurazione commerciale");
    expect(status).not.toMatch(/margine[^<]*\d/i);
  });

  it("il piano lo scrive una persona: non entra nel markup come markup", () => {
    const { status } = render(full({ subscription: { status: "trial", plan: "<img src=x onerror=alert(1)>", canEdit: false } }));
    expect(status).not.toContain("<img");
    expect(status).toContain("&lt;img");
  });

  it("anche senza spesa nel periodo lo stato del mese si vede", () => {
    const view = render(full({ months: [] }));
    expect(view.table).toContain("Nessuna spesa registrata");
    expect(view.status).toContain("Budget del mese");
  });
});

/** ADR-139: il ciclo dell'abbonamento in parole, con la VERA `escape` del pannello. */
function loadLifecycleFns(): { renderLifecycle: (lc: unknown) => string; canOpenTrial: (lc: unknown) => boolean } {
  const escapeSource = /function escape\(value\) \{[\s\S]*?\n\}/.exec(ADMIN_SCRIPT)?.[0];
  expect(escapeSource, "escape() del pannello è sparita o è stata rinominata").toBeDefined();
  const context = createContext({
    document: fakeDocument,
    $: () => ({ addEventListener: () => undefined, value: "6" }),
    usd: (n: number) => "$" + n.toFixed(2),
    section: () => undefined,
    call: () => undefined,
  });
  return new Script(`${escapeSource ?? ""}\n${LIFECYCLE_JS}\n; ({ renderLifecycle, canOpenTrial })`).runInContext(context) as {
    renderLifecycle: (lc: unknown) => string;
    canOpenTrial: (lc: unknown) => boolean;
  };
}

describe("il ciclo dell'abbonamento nel pannello (ADR-139)", () => {
  const { renderLifecycle: render, canOpenTrial } = loadLifecycleFns();
  const base = {
    status: "none",
    trialStartedAt: null,
    trialDaysLeft: null,
    trialEndsAt: null,
    renewsOn: null,
    endsOn: null,
    renewalSoon: false,
    withdrawalEndsAt: null,
    withdrawnAt: null,
  };

  it("senza nulla da dire non scrive niente (il riquadro resta nascosto)", () => {
    expect(render(base)).toBe("");
  });

  it("la prova dice quanti giorni restano e fino a quando", () => {
    expect(render({ ...base, status: "trial", trialDaysLeft: 12, trialEndsAt: "2026-12-20T10:00:00Z" })).toContain("restano 12 giorni");
  });

  it("il rinnovo automatico si dice PRIMA che avvenga, con il giorno e la possibilità di disdire; «tra poco» solo se è vicino", () => {
    const far = render({ ...base, status: "active", renewsOn: "2027-01-10T10:00:00Z" });
    expect(far).toContain("Rinnovo automatico il");
    expect(far).toContain("Si può disdire prima");
    expect(far).not.toContain("tra poco");
    expect(render({ ...base, status: "active", renewsOn: "2027-01-10T10:00:00Z", renewalSoon: true })).toContain("(tra poco)");
  });

  it("una disdetta chiesta dice che finisce e non si rinnova, e non parla di rinnovo", () => {
    const text = render({ ...base, status: "active", endsOn: "2027-01-10T10:00:00Z" });
    expect(text).toContain("non si rinnova");
    expect(text).not.toContain("Rinnovo automatico");
  });

  it("il recesso: fino a quando si può, e dopo averlo fatto chi rimborsa", () => {
    expect(render({ ...base, status: "active", withdrawalEndsAt: "2026-12-20T10:00:00Z" })).toContain("Recesso possibile fino al");
    expect(render({ ...base, status: "cancelled", withdrawnAt: "2026-12-05T10:00:00Z" })).toContain("il rimborso lo fa chi incassa");
  });

  it("la prova si offre solo a chi non ha mai avuto niente: da «nessuno» e mai aperta", () => {
    expect(canOpenTrial(base)).toBe(true);
    expect(canOpenTrial({ ...base, trialStartedAt: "2026-11-01T10:00:00.000Z" })).toBe(false);
    for (const status of ["trial", "active", "suspended", "cancelled"]) expect(canOpenTrial({ ...base, status }), status).toBe(false);
  });
});
