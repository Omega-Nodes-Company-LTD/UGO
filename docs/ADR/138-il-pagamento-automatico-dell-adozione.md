# ADR-138 — Il pagamento automatico: una porta sola, due modi di bussare

**Stato**: In lavoro (UGOMKT-8, **fase 1 di 2**). La fase 1 è questa; la fase 2 (prova di 30 giorni → abbonamento, rinnovo, recesso) ha il suo ADR quando si costruisce.
Completa l'ADR-084 §3, che resta valido: la rotta del pagamento è **la stessa**.

## Contesto

L'ADR-084 ha fatto del pagamento un punto, non un gateway: `POST /v1/adozioni/:id/pagamento` prende un riferimento («un bonifico, una ricevuta, l'id di
un incasso») e l'allevamento dice di aver visto i soldi. E ha lasciato scritto: *«il giorno che ci sarà un incassatore automatico chiamerà questa stessa
rotta, ed è precisamente perché esiste adesso che quel giorno non serviranno altre porte»*.

Oggi quel giorno non può arrivare: la rotta vuole un token di casa con ruolo di amministratore e il permesso `alleva`. Un incassatore non è una casa. E
la rotta non controlla né l'importo né la valuta, perché a mano non c'è nulla da confrontare.

La scheda UGOMKT-8 mescola due flussi: l'**acquisto di un cucciolo** (ADR-084, un prezzo, una prenotazione di 7 giorni) e l'**abbonamento** di una casa
(ADR-133/135/136, una configurazione amministrativa). Qui si tratta il primo. Il secondo è la fase 2.

## Decisione

### 1. Una porta, due corpi

`POST /v1/adozioni/:id/pagamento` accetta due modi di bussare, riconosciuti dal credenziale e non da un campo del corpo:

- **l'allevamento**, col suo token: `{riferimento}`, come prima, senza nessun controllo nuovo (si può segnare a mano anche una pratica «da concordare»);
- **l'incassatore**, col segreto di macchina `UGO_COLLECTOR_TOKEN`: `{providerRef, amountCents, currency}`, `.strict()`.

Il secondo non ha una casa e non diventa mai un `TenantContext`: non dice *quale* casa parla, dice «sono l'incasso». Il muro del web (ADR-127) lo lascia
passare **solo** su `POST /v1/adozioni/<uuid>/pagamento` e solo col segreto esatto (confronto a tempo costante). Su ogni altra rotta, e con ogni altro
verbo, quel segreto è un token che non vale: 401.

Senza `UGO_COLLECTOR_TOKEN` in configurazione l'incassatore **non esiste**: lo stesso segreto dà 401 e il pagamento resta a mano.

### 2. Cosa controlla l'incassatore (e a mano no)

1. **L'importo e la valuta sono quelli congelati alla prenotazione** (`price_cents`, ADR-084 §4). Un'altra cifra non è il pagamento di questa pratica: 409, e
   la pratica resta `prenotata`.
2. **Senza prezzo** («da concordare», `null`) non c'è una cifra da confrontare: 422, si segna a mano. Lo zero non esiste, e `null` non è «gratis».
3. **Lo stesso incasso non paga due volte.** Ripresentarlo sulla stessa pratica con la stessa cifra è la **stessa risposta** (200, `replayed: true`, la riga non
   cambia); con un'altra cifra è un rifiuto. Usarlo su un'altra pratica è 409 (indice unico parziale su `payment_provider_ref`).
4. **Una pratica chiusa non si riapre.** Se il denaro arriva su una pratica `annullata`, la risposta è 409 con `daRimborsare: true`: il rimborso è di chi
   incassa e di chi vende, e il sistema lo dice invece di tacerlo. Una prenotazione oltre i 7 giorni ma **non ancora rilasciata** (il rilascio è pigro,
   ADR-084 §2) si accetta: il cucciolo non è tornato di nessuno, e rifiutare un incasso già avvenuto non lo restituisce.

### 3. L'incassatore non consegna

Il pagamento porta la pratica a `pagata` e basta. La consegna è irreversibile e resta dell'allevamento (ADR-084, alternativa 3: «toglie all'allevatore
l'ultimo momento in cui può guardare cosa sta consegnando»).

### 4. Giornale e dati

- Verbo `adoption_paid` (a mano e dall'incassatore): nel giornale l'**id della pratica** e l'esito, **mai l'importo né il riferimento**. Scritto senza `accountId`
  (il giornale, sotto `ugo_app`, scarta in silenzio una riga attribuita a una casa fuori dalla transazione di quella casa).
- `adoptions` guadagna `payment_provider_ref` (opaco: mai un nome né un IBAN; unico dove c'è), `amount_cents`, `paid_via` (`manual` | `collector`; `null` per i
  pagamenti di prima di questo ADR). Migrazione `0067`. La tabella è già omessa dall'export dell'anima (`hosted-economics`): le colonne nuove la seguono.
- Il pannello (`/admin`, «Le adozioni») mostra se la pratica è stata pagata «a mano» o dall'«incassatore».

## Alternative scartate

1. **Una rotta nuova per l'incassatore.** ADR-084 aveva già detto di no, e due porte per lo stesso fatto divergono.
2. **Far passare l'incassatore come un token di casa** (un `operator`). Gli darebbe ogni rotta di operatore: un segreto che paga adozioni non deve poter
   cambiare abbonamenti, ricevute o listino.
3. **Consegna automatica al pagamento.** Già scartata da ADR-084.
4. **Accettare un incasso di un'altra cifra e segnare la differenza.** Lascerebbe una pratica «pagata» e non pagata. Meglio un rifiuto che si vede.
5. **Rifiutare l'incasso sulla pratica scaduta ma non rilasciata.** Il denaro è già arrivato; il rifiuto non lo restituisce e non libera niente.

## Conseguenze

- Nuova variabile `UGO_COLLECTOR_TOKEN` (≥ 32 caratteri, opzionale, dedicata); `.env.example` aggiornato.
- `routes/adoptionPayment.ts` (il pagamento esce da `adoptions.ts`), `services/adoptionPayment.ts`, `services/collectorAuth.ts`, `registerTokenWall` accetta una
  «credenziale di macchina» valida per una rotta.
- **Resta fuori, di proposito**: l'adattatore verso un fornitore (Stripe) e il webhook con firma, che richiedono chiavi di prova del fornitore (non ci sono) e
  una DPIA; il limite di richieste sulla rotta (il segreto è lungo e i rifiuti finiscono nel giornale come `denied`; si rivede col webhook, che è una superficie
  pubblica); la fase 2 (prova senza carta, rinnovo, recesso di 14 giorni), che cambia anche la regola di ADR-133 «solo l'operatore cambia lo stato».
- **Numerazione**: la PR #125 (UGOMKT-11) è unita (2026-12-03): `main` ha l'ADR-137 e la migrazione `0066`. Questo lavoro usa 138 e `0067`/`0068`, e la catena di istantanee di drizzle è stata **rigenerata** sopra la `0066` (il SQL delle due migrazioni non è cambiato).

## Decisione del proprietario (2026-12-03): il valore raccomandato, modificabile in seguito
Una prenotazione oltre i 7 giorni ma **non ancora rilasciata** si **accetta** (§2.4, già implementato): l'incasso è già avvenuto e il cucciolo non è tornato di nessuno. Una pratica già `annullata` si rifiuta e si segnala come da rimborsare. Se si vorrà il contrario, è una riga in `AdoptionPaymentService.settle`.
