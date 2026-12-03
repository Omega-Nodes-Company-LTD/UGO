---
title: "Pacchetto per il revisore legale: cosa leggere e cosa decidere"
description: "UGOMKT-11: indice dei documenti in ordine di lettura e una sola lista di domande numerata, senza doppioni, per l'avvocato/DPO che rivede il primo incontro. Preparato da chi non è avvocato."
version: "0.1.0"
last_updated: "2026-11-30"
author: "Senior Principal Engineer & Privacy Officer"
---

# Pacchetto per il revisore legale

**A chi serve.** All'avvocato o DPO con competenza sulla protezione dei dati (GDPR) che deve dire se
si può far provare UGO a persone esterne. Per i 2 partecipanti in Uganda serve un parere anche sulla
Data Protection and Privacy Act 2019: può essere lo stesso professionista o un secondo.

**Cosa NON è.** Questo pacchetto e i documenti che indica sono scritti da **chi ha costruito il
sistema**, non da un avvocato. **Ogni articolo di legge citato è scritto a memoria e va verificato**
(`[NON VERIFICATO]`). I fatti sul comportamento del sistema vengono dal codice e sono verificati; i
giudizi giuridici no.

**Il contesto in cinque righe.**

- UGO è una creatura artificiale con cui si conversa a voce; può usare microfono e fotocamera.
- Titolare e fornitore: OMEGA NODES COMPANY LIMITED, Kampala (Uganda). I dati stanno su server UE
  (Hetzner) e passano da fornitori USA.
- Le prove: **5 persone esterne, 3 in Italia e 2 in Uganda**, maggiorenni, 5 minuti di conversazione e un
  controllo il giorno dopo. La camera può restare spenta.
- Il proprietario del progetto è titolare della ditta individuale Omega Nodes Italia ed è anche
  amministratore della società ugandese. Ha deciso di nominare la ditta rappresentante UE (art. 27).
- Niente è ancora stato fatto provare a nessuno. Le sessioni non partono senza il suo parere.

## 1. Cosa leggere, in quest'ordine

| # | Documento | Cos'è | Stato |
|---|---|---|---|
| 1 | `docs/NOTA_DECISIONE_BASE_GIURIDICA.md` | Le tre decisioni del proprietario (chi risponde, il volto, legge e foro) e le domande | v0.4.0 |
| 2 | `docs/PARERE_PRELIMINARE_PRIMO_INCONTRO.md` | Una prima lettura critica di chi ha costruito il sistema: B1-B3 (blocca le sessioni), C1-C9 | v0.1.0, **scritto prima** delle correzioni alle pagine |
| 3 | `docs/BOZZA_MANDATO_RAPPRESENTANTE_UE.md` | Il mandato art. 27 dalla società alla ditta | v0.1.0-bozza, **non firmabile** |
| 4 | `documentation/05-legale/informativa-privacy.md` e `termini-d-uso.md` | Le pagine che l'utente leggerebbe | informativa 1.2.0, termini 1.0.3 |
| 5 | `docs/REVISIONE_LEGALE_PRIMO_INCONTRO.md` | Il fascicolo dove va scritto l'esito (§6, vuoto) | v0.1.0 |
| 6 | `docs/DPIA_BOZZA_PRIMO_INCONTRO.md` | Bozza di valutazione d'impatto (art. 35) e di registro art. 30 | v0.1.0-bozza |
| 7 | `docs/SPEC_VETRINA_ACQUIRENTE.md` §4 V4 | Solo per la vendita a distanza | bozza |
| 8 | `docs/ADR/057-chi-sei-l-arruolamento-che-chiede-lui.md` | Il comportamento sull'impronta del volto | accettata |

**Se hai poco tempo**, leggi 1, 3 e la sezione 2 di questo pacchetto.

## 2. Le domande, in una lista

**Bloccano le sessioni** = senza la risposta non si fa provare nessuno. **Bloccano la distribuzione** =
servono prima di mettere UGO davanti a persone vere, non per le sessioni.

### A. Chi risponde

| # | Domanda | Blocca | Dove |
|---|---|---|---|
| A1 | La stessa persona è amministratore del titolare e titolare della ditta che fa da rappresentante UE: c'è conflitto che rende nullo il mandato? Se sì, basta un servizio esterno? | **sessioni (i 3 in Italia)** | Mandato §7 |
| A2 | Cosa rischia personalmente come amministratore del titolare e come rappresentante (azioni di controllo ed esecuzione, art. 27.5, considerando 80)? La ditta individuale non ha patrimonio separato | **sessioni (i 3 in Italia)** | Nota decisione 1 |
| A3 | Quale base per l'accesso dall'Uganda ai dati UE (capo V, clausole contrattuali standard o altro)? | **sessioni (i 3 in Italia)** | Parere B2 |
| A4 | Serve una registrazione presso l'autorità ugandese? Cosa chiede la DPPA 2019 per i 2 partecipanti in Uganda? | **sessioni (i 2 in Uganda)** | ADR-010 |

### B. Il volto

| # | Domanda | Blocca | Dove |
|---|---|---|---|
| B1 | L'impronta cifrata di un volto sconosciuto, tenuta 30 giorni senza che la persona abbia fatto nulla, ha una base giuridica difendibile, o va tolta? | **sessioni** (con camera accesa) | Parere B1, ADR-057 |
| B2 | Proposta: l'impronta si crea **solo dopo un «sì» esplicito a voce** detto a UGO. È un consenso esplicito (art. 9.2.a) sufficiente, o serve una forma più formale (scritta, spunta)? | distribuzione | Nota decisione 2 |
| B3 | I minori non registrati sono visti come sconosciuti: come si tutela chi non si sa se è minorenne? | distribuzione | Parere C3 |

### C. Informare le persone

| # | Domanda | Blocca | Dove |
|---|---|---|---|
| C1 | La schermata prima dei permessi (testo in REVISIONE §4: tre pulsanti, titolare, 30 giorni, dettatura) è un'informativa sufficiente prima del consenso, o serve il testo completo o un link? | **sessioni** | Revisione §4 |
| C2 | Come si informano le persone che **non sono utenti** (ospiti, familiari, visitatori) di cui UGO può vedere o sentire qualcosa (art. 14)? La sezione «Chi passa da casa» basta? | distribuzione | Parere C2 |
| C3 | Il link d'ingresso fa entrare una seconda persona: come e dove si informa chi lo apre? | distribuzione | Revisione §3.2 |
| C4 | Quello che una persona **dice a voce** può includere salute, religione, vita privata: l'avviso nell'informativa basta, o serve un consenso al primo ingresso nel tema? | distribuzione | Parere C4 |
| C5 | Trasparenza sull'IA e sul riconoscimento di emozioni: obblighi, e dove si dicono? | distribuzione | Parere C9 |

### D. Legge, foro, indirizzo

| # | Domanda | Blocca | Dove |
|---|---|---|---|
| D1 | Proposta: legge e tribunali italiani per gli utenti UE, legge ugandese e Kampala per quelli in Uganda. Due clausole separate reggono? | distribuzione | Nota decisione 3 |
| D2 | Il P.O. Box a Luweero accanto alla sede a Kampala basta come indirizzo per l'art. 13? | distribuzione | Parere C6 |

### E. Vendita a distanza (solo quando ci sarà la schermata dell'acquirente)

| # | Domanda | Blocca | Dove |
|---|---|---|---|
| E1 | Informazioni precontrattuali, diritto di recesso per una creatura digitale che nasce alla consegna, IVA sul prezzo | vendita | Spec vetrina V4 |
| E2 | Accettazione dei termini **al momento di prenotare** (oggi `prenota` fa nascere la casa senza accettazione) | vendita | Spec vetrina V4 |
| E3 | Valuta (oggi EUR nel codice) e acquirenti in Uganda | vendita | Spec vetrina V4 |

### F. Obblighi documentali

| # | Domanda | Blocca | Dove |
|---|---|---|---|
| F1 | Serve una **DPIA** (art. 35) prima di distribuire, e chi la firma? Bozza in `DPIA_BOZZA_PRIMO_INCONTRO.md` | distribuzione; **sessioni** se il revisore la ritiene necessaria prima | Revisione §5.5 |
| F2 | Il **registro delle attività** (art. 30) non esiste: il mandato obbliga a darne copia al rappresentante. La bozza in appendice alla DPIA va bene come punto di partenza? | **sessioni (i 3 in Italia)** | Mandato §5.2 |

### G. Le sessioni

| # | Domanda | Blocca | Dove |
|---|---|---|---|
| G1 | La scheda di informazione e consenso (PARERE §6) va bene? Cosa cambia per i 2 in Uganda? | **sessioni** | Parere §6 |
| G2 | A fine prova si butta la casa di prova. Backup (30 giorni), audio (90 giorni), log e fornitori (OpenRouter, OpenAI, ElevenLabs, Resend) non sono coperti da quella cancellazione. Che frase si può dire al partecipante senza promettere troppo? | **sessioni** | SCHEDA §7 |
| G3 | Il mandato è valido per i trattamenti **delle sessioni**, o solo per il servizio offerto al pubblico? | **sessioni (i 3 in Italia)** | Mandato §3 |

## 3. Cosa chiedo indietro

- Le risposte nella tabella d'esito di `REVISIONE_LEGALE_PRIMO_INCONTRO.md` §6, **scritte dal revisore**.
  Non le compilo io.
- Per ogni A1-A4, B1, C1, F2, G1-G3: **sì / no / sì se** e la condizione, perché sono quelle che sbloccano le sessioni.
- Se la risposta ad A1 è «no»: il fallback (servizio esterno) e chi può farlo.

## 4. Cosa questo pacchetto non fa

- Non è un parere e non sostituisce la tabella d'esito.
- Non verifica nessun articolo: sono tutti scritti a memoria.
- Non dice cosa conservino davvero i fornitori nei loro contratti.
- Non valuta la legge ugandese oltre il nome dell'atto.
- Non contiene dati personali di partecipanti: nei file solo i codici P1-P5.

## 5. Aggiunta del 2026-12-03 (UGOMKT-8): prova, rinnovo, disdetta e recesso

Nuovo documento da rivedere: **`docs/BOZZA_TERMINI_ABBONAMENTO.md`** (bozza, **non pubblicata**; i termini d'uso pubblicati non sono toccati). Il codice che la fa rispettare è **spento**
(`UGO_PAYMENTS=off`) finché non c'è la risposta. Si sommano a E1/V4. Nessuna risposta è scritta da chi ha costruito il sistema.

- **H1 — Recesso.** Il diritto di recesso di 14 giorni si applica a questo prodotto? A quali persone (consumatori nell'UE? in Uganda?) e con quale riferimento? Un «gosino» che nasce alla consegna è un contenuto digitale: il recesso si perde con l'inizio dell'esecuzione, e a quali condizioni? *Blocca: la pubblicazione del testo di recesso e l'accensione di `UGO_PAYMENTS`.*
- **H2 — Rinnovo automatico.** Quali informazioni vanno date **prima** del primo addebito e in quale forma, per una persona nell'UE e per una in Uganda? *Blocca: il testo del rinnovo.*
- **H3 — «Sospeso» dopo la prova.** I dati della casa si tengono? Per quanto? È compatibile con la minimizzazione e con il diritto all'oblio? *Blocca: cosa si può promettere a chi non converte.*
- **H4 — IVA.** Prezzo con o senza IVA? Chi la versa, e per chi? *Blocca: il prezzo scritto nei termini.*
- **H5 — Sufficienza.** Il testo della bozza basta per un consumatore? Cosa manca?

**Posizioni provvisorie del proprietario (2026-12-03), da confermare o correggere**: per H1-H5 il proprietario ha adottato, al posto della risposta del revisore, i valori raccomandati (recesso di 14 giorni offerto a tutti; rinnovo detto prima; i dati non si cancellano da soli dopo la prova; listino IVA esclusa e prezzo mostrato IVA inclusa; testo sufficiente come bozza). **Non sono pareri**: sono scritte in `docs/BOZZA_TERMINI_ABBONAMENTO.md`, in fondo, e il revisore le conferma o le corregge.

