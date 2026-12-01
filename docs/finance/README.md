# docs/finance — il costo reale per gosino

**Stato (2026-12-01): `numbers.json` e `CFO.md` NON esistono.** Si generano solo da un database vero, e nessuno ne ha ancora letto uno. Non si scrivono a mano e non si copiano le stime di PROGETTO §6: una stima non è un dato.

## Come si producono (UGOMKT-7)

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
- **Non dice** il margine: servono `pricing.monthlyPriceEur` e `pricing.eurPerUsd`, che oggi non esistono. Quando qualcuno li decide, si scrivono nel file e il CFO li usa.
- Il **sogno** usa il modello della chat: nel registro è indistinguibile, e sta sotto «chat».
- Un gosino-mese è un gosino con almeno una chiamata nel mese. Sotto 3 gosino-mesi il CFO scrive «campione insufficiente».
