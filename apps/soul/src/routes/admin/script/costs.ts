/**
 * Il costo reale per gosino nel pannello (UGOMKT-7).
 *
 * Numeri che la casa ha speso davvero, letti dal registro: la media dice quanto costa «una creatura
 * normale», la mediana dice quanto costa quella di mezzo, e se sono lontane una creatura spende molto
 * più delle altre. Con una sola creatura coincidono e il pannello lo dice, invece di far sembrare
 * una statistica quello che è un numero solo.
 *
 * `renderCosts` è una funzione pura sui dati della rotta, così si prova senza un browser. I nomi delle
 * creature li ha scelti una persona: passano da `escape`, mai dentro il markup così come sono.
 */
export const COSTS_JS = `
const COST_LABEL = { chat: "chat", voice: "voce", embeddings: "embedding", dictation: "dettatura", vision: "visione", other: "altro" };
const usdFine = (n) => "$" + Number(n).toFixed(4);

/** Solo le categorie che hanno speso, e un trattino se nessuna. */
const costParts = (byCategory) => {
  const parts = Object.keys(COST_LABEL)
    .filter((key) => byCategory[key] > 0)
    .map((key) => COST_LABEL[key] + " " + usdFine(byCategory[key]));
  return parts.length === 0 ? "—" : parts.join(" · ");
};

const SUB_LABEL = { none: "nessuno", trial: "prova", active: "attivo", suspended: "sospeso", cancelled: "annullato" };
const SCOPE_LABEL = { all_installations: "a tutte le installazioni", active_subscriptions: "solo agli abbonamenti attivi" };

/**
 * Lo stato del mese: abbonamento, budget, residuo, stima e avviso. Funzione pura. Una stima NON è una
 * garanzia, e il margine non si calcola: prezzo e cambio non sono configurati, e il pannello non
 * inventa una cifra. L'abbonamento è una configurazione, non la prova di un pagamento.
 */
function renderBudget(report) {
  if (!report.budget || !report.warning || !report.subscription) return "";
  const b = report.budget;
  const w = report.warning;
  const sub = report.subscription;
  const lines = [];
  lines.push("<p><b>Abbonamento:</b> " + escape(SUB_LABEL[sub.status] ?? sub.status) +
    (sub.plan ? " · piano " + escape(sub.plan) : "") +
    ' <span class="muted">(una configurazione amministrativa, non la prova di un pagamento)</span></p>');
  if (b.state === "none") {
    lines.push('<p class="muted">Nessun budget mensile impostato: nessun avviso di esaurimento. Il tetto giornaliero di ' +
      usd(report.dailyCapUsd) + " resta quello che ferma le chiamate.</p>");
  } else {
    const rest = b.remainingUsd < 0 ? "sforato di " + usd(-b.remainingUsd) : "residuo " + usd(b.remainingUsd);
    lines.push("<p><b>Budget del mese:</b> " + usd(b.monthlyBudgetUsd) + " · speso " + usd(b.spentUsd) + " · " + rest + "</p>");
    const estimate = b.projectedDaysLeft === null
      ? "Nessuna spesa su cui stimare."
      : "Stima: a questo ritmo finisce tra circa " + b.projectedDaysLeft + " giorni (media su " + b.basedOnDays +
        " giorni; è una stima, non una garanzia).";
    const text = b.state === "exhausted" ? "Budget del mese esaurito. Il budget mensile avvisa e basta: non ferma le chiamate."
      : b.state === "projected" ? "Rischia di finire entro " + w.days + " giorni. " + estimate : estimate;
    lines.push('<p class="' + (b.alert ? "err" : "muted") + '" data-testid="budget-state-' + escape(b.state) + '">' + text + "</p>");
  }
  lines.push('<p class="muted">Avvisi ' + (w.enabled ? "accesi" : "spenti") + ", " + escape(SCOPE_LABEL[w.scope] ?? w.scope) +
    ", soglia " + w.days + " giorni" + (w.applies ? "." : ". <b>Per questa casa non valgono</b> (" +
    (w.enabled ? "l'abbonamento non è attivo" : "sono spenti") + ").") + "</p>");
  lines.push('<p class="muted" data-testid="costs-margin">Margine: ' + escape(report.pricing ? report.pricing.note : "non configurato") + ".</p>");
  return lines.join("");
}

function renderCosts(report) {
  const status = renderBudget(report);
  if (report.months.length === 0) {
    return { alert: "", table: '<p class="lede">Nessuna spesa registrata in questa finestra.</p>', note: "", status };
  }

  const alerts = report.caps.filter((cap) => cap.alert).map((cap) =>
    '<p class="err" data-testid="costs-alert-row"><b>Rischia di restare senza parole.</b> A ' + escape(cap.month) +
    " la casa ha toccato il tetto di " + usd(report.dailyCapUsd) + " per " + cap.cappedDays.length +
    " giorni (la soglia è " + cap.threshold + "): il " + cap.cappedDays.map((day) => escape(day.slice(8))).join(", ") + ".</p>");
  const quiet = report.caps.filter((cap) => !cap.alert).map((cap) =>
    escape(cap.month) + ": " + cap.cappedDays.length + " giorni a tetto (sotto la soglia di " + cap.threshold + ")");

  const rows = report.months.map((month) =>
    "<tr><td>" + escape(month.month) + "</td><td>" + month.gosini + "</td><td>" + usdFine(month.meanUsd) +
    "</td><td>" + usdFine(month.medianUsd) + "</td><td>" + usdFine(month.p90Usd) + "</td><td>" + usdFine(month.maxUsd) +
    "</td><td>" + usdFine(month.totalUsd) + "</td><td>" + costParts(month.byCategory) + "</td></tr>").join("");

  const latest = report.months[0];
  const who = latest.perGosino.map((entry) =>
    "<li><b>" + escape(entry.name === "" ? "una creatura" : entry.name) + "</b> · " + usdFine(entry.totalUsd) + "</li>").join("");

  const single = report.months.every((month) => month.gosini <= 1);
  const note = single
    ? "Con una creatura sola la media e la mediana sono lo stesso numero: non c'è ancora un «tipico» da leggere."
    : "La media è il totale diviso le creature; la mediana è quella di mezzo. Se sono lontane, una creatura spende molto più delle altre.";

  return {
    alert: alerts.join(""),
    status,
    table:
      "<table data-testid=\\"costs-table\\"><thead><tr><th>mese</th><th>gosini</th><th>media</th><th>mediana</th>" +
      "<th>90°</th><th>massimo</th><th>totale</th><th>dove va</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      '<details class="table"><summary>Chi ha speso quanto, a ' + escape(latest.month) + "</summary><ul>" + who + "</ul></details>" +
      (quiet.length === 0 ? "" : '<p class="muted">' + quiet.join(" · ") + "</p>"),
    note,
  };
}

/** Riempie i controlli con quello che la casa ha ora: «salva» non deve partire da vuoto. */
function fillCostSettings(report) {
  if (!report.budget || !report.warning) return;
  $("costs-monthly").value = report.budget.monthlyBudgetUsd ?? "";
  $("costs-warn-enabled").value = report.warning.enabled ? "on" : "off";
  $("costs-warn-scope").value = report.warning.scope;
  $("costs-warn-days").value = report.warning.days;
  // lo stato dell'abbonamento lo cambia solo l'operatore: agli altri il blocco non compare nemmeno
  // (il server lo rifiuta comunque, con un 403)
  $("costs-sub-box").hidden = report.subscription.canEdit !== true;
  $("costs-sub-status").value = report.subscription.status;
  $("costs-sub-plan").value = report.subscription.plan ?? "";
}

/**
 * ADR-139: il ciclo dell'abbonamento in parole (prova, periodo pagato, rinnovo, recesso). Funzione pura.
 * Il rinnovo automatico si dice PRIMA che avvenga: giorno e disdetta, mai solo «attivo».
 */
function renderLifecycle(lc) {
  const day = (iso) => new Date(iso).toLocaleDateString("it-IT");
  const lines = [];
  if (lc.trialDaysLeft !== null && lc.trialEndsAt) {
    lines.push("Prova senza carta: restano " + escape(String(lc.trialDaysLeft)) + " giorni (fino al " + escape(day(lc.trialEndsAt)) + ").");
  }
  if (lc.renewsOn) {
    lines.push("Rinnovo automatico il " + escape(day(lc.renewsOn)) + (lc.renewalSoon ? " (tra poco)" : "") + ". Si può disdire prima.");
  }
  if (lc.endsOn) lines.push("Disdetta chiesta: finisce il " + escape(day(lc.endsOn)) + " e non si rinnova.");
  if (lc.withdrawalEndsAt) lines.push("Recesso possibile fino al " + escape(day(lc.withdrawalEndsAt)) + ".");
  if (lc.withdrawnAt) {
    lines.push("Recesso esercitato il " + escape(day(lc.withdrawnAt)) + ": il rimborso lo fa chi incassa.");
  }
  return lines.length === 0 ? "" : "<p>" + lines.join("</p><p>") + "</p>";
}

/** Le rotte del ciclo esistono solo con UGO_PAYMENTS=on: spento rispondono 404 e il riquadro non compare. */
async function loadLifecycle() {
  let lc = null;
  try { lc = await call(forWho("/v1/account/subscription"), {}); }
  catch (error) { if (error.status !== 404) throw error; }
  const html = lc === null ? "" : renderLifecycle(lc);
  $("costs-lifecycle").hidden = html === "";
  $("costs-lifecycle").innerHTML = html;
}

async function loadCosts() {
  // forWho porta ?account=: senza, un operatore con più case riceve 400 «Which house?»
  const report = await call(forWho("/v1/costs?months=" + encodeURIComponent($("costs-months").value)), {});
  const view = renderCosts(report);
  // ADR-135: il listino, il cambio e il margine, solo per l'operatore (il piano dell'abbonamento è una tendina
  // dei piani del listino: va riempita PRIMA di scegliere il valore)
  await loadCommercial(report);
  await loadLifecycle();
  fillCostSettings(report);
  $("costs-status").innerHTML = view.status;
  $("costs-alert").innerHTML = view.alert;
  $("costs-table").innerHTML = view.table;
  $("costs-note").textContent = view.note;
}

$("costs-months").addEventListener("change", () => section(loadCosts, "costs-msg"));

$("costs-settings-save").addEventListener("click", async () => {
  const monthly = $("costs-monthly").value.trim();
  const days = $("costs-warn-days").value.trim();
  const body = {
    monthlyBudgetUsd: monthly === "" ? null : Number(monthly),
    warningEnabled: $("costs-warn-enabled").value === "on",
    warningScope: $("costs-warn-scope").value,
    warningDays: days === "" ? null : Number(days),
  };
  try {
    await call(forWho("/v1/account"), { method: "PATCH", body: JSON.stringify(body) });
    say("costs-settings-msg", "Salvato.", "ok");
    await loadCosts();
  } catch (error) { say("costs-settings-msg", "Non salvato: " + error.message, "err"); }
});

$("costs-sub-save").addEventListener("click", async () => {
  const plan = $("costs-sub-plan").value.trim();
  const body = { status: $("costs-sub-status").value, plan: plan === "" ? null : plan };
  try {
    await call(forWho("/v1/account/subscription"), { method: "PUT", body: JSON.stringify(body) });
    say("costs-settings-msg", "Stato dell'abbonamento salvato (configurazione, non un pagamento).", "ok");
    await loadCosts();
  } catch (error) { say("costs-settings-msg", "Non salvato: " + error.message, "err"); }
});
`;
