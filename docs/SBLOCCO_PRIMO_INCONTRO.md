---
title: "Lo sblocco delle sessioni del primo incontro"
description: "UGOMKT-11: i tre ostacoli che nessun codice risolve (revisore, dati del titolare, chi conduce e chi partecipa), con per ciascuno il materiale pronto, chi decide e quando è chiuso."
version: "0.1.0"
last_updated: "2026-11-29"
author: "Senior Principal Engineer & Privacy Officer"
---

# Lo sblocco delle sessioni del primo incontro

**Cos'è.** I tre ostacoli che separano UGOMKT-11 dalle cinque sessioni (`PRIMI_CINQUE_MINUTI.md`
§9 e §10). **Nessuno si risolve col codice**: sono persone e dati veri. Quello che si può fare
senza di loro è **preparare tutto, così che ognuno costi un gesto**. Questo file lo fa; non assegna
nessuno e non scrive nessun dato al posto di chi ce l'ha. Dove serve un nome, c'è una riga vuota.

**Ordine.** Il punto 1 (titolare) sblocca il punto 2 (revisore), che sblocca il 3 (sessioni): le
sessioni trattano voce e volto di persone vere e **non partono prima della revisione** (fascicolo:
`REVISIONE_LEGALE_PRIMO_INCONTRO.md` §6).

## 1. I dati del titolare — li dà il proprietario

> **Aggiornamento 2026-11-29: compilati** (OMEGA NODES COMPANY LIMITED, indirizzo, privacy@ e info@)
> in `informativa-privacy.md` v1.1.1 e `termini-d-uso.md` v1.0.1. Foro: **Kampala**
> (termini v1.0.2); nessun segnaposto resta. **Titolare e fornitore sono la stessa società** (confermato dal proprietario). Il resto di questa sezione è la guida che
> si è usata.

**Chi decide:** il proprietario. **Perché non li scrivo io:** sono nome, indirizzo ed email di una
persona o di una società vera; scritti da me sarebbero inventati, e finirebbero in un'informativa.

Servono **cinque** dati, e ognuno finisce in un punto preciso:

| # | Dato | Dove va |
|---|---|---|
| 1 | Ragione sociale o nome del titolare | `informativa-privacy.md`, «Chi è il titolare» |
| 2 | Indirizzo | `informativa-privacy.md` |
| 3 | Email per le richieste sulla privacy (una casella **letta davvero**: gli interessati possono scriverci) | `informativa-privacy.md` |
| 4 | Ragione sociale o nome del **fornitore** | `termini-d-uso.md` |
| 5 | Email di contatto del fornitore | `termini-d-uso.md` |

Se titolare e fornitore sono la stessa persona, è un dato solo ripetuto. **Da compilare:**

```
titolare:        ______________________
indirizzo:       ______________________
email privacy:   ______________________
fornitore:       ______________________  (uguale al titolare? sì / no)
email fornitore: ______________________
```

**Chiuso quando:** i cinque campi sono compilati dal proprietario e i segnaposto `[ … ]` spariscono
dalle due pagine (si controlla con una ricerca del carattere `[ ` nei due file). Fino ad allora
l'informativa **non è pubblicabile** e la schermata dei permessi rimanda a una pagina che non si può
consegnare. Appena ho i dati, la sostituzione è mia e dura un commit.

## 2. Il revisore — lo trova il proprietario

**Chi decide:** il proprietario sceglie e incarica; **io non posso essere io il revisore**.

**Che profilo.** Chi ha titolo per rivedere un'informativa GDPR con dati biometrici: avvocato con
pratica di protezione dei dati, o un DPO esterno. **Italia/UE** (ADR-010); per le persone in Uganda
la domanda 6 del fascicolo dice se serve un secondo parere.

**Cosa gli si manda** (tutto è già pronto, niente da scrivere):

1. `docs/REVISIONE_LEGALE_PRIMO_INCONTRO.md` — il fascicolo: cosa rivedere, sei divergenze, il testo
   dei permessi, sei domande, la tabella d'esito da compilare;
2. `documentation/05-legale/informativa-privacy.md` e `termini-d-uso.md`;
3. `docs/ADR/057-chi-sei-l-arruolamento-che-chiede-lui.md` e `docs/ADR/133-il-link-d-ingresso-monouso.md`.

**Messaggio pronto** (da adattare nel tono, non nei fatti):

> Buongiorno, le chiedo una revisione di un'informativa privacy e di una schermata di consenso
> per un prodotto in fase di prova con persone esterne. Tratta voce e volto (dati biometrici) in
> ambito domestico, con fornitori di modelli in USA tramite un intermediario. Le allego un fascicolo
> con le domande precise, il testo delle pagine e le decisioni tecniche già prese: **le sei
> divergenze tra le pagine e il comportamento reale sono già elencate** e non vanno cercate. Mi
> servono: un parere sulle sei domande, le modifiche richieste ai testi, e se le prove con cinque
> adulti possono partire e a quali condizioni. La prova non parte prima del suo esito.

**Chiuso quando:** la tabella di §6 del fascicolo ha **nome, titolo, data ed esito** compilati dal
revisore, e le modifiche richieste sono applicate (le applico io, dietro sua indicazione).

## 3. Chi conduce e chi partecipa — lo decide il proprietario

**Chi decide:** il proprietario. Lo tengo aperto: è la domanda 2 di §9 della spec.

### 3.1 Chi conduce

La scheda (`SCHEDA_OSSERVAZIONE_PRIMO_INCONTRO.md`) è scritta per chi conduce. Il profilo:

- **non è chi ha costruito UGO**: chi lo conosce suggerisce senza accorgersene (la scheda §1 lo
  vieta: le consegne si leggono, mai riformulate);
- sa **tacere** quando la persona è bloccata, e annotare invece di aiutare;
- legge la scheda **prima** e fa una sessione di prova sul telefono di chi conduce (§2 della scheda),
  non su quello del partecipante la prima volta.

**Da compilare:** `conduce: ______________________` · `data in cui legge la scheda: ____________`.

### 3.2 I cinque partecipanti — i criteri, non i nomi

Cinque persone **diverse tra loro** (la prova misura «su quante su cinque», quindi non si
scelgono i facili):

| Criterio | Perché |
|---|---|
| **Fuori dallo studio** e senza averlo mai visto | È il testo della card; chi lo conosce non conta |
| **Maggiorenni** | `is_minor` ferma il riconoscimento a monte: con un minore la prova non misura il caso reale e il consenso è un altro |
| Telefono **proprio**, con rete propria | La scheda §1: è il percorso vero |
| Almeno **un iPhone e un Android** `[PROPOSTA]` | Il percorso e i permessi cambiano; il universal link iOS non è mai stato provato |
| Non tecnici, almeno tre su cinque `[PROPOSTA]` | Il bersaglio è chi riceve la creatura in regalo |
| **Volontari, informati prima** di cosa si tratta e che si registra solo con consenso scritto | Scheda §1, e il fascicolo legale |

`[PROPOSTA]` = mia, da confermare. **Nei file del progetto i partecipanti sono P1…P5**: niente
nomi, email o telefoni nel repo (regola 6, e le sessioni sono dati personali).

| Partecipante | Telefono (iOS/Android) | Sessione (data) | Giorno dopo (data) | Consenso scritto sì/no |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

### 3.3 Dopo ogni sessione `[PROPOSTA]`

Voce e volto di una persona esterna sono stati trattati. **Proposta**, da far confermare al
revisore: a prova finita (non prima del «giorno dopo») la **creatura di prova** si butta, una per
persona, e il partecipante viene avvisato di quando. **Correzione (2026-11-29):** qui avevo scritto
che bastasse il pulsante «dimentica». **Non è provato e probabilmente non basta**: cancella un
*essere* e le impronte ignote, non i messaggi di chi ha solo parlato. Il dettaglio, e la prova a
secco che serve prima della prima sessione, sono in `SCHEDA_OSSERVAZIONE_PRIMO_INCONTRO.md` §7.

**Chiuso quando:** conduttore nominato, cinque partecipanti con data di sessione e del «giorno
dopo» nella tabella, e il revisore ha dato il via.

## 4. Cosa posso fare io mentre aspettano

- **Quando mi dai i dati del titolare:** sostituisco i segnaposto e verifico che non ne resti nessuno.
- **Quando il revisore risponde:** applico le modifiche ai testi e allineo schermata, informativa e
  fascicolo.
- **Quando c'è il conduttore:** preparo il kit della sessione dalla scheda (consegne, tempi, modulo di
  consenso da far rivedere) e provo il percorso su un dispositivo di prova prima del partecipante.

**Quello che non faccio:** nominare un revisore o un conduttore, trovare i partecipanti, o
dichiarare chiusa una revisione che nessuno ha firmato.
