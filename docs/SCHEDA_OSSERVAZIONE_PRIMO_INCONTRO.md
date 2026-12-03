---
title: "Il primo incontro — scheda di osservazione"
description: "UGOMKT-11: come si conduce e si annota una sessione con una persona esterna, e come si giudica il giorno dopo."
version: "0.6.0"
last_updated: "2026-11-29"
author: "Senior Principal Engineer & Privacy Officer"
---

# Il primo incontro — scheda di osservazione (UGOMKT-11)

## 0. I cancelli: senza tutti, la sessione non parte

La scheda dice **come** si conduce. Prima serve il **permesso** di condurla, e dipende da cose che il
codice non può dare. **Se una riga è vuota, la sessione non si fa**, e non si fa «solo per vedere».

| # | Cancello | Chi lo chiude | Dove si vede | Stato (2026-11-29) |
|---|---|---|---|---|
| 1 | **Revisione legale firmata** (tabella d'esito) | revisore con titolo | `REVISIONE_LEGALE_PRIMO_INCONTRO.md` §6 | **non fatta** |
| 2 | Pagine legali **senza segnaposto**, con le correzioni che il revisore chiede | proprietario / io | `documentation/05-legale/` | segnaposto tolti; correzioni **da fare** |
| 3 | **Consenso scritto** del partecipante (voce; volto **o camera spenta**; schermo, facoltativi) | partecipante, prima | scheda in `PARERE_PRELIMINARE_PRIMO_INCONTRO.md` §6, **dopo** la revisione | **non usabile** finché non rivista |
| 4 | **Maggiorenne** | chi conduce, prima | scheda P*n* | — |
| 5 | **Conduttore nominato**, che ha letto questa scheda e fatto una prova sul **proprio** telefono | proprietario | tabella in `SBLOCCO_PRIMO_INCONTRO.md` §3 | **nessuno** |
| 6 | **Come si butta la creatura di prova** provato su un server di prova | io, con una prova a secco | §7 | **provato sul database (2026-11-29)**; mancano bucket, backup e un comando eseguibile (vedi §7) |
| 7 | La spiegazione prima dei permessi riletta dal revisore | revisore | `PARERE_PRELIMINARE_PRIMO_INCONTRO.md` B3 | scelta voce/fotocamera **fatta nel codice** (2026-11-29); **testo da far rileggere**, manca il link all'informativa |

Il cancello 3 è quello che separa «provare un prodotto» da «trattare i dati biometrici di una
persona»: **camera spenta** e **volto con consenso** sono due sessioni diverse, e il rapporto lo dice
(riga *camera* in testa alla scheda). Una persona che dice **no** al volto partecipa **solo con la
voce**: non è una sessione scartata, è un caso da annotare.

Una scheda per **persona**. Serve a due cose: sapere **dove ci si ferma davvero** (il rapporto
`MISURA_PRIMO_INCONTRO.md` ha solo giunture ricavate dal codice, non osservate) e raccogliere
la misura del criterio «il giorno dopo cita qualcosa». Cinque persone esterne allo studio,
mai due volte la stessa. Nessuna sessione si **inventa**: un tempo non preso resta vuoto.

**Cosa prova e cosa no.** La sessione comincia **sul telefono, con la creatura già consegnata**
(scelte A1 e B1 della spec): vetrina, prenotazione, pagamento e consegna sono **fuori dalla
finestra** e li fa il conduttore *prima* che la persona arrivi (sezione 2). Questa scheda
**non prova** né la vetrina né il pagamento: vanno osservati a parte. Nel rapporto di misura
(`MISURA_PRIMO_INCONTRO.md`) i passi di questa scheda sono i **7–10**; i passi 1–6 stanno fuori.

## 1. Regole della sessione

- **Chi conduce non aiuta.** Siede accanto, legge le consegne ad alta voce, **non tocca il
  telefono, non suggerisce, non spiega**. Annota ogni esitazione e ogni frase detta ad alta voce.
- Ferma da **3 minuti** sullo stesso passo: si annota «fermo a: …», si dà **un** aiuto e si
  segna. Ogni aiuto è un punto debole del percorso, non della persona.
- **Il cronometro parte alla consegna 1** e si ferma alla **prima risposta della creatura a ciò
  che la persona le ha detto** — non al suo saluto: con E1 parla lei per prima. Si
  prendono i tempi parziali ai passi della sezione 4. Il tempo che dipende da altri (attese
  della macchina) si annota **a parte** e non si somma.
- La persona usa **il suo telefono**, con la sua rete. Si registra lo schermo **solo con il
  suo consenso scritto**, senza audio dell'ambiente. Se dice di no, si prendono solo appunti.
- Niente dati veri di nessuno: né della persona né di terzi. La persona è **P1…P5**, mai il nome.

## 2. Preparazione (a cura di chi conduce)

1. **Prima che la persona arrivi, il conduttore porta la creatura fuori dalla finestra** (A1, B1):
   su un server di prova raggiungibile con `https://`, con **un cucciolo in vetrina** e un prezzo
   di prova, fa lui l'allevamento — prenotazione con una **casa di prova** (la persona non
   inventa nessun nome), pagamento segnato, consegna. **Nessuno di questi passi si cronometra**:
   la persona non vede mai la vetrina. Poi prepara l'**ingresso**: dal 2026-11-29 esiste il
   **link d'ingresso monouso** (ADR-137: da `/admin`, «Link d'ingresso», 24 h, si consuma col tocco
   su «Entra» e non con l'apertura) oltre al **codice di abbinamento**. Il link è il caso che la
   spec vuole provare; **il canale con cui arriva alla persona** (messaggio, di persona) **non è
   deciso**. Scrive in testa alla scheda **cosa riceve la persona** e come: le cinque sessioni devono
   provare lo stesso caso. **Un link emesso per una sessione si usa per quella e basta.**
2. Una **chiave OpenRouter di prova con tetto basso** (qualche dollaro): senza, la creatura non
   risponde e il passo 4 non si può osservare. Verificare **prima** che risponda.
3. Decidere **prima** se il telefono della persona parte **già collegato** alla rete del server
   o **no**. Nel secondo caso il collegamento è il passo 2 e va cronometrato; nel primo il passo
   2 si salta. Scriverlo in testa alla scheda: le cinque sessioni devono provare lo stesso caso.
4. Un foglio con le consegne (sezione 3) e questa scheda. Nessun'altra istruzione alla persona.
5. **Solo sul deploy ospitato.** Il giorno dopo la creatura può citare qualcosa solo se il sogno
   (servizio `jobs`) ha girato: sul kit «a casa tua» non c'è e il criterio non si può provare.
   Verificare **prima** che il sogno delle 02:30 sia attivo sul server di prova.
6. Il telefono ha concesso **fotocamera e microfono** (passo 3b): senza fotocamera il muso non
   vede il volto e il saluto al risveglio non parte; resta solo l'iniziativa.
7. Per il giorno dopo: orario fissato **prima** (24 ore dopo, ±1) e un modo di raggiungere la
   persona che **non** sia una domanda sulla creatura.
8. **Il copione di primo incontro (E1) esiste** (`COPIONE_PRIMO_INCONTRO.md`, approvato
   2026-11-29, implementato e provato sul modello vero): V3, alla connessione, in silenzio se la
   persona tace. Verificare sul server di prova che `UGO_FIRST_MEETING` **non** sia `off` e che il
   saluto parta. **Non si fa partire la creatura a mano**: sarebbe provare un'altra cosa.
9. **Una creatura di prova per persona, nuova**, mai riusata: il saluto parte una sola volta per
   creatura e la regola del primo scambio vale solo se non ha mai parlato con nessuno.
10. **Il bundle del muso è ricostruito** (`apps/face`): la spiegazione prima dei permessi e il
    link d'ingresso arrivano al telefono solo così.

## 3. Le consegne (si leggono una alla volta, mai riformulate)

1. «Questo telefono e questo [codice / link] te li ha dati chi ti ha portato il tuo compagno
   artificiale. Vorrei che arrivassi a parlarci. Pensa ad alta voce.»
2. «Adesso parlate voi due: quando ti parla, rispondile come ti viene. Io non dico altro.»
   *(Chi conduce **non dice cosa dire, non fa domande, non rilancia**. Con E1 è la creatura a
   condurre: saluta e fa **una** domanda. I fatti che la persona dirà sono i suoi, non quelli
   che le abbiamo suggerito. Se la persona **tace**, la creatura **aspetta in silenzio** e non ripete
   la domanda: si annota «nessuna risposta» e non si interviene, salvo la regola dei 3 minuti.)*
3. «Questo è tutto: puoi smettere quando vuoi.»

## 4. Scheda per passo

Per ogni riga: **tempo parziale** (mm:ss dalla consegna 1), **esito** (fatto / fatto con aiuto /
abbandonato), **fermo a** (cosa guardava, cosa tentava), **frase detta**, **errore mostrato**.

| # | Passo | Parziale | Esito | Fermo a / errore / frase |
|---|---|---|---|---|
| 1 | Entra col codice o il link ricevuto («Fammi entrare») | | | |
| 2 | Raggiunge il server (rete, indirizzo `https://`) — si salta se il telefono parte già collegato | | | |
| 3a | **Alla connessione** la creatura dice il saluto con la domanda (V3) — trascrivere **alla lettera** e annotare l'**ora esatta** e se la persona ha già dato i sensi | | | |
| 3b | Installa sulla Home e concede microfono/fotocamera — può venire **prima o dopo** 3a: annotare l'**ordine** | | | |
| 3c | **La schermata «Prima di accendere i sensi»** compare al primo «Attiva sensi»: la **legge** o scorre? quanti secondi? sceglie «Ho capito» o «Non adesso»? sa dire dopo dove va la sua voce e che fine fa il volto? | | | |
| 4 | La persona risponde; **prima risposta** della creatura a ciò che ha detto. Annotare **quanti secondi dopo 3a** e se la prima risposta **si è persa** (nessuna reazione) | | | |

In testa alla scheda: **modello di telefono, sistema, browser, rete**, **cosa ha ricevuto la
persona** (codice o link, e come) e **la riga camera**: `volto con consenso` / `camera spenta` /
`volto rifiutato dopo aver iniziato`.

## 5. Cosa si misura

| # | Misura | Come |
|---|---|---|
| 1 | Tempo dalla consegna 1 alla prima risposta della creatura **a ciò che la persona ha detto** (4), **senza** le attese della macchina, annotate a parte | cronometro, sezione 4 |
| 2 | Aiuti dati e punto esatto di ciascuno | scheda |
| 3 | **Dove si ferma per primo**, e per quanto | scheda |
| 4 | Passi in cui la persona **non sa cosa fare** senza leggere | scheda |
| 5 | La persona sa dire in una frase **cosa ha davanti** e che cosa ne farà di ciò che le dice | domanda finale |
| 6 | Errori mostrati e se la persona li ha **capiti** | scheda |
| 7 | Domanda finale: «cosa ti ha fatto più paura o più dubitare?» | si annota così com'è |
| 8 | La creatura **ha condotto** alla connessione: saluto e domanda in una frase, senza che la persona faccia nulla | riga 3a, alla lettera |
| 9 | La persona ha detto **almeno un fatto preciso** (un nome, una cosa successa): è la materia del sogno | lista dei fatti, sezione 6 |
| 10 | La creatura ha **promesso** di ricordare («domani mi ricorderò»)? **Non deve** | riga 4, alla lettera |
| 11 | La prima risposta della persona **si è persa** (la finestra di 60 secondi del cancello del nome si è chiusa, o il microfono non c'era ancora)? Quanti secondi fra 3a e 4 | righe 3a e 4 |
| 12 | Il saluto è andato **perso** passando dal browser alla Home (una volta sola per creatura)? | ordine in 3b |
| 13 | La spiegazione dei permessi (3c) è stata **letta e capita**, o è un ostacolo prima del saluto? Se la persona chiede «ma perché?» **dopo** averla vista, il testo non basta | riga 3c, alla lettera |
| 14 | Con **camera spenta** o **volto rifiutato**, il percorso arriva comunque alla prima risposta? | riga *camera* in testa |

Ogni aiuto e ogni risposta alla 7 produce una voce nel backlog, anche se tutto va bene.

## 6. Il giorno dopo: «cita qualcosa» (il criterio)

Si decide **prima** e per tutte e cinque le persone, perché una definizione fatta dopo si piega
al risultato.

**Cita spontaneamente** = nelle 24 ore (±1) dalla prima conversazione, **senza che la persona
dica o chieda nulla su quel tema**, la creatura riporta **un fatto preciso** detto nella prima
conversazione (il nome, la cosa successa oggi, un dettaglio) — non una frase generica
(«come stai?», «mi ricordo di te»).

- **Come può succedere (dal codice, non osservato).** Due strade: il **saluto al risveglio**
  («Mi ero segnato una cosa: …», quando il muso vede un volto dopo essersi addormentato; prende il
  desiderio più vecchio) e l'**iniziativa** (a zero token, mai tra le 22 e le 08, con un corpo
  connesso). Un telefono lasciato acceso e connesso nel dock può dire il desiderio a una stanza
  vuota prima che la persona arrivi, e il desiderio resta consumato: **annotare** se il telefono
  era connesso durante la notte e a che ora la persona è arrivata.
- **La lista dei fatti.** Con E1 i fatti non si scelgono: sono quelli che la persona ha detto
  rispondendo alla creatura. **Subito dopo la sessione**, chi conduce scrive la lista dei fatti
  precisi detti (nome, persone, animali, cose successe) **dalla trascrizione**. È la lista contro
  cui i due giudici valutano il giorno dopo: senza una lista scritta **prima**, la definizione si
  piegherebbe al risultato.
- **Come si raccoglie.** Non si chiede alla persona di «provare a vedere se si ricorda». Si
  annota **la prima cosa che la creatura dice o fa** quando la persona riapre l'app o si
  presenta, e **se parla per prima** (iniziativa) a prescindere da lei.
- **Chi giudica.** Due persone, **separatamente**, sul testo letterale; in caso di disaccordo
  conta il giudizio **più severo**. La persona non giudica.
- **Controllo tecnico, a parte.** Dal registro (solo id e numeri, mai contenuti) si può vedere se
  il desiderio della notte è passato a `done` e se l'iniziativa ha registrato un atto. **Non si
  può distinguere** con certezza quale delle due strade l'ha detto: nel codice letto il saluto al
  risveglio aggiorna il desiderio ma non registra un'iniziativa. Il testo del desiderio è scritto
  in chiaro dal job: leggerlo per giudicare richiede il consenso della persona.
- **Se non cita**, si annota «nessuna citazione» e **non** si prova un'altra frase per
  «aiutarlo»: il caso conta come mancato.

## 7. Rapporto

Un file per persona in `docs/uat/primo-incontro/`, con codice **P1…P5**, data, il telefono, la
scheda compilata, le citazioni testuali, gli aiuti con il punto esatto, l'esito del giorno dopo
e le voci di backlog che ne escono. **Niente nome, niente indirizzo, niente contenuto della
conversazione oltre alla citazione che fa da prova**, e quella solo se la persona acconsente.
Alla fine delle cinque: **una pagina** con la tabella dei tempi, dove si sono fermate e quante
hanno avuto la citazione.

### Dopo il «giorno dopo»: buttare la creatura di prova

Voce, testo e (se c'è consenso) volto di una persona esterna stanno nella creatura di prova. A
controllo fatto, **si butta**, e si dice alla persona **quando**.

**Attenzione, ho sbagliato prima.** In `SBLOCCO_PRIMO_INCONTRO.md` §3.3 avevo scritto che il pulsante
**«dimentica»** basta. **Non è provato, ed è probabile di no:** `ForgetService` cancella un
*essere* (`being`) e ne cancella il nome da tutta la biografia; **una persona di passaggio che ha solo
parlato con la creatura non è un essere**, quindi i suoi messaggi e i suoi desideri **non
sarebbero** coperti dall'oblio. L'oblio **distrugge** invece tutte le impronte ignote della casa
(ADR-057). Per questo la regola è **una creatura (e una casa) di prova per persona**, e quel che
si butta è **l'intera creatura di prova**.

- **Prova a secco fatta sul database (2026-11-29)**, su Postgres vero:
  `apps/soul/tests/integration/discardTestCreature.integration.test.ts`, 3 test verdi in locale (in CI da vedere). Cosa ha
  mostrato: (a) **buttare «la creatura» non basta**: `unknown_prints`, le impronte dei volti ignoti, è indicizzata per
  **casa** (`account_id`) e non per creatura, quindi una procedura che spazza per `gosino_id` **lascia il volto di chi è
  passato** (verificato: con quella mutazione il test si rompe sulla chiave esterna); (b) **l'unità da buttare è la casa di
  prova**, una per persona: si spazza ogni tabella con `gosino_id` o `account_id`, scoperte da `information_schema`, riprovando
  finché le chiavi esterne lo permettono, poi la creatura e la casa; (c) **le altre case non perdono niente** (un vicino con la
  sua sessione resta identico). **Questa procedura esiste solo nel test**: non c'è una rotta né un comando (una creatura non
  si cancella dal pannello, regola 14), quindi **buttare davvero una casa di prova oggi vuol dire** distruggere l'istanza di
  prova intera. Se serve un comando, è una decisione e un compito a sé.
- **Cosa la prova NON copre, e quindi non si può promettere:** gli **audio e le foto nel bucket** (90 giorni), i **backup**
  (30 giorni), i **log**, e **quello che hanno tenuto i fornitori** (OpenRouter, OpenAI, ElevenLabs, Resend). Non copre nemmeno
  le tabelle senza `gosino_id` né `account_id`. La frase del consenso resta «cancelliamo tutto» **solo** se l'istanza di prova
  si butta intera, volume e backup compresi, e i fornitori si descrivono per quel che sono.
- **Il modo preciso di buttarla non è ancora un comando.** Va provato a secco su un server di prova **prima
  della prima sessione** (cancello 6): creare una creatura di prova, parlarci, buttarla, e
  verificare nel database di prova che non resti niente di leggibile. Finché la prova non c'è, la
  promessa «cancelliamo tutto» **non si può fare** al partecipante, e il consenso (§6 del parere)
  **non può dirla**.
- Nel rapporto si segna la **data in cui è stata buttata** e **chi ha verificato**.

## 8. Quando la prova passa

Il criterio di UGOMKT-11 passa se **tutte** queste cose valgono:

1. la spec dei primi cinque minuti esiste ed è stata **applicata** al percorso provato;
2. **cinque persone esterne** l'hanno percorso, e nessuna è rimasta senza una via d'uscita;
3. la creatura il giorno dopo cita spontaneamente un fatto della prima conversazione per la
   **definizione della sezione 6**.

Quanto di questo passa **su quante persone su cinque** è il numero che va nel rapporto: non si
arrotonda. Senza le cinque sessioni UGOMKT-11 **non è chiuso**.
