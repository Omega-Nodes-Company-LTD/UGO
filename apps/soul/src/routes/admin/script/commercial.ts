/**
 * Il listino, il cambio e il margine di una casa, nel pannello (UGOMKT-7, ADR-135): solo per l'operatore.
 *
 * `renderMargin` e `renderPlans` sono funzioni PURE sui dati delle rotte, così si provano senza un browser, con
 * la vera `escape` del pannello: i codici e i nomi dei piani li ha scritti una persona.
 *
 * Le cifre dicono sempre cosa sono: ricavo **atteso, non incassato**, costo **solo variabile dei modelli**, prezzo
 * **IVA esclusa**. Senza piano o senza cambio non si scrive nessun margine: si scrive cosa manca.
 */
export const COMMERCIAL_JS = `
const eur = (n) => "€ " + Number(n).toFixed(2);
const MARGIN_WHY = {
  no_plan: "questa casa non ha un piano: nessun margine da calcolare",
  no_rate: "manca il cambio: senza, il costo in dollari non diventa euro",
  not_active: "l'abbonamento non è attivo: il ricavo atteso è 0",
};

function renderMonth(entry, label) {
  const head = "<b>" + escape(label) + " " + escape(entry.month) + "</b>" +
    (entry.provisional ? " (in corso: il prezzo è proporzionato ai giorni trascorsi, nessuna estrapolazione)" : "");
  const conv = entry.costEur !== null && entry.conversion
    ? " <span class=\\"muted\\">(convertito giorno per giorno; il tasso più vecchio usato aveva " + entry.conversion.maxStaleDays + " giorni" +
      (entry.conversion.daysBeforeFirstRate > 0 ? "; " + entry.conversion.daysBeforeFirstRate + " giorni di spesa precedono il primo tasso salvato" : "") + ")</span>"
    : "";
  const cost = "costo " + usdFine(entry.costUsd) + (entry.costEur === null ? "" : " = " + eur(entry.costEur)) + conv;
  const paid = "<br><span class=\\"muted\\">Incassato, registrato dall'operatore (non verificato): " + eur(entry.collectedEur) +
    (entry.gapEur === null ? "" : entry.gapEur > 0 ? " · manca " + eur(entry.gapEur) : entry.gapEur < 0 ? " · " + eur(-entry.gapEur) + " più dell'atteso" : "") + "</span>" +
    (entry.activeUnpaid ? "<br><b class=\\"err\\">Abbonamento attivo e nessun incasso registrato per questo mese.</b>" : "");
  if (entry.marginEur === null) {
    return "<p>" + head + ": " + cost + ". <span class=\\"muted\\">" + escape(MARGIN_WHY[entry.state] ?? "margine non calcolato") + ".</span>" + paid + "</p>";
  }
  const pct = entry.marginPct === null ? "" : " (" + entry.marginPct + "%)";
  const cls = entry.marginEur < 0 ? "err" : "";
  return "<p class=\\"" + cls + "\\">" + head + ": ricavo atteso " + eur(entry.expectedRevenueEur) + " − " + cost + " = <b>margine " +
    eur(entry.marginEur) + "</b>" + pct + (entry.state === "not_active" ? " <span class=\\"muted\\">(" + escape(MARGIN_WHY.not_active) + ")</span>" : "") + paid + "</p>";
}

/** Il margine di questa casa: un blocco di testo, mai una cifra senza il suo piano e il suo cambio. */
function renderMargin(report) {
  const c = report.commercial;
  if (!c) return "";
  const plan = c.plan === null
    ? "nessun piano assegnato"
    : escape(c.plan.label) + " (" + escape(c.plan.code) + "): " + eur(c.plan.monthlyPriceEur) + " al mese, IVA esclusa" + (c.plan.active ? "" : " — piano disattivato");
  const rate = c.rate === null
    ? "nessun cambio impostato"
    : "1 $ = " + c.rate.eurPerUsd + " €, riferito al " + escape(c.rate.rateDate) + " (" + c.rate.ageDays + " giorni fa, " +
      (c.rate.source === "ecb" ? "BCE" : "inserito a mano") + ")";
  return "<h3>Margine di questa casa <span class=\\"muted\\">(solo operatore)</span></h3>" +
    "<p><b>Piano:</b> " + plan + "<br><b>Cambio:</b> " + rate + "</p>" +
    renderMonth(c.lastCompleteMonth, "Ultimo mese completo") +
    renderMonth(c.currentMonth, "Mese in corso") +
    "<p class=\\"muted\\" data-testid=\\"costs-commercial-basis\\">" + escape(c.basis) + ".</p>";
}

function renderPlans(plans) {
  if (plans.length === 0) return "<p class=\\"empty\\">Nessun piano: il listino parte vuoto, i prezzi li decidi tu.</p>";
  return "<table data-testid=\\"plans-table\\"><thead><tr><th>codice</th><th>nome</th><th>prezzo (IVA esclusa)</th><th>stato</th><th></th></tr></thead><tbody>" +
    plans.map((p) => "<tr><td>" + escape(p.code) + "</td><td>" + escape(p.label) + "</td><td>" + eur(p.monthlyPriceEur) + "</td><td>" +
      (p.active ? "attivo" : "disattivato") + "</td><td><button class=\\"ghost plan-edit\\" data-code=\\"" + escape(p.code) + "\\">modifica</button></td></tr>").join("") +
    "</tbody></table>";
}

function renderRate(latest) {
  if (!latest) return "<p class=\\"muted\\">Nessun cambio impostato: senza, il margine non si calcola.</p>";
  return "<p><b>Cambio:</b> 1 $ = " + latest.eurPerUsd + " €, riferito al " + escape(latest.rateDate) + " (" + latest.ageDays +
    " giorni fa, " + (latest.source === "ecb" ? "BCE, tasso di riferimento" : "inserito a mano") + ")</p>";
}

/** Le opzioni della tendina dei piani dell'abbonamento: solo i piani attivi, e «nessuno». */
function planOptions(plans, current) {
  const usable = plans.filter((p) => p.active || p.code === current);
  return '<option value="">nessuno</option>' + usable.map((p) =>
    '<option value="' + escape(p.code) + '">' + escape(p.label) + " (" + escape(p.code) + ") — " + eur(p.monthlyPriceEur) + (p.active ? "" : ", disattivato") + "</option>").join("");
}

/** Le ultime ricevute della casa: registrate dall'operatore, IVA esclusa, mai verificate da una banca. */
function renderReceipts(receipts) {
  if (receipts.length === 0) return "<p class=\\"muted\\">Nessuna ricevuta registrata per questa casa.</p>";
  return "<table data-testid=\\"receipts-table\\"><thead><tr><th>mese coperto</th><th>tipo</th><th>importo (IVA esclusa)</th><th>ricevuta il</th><th>documento</th></tr></thead><tbody>" +
    receipts.map((r) => "<tr><td>" + escape(r.periodMonth) + "</td><td>" + (r.kind === "reversal" ? "storno" : "ricevuta") + "</td><td>" +
      (r.kind === "reversal" ? "− " : "") + eur(r.amountEur) + "</td><td>" + escape(r.receivedOn) + "</td><td>" + escape(r.documentRef ?? "—") + "</td></tr>").join("") +
    "</tbody></table>";
}

let PLANS = [];

/** Solo per l'operatore: il listino e il cambio. Per gli altri il blocco resta nascosto e non si chiama niente. */
async function loadCommercial(report) {
  const operator = report.subscription && report.subscription.canEdit === true;
  $("commercial-box").hidden = !operator;
  $("costs-commercial").innerHTML = operator ? renderMargin(report) : "";
  if (!operator) return;
  PLANS = (await call("/v1/plans", {})).plans;
  $("plans-list").innerHTML = renderPlans(PLANS);
  $("costs-sub-plan").innerHTML = planOptions(PLANS, report.subscription.plan);
  $("rate-now").innerHTML = renderRate((await call("/v1/exchange-rate", {})).latest);
  $("receipts-list").innerHTML = renderReceipts((await call(forWho("/v1/receipts"), {})).receipts);
}

$("plan-save").addEventListener("click", async () => {
  const body = { label: $("plan-label").value.trim(), monthlyPriceEur: Number($("plan-price").value), active: $("plan-active").value === "on" };
  const code = $("plan-code").value.trim();
  try {
    await call("/v1/plans/" + encodeURIComponent(code), { method: "PUT", body: JSON.stringify(body) });
    say("commercial-msg", "Piano salvato.", "ok");
    await loadCosts();
  } catch (error) { say("commercial-msg", "Non salvato: " + error.message, "err"); }
});

$("plans-list").addEventListener("click", (event) => {
  const code = event.target.getAttribute && event.target.getAttribute("data-code");
  const plan = PLANS.find((p) => p.code === code);
  if (!plan) return;
  $("plan-code").value = plan.code;
  $("plan-label").value = plan.label;
  $("plan-price").value = plan.monthlyPriceEur;
  $("plan-active").value = plan.active ? "on" : "off";
});

$("rate-save").addEventListener("click", async () => {
  const body = { eurPerUsd: Number($("rate-value").value), date: $("rate-date").value };
  try {
    await call("/v1/exchange-rate", { method: "PUT", body: JSON.stringify(body) });
    say("commercial-msg", "Cambio salvato.", "ok");
    await loadCosts();
  } catch (error) { say("commercial-msg", "Non salvato: " + error.message, "err"); }
});

$("rate-refresh").addEventListener("click", async () => {
  try {
    await call("/v1/exchange-rate/refresh", { method: "POST" });
    say("commercial-msg", "Cambio aggiornato dalla BCE.", "ok");
    await loadCosts();
  } catch (error) { say("commercial-msg", "La BCE non ha risposto: nessun cambio è stato scritto (" + error.message + ").", "err"); }
});

$("receipt-save").addEventListener("click", async () => {
  const ref = $("receipt-ref").value.trim();
  const body = {
    periodMonth: $("receipt-month").value,
    kind: $("receipt-kind").value,
    amountEur: Number($("receipt-amount").value),
    receivedOn: $("receipt-date").value,
    documentRef: ref === "" ? null : ref,
  };
  try {
    await call(forWho("/v1/receipts"), { method: "POST", body: JSON.stringify(body) });
    say("commercial-msg", "Registrata. Ricorda: l'incassato è ciò che registri tu, nessuna banca lo verifica.", "ok");
    await loadCosts();
  } catch (error) { say("commercial-msg", "Non registrata: " + error.message, "err"); }
});
`;

