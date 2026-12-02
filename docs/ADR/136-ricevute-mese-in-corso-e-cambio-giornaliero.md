# ADR-136 — Le ricevute dell'operatore, il mese in corso proporzionato, il cambio di ogni giorno

**Stato**: Accettata (UGOMKT-7). Completa l'ADR-135, che resta valido (listino nel database, margine solo per l'operatore).

## Contesto

L'ADR-135 lasciava tre limiti dichiarati: il ricavo era solo **atteso**, il mese in corso confrontava un prezzo
intero con una spesa parziale, e la conversione dollari→euro usava **un solo tasso** per tutto il report.

## Decisione

1. **Ricevute registrate dall'operatore** (`subscription_receipts`): importo in euro **IVA esclusa**, mese coperto
   (`period_month`), data di ricezione, tipo `receipt | reversal`, numero di documento facoltativo. **«Incassato» vuol dire
   REGISTRATO dall'operatore**: nessuna banca né fornitore lo verifica, e UGO non incassa niente (ADR-133). L'incassato di un
   mese è ricevute − storni.
   - **Solo inserimenti** (`UPDATE`/`DELETE` revocati a `ugo_app`): uno sbaglio si corregge con uno **storno**, come in contabilità.
   - **Solo l'operatore**: la RLS passa solo con `app.operator` (come il listino), anche se la tabella ha `account_id`. Il
     proprietario di una casa non vede mai le ricevute, e la tabella è omessa dall'export dell'anima.
   - **Minimizzazione**: nessun testo libero. `document_ref` è un numero di documento (`[A-Za-z0-9/_-]`, ≤ 40), imposto dalla
     rotta **e** da un vincolo del database: un campo libero finirebbe per contenere un nome, un IBAN o altro. Nessun dato di
     carta o di persona entra qui.
   - **Conservazione e cancellazione**: nessun codice cancella una casa (l'oblio è la distruzione della chiave dati);
     `account_id` è `on delete set null`, così, se un giorno succede, l'importo, il mese e la data restano come scrittura
     contabile anonima. **Per quanto tempo vadano conservate lo decide il commercialista del proprietario**: questo ADR non
     afferma nessun termine di legge.
2. **Atteso contro incassato**: il margine mostra entrambi, il divario (atteso − incassato, anche negativo), la redditività
   sull'incassato, e segnala una casa `active` con un prezzo e **niente di registrato per un mese completo** (mai per quello in
   corso: la ricevuta può non essere ancora arrivata).
3. **Il mese in corso si confronta alla pari**: il ricavo atteso è `prezzo × giorni trascorsi ÷ giorni del mese` (oggi compreso)
   contro la spesa **fin qui**. **Nessuna estrapolazione**: non si prevede niente. L'ultimo mese completo resta il numero da guardare.
   L'incassato non si proporziona: conta come registrato.
4. **Il cambio in vigore ogni giorno**: la spesa di ogni giorno si converte con l'ultimo tasso con `rate_date` ≤ quel giorno
   (`convertDaily`, `packages/memory/src/margin.ts`). I giorni precedenti al primo tasso salvato usano il primo disponibile e
   **vengono contati e dichiarati**. Si riporta anche quanto era vecchio il tasso più vecchio usato. Resta il tasso di
   **riferimento** (non quello che una banca ha applicato) e la sua precisione dipende da quanto spesso l'operatore lo aggiorna:
   il report lo dice, senza decidere da solo quando è «troppo vecchio».
5. **CFO / `numbers.json` / `aggregati.sql`**: `commercial` guadagna `collectedEur`, `collectedMarginEur`,
   `housesActiveUnpaid` e `conversion`; `aggregati.sql` esce con la **storia dei tassi** e le ricevute **per casa anonima, mese e
   tipo** (solo il totale: **mai il riferimento del documento, mai il giorno**). `rate` (l'ultimo tasso) diventa `rates` (la storia).

## Motivazione

«Incassato» è l'unica cosa che un ricavo può essere davvero, e senza un pagamento collegato il meglio onesto è ciò che
l'operatore registra, dichiarandolo. Proporzionare il prezzo ai giorni passati confronta cose omogenee senza indovinare il
futuro. Un tasso per tutto il mese sbaglia ogni volta che il tasso si muove; quello di ogni giorno no.

## Alternative scartate

- Integrare un fornitore di pagamenti: scelta del fornitore, valutazione d'impatto, segreti, rimborsi e contestazioni: un altro lavoro.
- Estrapolare la spesa a fine mese: è una previsione, e a inizio mese oscilla.
- Registrare il costo reale in euro dalle fatture di OpenRouter: la verità più alta, ma richiede un inserimento mensile dell'operatore.
- Un campo di descrizione libero nella ricevuta: finirebbe per contenere dati personali.

## Conseguenze

Migrazione additiva `0065`; soul va ridistribuito. Il margine continua a non uscire senza una misura vera (il CFO rifiuta i
numeri non misurati). L'incassato sbagliato dall'operatore dà un margine sbagliato: lo storno e il giornale lo rendono
**tracciabile**, non corretto.
