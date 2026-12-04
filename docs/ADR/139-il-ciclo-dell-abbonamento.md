# ADR-139 — Il ciclo dell'abbonamento: prova senza carta, disdetta, recesso, e chi dice «pagato»

**Stato**: In lavoro (UGOMKT-8, **fase 2 di 2**), **spenta di default** (`UGO_PAYMENTS=off`). Emenda l'ADR-133 su un punto solo (§2) e completa l'ADR-138.

## Contesto

L'ADR-133 ha fatto dello stato di abbonamento una **configurazione amministrativa** e ha scritto: *«lo cambia solo l'operatore, perché altrimenti un cliente potrebbe
mettersi `active` da solo»*. Era vero finché nessun pagamento esisteva. Con un incassatore (ADR-138) la regola «solo l'operatore» non regge più il lavoro:
ogni rinnovo passerebbe da una persona, che è esattamente ciò che la scheda UGOMKT-8 vuole togliere. Non regge nemmeno il suo contrario: se bastasse un
gesto della casa, `active` tornerebbe a essere una parola.

La scheda chiede: prova senza carta, rinnovo automatico chiaro, recesso di 14 giorni. Il testo legale di rinnovo e recesso **dipende dal revisore**, non ancora incaricato
(V4/E1 in `PACCHETTO_REVISORE.md`): per questo tutto è dietro un interruttore, spento.

## Decisione

### 1. Il ciclo, dentro `accounts`
Colonne nuove (nessuna tabella per casa): `trial_started_at`, `trial_ends_at`, `first_paid_at`, `paid_through`, `cancel_at_period_end`, `withdrawn_at`. Sono fatti
che arrivano dal titolare o dall'incassatore, mai dedotti da uso o costo. Lo stato resta `none|trial|active|suspended|cancelled` (ADR-133).

### 2. Chi dice che cosa (l'emendamento ad ADR-133)
| Gesto | Chi |
|---|---|
| aprire la propria **prova** (una volta, solo da `none`, con un piano del listino) | il titolare della casa (`POST /v1/account/subscription/trial`) |
| **disdetta** (resta attivo fino a `paid_through`) e **recesso** | il titolare |
| `active`, `suspended` per pagamento fallito, `cancelled` per disdetta di chi incassa | **solo l'incassatore**, con un evento (`POST /v1/subscription-events`) |
| qualunque stato, a mano | l'operatore, come oggi (`PUT /v1/account/subscription`, ADR-133) |

Il titolare non può dirsi pagato: la prova non dà ricavo atteso (solo `active` lo dà, ADR-135) e non c'è nessuna rotta della casa che renda un abbonamento `active`.
L'operatore conserva il suo gesto amministrativo (correzioni, accordi fuori sistema): **l'unica regola nuova è che l'incasso lo dice chi ha visto i soldi.**

### 3. La prova non vuole una carta e non ha un orologio
`trial_ends_at = apertura + UGO_TRIAL_DAYS` (30). Scaduta, `trial` diventa `suspended` **la prima volta che qualcuno guarda** (lettura o gesto sul ciclo), come le prenotazioni
(ADR-084 §2): nessun battito. La prova è una volta per casa (`trial_started_at` non si riscrive). **Sospesa non vuol dire che la creatura smetta di vivere**: lo stato è
amministrativo; cosa ne consegua per il servizio ospitato è una decisione del proprietario, non di questo codice.

### 4. Gli eventi dell'incassatore, idempotenti
`paid` (importo in euro IVA esclusa, mese coperto, riferimento di documento, fine del periodo pagato), `payment_failed`, `canceled`, `refunded`. Stesso segreto
dell'ADR-138, **solo** su quella rotta e quella dell'adozione; nemmeno un token di operatore la apre. L'`eventId` entra in `payment_events` (insert-only, solo operatore, niente
corpo né importo) **prima** di ogni effetto: un evento ripetuto non scrive due ricevute. Una casa inesistente è 404 e non consuma l'id.
`paid` scrive una riga di `subscription_receipts` (ADR-136): l'incassato del margine (UGOMKT-7) si riempie da solo, e resta «registrato», non verificato da una banca.

### 5. Il recesso, e il rimborso che il sistema non fa
Dentro `UGO_WITHDRAWAL_DAYS` (14) dal **primo pagamento** (estremo incluso), il titolare recede: `cancelled`, `withdrawn_at`, risposta `refundDue: true`. **Il rimborso lo esegue
chi incassa**; lo storno in `subscription_receipts` nasce quando arriva l'evento `refunded`, non prima: l'incassato non scende per un rimborso che non è avvenuto.
Riabbonarsi dopo un recesso apre una finestra nuova (è un contratto nuovo). **Se il recesso valga per questo prodotto, per chi e con quale testo non lo stabilisce questo codice**: è la
domanda E1/V4 del revisore. Il meccanismo c'è, con valori di configurazione; la pubblicazione aspetta la risposta.

### 6. Interruttore e fail-fast
`UGO_PAYMENTS=on|off` (default `off`). Spento, le rotte del ciclo e quella degli eventi **non esistono** (404) e lo stato resta quello di ADR-133. Acceso richiede `UGO_COLLECTOR_TOKEN`
(il boot si ferma altrimenti): una prova che non può convertirsi è un difetto, non una configurazione.

## Alternative scartate
1. **Solo l'operatore cambia lo stato, anche con l'incassatore.** Ogni rinnovo resterebbe manuale: è il problema della scheda.
2. **Il titolare imposta `active` dopo aver pagato.** `active` tornerebbe una dichiarazione del cliente.
3. **Un orologio che scade le prove di notte.** Un battito in più da spegnere; la lettura pigra basta (ADR-084 §2).
4. **Il recesso che rimborsa da solo.** Richiede un fornitore e le sue chiavi, e il rimborso non è reversibile: lo decide chi ha il denaro.
5. **Scrivere lo storno al momento del recesso.** Falserebbe l'incassato finché il rimborso non avviene.

## Conseguenze
- Migrazione `0068` (colonne su `accounts`, tabella `payment_events`); nuovo ADR-139, quindi `docs/STATE.md` e l'indice.
- Esportazione dell'anima: le colonne nuove e `payment_events` **non viaggiano** (`installation-commercial`), come le altre colonne commerciali.
- Verbi di giornale: `subscription_trial_started`, `subscription_cancel_requested`, `subscription_withdrawn`, `subscription_event` (la casa e l'esito, mai importo, riferimento o id dell'evento).
- **Resta fuori**: l'adattatore verso un fornitore (Stripe) e il webhook con firma (chiavi di prova assenti), **aprire la prova dal muso** (il listino dei piani è dell'operatore e la casa non lo legge; la schermata del muso, «Il tuo abbonamento» in «I tuoi dati», legge, disdice e recede, con il token dell'account e una parola scritta, ma non apre la prova) (la lettura è `GET /v1/account/subscription`, che porta anche `renewsOn`/`renewalSoon`: il rinnovo si dice prima che avvenga; `/admin` lo mostra), un promemoria che parta da solo (oggi è una lettura, non un messaggio), il testo di recesso e rinnovo nei termini d'uso, la tensione con la promessa «niente canone» di ADR-132 (vale per la casa in proprio, non per il servizio ospitato: da scrivere nei termini col revisore).

## Decisioni del proprietario (2026-12-03): i valori raccomandati, modificabili in seguito
Il proprietario ha detto di usare, per ciò che mancava, **i valori raccomandati**, cambiabili poi. Sono scritti qui perché non restino impliciti:
1. **Chi legge il ciclo**: qualunque membro della casa (anche chi è entrato col link d'ingresso) può **leggere** le date; **agire** (aprire la prova, disdire, recedere) resta del titolare, col token dell'account digitato lì per lì e una parola scritta.
2. **Come si sceglie il piano della prova**: `GET /v1/account/subscription/plans` dà a qualunque token valido il **codice e il nome** dei piani attivi, **mai il prezzo** (è dell'operatore, ADR-135; prima del primo addebito lo dice la pagina di chi incassa). Il muso ha il gesto «Apri la prova» (piano + parola «prova»).
3. **Il fornitore dei pagamenti**: Stripe dietro un'interfaccia sottile — **raccomandato, non costruito**: servono le chiavi di prova e non ci sono. Cambiare fornitore non cambia niente di quanto sopra (gli eventi sono neutri).
4. **Recesso e rinnovo**: il meccanismo è quello descritto (14 giorni, rinnovo detto 7 giorni prima), con valori in configurazione; **il testo** è la bozza `docs/BOZZA_TERMINI_ABBONAMENTO.md`, per il revisore, non pubblicata. L'interruttore resta **spento**.
5. **Sospesa dopo la prova**: lo stato resta amministrativo; cosa consegua per i dati lo decide il revisore (domanda 3 della bozza).

**Il gesto «Apri la prova» c'è anche in `/admin`** (pagina «I conti»): stesse regole del muso — una volta, da «nessuno», con un piano attivo scelto per nome senza prezzo — con una conferma invece della parola scritta, perché il pannello è già dietro l'accesso dell'amministratore.

## Il promemoria di rinnovo (valori raccomandati, modificabili in seguito)
Sul muso e nel pannello il rinnovo si legge («tra poco»), ma chi non apre «I tuoi dati» non lo vede. Ora lo dice anche la creatura, **una volta per periodo pagato**:
- **Pigro, nessun orologio nuovo** (ADR-084 §2): si scrive **quando un muso si collega**, cioè quando c'è qualcuno che può sentirlo. Se nessuno si collega nei 7 giorni della finestra, nessuno lo sente.
- **Un desiderio, non un promemoria «a orario»**: lo dice l'iniziativa quando è il momento buono e **tace a iniziativa spenta**. Un promemoria a orario scavalcherebbe le regole di quiete ed è fatto per ciò che la persona ha chiesto; questo non l'ha chiesto nessuno.
- **Il giorno, nel fuso della casa, e che si può disdire; mai una cifra** (il prezzo lo dice chi incassa).
- **Una volta per periodo, anche con dieci connessioni insieme**: `accounts.renewal_reminded_for` (migrazione `0069`) tiene il `paid_through` per cui è già stato detto; la rivendicazione è un `UPDATE` atomico, nella stessa transazione del desiderio. Un rinnovo che sposta `paid_through` lo riapre da solo.
- **Non resta in giro vecchio**: quando il rinnovo è pagato, il pagamento fallisce, l'incassatore annulla, il titolare disdice o recede, i promemoria ancora in attesa passano a `expired` — «si rinnova il 10» detto il 12 sarebbe una bugia. Un rimborso non lo tocca.
- Solo con `UGO_PAYMENTS=on`. **Dice ad alta voce, in una stanza, che c'è un abbonamento e quando si rinnova**: sono date e non importi, come sul muso, ma chi è nella stanza lo sente. Se non va bene, si spegne con l'iniziativa o si toglie questa riga.
