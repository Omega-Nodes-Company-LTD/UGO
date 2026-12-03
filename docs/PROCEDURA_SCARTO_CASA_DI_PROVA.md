---
title: "Procedura per buttare la casa di prova (bozza, non ancora provata)"
description: "UGOMKT-11, cancello 6 della scheda di osservazione: come si butta la casa di prova di un partecipante, cosa copre e cosa no, e la prova a secco da fare su un server di prova prima della prima sessione."
version: "0.1.0-bozza"
last_updated: "2026-11-30"
author: "Senior Principal Engineer & Privacy Officer"
---

# Procedura per buttare la casa di prova

**Stato: bozza, NON provata.** La parte che esiste oggi è un test su Postgres vero
(`apps/soul/tests/integration/discardTestCreature.integration.test.ts`). Questa procedura la
trasforma in passi eseguibili e in una **prova a secco** da fare su un server di prova **prima della
prima sessione** (cancello 6 di `SCHEDA_OSSERVAZIONE_PRIMO_INCONTRO.md` §0). Finché la prova non
c'è, al partecipante **non si può promettere «cancelliamo tutto»**.

Legenda: `[CODICE]` verificato leggendo il test · `[PROPOSTA]` mia, da confermare · `[NON PROVATO]`
non l'ho eseguito · `[NON VERIFICATO]` non l'ho guardato.

## 1. Cosa si butta, e perché «la creatura» non basta

`[CODICE]` Il pulsante «dimentica» (`ForgetService`) cancella un **essere** e il suo nome dalla
biografia. Una persona di passaggio che ha solo parlato con la creatura **non è un essere**: i suoi
messaggi e i suoi desideri non sarebbero coperti. Le impronte dei volti sconosciuti
(`unknown_prints`) sono indicizzate per **casa** (`account_id`), non per creatura: spazzare per
`gosino_id` lascia il volto di chi è passato.

**Quindi l'unità da buttare è la casa di prova, una per persona**, non la creatura.

## 2. Due strade, una raccomandata

| | A. Buttare l'**istanza di prova intera** | B. Spazzare la **casa** dentro un'istanza condivisa |
|---|---|---|
| Cosa si distrugge | Volume del database, bucket, backup, container, log dell'istanza | Le righe di ogni tabella con `gosino_id` o `account_id`, poi la creatura e la casa |
| Garanzia | **La più forte** | Solo il database: non toccano bucket, backup, log né fornitori `[CODICE]` |
| Esiste già | No, è una procedura sull'infrastruttura | Solo **nel test**; non c'è una rotta né un comando (regola 14: una creatura non si cancella dal pannello) |
| Quando va bene | Sessioni con un'istanza per persona o per gruppo | Solo se un'istanza per persona è irrealistica |

**Raccomandazione** `[PROPOSTA]`: **A**. Un'istanza (o un volume) di prova per persona, buttata intera.
**B** richiederebbe un comando di produzione che la regola 14 impedisce di mettere sul pannello: è una
decisione e un compito a sé, e non lo faccio senza un via libera.

## 3. Procedura A (istanza intera) `[NON PROVATO]`

Prima della sessione:

1. Creare l'istanza di prova (database + bucket + servizi) **dedicata a una persona** (P*n*), con i
   suoi segreti propri. Nessun dato di altre persone nello stesso volume.
2. Annotare la **data prevista** di cancellazione e dirla al partecipante (consenso).

Dopo il «giorno dopo» (non prima: serve per verificare che la creatura citi):

3. Esportare **solo il rapporto** della sessione (`docs/uat/primo-incontro/P<n>.md`, senza il contenuto
   della conversazione oltre alla citazione acconsentita).
3b. **Prima di cancellare qualunque cosa**, eseguire `docs/finance/aggregati.sql` sul database
   dell'istanza con la connessione dell'owner (UGOMKT-7, ramo della PR #126) e conservare il JSON in
   `docs/finance/`. **È l'unica occasione:** UGO non è mai stato usato con un modello vero in nessuna
   istanza (il proprietario ha confermato che nemmeno la produzione ha dati reali), quindi la spesa
   di queste sessioni è la prima misura reale del costo per gosino, e sparisce con l'istanza al passo 4.
   L'uscita ha **id anonimi** e solo mesi, modelli, costi e giorni: nessun nome, messaggio o contenuto.
   Se il file di un partecipante è l'unico in una finestra, i suoi giorni di spesa restano
   riconoscibili da chi sa quando ha fatto la sessione: **se questo conti come dato personale è
   `[NON VERIFICATO]`** e va chiesto al revisore insieme alla frase del consenso (G2).
4. Fermare i container. **Cancellare il volume del database**, **svuotare e cancellare il bucket**
   (audio e foto), **cancellare i backup** dell'istanza.
5. Controllare che non resti **niente** sull'host: volumi, immagini con dati, file temporanei, log
   di container.
6. Annotare nel rapporto: **data e ora della cancellazione** e cosa è stato cancellato.

## 4. Cosa NON è coperto, e quindi non si promette `[CODICE]` `[NON VERIFICATO]`

- **Quello che hanno tenuto i fornitori**: OpenRouter e i modelli che sceglie, OpenAI (la dettatura
  **non** ha «nessuna conservazione»), ElevenLabs, Resend. La loro conservazione dipende dai loro
  contratti, che non ho letto.
- **I backup già usciti dall'istanza** e i **log** fuori dall'istanza (per esempio dei fornitori di
  hosting).
- **Quello che il conduttore ha preso a mano** (appunti): vanno senza nome e restano per il rapporto.

**Frase per il consenso** `[PROPOSTA]`, da far rivedere (domanda G2 del pacchetto): non «cancelliamo
tutto», ma «**cancelliamo l'istanza di prova con tutto ciò che contiene il [data]; i fornitori esterni
elencati nella scheda possono tenere ciò che hanno ricevuto secondo le loro regole**».

## 5. La prova a secco (cancello 6): da fare prima della prima sessione `[NON PROVATO]`

Su un **server di prova**, non sulla tua istanza di casa:

1. Creare un'istanza di prova con la procedura A, passo 1.
2. Farci una sessione finta: una persona di prova **parla** con la creatura, accende la camera, un volto
   ignoto passa, la creatura saluta e scrive un desiderio.
3. **Eseguire i passi 3-6, compreso il 3b** (l'esportazione degli aggregati si prova a secco come il resto: il JSON deve uscire e non contenere nessun id vero).
4. **Verificare che non resti nulla di leggibile.** Sul database: dalla copia prima della cancellazione,
   elencare le tabelle con `gosino_id` o `account_id` (`information_schema.columns`) e contare le righe
   per gli id della casa di prova (scritto nel test, non rieseguito qui). Sul bucket: l'elenco deve essere
   vuoto o inesistente. Sull'host: nessun volume o file riconducibile all'istanza.
5. Scrivere l'esito **in questo file**, con data e server. Se manca anche una sola cosa, **il cancello 6
   resta aperto**.

**Cosa mi manca per farla io:** un server di prova e i permessi per crearlo e distruggerlo. Non l'ho
fatto: sono operazioni sull'infrastruttura. In questo ambiente, inoltre, Docker Desktop si è già
fermato due volte e non posso contarci per una prova locale.

## 6. Cosa questa bozza non fa

- Non cancella niente e non è stata eseguita.
- Non costruisce un comando né una rotta (regola 14).
- Non dice cosa conservino i fornitori né i servizi di hosting.
- Non sostituisce il parere del revisore sulla frase del consenso (G2).
