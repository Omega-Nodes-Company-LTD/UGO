# ADR-140 — Il webhook di Stripe: la parte che si prova senza il fornitore

**Stato**: In lavoro (UGOMKT-8). Completa l'ADR-138 (l'incassatore) e l'ADR-139. **Spento di default**: senza `STRIPE_WEBHOOK_SECRET` la rotta non esiste.

## Contesto
L'ADR-139 ha confermato Stripe come fornitore raccomandato e lasciato fuori l'adattatore, perché le chiavi di prova non ci sono e la regola 1 («zero-mock») chiede di provare il fornitore sul suo sandbox. Il proprietario ha detto di usare i valori raccomandati per Stripe, cambiabili poi.
**Cosa si può provare senza il fornitore**: la firma (un algoritmo documentato, che i test calcolano davvero) e la logica di UGO. **Cosa no**: la forma esatta dei campi degli eventi di Stripe, e qualunque chiamata verso `api.stripe.com`.

## Decisione
1. **`POST /v1/webhooks/stripe`**, firmata (`Stripe-Signature: t=…,v1=…`, HMAC-SHA256 di `<t>.<corpo grezzo>`), confronto a tempo costante, tolleranza di 5 minuti (un replay è una firma vecchia). Si difende da sola: il muro del web (ADR-127) la lascia passare senza token, e **senza `STRIPE_WEBHOOK_SECRET` non esiste (404)**. Il corpo si legge grezzo, in un contesto suo.
2. **Gestisce una cosa sola**: il pagamento di un'**adozione** — `checkout.session.completed`, modo `payment`, pagato, con `client_reference_id = adoption:<uuid>` — e lo passa a **`AdoptionPaymentService.settle`**, cioè le stesse regole dell'ADR-138 (importo e valuta uguali al prezzo congelato, idempotente per `payment_intent`, mai la consegna). Il riferimento che UGO conserva è l'id opaco dell'incasso; mai un nome, mai una carta.
3. **Fallisce chiuso**: una sessione che dice di essere un'adozione ma ha una forma inattesa è un **400**, non un importo letto male. Ciò che non è un'adozione (un abbonamento, un altro tipo di evento) è **ignorato** con 200.
4. **Le risposte seguono i tentativi di Stripe** (che riprova finché non riceve un 2xx): firma o forma sbagliate → 400 (da vedere); non ci riguarda → 200; **rifiuto per ragioni di affari** (importo diverso, pratica annullata, senza prezzo, inesistente) → **200 con l'esito e una riga nel giornale** (`adoption_paid`, esito `denied`, l'id della pratica, mai importo né riferimento): riprovare non lo cambierebbe, e chi deve guardarlo è una persona. **Il rimborso non lo fa UGO.**
5. **Un limite sui tentativi sbagliati** (`FailureLimiter`, in memoria, per indirizzo): 20 firme sbagliate in un minuto, poi **429** con `retry-after` finché la finestra non scade, **senza** più scrivere nel giornale. Si contano solo i fallimenti: chi bussa giusto non consuma niente. È per processo (più copie di soul, più contatori): frena, non garantisce un tetto. Il limite sulla rotta dell'incassatore (ADR-138) resta fuori: il suo segreto è lungo e i rifiuti passano dal muro del web, non da una rotta sua.

## Cosa NON è fatto (e perché)
- **Gli abbonamenti** (`invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted`, i rimborsi): servono la forma esatta di quegli eventi e un legame fra l'abbonamento di Stripe e la casa (oggi non c'è una colonna per l'id dell'abbonamento). Scriverli senza poterli confrontare con il sandbox sarebbe indovinare, e sbagliare un importo o un periodo **tocca soldi**. Restano gli eventi neutri di ADR-139, che l'incassatore generico può già mandare.
- **Creare le sessioni di pagamento e fare i rimborsi** (chiamate verso `api.stripe.com`): vogliono le chiavi. Per ora una sessione si crea dal pannello di Stripe con `client_reference_id = adoption:<id della pratica>` (la pratica si legge in `/admin`, «Le adozioni»).
- **La prova sul sandbox**: **non è mai stata fatta.** Prima di accendere il webhook in produzione: creare una sessione di prova, pagarla con una carta di prova, vedere arrivare l'evento vero e la pratica passare a «pagata». Le fixture dei test sono scritte a mano dalla documentazione, e lo dicono.

## Alternative scartate
1. **Aspettare le chiavi prima di scrivere qualsiasi cosa.** Ferma anche ciò che è provabile (la firma, la logica) e lascia la scheda ferma.
2. **Scrivere tutto Stripe a memoria.** Per gli abbonamenti vorrebbe dire indovinare campi che muovono denaro.
3. **Un server finto di Stripe nei test.** Proverebbe la nostra idea di Stripe, non Stripe (stessa ragione dell'ADR-084, alternativa 6).
4. **Rifiutare con 4xx gli esiti di affari.** Stripe riproverebbe per giorni un evento che non cambia.

## Conseguenze
- Nuova variabile `STRIPE_WEBHOOK_SECRET` (opzionale); `.env.example` aggiornato. Nessuna migrazione.
- `services/stripeWebhook.ts` (funzioni pure: firma e mappa degli eventi), `routes/stripeWebhook.ts`.
- **Il criterio della scheda UGOMKT-8 resta aperto**: la rotta di pagamento delle adozioni ora ha un chiamante vero, ma il rinnovo degli abbonamenti non è ancora un addebito vero.
