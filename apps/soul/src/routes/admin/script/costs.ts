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

function renderCosts(report) {
  if (report.months.length === 0) {
    return { alert: "", table: '<p class="lede">Nessuna spesa registrata in questa finestra.</p>', note: "" };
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
    table:
      "<table data-testid=\\"costs-table\\"><thead><tr><th>mese</th><th>gosini</th><th>media</th><th>mediana</th>" +
      "<th>90°</th><th>massimo</th><th>totale</th><th>dove va</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      '<details class="table"><summary>Chi ha speso quanto, a ' + escape(latest.month) + "</summary><ul>" + who + "</ul></details>" +
      (quiet.length === 0 ? "" : '<p class="muted">' + quiet.join(" · ") + "</p>"),
    note,
  };
}

async function loadCosts() {
  const report = await call("/v1/costs?months=" + encodeURIComponent($("costs-months").value), {});
  const view = renderCosts(report);
  $("costs-alert").innerHTML = view.alert;
  $("costs-table").innerHTML = view.table;
  $("costs-note").textContent = view.note;
}

$("costs-months").addEventListener("change", () => section(loadCosts, "costs-msg"));
`;
