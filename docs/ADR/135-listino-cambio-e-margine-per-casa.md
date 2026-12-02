# ADR-135 — Listino per piano, cambio e margine per casa, nel database

**Stato**: Accettata (UGOMKT-7). **Supera ADR-134** (il prezzo e il cambio in un file versionato). L'ADR-133
resta valido: l'abbonamento è una configurazione, non la prova di un pagamento.

## Contesto

L'ADR-134 metteva prezzo e cambio in `docs/finance/pricing.json`, letto dalla riga di comando. Bastava al CFO, ma
non al pannello: per mostrare il margine **di una casa** il server deve leggere i prezzi a runtime, e il server
non legge il repo (il file non è nell'immagine). Servivano anche prezzi **per piano**, un cambio da una fonte
esterna, un ricavo e una redditività.

## Decisione

1. **Listino** — `subscription_plans`: `code` (chiave), `label`, `monthly_price_eur` (**per casa, al mese, IVA esclusa**),
   `active`. Un piano non si cancella, si disattiva. `accounts.subscription_plan` è una **chiave esterna** sul codice
   (`on delete restrict`): l'operatore sceglie da una lista, il database lo impone.
2. **Cambio** — `exchange_rates`: euro per 1 dollaro, `rate_date`, `source` (`ecb` | `manual`). Solo inserimenti
   (`UPDATE`/`DELETE` revocati a `ugo_app`): correggere un tasso è inserirne un altro. «L'ultimo» è quello con la data
   più recente. Dalla **BCE su richiesta dell'operatore**: una GET pubblica senza chiave e senza dati di casa; nessun
   job in background. Fallimento = 503 e nessuna riga scritta.
3. **Il muro** — le due tabelle sono dell'**installazione** (nessun `account_id`), ma `ugo_app` eredita il DML di tutte
   le tabelle. RLS abilitata con una politica che lascia passare solo `app.operator = 'on'`, dichiarato da
   `withOperator()` (locale alla transazione, come `withAccount`) e usato solo dopo aver verificato `isInstallationOperator`.
4. **Ricavo atteso, non incassato** — il prezzo del piano delle case con abbonamento `active`; ogni altro stato vale 0.
   Nessun pagamento esiste, quindi un ricavo incassato non si può calcolare e non si mostra mai come tale.
5. **Redditività** — ricavo atteso meno **costo variabile dei modelli**; non include server, backup, banda, persone né
   commissioni di pagamento: **sovrastima**. Senza piano o senza cambio non si calcola e si dice cosa manca.
6. **Visibilità** — il margine e i prezzi li vede **solo l'operatore**: il proprietario di una casa riceve 403 sulle
   rotte e **non riceve** il campo `commercial` (non vuoto: assente).
7. **Mesi** — ultimo mese completo, più il mese in corso **come provvisorio** (spesa parziale contro un prezzo intero).
8. **Nessun valore precreato** — le tabelle partono vuote. Nessuna cifra nel repo.
9. **`pricing.json` e `--prezzi` sono tolti**: una sola verità.

## Motivazione

Il database è l'unico posto che il server legge a runtime e dove un dato commerciale ha uno schema, dei vincoli e un
muro. Un file nel repo e una tabella con gli stessi dati sarebbero due verità sulla stessa cosa. Il prezzo è per casa
perché l'abbonamento sta sulla casa. Il ricavo è «atteso» perché `active` non è un pagamento.

## Alternative scartate

- Tenere `pricing.json` come ripiego: due fonti.
- Prezzo per gosino: l'abbonamento è della casa, e andrebbe deciso quali gosini contano.
- Tasso preso da una fonte esterna a ogni esecuzione, o con un job giornaliero: una chiamata che l'operatore non ha chiesto.
- Un account di sistema con `account_id`: fingere una casa per contenere un dato che non è di nessuna casa.

## Conseguenze

- Migrazione additiva `0064`; soul va ridistribuito.
- **Anche con listino e cambio il margine non esce finché non c'è una misura vera**: il CFO rifiuta un `numbers.json` non misurato.
- La RLS su tabelle di installazione è una novità: il muro è provato su Postgres vero con il ruolo `ugo_app`.
- Il tasso BCE è un tasso di **riferimento**, con un giorno lavorativo di ritardo: non è il tasso a cui un pagamento verrebbe incassato.
