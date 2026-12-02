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
- **Non dice** il margine: servono `pricing.monthlyPriceEur` e `pricing.eurPerUsd`, che oggi **non sono configurati** (margine in attesa di configurazione commerciale). Quando qualcuno li decide, si scrivono nel file e il CFO li usa. Nessun ricavo o redditività è calcolato.
- Conta le case per **stato di abbonamento** (`none`, `trial`, `active`, `suspended`, `cancelled`), quante hanno un **budget mensile**, quante l'hanno esaurito o lo esauriscono a questo ritmo (una **stima**, non una garanzia), e quanti avvisi sono spenti o ristretti agli abbonamenti attivi. Lo stato dell'abbonamento è una **configurazione amministrativa, non la prova di un pagamento**. I campi (`subscriptions`, `budgets`, `warning`) sono opzionali: un `numbers.json` scritto prima si legge ancora. Nessuna etichetta di piano esce nel file (è testo libero).
- Il **sogno** usa il modello della chat: nel registro è indistinguibile, e sta sotto «chat».
- Un gosino-mese è un gosino con almeno una chiamata nel mese. Sotto 3 gosino-mesi il CFO scrive «campione insufficiente».
