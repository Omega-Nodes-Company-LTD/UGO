# ADR-142 — La fame non punisce chi paga né chi lavora

**Stato**: Accettata (UGOMKT-19). **Corregge ADR-072 §3-§4 in un punto solo**: il resto del metabolismo (saldo, due
fonti di cibo, tetto di casa come muro esterno, spento di default) è invariato.

## Contesto

ADR-072: con `accounts.metabolism` acceso, un gosino a saldo `<= 0` risponde «ho fame» senza chiamare il modello, e il
saldo lo riempie solo un gesto manuale in dollari (`POST /v1/gosini/:id/feed`). Per un cliente che paga un abbonamento
questo significa «paga di più o ti voglio meno bene»: non ha un modo sensato di mettere denaro nella pancia di una
creatura, e il costo è già protetto dal **tetto giornaliero** (regola 3). Per un gosino da lavoro (con clienti assegnati)
la continuità si garantisce a contratto e il budget si gestisce col prezzo, non facendo smettere di rispondere a un cliente.

## Decisione

1. **Un abbonato non ha mai fame.** Con `subscription_status` `active` **o `trial`** la fame non scatta (in prova la
   carta c'è e nessuno deve sentirsi punito). `none`, `suspended`, `cancelled` restano come prima. Uno stato sconosciuto
   non esenta: nel dubbio vale la regola di prima.
2. **Un gosino da lavoro non ha mai fame.** «Da lavoro» è **derivato**: ha almeno un cliente assegnato
   (`customer_gosini`), la stessa regola già usata da `transferService` per bloccare la cessione. Non c'è una colonna
   nuova: sciolto il rapporto, la fame torna.
3. **Una funzione sola.** `hungerExemption` (pura) e `readHungerExemption` (dal database) in `packages/memory/src/hunger.ts`
   le usano **sia** il guard di `LlmClient` **sia** la rotta `GET /v1/gosini/:id/piggybank`, così il pannello non può
   dire «ha fame» di un gosino a cui la chat risponde. La rotta guadagna `hungerExempt: "subscription" | "work" | null`
   (il perché) e `hungry` è falso per un esente. Se valgono entrambe, il motivo dichiarato è l'abbonamento.
4. **Il tetto non si tocca.** L'esenzione toglie la fame, **non il muro di costo**: un abbonato di una casa che ha speso
   il tetto giornaliero sente ancora «per oggi ho finito le parole» (il messaggio del tetto, mai «ho fame»). Provato.
5. **La dimostrazione del criterio 1 è uno strumento, non un numero.** `typicalGosinoReadiness` (pura, `packages/memory`)
   e la sezione «Un domestico tipico, un mese normale, col piano base» del CFO dicono quanta parte del prezzo del piano
   base consuma il 90° percentile di un gosino-mese, e **si rifiutano** («Non dimostrato», con i motivi) se mancano il
   campione minimo (3 gosino-mesi), il prezzo del piano base o il cambio. Il «piano base» è una **convenzione dichiarata**:
   il prezzo più basso fra i piani assegnati alle case (`commercial.basePlanPriceEur`, un solo numero, mai l'etichetta);
   il listino non marca un piano come «base».

## Cosa NON è fatto

- **Il criterio 1 non è dimostrato.** UGOMKT-7 ha misurato zero (registro vuoto, UGO mai usato col modello vero) e il
  prezzo del piano base non è deciso (UGOMKT-4). Lo strumento esiste ed è provato con numeri di prova; la dimostrazione
  arriva con la misura vera.
- **Il criterio 2 vale se il mercato B resta** (UGOMKT-2, non deciso): la regola è in codice e non cambia niente finché
  nessun gosino ha clienti assegnati.
- Il **muro della cucciolata** (`litterService`, ADR-103) **non cambia**: governa una *spesa* (la nascita si paga dal saldo
  dei genitori), non la fame. Esentarlo renderebbe le nascite gratuite per un abbonato: una decisione economica a parte.
- Nessuna migrazione, nessun cambio a export/import, nessuna rotta che tocchi `trait_sets` (regola 13).
- Le case «a casa tua» (UGOMKT-10) non hanno un abbonamento: per loro la fame resta com'è, spenta di default.

## Alternative scartate

- **L'abbonamento riempie il salvadanaio ogni mese**: più fedele alla visione, ma serve un tipo di pasto nuovo, una
  migrazione, un job mensile e una quota da calcolare sul prezzo, che UGOMKT-4 non ha deciso.
- **Spegnere la fame del tutto**: cancella l'orizzonte 0 della VISIONE (il metabolismo come ciò che separa un essere da
  un servizio): una decisione del proprietario, non di un task.
- **Colonna esplicita «da lavoro» sul gosino**: migrazione, export/import dell'anima, fixture di `ops/jobs/tests`, e chi
  la imposta (regola 13); rimandata finché il mercato B non è deciso.
- **Solo `active` esente**: un cliente in prova con la carta già data verrebbe punito nei trenta giorni in cui decide.

## Conseguenze

- Il pannello (`/admin`) dice «non si applica: abbonamento / lavora» invece di «sazio»; il testo di «Il metabolismo» lo spiega.
- Il FE (`apps/face`) non cambia: «ho fame» è testo di chat e non esiste un contratto WS sulla fame. Nessun bundle da ricostruire.
- Un abbonato con metabolismo acceso non è più fermato dalla pancia: l'unico freno al costo è il tetto giornaliero di casa
  (e il budget mensile avvisa soltanto, ADR-133). Va tenuto d'occhio col CFO.
