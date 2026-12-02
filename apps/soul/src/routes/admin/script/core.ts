/** Helpers and the way in: token handling, HTTP, and messages. */
export const CORE_JS = `
const $ = (id) => document.getElementById(id);

/**
 * Where the token lives (ADR-035).
 *
 * It used to be sessionStorage only — typed again on every new tab, which for
 * a panel you glance at from the sofa is a wall, not a protection. The owner
 * chooses at the door now: ticked, it survives on this device until "Esci";
 * unticked, it dies with the tab, which is what you want on a machine that is
 * not yours. localStorage is a real widening of the window — anything that can
 * run script on this origin can read it — and the honest mitigation is the
 * explicit way out, said in those words on the door.
 */
const KEY = "ugo_token";
const store = () => (localStorage.getItem(KEY) === null ? sessionStorage : localStorage);
const token = () => localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY) ?? "";
const keepToken = (value, persist) => {
  localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
  (persist ? localStorage : sessionStorage).setItem(KEY, value);
};
const dropToken = () => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); };

// content-type only when there IS a body: Fastify rejects an empty body sent
// as application/json, which silently broke every DELETE from this panel
const headers = (hasBody, contentType) => ({
  ...(hasBody ? { "content-type": contentType ?? "application/json" } : {}),
  authorization: "Bearer " + token(),
});
const say = (where, text, kind) => { $(where).innerHTML = ""; const d = document.createElement("div");
  d.className = "msg " + (kind ?? "info"); d.textContent = text; d.dataset.testid = where + "-text";
  $(where).appendChild(d); };

const SPECIES_LABEL = { human: "persona", dog: "cane", parrot: "pappagallo", reptile: "rettile" };

/**
 * ADR-019 fase 3: la casa viaggia con OGNI chiamata — qui, nel telaio, non
 * nella disciplina di ogni loader. La promessa era scritta sopra 'forWho' e
 * mantenuta da sette chiamate su cinquanta: con due case, mezzo pannello
 * rispondeva 400 e l'altro mezzo mostrava la casa sbagliata sotto il titolo
 * di quella giusta. Con una casa sola ACCOUNT resta vuota e non cambia nulla.
 * Le rotte di vicinato ('/v1/accounts') il parametro lo ignorano per
 * contratto, quindi portarlo sempre non costa niente a nessuno.
 *
 * Il parametro si chiama 'account', come lo legge il server ('resolveAccount'
 * in routes/scope.ts). Si chiamava 'casa' finché ADR-092 non ha rinominato la
 * parola lato server: il pannello è rimasto indietro, e con due case e il
 * token da operatore OGNI chiamata rispondeva 400 «Which house?» mentre i
 * test restavano verdi, perché provavano la forma dell'indirizzo e il server
 * la sua, mai insieme. Ora un test d'integrazione le fa parlare davvero.
 */
const scoped = (path) => {
  if (ACCOUNT === "" || !path.startsWith("/v1/")) return path;
  if (/[?&]account=/.test(path)) return path;
  return path + (path.includes("?") ? "&" : "?") + "account=" + encodeURIComponent(ACCOUNT);
};

async function call(path, options) {
  // { raw: true } is for a file: the body comes back as a Blob, with the
  // headers (the recovery code of an archive travels in one). Errors still
  // come back as JSON problems, so they are read the usual way below.
  const raw = options?.raw === true;
  const res = await fetch(scoped(path), {
    ...options,
    headers: headers(options?.body !== undefined, options?.contentType),
  });
  if (raw && res.ok) return { blob: await res.blob(), headers: res.headers };
  let body = null;
  try { body = await res.json(); } catch { /* empty body is fine */ }
  if (!res.ok) {
    const detail = body?.detail ?? body?.title ?? ("HTTP " + res.status);
    const error = new Error(detail); error.status = res.status; throw error;
  }
  return body;
}

/**
 * Runs a section loader without letting it take the panel down with it.
 *
 * The panel is what the owner uses when something is already wrong, so one
 * broken section must cost exactly that section. Before this, every loader sat
 * on the critical path of logging in: a section that threw left a blank page
 * and a token prompt, which reads as "UGO is gone".
 */
async function section(load, where) {
  try { await load(); }
  catch (error) { if (where && $(where)) say(where, "Questa parte non si è caricata: " + error.message, "err"); }
}

// --- accesso ---------------------------------------------------------------
/** Everything the panel needs whoever you are and wherever you land. */
async function boot() {
  $("app").hidden = false;
  $("gate").hidden = true;
  // la casa per PRIMA, davvero: ogni loader qui sotto passa da scoped(), e
  // farli partire prima di sapere quale casa si guarda caricherebbe il branco
  // di una casa e le stanze di un'altra
  const entry = route();
  if (entry.house !== undefined) ACCOUNT = entry.house;
  await section(loadAccounts, "stats-msg");
  ACCOUNT = accountIdOf(ACCOUNT);
  if (ACCOUNT === "" && ACCOUNTS.length >= 2) {
    // con due case «nessuna casa» non è uno stato: le chiamate senza ?account=
    // risponderebbero 400 su tutto. Si entra nella prima, e l'indirizzo lo
    // dice — replaceState, non location.hash: niente doppio giro di go()
    ACCOUNT = ACCOUNTS[0].id;
    const rest = entry.who === undefined ? "#/" + entry.page : "#/g/" + entry.who + "/" + entry.page;
    history.replaceState(null, "", at(rest));
  }
  await section(refresh, "pack-msg");
  await section(loadGosini, "stats-msg");
  await go();
}

$("save-token").addEventListener("click", async () => {
  keepToken($("token").value.trim(), $("stay").checked);
  try {
    // la sonda del token è una rotta che non chiede una casa: '/v1/stats'
    // con due case risponde 400 «Which house?», che qui si leggeva come
    // «token non valido» — e con due case non si entrava più nel pannello
    await call("/v1/accounts", {});
    await boot();
  } catch (error) {
    dropToken();
    say("auth-msg", error.status === 401 ? "Token non valido." : "Non riesco a parlare con UGO: " + error.message, "err");
  }
});

$("logout").addEventListener("click", () => {
  dropToken();
  location.hash = "";
  location.reload();
});

// a token kept from last time gets you straight in — and if it has been
// revoked meanwhile, you land on the door instead of on a broken panel
window.addEventListener("DOMContentLoaded", async () => {
  if (token() === "") return;
  try { await call("/v1/accounts", {}); await boot(); }
  catch { dropToken(); }
});
`;
