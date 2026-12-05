/**
 * «Modalità impresa» nel pannello (UGOMKT-23, ADR-143): approvare un documento, scegliere come risponde un cliente, e il
 * resoconto mensile. Ogni chiamata passa da `call()` (porta la casa), e l'azione sul documento dice QUALE documento: il
 * bottone porta l'id del suo, mai «il primo».
 */
export const ENTERPRISE_JS = `
const MODE_NOTE = { open: "come prima", approved_only: "solo da documenti approvati" };

async function loadEnterprise() {
  if (CUSTOMER === "") return;
  const base = "/v1/customers/" + encodeURIComponent(CUSTOMER);
  const detail = await call(base, {});
  $("cust-mode").value = detail.answerMode === "approved_only" ? "approved_only" : "open";
  const { reports } = await call(base + "/reports", {});
  $("cust-reports").innerHTML = reports.length === 0
    ? '<p class="empty">Nessun resoconto ancora: il primo esce a mese chiuso.</p>'
    : reports.map((r) =>
        '<div class="deed"><div class="act">' + escape(r.month) + " · " + r.received + " domande</div>" +
        '<div class="because">chiuse da sole ' + r.closedAlone + " · risposte e poi un ticket " + r.answeredThenTicket +
        " · passate a una persona " + r.handedToPerson + " · fermate (salute) " + r.blockedSensitive + "</div></div>").join("");
}

$("cust-mode-go").addEventListener("click", async () => {
  $("cust-mode-go").disabled = true;
  try {
    const mode = $("cust-mode").value;
    await call("/v1/customers/" + encodeURIComponent(CUSTOMER) + "/answer-mode", {
      method: "PUT",
      body: JSON.stringify({ mode }),
    });
    say("cust-mode-msg", "Fatto: ora risponde " + MODE_NOTE[mode] + ".", "ok");
  } catch (error) { say("cust-mode-msg", error.message, "err"); }
  finally { $("cust-mode-go").disabled = false; }
});

$("cust-sources").addEventListener("click", async (event) => {
  const button = event.target.closest(".cust-doc-approve");
  if (button === null) return;
  const approve = button.dataset.approved !== "1";
  try {
    await call("/v1/customers/" + encodeURIComponent(CUSTOMER) + "/documents/" + encodeURIComponent(button.dataset.src) + "/approval", {
      method: "PUT",
      body: JSON.stringify({ approved: approve }),
    });
    await loadCustomerSources();
  } catch (error) { say("cust-detail-msg", error.message, "err"); }
});
`;
