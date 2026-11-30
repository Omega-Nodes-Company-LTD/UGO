---
title: "Spec della vetrina per l'acquirente (bozza)"
description: "UGOMKT-11, lavoro 5 di PRIMI_CINQUE_MINUTI §8: cosa vede e fa chi compra una creatura prima dei primi cinque minuti. Bozza con scelte da chiudere: nessuna decisione di prodotto è stata presa."
version: "0.1.0-bozza"
last_updated: "2026-11-30"
author: "Senior Principal Engineer & Privacy Officer"
---

# Spec della vetrina per l'acquirente (bozza)

**Cos'è.** La spec separata che `PRIMI_CINQUE_MINUTI.md` rimanda (§2 A1, §5, §8 lavoro 5): ciò che
sta **prima** della finestra dei cinque minuti, dal momento in cui una persona guarda le creature
fino a quando ne ha una consegnata. **Non è approvata e non contiene decisioni di prodotto già
prese**: le scelte sono in §4, con raccomandazione, e restano al proprietario. Non costruisce
niente.

Legenda: `[CODICE]` verificato leggendo il codice · `[IPOTESI]` proposta o stima · `[NON VERIFICATO]`
non l'ho guardato o è un riferimento legale scritto a memoria · `[MANCA]` non esiste.

## 1. Cosa c'è e cosa manca, per chi compra

La vetrina è già un'API pubblica (ADR-083, ADR-084). **Per chi compra non esiste nessuna schermata**
`[CODICE]`: chi vuole guardare le creature deve chiamare le rotte a mano. Il pannello `/admin` ha un
riquadro «In vetrina», ma è dell'allevamento, non dell'acquirente.

| Passo dell'acquirente | Cosa c'è oggi | Stato |
|---|---|---|
| Guardare gli allevamenti e i cuccioli | `GET /v1/vetrina`, senza token: allevamento, cuccioli, aspetto (manto, coda, stazza, orecchie, grugno, occhi, zampe, tinta), riga di presentazione. **Niente temperamento in numeri**, niente dati delle case | API `[CODICE]`; **schermata `[MANCA]`** |
| Guardare da chi discende | `GET /v1/vetrina/:id/pedigree`, pubblico, solo per chi è in vetrina | API `[CODICE]`; **schermata `[MANCA]`** |
| Scegliere e prenotare | `POST /v1/vetrina/:id/prenota` senza token: chiede **solo** `casa.slug`, `casa.nome` (e un fuso opzionale); fa nascere la casa, apre la pratica, toglie il cucciolo dalla vetrina, la prenotazione scade in 7 giorni | API `[CODICE]`; **schermata `[MANCA]`** |
| Ricevere il token | Il token del proprietario torna **in chiaro una volta sola** nella risposta di `prenota` | `[CODICE]`; **un recupero non l'ho trovato** `[NON VERIFICATO]` |
| Sapere il prezzo | `prezzo` nella risposta: `{centesimi, valuta: "EUR"}` oppure `null` («da concordare», che **non** è «gratis») | `[CODICE]` |
| Pagare | **Non c'è un incassatore**: chi vende segna a mano un **riferimento** (`POST /v1/adozioni/:id/pagamento`) quando ha visto i soldi | `[CODICE]`; scelta B1 di PRIMI_CINQUE_MINUTI: il pagamento sta **fuori** dai cinque minuti |
| Essere avvisato che è pagata/consegnata | Nessun canale verso l'acquirente | `[MANCA]` |
| Entrare con la creatura | Link d'ingresso monouso (ADR-133), 24 h | `[CODICE]`; **il canale con cui arriva a chi riceve non esiste** |

## 2. I due buchi che il codice rende concreti

1. **L'acquirente non ha un recapito.** `prenota` chiede il nome della casa e basta
   `[CODICE]`. L'allevamento non ha modo di dirgli *come pagare*, di dirgli che il pagamento è
   stato visto, né di mandargli il link d'ingresso. Oggi l'unica via è che l'acquirente **torni a
   guardare** da sé, con il token.
2. **Perdere il token è perdere la casa** `[NON VERIFICATO]`: appare una volta sola, e un percorso di
   recupero non l'ho trovato. In una pratica che dura giorni (prenota, paga, aspetta la consegna)
   è facile.

Non sono difetti del codice: sono ciò che ADR-084 lasciava fuori dichiarandolo. Diventano
rilevanti qui, perché una vetrina con una schermata invita persone vere a usarla.

## 3. Cosa deve mostrare la schermata (ricavato da ADR-083, non nuovo)

- Gli allevamenti e i cuccioli **in vetrina**, con l'**aspetto** e la riga di presentazione. **Non**
  i valori del temperamento (una scheda tecnica inviterebbe a confrontare due creature come due
  lavatrici: ADR-083 §3). **Non** la longevità (gene nascosto, ADR-077).
- Il **pedigree** di ogni cucciolo in vetrina.
- Il **prezzo**, oppure «da concordare» senza fingere un numero.
- Mai niente delle case: nessuna persona, nessun ricordo, nessun conto, nessun id di famiglia.
- Dopo la scelta: che il cucciolo è **riservato per 7 giorni**, e cosa succede dopo.

## 4. Scelte da chiudere (nessuna è chiusa)

> **V1 — Dove vive la schermata.**
> - **V1a** *(RACCOMANDATA, `[IPOTESI]`)*: una pagina servita da soul, stessa origine delle rotte:
>   nessuna frontiera nuova e nessun container a parte (stessa ragione di ADR-083 alternativa 4).
> - **V1b**: nel sito di marketing. Una seconda origine da far parlare con soul; da decidere
>   insieme a chi cura il sito.

> **V2 — Il recapito dell'acquirente.**
> - **V2a** *(RACCOMANDATA)*: un recapito (email) **obbligatorio** in `prenota`, usato **solo** per
>   le istruzioni di pagamento, la conferma e il link d'ingresso. Cambia `bookingSchema`, e un'email
>   è un dato personale: va nell'informativa (art. 13, `[NON VERIFICATO]`) e nella tabella dei tempi.
> - **V2b**: nessun recapito. L'acquirente segue la pratica solo col token. Più semplice e senza
>   dato nuovo, ma l'allevamento resta senza modo di raggiungerlo.

> **V3 — Il pagamento in questa fase.**
> - **V3a** *(RACCOMANDATA, coerente con B1)*: resta **manuale** (bonifico e riferimento). La schermata
>   dice **come** pagare, **chi** lo vede e **che la consegna avviene dopo** che chi vende lo ha
>   visto: è un'attesa umana, e va detta.
> - **V3b**: un incassatore automatico, che chiamerebbe la stessa rotta `pagamento` (ADR-084 §3). È
>   «B3» di PRIMI_CINQUE_MINUTI, lavoro a sé e ancora nel backlog.
>
> Con prezzo `null` la schermata **non può mostrare come pagare**: va deciso cosa dice («ti
> scriviamo con il prezzo» presuppone V2a).

> **V4 — Chi vende, e a quali condizioni.** Dipende dalla decisione 1 di
> `NOTA_DECISIONE_BASE_GIURIDICA.md` (chi è titolare e contraente). Da dare al revisore: le
> informazioni da dare a chi compra a distanza, un eventuale diritto di recesso per una creatura
> digitale che nasce alla consegna, l'IVA sul prezzo, l'accettazione dei termini **al momento di
> prenotare** (oggi `prenota` fa nascere una casa senza accettazione), la valuta (`EUR` è scritta
> nel codice anche per chi compra dall'Uganda). Tutto `[NON VERIFICATO]`.

> **V5 — Il token una volta sola.**
> - **V5a** *(RACCOMANDATA)*: la schermata lo mostra con un avviso forte («non si ripete») e un
>   gesto per copiarlo, e con V2a il link d'ingresso arriva anche per email.
> - **V5b**: solo l'avviso. Perdere il token resta perdere la casa.
> - Un percorso di **recupero** del token non l'ho trovato: se manca, è un lavoro a sé.

## 5. Come si dichiarerebbe fatta (proposta)

`[IPOTESI]` Nello stile del resto del progetto (nessuno stub di rete):

1. Un test e2e in un browser vero contro un soul vero: si vede la vetrina, si sceglie un cucciolo, si
   prenota, e il cucciolo **sparisce** dalla vetrina per chi guarda dopo.
2. Una prenotazione scaduta rimette il cucciolo in vetrina quando qualcuno guarda (già coperta nel
   codice; da provare dalla schermata).
3. Nessun valore di temperamento e nessun dato di una casa compare nella pagina (un test sul
   contenuto vero, non sul markup).
4. Con V2a, il recapito **non** compare nelle risposte pubbliche né nei log (regola 6).
5. Una persona che non sa nulla di UGO arriva da «guardo» a «ho prenotato» **senza chiedere aiuto**:
   questo lo dicono le sessioni, non un test.

## 6. Cosa questa spec non fa

- Non decide V1–V5, e non costruisce nessuna schermata.
- Non è la spec del pagamento automatico (V3b) né del pannello dell'allevamento.
- Non dà un parere legale: V4 è una lista di domande per chi ha titolo.
- Non è stata provata con nessuna persona: tutto in §1 viene dalla lettura del codice, non da un
  acquirente.
