# ADR-143 — L'offerta imprese: risposte da documenti approvati, con fonte

**Stato: PROPOSTA** (UGOMKT-23). **Non diventa «Accettata» finché UGOMKT-2 non decide se il mercato B resta**: la card
è bloccata da quella decisione. Tocca [ADR-051](./051-la-reception.md) (nuova superficie pubblica, solo per la fase 2)
e [ADR-054](./054-il-gosino-sa-il-lavoro-del-cliente.md) (le fonti).

## Contesto

Nel re-test le imprese chiedono quattro cose: rispondere dove i clienti già scrivono (WhatsApp), un tono sobrio,
risposte **solo da documenti approvati con citazione**, e un conto mensile delle domande chiuse da sole. Oggi la chat del
cliente (`customerChatService`) risponde da tutto ciò che è stato indicizzato (repo, **email**, documenti), mette i
blocchi nel prompt come `[tipo ref]` e **non impone né verifica nessuna citazione**. Non esiste un «documento approvato».
WhatsApp non esiste nel codice, e UGO non invia email (ADR-054).

## Decisione (proposta)

1. **A fasi.** Il nucleo, indipendente dal canale (documenti approvati, citazione verificata, guardia sanitaria,
   resoconto), si costruisce sulla reception web che c'è e serve anche se B non resta. L'adattatore WhatsApp si fa solo
   dopo UGOMKT-2 e con un pilota (UGOMKT-16).
2. **Fonti in «modalità impresa»: solo documenti caricati e approvati dal titolare.** Email e repo non rispondono: la
   posta è dato personale allo stato puro, e «da documenti approvati» non è vero se si risponde da una casella.
   Un documento modificato **perde l'approvazione**.
3. **La citazione la costruisce il server, non il modello.** Il modello segna `[[fonte:N]]`; `verifyCitations`
   (`packages/memory/src/citation.ts`, pura) scarta ogni marcatore che non corrisponde a un blocco letto e ricostruisce
   la riga «Fonte: titolo, sezione». Una risposta **senza una fonte valida non esce**: si passa a una persona.
4. **Guardia sanitaria prima del modello e del salvataggio.** `detectHealthSignals` (pura): se scatta, nessuna chiamata
   al provider, nessun testo salvato (solo il conteggio), passaggio a una persona. **Non è una garanzia**: un falso
   negativo passa e un falso positivo (la domanda sugli allergeni di un negozio) si ferma inutilmente; nel dubbio si
   ferma. Il DPA non deve prometterla come assoluta. Gli ambulatori restano fuori dal primo lotto.
5. **«Chiusa da sola» ha una sola definizione**: risposta con almeno una fonte valida **e** nessun ticket dello stesso
   cliente entro la finestra (da fissare coi primi pilota). Il resoconto (`monthlyReport`, pura) conta e basta:
   mai il testo di una domanda né l'id di una persona. Sta nella reception (pagina «Resoconto») e in PDF; **nessuna
   capacità di invio nuova** (SMTP o WhatsApp sarebbero un ADR a parte e un sub-responsabile in più).
6. **Il tono non si configura** (regola 13). Un'istruzione fissa «stile reception, sobrio» per le case di tipo impresa
   (il blocco dinamico di ADR-128, senza toccare il prefisso cached) più il carattere del gosino da lavoro assegnato.
   Una vera «linea da lavoro» è dell'allevamento fondatore (orizzonte 6): non esiste oggi.
7. **WhatsApp (fase 2)**: l'API Cloud di Meta, diretta (un sub-responsabile in meno di Twilio). Il webhook atterra
   nella **reception** (mai su soul), verifica `X-Hub-Signature-256` a tempo costante, è idempotente per id messaggio e
   inoltra a soul con la doppia credenziale. Il numero di telefono è PII: hash + valore cifrato, mai nei log.

## Cosa è fatto e cosa NON è fatto (stato di questo ADR)

**Fatto e provato** (Postgres vero dove c'è un database): le tre funzioni pure (citazione, guardia, resoconto); la migrazione
`0070` (`customer_documents.approved_at`, `customers.answer_mode`, `customer_question_events`, `monthly_reports`, con RLS
di casa); il recupero ristretto ai documenti approvati (`searchCustomerChunksByVector`, con **mutazione verificata**: tolto il
filtro, 3 test cadono); il percorso «modalità impresa» nel servizio di chat (guardia prima di tutto, poi recupero, poi
modello, poi verifica); approvazione/revoca che alza `knowledge_epoch`; modalità per cliente; il job del resoconto (un tick
ogni sei ore, idempotente); la pagina «Il resoconto» nella reception e il riquadro nel pannello; l'export GDPR dei nuovi dati.

**NON fatto**:
- **Il ramo «risposta con fonte» col modello vero** non è provato in locale (serve una chiave OpenRouter valida): il percorso
  è in codice, e i rami che non chiamano il modello (guardia sanitaria, nessun documento che risponda) sono provati.
- **La soglia di somiglianza** (`APPROVED_MIN_SIMILARITY = 0.45`) è **un valore proposto, non misurato**.
- **La finestra di tre giorni** per «chiusa da sola» è proposta, non misurata.
- **Niente PDF del resoconto** e **niente invio** (email o WhatsApp): si apre nella reception.
- **Canale WhatsApp**: solo le parti pure (`apps/reception/lib/whatsapp.ts`: firma HMAC, sfida di verifica, lettura dei
  messaggi di testo). **Mancano** la rotta del webhook, l'associazione numero → cliente (sotto RLS chiede una policy di
  risoluzione fra case, come per i token del cliente: da progettare, non da improvvisare), l'invio della risposta e
  l'idempotenza per id messaggio nel database. Nessun pilota, nessun account Meta.
- **DPA**: solo `docs/DPA_IMPRESE_BOZZA.md`, per un revisore; «pronto» no.
- «Nessun dato sanitario» come garanzia non è dimostrabile da codice.
- Una **linea da lavoro** per il tono non esiste; il tono sobrio è un'istruzione fissa nel blocco dinamico.
- **Cache spenta** in modalità impresa: una risposta ricordata sopravviverebbe alla revoca di un documento. Costo: una chiamata
  in più per domanda ripetuta.
- Una domanda fermata dalla guardia **non conta nella quota oraria** (non salva nessun messaggio): l'abuso grezzo lo ferma il
  pre-filtro della reception (ADR-051).

## Alternative scartate

- **Chiedere al modello di scrivere la citazione**: una citazione inventata sembrerebbe vera.
- **Rispondere da tutte le fonti con citazione**: la posta indicizzata diventerebbe una fonte «approvata» di fatto.
- **Twilio per WhatsApp**: sandbox ufficiale comodo, ma un sub-responsabile in più e un costo a messaggio.
- **Una manopola di tono per impresa**: contraria alla regola 13.
- **Aspettare tutto UGOMKT-2 senza costruire niente**: il nucleo migliora la reception esistente anche senza B.

## Conseguenze (quando sarà accettata)

- Migrazione additiva (`approved_at`/`approved_by` sui documenti, tabella del resoconto); `ops/jobs/tests` da aggiornare.
- `apps/reception` da ricostruire e ridistribuire solo con la fase 2; `apps/face` non toccato.
- Nuovo fornitore (Meta) e nuovo sub-responsabile nel DPA.
