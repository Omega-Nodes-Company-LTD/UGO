/**
 * Il giornale e la cronaca (ADR-102): tre viste che il pannello non aveva.
 *
 * Una pagina sola e non tre voci nel menu, perché sono la stessa domanda —
 * «cosa è successo qui?» — guardata da tre lati: chi ha fatto cosa (il
 * registro), cosa ci si è detti (le conversazioni), chi si è visto (gli
 * incontri). Tre blocchi, ognuno col suo «più indietro».
 */
/**
 * La riga di giornale: ora a sinistra, fatto a destra. Monospaziata sull'ora
 * perché una colonna di orari che balla è una colonna che non si scorre.
 */
export const JOURNAL_STYLES = `
  .line { display: flex; gap: .55rem; align-items: baseline; flex-wrap: wrap;
          padding: .35rem 0; border-bottom: 1px solid var(--line); font-size: .93rem; }
  .line:last-child { border-bottom: 0; }
  .line .when { font-variant-numeric: tabular-nums; color: var(--muted);
                font-size: .82rem; min-width: 8.5rem; }
  .line .tag { font-size: .76rem; padding: .06rem .4rem; border-radius: 999px;
               border: 1px solid var(--line); color: var(--muted); }
  .line .tag.ok { color: var(--good); }
  .line .tag.warn { color: var(--critical); }
  /* ADR-104: la trascrizione riusa la riga del giornale — stessa forma, stesso
     modo di scorrerla — dentro un riquadro che non fa crescere la pagina */
  .transcript:not(:empty) { margin-top: .8rem; max-height: 22rem; overflow-y: auto;
                            border: 1px solid var(--line); border-radius: var(--r);
                            padding: .4rem .7rem; }
  .transcript h4 { margin: .3rem 0 .5rem; font-size: .92rem; }
`;

export const JOURNAL_PAGES = `
<section class="page" data-page="giornale">
  <div class="page-head">
    <p class="eyebrow" data-account>—</p>
    <h1>Il giornale</h1>
    <p>Cosa è successo in questo account: chi ha fatto cosa, cosa ci si è detti,
       chi si è visto. Si legge e basta — il registro non si corregge (ADR-049).</p>
  </div>

  <div class="block">
    <h2>Chi ha fatto cosa</h2>
    <p class="lede">Solo id, verbi ed esiti: nessun nome e nessun contenuto, ed è
       il punto. Le righe scadono dopo dodici mesi.</p>
    <div id="audit-rows" data-testid="audit-rows"></div>
    <button id="audit-more" class="ghost" data-testid="audit-more" hidden>Più indietro</button>
    <p class="msg" id="audit-msg"></p>
  </div>

  <div class="block">
    <h2>Le conversazioni</h2>
    <p class="lede">Quello che vi siete detti, in chiaro: è tuo, ed è lo stesso
       testo che l'export ti darebbe.</p>
    <div class="row">
      <div><label for="msg-who">Di chi</label><select id="msg-who" data-testid="msg-who"></select></div>
    </div>
    <div id="msg-rows" data-testid="msg-rows"></div>
    <button id="msg-more" class="ghost" data-testid="msg-more" hidden>Più indietro</button>
    <p class="msg" id="msg-msg"></p>
  </div>

  <div class="block">
    <h2>Cosa gira di notte, e chi è collegato</h2>
    <p class="lede">L'ultima volta che ogni passo del sogno è andato a buon fine, e
       quali schermi sono vivi adesso. Prima si leggeva nei log del container,
       che è dove le domande vanno a morire.</p>
    <div id="jobs-rows" data-testid="jobs-rows"></div>
    <div id="kiosk-rows" data-testid="kiosk-rows"></div>
    <p class="msg" id="jobs-msg"></p>
  </div>

  <div class="block">
    <h2>Le chiavi di casa</h2>
    <p class="lede">Chi può entrare, e con che ruolo. Il valore in chiaro si vede
       <b>una volta sola</b>: in database c'è solo l'impronta, e se si perde si riemette.</p>
    <div class="row">
      <div><label for="key-label">A cosa serve</label>
        <input id="key-label" data-testid="key-label" placeholder="dock cucina" autocomplete="off"></div>
      <div><label for="key-role">Ruolo</label>
        <select id="key-role" data-testid="key-role">
          <option value="member">membro — legge e parla</option>
          <option value="owner">proprietario — amministra</option>
        </select></div>
      <button id="key-new" data-testid="key-new">Emetti</button>
    </div>
    <p class="msg" id="key-fresh" hidden></p>
    <div id="key-rows" data-testid="key-rows"></div>
    <p class="msg" id="key-msg"></p>
  </div>

  <div class="block">
    <h2>Abbina un dispositivo</h2>
    <p class="lede">Un telefono, un Mac o un altro browser entra in casa con un codice di
       otto caratteri, valido <b>dieci minuti</b> e una volta sola. Scrivilo sul dispositivo nuovo:
       comparirà fra le chiavi qui sopra come «dispositivo: …», e da lì si revoca.</p>
    <div class="row">
      <button id="pair-new" data-testid="pair-new">Genera un codice</button>
    </div>
    <p class="msg" id="pair-code" data-testid="pair-code" hidden></p>
    <p class="lede">Per chi <b>riceve</b> una creatura: un link da mandargli. Lo apre, tocca
       un pulsante ed entra, con la stessa chiave di un dispositivo abbinato (mai quella del
       titolare). Vale <b>24 ore</b> e una volta sola; aprirlo non lo brucia, lo brucia il tocco.</p>
    <div class="row">
      <button id="entry-new" data-testid="entry-new">Genera un link per chi riceve</button>
    </div>
    <input id="entry-url" data-testid="entry-url" readonly hidden aria-label="Il link d'ingresso">
    <p class="msg" id="entry-note" data-testid="entry-note" hidden></p>
    <p class="msg" id="pair-msg"></p>
  </div>

  <div class="block">
    <h2>Cosa gli è stato detto di correggere</h2>
    <p class="lede">Le correzioni restano nel suo prompt finché non le si ritira.
       Si scrivevano e non si vedevano: una cosa che cambia il carattere e non si
       può guardare è una manopola entrata dalla finestra.</p>
    <div id="corr-rows" data-testid="corr-rows"></div>
    <p class="msg" id="corr-msg"></p>
  </div>

  <div class="block">
    <h2>Chi ha visto, e cosa</h2>
    <p class="lede">Gli incontri del riconoscitore e le occhiate alla stanza.
       Mai l'impronta: quella resta cifrata dov'è.</p>
    <div id="perc-rows" data-testid="perc-rows"></div>
    <button id="perc-more" class="ghost" data-testid="perc-more" hidden>Più indietro</button>
    <p class="msg" id="perc-msg"></p>
  </div>
</section>
`;
