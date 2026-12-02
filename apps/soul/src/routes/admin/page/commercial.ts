/**
 * Il listino, il cambio e il margine di una casa (UGOMKT-7, ADR-135): il blocco **dell'operatore**.
 *
 * Nasce nascosto e lo mostra lo script solo se `GET /v1/costs` dice `canEdit` (cioè il token è quello
 * dell'operatore dell'installazione). Nasconderlo non è la difesa: il server risponde 403 a chiunque altro, e
 * `commercial` non esiste nella risposta di un proprietario di casa. Qui si evita solo di offrire controlli che
 * rifiuterebbero sempre.
 *
 * Il prezzo è per CASA, IVA esclusa; il ricavo è ATTESO, non incassato.
 */
export const COMMERCIAL_BLOCK = `
    <div id="costs-commercial" data-testid="costs-commercial"></div>
    <div id="commercial-box" hidden data-testid="commercial-box">
      <h3>Listino e cambio <span class="muted">(solo operatore)</span></h3>
      <p class="lede">Il <b>prezzo</b> di un piano è <b>per casa, al mese, IVA esclusa</b>. Un piano non si
         cancella: si disattiva, perch&eacute; le case lo usano. Il <b>cambio</b> &egrave; quanti euro valgono 1
         dollaro: lo scrivi tu, o lo chiedi alla BCE (il tasso di riferimento, non un prezzo di mercato).</p>
      <div id="plans-list" data-testid="plans-list"></div>
      <div class="row">
        <div><label for="plan-code">Codice</label>
          <input id="plan-code" type="text" maxlength="40" placeholder="base" data-testid="plan-code" /></div>
        <div><label for="plan-label">Nome</label>
          <input id="plan-label" type="text" maxlength="80" data-testid="plan-label" /></div>
        <div><label for="plan-price">Prezzo mensile (&euro;, IVA esclusa)</label>
          <input id="plan-price" type="number" step="0.01" min="0.01" data-testid="plan-price" /></div>
        <div><label for="plan-active">Stato</label>
          <select id="plan-active" data-testid="plan-active">
            <option value="on">attivo</option><option value="off">disattivato</option></select></div>
        <button id="plan-save" class="ghost" data-testid="plan-save">Salva il piano</button>
      </div>
      <div id="rate-now" data-testid="rate-now"></div>
      <div class="row">
        <div><label for="rate-value">Cambio (&euro; per 1 $)</label>
          <input id="rate-value" type="number" step="0.000001" min="0.000001" data-testid="rate-value" /></div>
        <div><label for="rate-date">Riferito al giorno</label>
          <input id="rate-date" type="date" data-testid="rate-date" /></div>
        <button id="rate-save" class="ghost" data-testid="rate-save">Salva il cambio</button>
        <button id="rate-refresh" class="ghost" data-testid="rate-refresh">Aggiorna dalla BCE</button>
      </div>
      <div id="commercial-msg"></div>
    </div>`;
