# docs/finance — il costo reale per gosino

**Stato (2026-12-01): `numbers.json` e `CFO.md` NON esistono.** Si generano solo da un database vero. L'istanza di casa è stata letta il 2026-12-01 ed è **vuota**: 0 righe di spesa, 0 messaggi, nessun sogno, e `OPENROUTER_API_KEY` non impostata (mai usata con un modello vero). **Il proprietario ha confermato (2026-12-01) che nemmeno il database di produzione contiene dati reali**: oggi non esiste nessuna spesa vera da misurare, in nessuna istanza. La misura può farsi solo dopo che UGO è stato usato con un modello vero (chiave OpenRouter impostata, conversazioni vere). Non si scrivono a mano e non si copiano le stime di PROGETTO §6: una stima non è un dato.

## Strada A: l'istanza vera non ha ancora questa CLI (la query di sola lettura)

Chi ha accesso al database dell'istanza vera esegue **una** query di sola lettura, `aggregati.sql`, con la connessione dell'owner. L'uscita è un solo JSON: mesi, modelli, costi e giorni, con **id anonimi** (`g1`, `a1`…); nessun nome, messaggio o contenuto.

```bash
PGOPTIONS='-c default_transaction_read_only=on' \
  psql -U <owner> -d <database> -q -At -f docs/finance/aggregati.sql > aggregati.json
pnpm --filter soul ugo cost-report --reale --aggregati aggregati.json > docs/finance/numbers.json
pnpm --filter soul ugo cfo --numeri docs/finance/numbers.json > docs/finance/CFO.md
```

- In un contenitore Docker: `docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on' <contenitore-db> psql -U <owner> -d <database> -q -At < docs/finance/aggregati.sql > aggregati.json`.
- Quanti mesi: il numero in cima alla query (`6::int as mesi`, da 1 a 24). Il «giorno» è quello del database.
- Il comando legge il file senza toccare nessun database. **Servono le stesse variabili d'ambiente dell'istanza** che ha prodotto gli aggregati (`OPENROUTER_CHAT_MODEL`, `OPENROUTER_TTS_MODEL`, `OPENROUTER_EMBED_MODEL`, `OPENROUTER_STT_MODEL`, `OPENROUTER_VISION_MODEL`, `UGO_DAILY_BUDGET_USD`): la categoria si ricava dal modello e il tetto di processo vale per le case senza un tetto proprio. Se non le imposti valgono i default, e un modello diverso finisce in «altro».
- Provata su Postgres vero: la query e il codice che legge il database danno **gli stessi numeri**, e sotto `ugo_app` la query dichiara `connectionIsOwner: false` (il file esce «non misurato»).

## Strada B: l'istanza ha già questa CLI

Dalla radice del repo, con la connessione dell'**owner** del database (non `ugo_app`: senza `FORCE ROW LEVEL SECURITY` solo l'owner vede tutte le case):

```bash
pnpm --filter soul ugo cost-report --reale --mesi 6 > docs/finance/numbers.json
pnpm --filter soul ugo cfo --numeri docs/finance/numbers.json > docs/finance/CFO.md
```

- `--reale` è un'**attestazione**: dici che il database è quello di un'istanza vera, non di prova. Senza, il file porta `"measured": false` e il CFO si rifiuta di leggerlo.
- Anche con `--reale`, il file è `"measured": false` se la connessione non è quella dell'owner o se non c'è nessuna riga di spesa. Il motivo è scritto in `unmeasuredReasons` e su stderr.
- Il file non contiene id di case né di creature: solo conteggi e cifre aggregate.
- Valuta: **dollari** (`cost_usd`, come lo dichiara il fornitore).

## Cosa dice e cosa no

- Dice: media, mediana, 90° percentile e massimo del costo per **gosino-mese**; quota per categoria (chat, voce, embedding, dettatura, visione, altro); quanto del tetto giornaliero × 30 usa una casa; quante case toccano il tetto troppo spesso.
- Il **ricavo atteso e la redditività** si calcolano **per casa** dal listino nel database (ADR-135), non da un file: prezzo del piano (IVA esclusa), stato dell'abbonamento e cambio. Il ricavo è **atteso, non incassato** (nessun pagamento esiste); il costo è il solo costo variabile dei modelli, quindi la redditività è **sovrastimata**. Senza piano o senza cambio il CFO scrive «non calcolato» e perché.
- Conta le case per **stato di abbonamento** (`none`, `trial`, `active`, `suspended`, `cancelled`), quante hanno un **budget mensile**, quante l'hanno esaurito o lo esauriscono a questo ritmo (una **stima**, non una garanzia), e quanti avvisi sono spenti o ristretti agli abbonamenti attivi. Lo stato dell'abbonamento è una **configurazione amministrativa, non la prova di un pagamento**. I campi (`subscriptions`, `budgets`, `warning`) sono opzionali: un `numbers.json` scritto prima si legge ancora. Nessuna etichetta di piano esce nel file (è testo libero).
- Il **sogno** usa il modello della chat: nel registro è indistinguibile, e sta sotto «chat».
- Un gosino-mese è un gosino con almeno una chiamata nel mese. Sotto 3 gosino-mesi il CFO scrive «campione insufficiente».

## Listino, cambio e margine: nel database (ADR-135)

Prezzi e cambio **non stanno più in un file** (ADR-134 è superata): vivono nel database, dove il server li legge per
mostrare il margine di una casa, e li gestisce **solo l'operatore** dal pannello (pagina **I conti**).

- **Listino** (`subscription_plans`): codice, nome, prezzo mensile **per casa, IVA esclusa**, attivo o no. Un piano non si cancella: si disattiva. Parte **vuoto**: nessun prezzo è precreato, li decide l'operatore.
- **Cambio** (`exchange_rates`): euro per 1 dollaro, con il giorno a cui si riferisce e la fonte. Si scrive **a mano** oppure si chiede alla **BCE** (pulsante «Aggiorna dalla BCE»: una GET pubblica senza chiave e senza dati di casa, solo quando l'operatore la chiede). È il tasso di **riferimento**, non un prezzo di mercato. Si aggiunge e non si riscrive: la storia resta.
- **Margine di una casa** (pannello, solo operatore): ultimo mese **completo** (il numero da guardare) e mese in corso **proporzionato ai giorni trascorsi**, senza estrapolare (ADR-136), con il piano, il cambio e la sua età. Il proprietario di una casa **non** lo vede.
- **Ricevute** (`subscription_receipts`, solo operatore): ciò che l'operatore **registra** come ricevuto da una casa, per mese coperto, **IVA esclusa**. **«Incassato» vuol dire registrato dall'operatore: nessuna banca lo verifica.** Solo inserimenti: un errore si corregge con uno **storno**. Il numero di documento è facoltativo e **solo un numero** (lettere, cifre, / _ -): mai nomi, IBAN o dati di carta. Quanto a lungo conservarle lo decide il commercialista.
- **Cambio giorno per giorno**: la spesa di ogni giorno si converte con il tasso in vigore **quel giorno** (l'ultimo con data ≤ quel giorno), dalla storia salvata. I giorni prima del primo tasso usano il primo e vengono contati; il report dice quanto era vecchio il tasso più vecchio usato. È un tasso di **riferimento**: la precisione dipende da quanto spesso lo aggiorni.
- **`numbers.json`**: sezione opzionale `commercial` (ricavo atteso, costo variabile, redditività, case in perdita, margine per casa come minimo / mediana / massimo, cambio). `aggregati.sql` esce con il **prezzo** del piano di ogni casa, la **storia dei tassi** e le **ricevute per casa anonima, mese e tipo** (solo il totale), **mai** il codice né il nome del piano, né il numero di documento di una ricevuta.
- **Anche con piani e cambio il margine non esce finché `numbers.json` non è misurato**: il CFO rifiuta i numeri non misurati.
