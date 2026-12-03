---
title: "Bozza di valutazione d'impatto (DPIA) e di registro dei trattamenti"
description: "UGOMKT-11: bozza di valutazione d'impatto (art. 35 GDPR) e di registro delle attività di trattamento (art. 30) per il primo incontro con UGO. Preparata da chi ha costruito il sistema, non da un avvocato: serve a far partire la revisione, non la conclude."
version: "0.1.0-bozza"
last_updated: "2026-11-30"
author: "Senior Principal Engineer & Privacy Officer"
---

# Bozza di DPIA e di registro dei trattamenti

**Cos'è, e cosa non è.** Una prima stesura, **proporzionata**, della valutazione d'impatto che il
parere preliminare ritiene probabile (C8) e del registro che il mandato di rappresentanza impone di
consegnare al rappresentante (`BOZZA_MANDATO_RAPPRESENTANTE_UE.md` §5.2). **Non è firmata, non è
una valutazione conclusa e non è un parere legale.** Gli articoli sono citati a memoria
(`[NON VERIFICATO]`). Tutto ciò che descrive il comportamento del sistema viene dal codice o
dall'informativa ed è marcato `[CODICE]` o `[PAGINA]`; i giudizi sui rischi sono miei e restano
`[IPOTESI]` finché non li conferma chi ha titolo.

**Perché una DPIA, secondo me** `[NON VERIFICATO]`: si trattano dati biometrici (impronta del volto),
in casa delle persone (domicilio, quindi anche persone che non hanno scelto il servizio), con una
tecnologia nuova (compagno artificiale conversazionale) e con interessati che possono essere
vulnerabili (minori non indicati). Sono criteri che di norma la fanno ritenere necessaria.

**Quando.** Prima di distribuire. Per le 5 sessioni è utile averla in bozza: il revisore può dire se
serve già prima.

**Non firmare, non pubblicare.** Il titolare del trattamento firma una DPIA vera; qui il campo resta
vuoto.

## 1. Descrizione del trattamento

### 1.1 Cosa fa il sistema

UGO è una creatura artificiale con cui si conversa a voce, su un telefono o un dispositivo, che
ricorda ciò che le si dice. Una notte la creatura «sogna»: un passo del sogno rilegge la giornata e
scrive ricordi, diario e desideri (frasi da dire il giorno dopo) `[CODICE]`.

### 1.2 Dati e interessati

| Interessato | Dati | Origine | Cifratura / forma |
|---|---|---|---|
| Utente (chi ha la casa) | conversazioni, ricordi, diario, trascrizioni di ciò che dice | conversazione a voce o testo | testi cifrati a riposo, AES-256-GCM `[PAGINA]` |
| Utente | email del proprietario della casa | registrazione | usata per mandare il link `[PAGINA]`; **come sia conservata non l'ho verificato** `[NON VERIFICATO]` |
| Utente | voce e volto, **se insegnati** | arruolamento | embedding biometrici come ciphertext in `bytea`, mai colonne vettoriali (ADR-016) `[CODICE]` |
| Persona che passa | ritaglio di un volto sconosciuto → **impronta cifrata, senza nome, 30 giorni** | fotocamera accesa | cifrata; il ritaglio va a soul, non il video `[PAGINA]` `[CODICE]` |
| Persona che parla in casa | ciò che dice entra nei ricordi come testo | microfono acceso | cifrato; può contenere categorie particolari `[PAGINA]` |
| Qualunque | indirizzo IP di chi tenta di entrare (limite 5 al minuto) | accesso web | `[PAGINA]` |
| Chi entra col link | link d'ingresso monouso (solo SHA-256), quando emesso e usato | invito | solo impronta `[PAGINA]` |
| Utente e sistema | registro delle azioni (chi ha fatto cosa, mai il contenuto) | automatico | senza contenuti `[PAGINA]` |

**Categorie particolari** (art. 9) `[NON VERIFICATO]`: il volto usato per riconoscere; e, a voce,
salute, religione, convinzioni, vita privata, che entrano nei ricordi.

**Minori:** `is_minor`, `no_vision` e `no_audio` fermano il riconoscimento **prima** di codificare
(ADR-016) `[CODICE]`; ma un minore **non indicato** è trattato come uno sconosciuto qualunque `[PAGINA]`.

### 1.3 Flussi e fornitori

| Fornitore | Cosa riceve | Dove | Nota |
|---|---|---|---|
| Hetzner (S3) | audio, foto, backup, cifrati | UE | `[PAGINA]` |
| OpenRouter e i modelli che sceglie (DeepInfra, Azure, Parasail, DigitalOcean) | testo per le risposte, frasi da dire, testo dei ricordi da indicizzare, foto inviate | USA e altri | `data_collection: deny` e `zdr` nella richiesta del sogno `[CODICE]` (`ops/jobs/src/ugo_jobs/batch.py`); per la chat in soul non l'ho riletto; la dettatura **non** ha «nessuna conservazione» `[PAGINA]` |
| OpenAI (via OpenRouter) | l'audio di ciò che si dice (dettatura) | USA | senza addestramento, **ma la nessuna conservazione non è garantita** `[PAGINA]` |
| ElevenLabs (via OpenRouter) | le frasi che UGO dice | USA | `[PAGINA]` |
| Resend | email del proprietario, link | USA | `[PAGINA]` |

**Accesso dall'Uganda:** il titolare è in Uganda, e i dati stanno su server UE gestiti dalla società.
Cosa può leggere chi, **non l'ho descritto**: è una domanda aperta (pacchetto A3) `[NON VERIFICATO]`.

### 1.4 Conservazione `[PAGINA]`

Codice di abbinamento 10 min · link via email 15 min · link d'ingresso 24 h · impronta di volto
sconosciuto **30 giorni dall'ultimo passaggio** · accesso dal web 30 giorni · chiave di dispositivo
finché non revocata · audio originali 90 giorni · backup 30 giorni · conversazioni e ricordi finché
esiste la casa o finché non si chiede di dimenticarli.

## 2. Necessità e proporzionalità

| Domanda | Risposta (provvisoria) |
|---|---|
| Lo scopo è determinato? | Far funzionare il compagno (contratto, art. 6.1.b) `[PAGINA]`. Per la biometria dell'utente: consenso esplicito (art. 9.2.a) `[PAGINA]`. Per **sconosciuti**: **non c'è consenso**, e l'ADR-057 lo dice `[CODICE]` |
| I dati sono minimi? | Il ritaglio è 112×112, non il video; l'impronta non ha nome; i log non hanno contenuti `[CODICE]` `[PAGINA]`. Ma i ricordi conservano **tutto** ciò che si dice, comprese categorie particolari `[IPOTESI]` |
| La conservazione è proporzionata? | 30 giorni per l'impronta di uno sconosciuto è un tetto dichiarato e applicato `[CODICE]`; la base giuridica per tenerla è la domanda B1 `[NON VERIFICATO]` |
| Gli interessati possono esercitare i diritti? | Esporta e dimentica sono pulsanti; il resto per email. **Per lo sconosciuto non c'è un modo di cancellare «la sua» impronta** (non ha nome): si cancellano tutte quelle della casa `[PAGINA]` |
| I trasferimenti sono coperti? | Verso gli USA: clausole standard o Data Privacy Framework dei fornitori `[PAGINA]`; dall'Uganda: **da definire** `[NON VERIFICATO]` |

## 3. Rischi per i diritti e le libertà (bozza)

Valutazione **qualitativa**, senza punteggi inventati: per ciascun rischio, cosa può andare male, per
chi, e cosa c'è già. La gravità e la probabilità le dà chi ha titolo.

| # | Rischio | Per chi | Già in atto | Manca |
|---|---|---|---|---|
| R1 | **Volto di una persona che passa conservato senza consenso** come dato biometrico | persone che passano da casa, anche **partecipanti** alle sessioni | scadenza 30 giorni, cancellazione dal pannello, interruttori `no_vision` | base giuridica o **opt-in sul «sì»** (nota decisione 2, non costruito) |
| R2 | **Minore non indicato** trattato come sconosciuto, impronta tenuta | minori | `is_minor` se indicato | nessuna impronta senza un adulto che l'ha chiesta |
| R3 | **Categorie particolari dette a voce** che entrano nei ricordi | utenti e persone presenti | cifratura; avviso nell'informativa | consenso o avviso al primo ingresso nel tema |
| R4 | **Persone che non sono utenti** (ospiti, familiari) sorvegliate in casa, senza saperlo | ospiti | sezione «Chi passa da casa»; interruttori a monte (`no_vision`, `no_audio`) | informazione a chi passa (art. 14) |
| R5 | **Trasferimento verso USA e verso l'Uganda** | tutti | clausole dei fornitori; server UE | base per l'accesso dall'Uganda; nessuna conservazione sulla dettatura |
| R6 | **Accesso non autorizzato a una casa** (link d'ingresso, chiavi) | utenti | link monouso 24 h, solo impronta, 5 tentativi al minuto, audit senza segreto | recupero del token non trovato `[NON VERIFICATO]` |
| R7 | **Ricordi inventati o scorretti** su una persona (il modello inventa percezioni) | persone di cui si «ricorda» | il sogno è un passo separato; i ricordi si cancellano da pannello | misura di quanto succede; **non misurato** |
| R8 | **Dato che non si riesce a cancellare davvero**: backup (30 giorni), audio (90), log, fornitori | partecipanti alle sessioni | oblio sul database; scarto della casa di prova solo nel test | procedura provata su un server di prova (piano, fase 1.3) |
| R9 | **Titolare e rappresentante coincidono** (la stessa persona) | interessati UE | nessuno | parere del revisore, eventuale servizio esterno |

## 4. Misure già in atto `[CODICE]` `[PAGINA]`

- Cifratura a riposo AES-256-GCM per testi e trascrizioni; chiave separata dal database.
- Impronte biometriche come ciphertext in `bytea`, mai colonne vettoriali (ADR-016).
- Interruttori a monte `is_minor`, `no_vision`, `no_audio` che fermano la pipeline **prima** di codificare.
- Codici, link e chiavi salvati solo come impronta SHA-256.
- Log senza testi, email né chiavi (regola 6); audit senza contenuti.
- Limite di tentativi, scadenze, link monouso.
- Pulsanti «esporta» e «dimentica» sul muso e sul pannello.
- Il budget guard e la tracciatura di ogni chiamata a pagamento.

## 5. Misure proposte (non costruite, da decidere)

1. **Impronta del volto solo dopo un «sì»** (R1, R2).
2. **Consenso scritto o camera spenta** nelle sessioni (R1), come da scheda.
3. **Una casa di prova per persona, buttata intera** a fine prova, provata a secco (R8).
4. **Avviso al primo ingresso nel tema** per le categorie particolari (R3), se il revisore lo chiede.
5. **Recupero del token** o gesto per copiarlo con avviso forte (R6).
6. **Misurare** quanto spesso il sogno scrive ricordi sbagliati (R7): oggi non lo so.

## 6. Conclusione provvisoria

**Non è una conclusione.** Con i rischi R1, R2 e R5 aperti, la mia lettura è che **le sessioni con
camera accesa e persone in Italia non dovrebbero partire** senza la risposta del revisore sulla
base del volto e sull'accesso dall'Uganda. Con la camera spenta il rischio R1 e R2 sparisce per le
sessioni, ma restano gli altri. Il rischio residuo lo valuta e lo firma chi ha titolo.

**Firma del titolare:** ........................ **Data:** ...........
**Parere del DPO/revisore:** ........................

---

## Appendice. Bozza di registro delle attività di trattamento (art. 30)

Titolare: OMEGA NODES COMPANY LIMITED, Kampala (Uganda) · Rappresentante UE: `[ ditta: dati da compilare, mandato non firmato ]` · Contatto privacy: privacy@omeganodes.ai.
Una riga per trattamento. `[NON VERIFICATO]` se il contenuto richiesto dall'art. 30 è completo.

| # | Trattamento | Finalità | Interessati | Categorie di dati | Destinatari | Trasferimenti | Conservazione | Misure |
|---|---|---|---|---|---|---|---|---|
| T1 | Conversazione e memoria | Servizio | Utenti | Testi, trascrizioni, ricordi, diario | OpenRouter e i modelli, ElevenLabs | USA (clausole/DPF); Uganda `[DA DEFINIRE]` | Finché esiste la casa | Cifratura AES-256-GCM, log senza contenuti |
| T2 | Dettatura | Trascrivere la voce | Chi parla | Audio | OpenAI via OpenRouter | USA, **senza «nessuna conservazione»** | Audio 90 giorni | Senza addestramento |
| T3 | Riconoscimento del volto dell'utente | Riconoscere chi parla | Utenti che l'hanno insegnato | Embedding biometrico | Nessuno esterno | Server UE | Finché non revoca | Ciphertext `bytea`, interruttori a monte |
| T4 | Impronta di volto sconosciuto | Sapere se qualcuno è tornato | Chi passa | Impronta cifrata senza nome | Nessuno esterno | Server UE | 30 giorni dall'ultimo passaggio | Cifrata, cancellabile dal pannello `[BASE GIURIDICA: aperta, domanda B1]` |
| T5 | Accesso e dispositivi | Sicurezza | Utenti, invitati | Link, chiavi (SHA-256), IP | Resend (email) | USA (Resend) | 24 h / 30 giorni / finché non revocato | Solo impronta, 5 tentativi al minuto |
| T6 | Registro delle azioni | Accountability | Utenti | Chi ha fatto cosa | Nessuno | Server UE | `[ da definire ]` | Senza contenuti |
| T7 | Archivio e backup | Conservazione | Utenti | Audio, foto, backup cifrati | Hetzner | UE | Audio 90 giorni, backup 30 | Cifrati |

**Cosa manca al registro:** la durata del registro delle azioni (T6), i nomi dei responsabili
secondo gli accordi vigenti, i riferimenti ai contratti dei fornitori (che non ho letto), e ciò che
il rappresentante deve poter mostrare a un'autorità (mandato §4.2c).

## Cosa questa bozza non fa

- Non è una DPIA conclusa né firmata; i giudizi su rischi e proporzionalità sono miei.
- Non legge i contratti dei fornitori, non verifica le garanzie di conservazione che dichiarano.
- Non valuta l'accesso dall'Uganda: non l'ho descritto, e il sistema non lo dice.
- Non verifica se UGO inferisca emozioni della persona (regolamento sull'IA): `[NON VERIFICATO]`.
- Non sostituisce il parere del revisore, né il registro vero quando il titolare lo adotta.
