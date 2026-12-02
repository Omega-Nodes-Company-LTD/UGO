# ADR-134 — Il prezzo e il cambio stanno in un file versionato

**Stato**: Accettata (UGOMKT-7). Completa l'ADR-133 §5, che li lasciava «non configurati».

## Contesto

Il CFO sapeva già calcolare il margine se `pricing.monthlyPriceEur` e `pricing.eurPerUsd` erano valorizzati,
ma `ugo cost-report` li scriveva sempre `null` e nessun posto li faceva entrare. Nel progetto non esiste un
prezzo deciso (la sola cifra in euro è la vecchia stima di **costo** «1–3 €/mese»).

## Decisione

1. **Dove**: `docs/finance/pricing.json`, un file **versionato**, letto da `ugo cost-report` (`--prezzi <file>`,
   oppure il file di default se esiste). È una decisione commerciale: sta nel repo con la sua data e la sua
   storia, non in una variabile d'ambiente né nel database. Nessuna migrazione.
2. **Cosa contiene**: `monthlyPriceEur` (euro al mese per gosino), `vatBasis: "excluded"` (letterale: il prezzo è
   **IVA esclusa**), `eurPerUsd` (quanti euro per 1 dollaro) e `eurPerUsdDate` (il giorno in cui il tasso è stato
   fissato). Un valore non deciso è `null`; **nessun valore è inventato**.
3. **Tasso fisso con data**: il margine dipende da quel tasso e il CFO lo dice, con quanti giorni sono passati.
   Non decide da solo quando un tasso è «vecchio».
4. **Fail-closed**: un file presente ma non valido (prezzo o cambio ≤ 0, cambio senza data, data nel futuro o
   inesistente, `vatBasis` diverso da `excluded`, chiavi sconosciute) **ferma** il comando: mai un silenzioso
   «nessun prezzo» che nasconda un refuso. Un `--prezzi` indicato e assente è un errore; il file di default
   assente vale «nessuna configurazione».
5. **Margine**: prezzo netto meno il **costo variabile dei modelli**. **Non** include server, backup, banda,
   persone né commissioni di pagamento, quindi sovrastima la redditività: il CFO lo scrive. Con il solo prezzo o
   il solo cambio non si calcola nulla e si dice quale manca.
6. **Il pannello non calcola il margine**: il server di soul non legge il repo (il file non è nell'immagine) e
   non deve duplicare il calcolo. `GET /v1/costs` e il pannello rimandano a `ugo cfo`, senza una cifra.

## Motivazione

Una decisione commerciale va tracciata e rivista come il codice. Mettere il prezzo in una variabile o nel database
lo renderebbe invisibile alla storia del repo; il database richiederebbe in più un concetto di piano che oggi è solo
un'etichetta libera. Il tasso fisso con data rende il risultato riproducibile: lo stesso `numbers.json` dà lo stesso margine.

## Alternative scartate

- Prezzi per piano o margine per casa nel database: più completo, ma una migrazione e un concetto di piano che non c'è.
- Tasso preso da una fonte esterna a ogni esecuzione: una chiamata esterna e un risultato che cambia da un giorno all'altro.
- Variabili d'ambiente: non versionate, legate al processo che lancia la CLI.

## Conseguenze

- **Anche con il prezzo configurato il margine non esce finché non c'è una misura vera**: il CFO rifiuta un
  `numbers.json` non misurato, e oggi UGO non è mai stato usato con un modello vero.
- I campi nuovi di `numbers.json` (`eurPerUsdDate`, `vatBasis`) sono opzionali: un file di prima si legge ancora.
- Cambiare prezzo o cambio è un commit su `docs/finance/pricing.json`, con la sua data.
