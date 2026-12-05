---
title: "Accordo sul trattamento dei dati (art. 28 GDPR) — BOZZA per l'offerta imprese"
description: "Bozza di lavoro per il revisore: NON è consulenza legale e NON è pronto. Elenca cosa deve dire, cosa il codice fa davvero, e cosa non è provato."
version: "0.1.0-bozza"
last_updated: "2026-12-05"
author: "Senior Principal Engineer & Privacy Officer"
---

# DPA art. 28 — bozza (UGOMKT-23, criterio 4)

**Stato: bozza tecnica per un revisore legale qualificato. Non è pronta, non è firmabile, non è consulenza legale.**
Il criterio della card dice «DPA art. 28 pronto»: **non lo è e non può esserlo da codice**. Serve chi la rivede (come per le
bozze di UGOMKT-8 e UGOMKT-11). Ciò che segue dice cosa il sistema fa davvero, così che il revisore scriva su fatti.

## 1. Ruoli (da confermare dal revisore) `[NON VERIFICATO]`

- **Titolare**: l'impresa cliente, per i dati dei **suoi** clienti finali che scrivono alla reception.
- **Responsabile**: chi gestisce l'installazione UGO per conto dell'impresa. **Da stabilire chi sia** (i dati della ditta e della
  società non sono in questo repository: D1-D7 del mandato UE).
- **Sub-responsabili**: vedi §4.

## 2. Oggetto, durata, finalità, dati (art. 28, par. 3) — cosa fa il codice

| Voce | Fatto verificabile nel codice |
|---|---|
| Finalità | Rispondere a domande dei clienti finali **solo da documenti approvati dal titolare**, con la fonte (ADR-143). |
| Categorie di dati | Testo delle domande e delle risposte (cifrato a riposo, AES-256-GCM, regola 6); titolo dei documenti (cifrato); esiti e conteggi del resoconto (**senza testo**). |
| **Dati sanitari** | **Esclusi per contratto** (ambulatori fuori dal primo lotto) **e ridotti per codice**: una guardia (`detectHealthSignals`) ferma le domande con segnali ovvi **prima** del modello e **prima** del salvataggio. **Non è una garanzia**: falsi negativi possibili e dichiarati; il DPA **non deve** promettere l'assenza assoluta. |
| Istruzioni documentate | Le risposte escono solo dai documenti che il titolare approva; la modalità si sceglie per cliente. |
| Cancellazione | L'oblio del cliente cancella messaggi, ticket, documenti (anche dal bucket) e chunk (ADR-093). I resoconti sono aggregati senza testo. `[ritenzione di eventi e resoconti: da decidere col revisore]` |
| Portabilità | L'export della casa include eventi e resoconti (solo numeri). |
| Misure di sicurezza | Cifratura a riposo; niente PII né contenuti nei log; isolamento per casa (RLS); container non-root; nessuna porta di database pubblicata. |
| Audit | `audit_log` senza PII: approvazione di documenti e cambio di modalità sono atti registrati. |

## 3. Cosa il codice NON garantisce (il revisore deve saperlo)

- **Nessuna verifica indipendente dell'assenza di dati sanitari.** Un cliente finale può scrivere una frase di salute senza parole
  riconosciute e il testo arriverebbe al modello e sarebbe salvato.
- **La soglia di somiglianza non è calibrata** (serve la misura sul modello di embedding vero): la qualità del «passa a una
  persona» è non misurata.
- **Il canale WhatsApp non esiste ancora**: ogni voce su Meta qui sotto è **ipotetica**.

## 4. Sub-responsabili — da compilare e verificare `[NON VERIFICATO]`

| Soggetto | Per cosa | Cosa risulta dal codice |
|---|---|---|
| OpenRouter e i fornitori di modelli dietro | Generazione delle risposte e embedding | Richieste con `zdr: true` e `data_collection: "deny"`; **quali fornitori e dove** non è nel repository. |
| Fornitore dell'hosting e del bucket dei documenti | Calcolo, database, file | Hosting dedicato (ADR-017) e un bucket compatibile S3 (`S3_BUCKET_DOCS`): **fornitore e sede da indicare**. |
| Meta (WhatsApp Business) | Solo se il canale WhatsApp viene attivato | **Non attivo.** Trasferimento extra-UE e clausole da valutare. |

## 5. Questioni aperte per il revisore

1. Chi è il responsabile e con quale soggetto giuridico si firma.
2. Trasferimenti verso Paesi terzi (fornitori di modelli, Meta) e relative garanzie.
3. Ritenzione di eventi e resoconti; e di una conversazione dopo la fine del rapporto.
4. Come dire onestamente che la riduzione dei dati sanitari non è assoluta.
5. Obblighi di trasparenza verso i clienti finali (informativa, AI Act art. 50) — vedi `REVISIONE_LEGALE_PRIMO_INCONTRO.md`.
