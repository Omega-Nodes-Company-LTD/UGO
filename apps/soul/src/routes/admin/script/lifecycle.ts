/**
 * Il ciclo dell'abbonamento nel pannello (ADR-139): in parole, e con il gesto per aprire la prova.
 *
 * Il rinnovo automatico si dice PRIMA che avvenga (il giorno, e che si può disdire). La prova si apre da qui
 * **una volta sola e senza carta**: si sceglie un piano (solo codice e nome, mai il prezzo: è dell'operatore, ADR-135)
 * e si conferma. Come sul muso, nessun gesto compare se risponderebbe sempre 409.
 *
 * Le rotte esistono solo con `UGO_PAYMENTS=on`: spente rispondono 404 e tutto questo sparisce.
 */
export const LIFECYCLE_JS = `
/** ADR-139: il ciclo dell'abbonamento in parole. Funzione pura. */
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

/** La prova si apre una volta, e solo da «nessuno»: dopo, il gesto risponderebbe sempre 409. Funzione pura. */
function canOpenTrial(lc) {
  return lc.status === "none" && lc.trialStartedAt === null;
}

/** Le rotte del ciclo esistono solo con UGO_PAYMENTS=on: spente rispondono 404 e i riquadri non compaiono. */
async function loadLifecycle() {
  let lc = null;
  try { lc = await call(forWho("/v1/account/subscription"), {}); }
  catch (error) { if (error.status !== 404) throw error; }
  const html = lc === null ? "" : renderLifecycle(lc);
  $("costs-lifecycle").hidden = html === "";
  $("costs-lifecycle").innerHTML = html;
  await loadTrialOffer(lc);
}

/** Il riquadro della prova: solo se si può aprire e c'è almeno un piano da scegliere. */
async function loadTrialOffer(lc) {
  $("costs-trial").hidden = true;
  if (lc === null || !canOpenTrial(lc)) return;
  const data = await call(forWho("/v1/account/subscription/plans"), {});
  const plans = data.plans ?? [];
  if (plans.length === 0) return;
  const select = $("costs-trial-plan");
  select.replaceChildren(new Option("\\u2014 quale piano? \\u2014", ""));
  for (const plan of plans) select.append(new Option(plan.label, plan.code));
  $("costs-trial-days").textContent = String(lc.trialDays);
  $("costs-trial").hidden = false;
}

$("costs-trial-open").addEventListener("click", () => {
  void section(async () => {
    const plan = $("costs-trial-plan").value;
    if (plan === "") { say("costs-settings-msg", "Prima scegli il piano.", "err"); return; }
    if (!confirm("Aprire la prova di " + $("costs-trial-days").textContent +
      " giorni, senza carta, per questa casa? Si apre una volta sola e non si rinnova da sola.")) return;
    await call(forWho("/v1/account/subscription/trial"), { method: "POST", body: JSON.stringify({ plan }) });
    say("costs-settings-msg", "Prova aperta, senza carta. Se non fai niente non si rinnova e non addebita.", "ok");
    await loadCosts();
  }, "costs-settings-msg");
});
`;
