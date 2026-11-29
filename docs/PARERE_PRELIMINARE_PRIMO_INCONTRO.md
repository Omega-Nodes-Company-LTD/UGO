---
title: "Parere preliminare sul primo incontro (non è la revisione legale)"
description: "UGOMKT-11: lettura critica delle pagine legali e della schermata dei permessi, con gravità, rimedi e condizioni per far partire le sessioni. Preparato da chi non è avvocato: non sostituisce la firma di chi ne ha titolo."
version: "0.1.0"
last_updated: "2026-11-29"
author: "Senior Principal Engineer & Privacy Officer"
---

# Parere preliminare sul primo incontro

**Cos'è, e cosa non è.** Una lettura critica fatta **da chi ha costruito il sistema**, con il ruolo di
Privacy Officer del progetto, **non da un avvocato né da un DPO incaricato**. Serve a due cose: dare al
revisore una **lista già ordinata** da confermare o smentire, e dire **cosa conviene fare prima delle
sessioni anche senza aspettarlo**. **Non è la revisione legale e non chiude il punto 2 di
`PRIMI_CINQUE_MINUTI.md` §10**: la tabella d'esito di `REVISIONE_LEGALE_PRIMO_INCONTRO.md` §6 resta
vuota finché non firma qualcuno con titolo. Dove cito un articolo o un'autorità, **l'ho scritto a
memoria e va verificato**: ogni riferimento è `[NON VERIFICATO]` finché il revisore non lo conferma.

Letto: `informativa-privacy.md` v1.1.1, `termini-d-uso.md` v1.0.2, `il-primo-incontro.md`,
il testo di `#senses-overlay`, ADR-057 e ADR-133. **Non letto:** `le-facce.md` e `i-tuoi-dati.md`.

## 1. Il giudizio in una riga

**Con le pagine di oggi le sessioni con persone esterne non dovrebbero partire.** Non perché il
progetto sia scorretto: perché il comportamento reale (volti conservati, titolare in Uganda,
dettatura verso gli USA) è **più ampio di ciò che le pagine dicono**. Quasi tutti i rimedi sono
testi o un'impostazione, non codice nuovo (§5).

## 2. Cosa blocca le sessioni

### B1 — L'impronta di un volto sconosciuto si conserva senza consenso

- **Fatto** `[CODICE]`: ADR-057. Un ritaglio 112×112 va a soul, che ne tiene un'impronta cifrata
  per 30 giorni dall'ultimo passaggio, senza che la persona abbia fatto o detto nulla. L'ADR stesso
  scrive che sono «dati biometrici di chi non ha acconsentito».
- **Perché pesa** `[NON VERIFICATO]`: un volto usato per riconoscere è dato di categoria
  particolare (GDPR art. 9) e la base realistica è il **consenso esplicito**. La persona che passa
  davanti alla camera non l'ha dato. L'«uso domestico» (art. 2.2.c) copre chi usa un prodotto in
  casa sua, **non** chi gli fornisce il servizio ospitato: Omega Nodes tiene i dati sul proprio
  server.
- **Con le sessioni** il caso è peggiore: i partecipanti sono persone esterne, adulti
  identificabili, che mettono il telefono davanti al viso.
- **Rimedio per le sessioni** (nessun codice nuovo): il partecipante dà consenso **scritto ed
  esplicito** all'uso della camera per riconoscerlo, oppure **la camera resta spenta** (`no_vision`
  è un interruttore a monte, ADR-016) e la prova si fa con la sola voce. Il consenso è nella scheda
  di §6.
- **Rimedio di prodotto** (da decidere): non conservare l'impronta di chi non ha un consenso, o
  conservarla solo dopo che la persona ha detto «sì» a UGO. Cambia ADR-057: è del proprietario.

### B2 — Il titolare è in Uganda, e le pagine non lo dicono

- **Fatto** `[PAGINA]`: titolare e fornitore sono OMEGA NODES COMPANY LIMITED, Kampala; i dati
  stanno su server UE (Hetzner) e passano da fornitori USA. L'informativa parla dei trasferimenti
  verso gli USA e non dice niente di **chi in Uganda può accedere ai dati**.
- **Perché pesa** `[NON VERIFICATO]`: (a) un titolare fuori dall'UE che offre il servizio a persone
  nell'UE è nel campo del GDPR (art. 3.2) e, salvo eccezioni che qui paiono dubbie per via dei dati
  biometrici, deve nominare un **rappresentante nell'Unione** (art. 27); (b) un accesso da Uganda a
  dati dell'UE è un **trasferimento verso Paese terzo** (capo V): serve una base (clausole
  contrattuali standard o altro), e l'informativa deve dirlo; (c) la legge ugandese (Data
  Protection and Privacy Act 2019, già in ADR-010) può chiedere **registrazione** presso la propria
  autorità.
- **Rimedio:** chiedere al revisore (a) se serve il rappresentante e chi, (b) quale base per
  l'accesso da Uganda, (c) se c'è una registrazione da fare. Fino ad allora **non pubblicare**
  l'informativa e **non far provare persone in Italia/UE** senza il suo parere su (a) e (b).

### B3 — La schermata dei permessi non è un consenso, e informa troppo poco

> **Fatto nel codice il 2026-11-29** (testo ancora da far rileggere): tre pulsanti, **«Sì, voce e fotocamera»**, **«Solo la voce»** (la fotocamera non si apre) e **«Non adesso»**; il testo nomina il titolare e privacy@omeganodes.ai, i 30 giorni dell'impronta e la dettatura senza «nessuna conservazione». **Non fatto:** il collegamento all'informativa, perché `soul` non serve quella pagina e non conosco un indirizzo pubblico: non l'ho inventato. Il resto di questa sezione è la diagnosi com'era.

- **Fatto** `[CODICE]`: il pulsante è «Ho capito, attiva». È una presa visione, non una
  manifestazione di volontà **specifica ed esplicita** su volto e voce, e il permesso del
  sistema operativo (microfono, camera) **non è** il consenso GDPR: autorizza il telefono, non il
  trattamento.
- **Informa troppo poco** `[CODICE]` / `[PAGINA]`: non nomina il titolare; non dice che l'impronta di
  chi non conosce dura 30 giorni; non dice che la dettatura di casa passa da OpenAI **senza**
  «nessuna conservazione»; rimanda a «l'informativa» senza un collegamento.
- **Rimedio:** (a) dare al pulsante la forma di una scelta esplicita sul volto («Sì, riconoscimi» /
  «No, solo la voce»); (b) aggiungere nome del titolare, i 30 giorni e il collegamento
  all'informativa; (c) mettere la dettatura su OpenAI nel testo, o far partire per impostazione il
  riconoscimento del browser. **Sono modifiche al testo e al pulsante del muso** (regola 12:
  `index.html`, `main.ts`, e il bundle da ricostruire): le faccio dopo il tuo ok.

## 3. Cosa va corretto prima di distribuire

| # | Cosa | Perché `[NON VERIFICATO]` | Rimedio |
|---|---|---|---|
| C1 | «Titolare» usato per **due cose**: il titolare del trattamento (la società) e «il titolare della casa» (l'utente) | Chi legge non capisce chi è responsabile di cosa | Chiamare l'utente «proprietario della casa» in entrambe le pagine |
| C2 | Le **persone che non sono utenti** (ospiti, familiari, visitatori) | Art. 14: vanno informate anche loro, o va motivata l'eccezione. Oggi l'informativa parla solo dell'utente | Una sezione «chi passa da casa» con cosa si tiene e per quanto |
| C3 | **Minori non registrati** | Sono visti come sconosciuti e se ne tiene l'impronta. Per i minori il consenso è dei genitori | Nessuna impronta se non c'è un adulto che l'ha chiesto; da decidere col proprietario (collega B1) |
| C4 | **Dati di categoria particolare detti a voce** (salute, religione…) | Un compagno che ascolta li riceve: la base «esecuzione del servizio» (art. 6.1.b) non basta per l'art. 9 | Avviso nell'informativa e/o consenso al primo ingresso nel tema |
| C5 | **Link d'ingresso** e «un solo utente» (§3.2–3.3 del fascicolo) | Seconda persona con accesso, mai nominata | Riscrivere la frase e aggiungere i 24 h alla tabella dei tempi |
| C6 | **Indirizzo con P.O. Box** a Luweero accanto a sede a Kampala | Per un fornitore di servizi online serve di norma un indirizzo geografico, non solo una casella postale (D.Lgs. 70/2003, e art. 13 GDPR per l'identità) | Indicare la sede legale reale; la casella resta contatto |
| C7 | **Legge italiana + foro Kampala** | Le due cose non coincidono; un consumatore dell'UE di norma non perde il foro del proprio Paese (Bruxelles I-bis, Roma I) | Scegliere un'unica coppia coerente; la clausola «salvo inderogabile» attenua ma non risolve |
| C8 | **Valutazione d'impatto (art. 35) e registro (art. 30)** non esistono | Biometria + sorveglianza domestica + tecnologia nuova: la DPIA è probabile | Una DPIA proporzionata prima di distribuire, non dopo |
| C9 | **Trasparenza dell'IA** | Il regolamento UE sull'IA prevede di dire che si parla con un'IA quando non è ovvio; i termini lo dicono solo «al telefono» | Dirlo anche nel saluto o nella schermata; verificare l'obbligo sul riconoscimento di emozioni se UGO ne inferisce (`[NON VERIFICATO]` se lo fa) |

## 4. Cosa è già a posto

- **Minimizzazione e cifratura**: testi cifrati AES-256-GCM, impronte solo come hash, log senza
  PII (`[CODICE]`, regola 6).
- **Il tetto sull'impronta** è dichiarato e applicato: scadenza 30 giorni, cancellazione dal pannello,
  oblio che distrugge tutte le impronte ignote (ADR-057).
- **Interruttori a monte**: `is_minor`, `no_vision`, `no_audio` fermano il riconoscimento prima di
  codificare (ADR-016), e con rifiuto l'impronta si distrugge comunque.
- **Il link d'ingresso**: monouso, solo impronta in archivio, audit senza segreto (ADR-133).
- **La schermata dice la verità** su cosa fa la camera (ritaglio al server, impronta cifrata):
  l'errore sta in cosa **non** dice, non in cosa dice.
- **Onestà sui limiti**: la dettatura senza «nessuna conservazione» è scritta nell'informativa.

## 5. Condizioni per far partire le 5 sessioni

Tutte `[PROPOSTA]`, da far confermare al revisore **prima**:

1. **Parere del revisore su B2 (a) e (b)** per partecipanti in Italia/UE; per partecipanti in
   Uganda, parere sul DPPA 2019. Se i cinque sono tutti in Uganda, la parte UE si può rimandare:
   **dove si trovano i cinque cambia quale parere serve**.
2. **Camera spenta** o **consenso scritto esplicito** sul volto, per partecipante (B1).
3. **Scheda di informazione e consenso del partecipante** (§6), consegnata prima, firmata e
   conservata fuori dal repo.
4. **Solo adulti.** I minori non partecipano (C3).
5. **Fine prova = si butta la creatura di prova** (una per persona), con data detta al
   partecipante, e **nessuna impronta ignota** residua. Il pulsante «dimentica» **da solo non
   basta** per chi ha solo parlato: la prova a secco è in `SCHEDA_OSSERVAZIONE_PRIMO_INCONTRO.md` §7.
6. **Informativa compilata e consegnabile**: i segnaposto non ci sono più; mancano le correzioni
   di C1, C2, C5 almeno per le sessioni.

## 6. Scheda di informazione e consenso del partecipante (bozza)

Testo da dare **prima** della sessione, in italiano semplice. È una bozza mia, **da far rivedere**.

> **Prova di UGO — cosa succede e cosa scegli tu**
>
> **Chi siamo.** OMEGA NODES COMPANY LIMITED, [indirizzo], privacy@omeganodes.ai.
>
> **Cosa facciamo.** Ti chiediamo di parlare per circa cinque minuti con UGO, una creatura
> artificiale, dal tuo telefono. Domani ti chiederemo se ricorda qualcosa di te.
>
> **Cosa raccogliamo.** Ciò che dici (la tua voce diventa testo e il testo viene tenuto cifrato) e,
> **solo se scegli di accendere la camera**, il tuo volto: un piccolo ritaglio al server, da cui si
> ricava un'impronta cifrata. Chi conduce prende appunti; lo schermo si registra **solo** se lo
> permetti.
>
> **Chi lo vede.** Il testo e le immagini passano da fornitori esterni che compongono la risposta e
> trascrivono la voce, anche negli USA; la trascrizione di casa non ha l'opzione «nessuna
> conservazione». Chi conduce la prova vede le tue risposte.
>
> **Per quanto.** Alla fine della prova cancelliamo la creatura di prova e tutto ciò che ha
> imparato di te, il [data]. *(Questa frase si può scrivere **solo dopo** la prova a secco della
> cancellazione: vedi `SCHEDA_OSSERVAZIONE_PRIMO_INCONTRO.md` §7.)* Gli appunti di chi conduce, senza il tuo nome, restano per scrivere il
> rapporto.
>
> **Le tue scelte.** Puoi dire di no alla camera e partecipare solo con la voce. Puoi smettere in
> qualsiasi momento e chiederci di cancellare tutto: scrivi a privacy@omeganodes.ai.
>
> ☐ Ho letto, ho più di 18 anni e voglio partecipare.
> ☐ Acconsento all'uso della **voce** come descritto.
> ☐ Acconsento all'uso del **volto** (camera) come descritto. *(Facoltativo)*
> ☐ Acconsento alla **registrazione dello schermo**. *(Facoltativo)*
>
> Nome e firma: ________________ Data: ________

L'indirizzo e la data restano da compilare, e la scheda **non** va usata finché il revisore non l'ha
vista.

## 7. Domande al revisore, nell'ordine in cui pesano

1. Il titolare in Uganda richiede un rappresentante UE? Serve una base per l'accesso da Uganda? (B2)
2. L'impronta di uno sconosciuto per 30 giorni è difendibile con qualche base, o va tolta? (B1)
3. «Ho capito, attiva» + permesso del sistema bastano come consenso a volto e voce, o serve una
   scelta esplicita? (B3)
4. Le persone che non sono utenti (C2) e i minori non registrati (C3): come si informano e si
   tutelano?
5. Serve una DPIA prima di distribuire, e chi la firma? (C8)
6. Legge e foro: quale coppia coerente? (C7) E l'indirizzo: basta il P.O. Box? (C6)
7. Obblighi di trasparenza sull'IA e sul riconoscimento di emozioni (C9).

## 8. Cosa questo parere non può fare

- Non firma la tabella d'esito del fascicolo.
- Non verifica gli articoli che cita: sono scritti a memoria.
- Non dice cosa conservino davvero i fornitori (nei loro contratti).
- Non valuta la legge ugandese oltre il nome dell'atto.
