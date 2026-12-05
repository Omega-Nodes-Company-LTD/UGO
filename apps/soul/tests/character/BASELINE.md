# Calibrazione del test del carattere (UGOMKT-9, ADR-141)

**Stato: NON calibrato.** Il tentativo di calibrazione sul modello vero (`deepseek/deepseek-v4-flash`, 5 gosini × 6 situazioni × 3 campioni, 3 raccolte) non ha prodotto numeri: OpenRouter ha risposto 401 alla chiave del `.env` locale, e in un altro giro la connessione è scaduta. Finché non ci sono numeri, `thresholds.json` resta `uncalibrated` e il test rifiuta di dare un verdetto.

## Come si calibra
1. Con una chiave OpenRouter valida: `UGO_CHARACTER_MODE=calibrate pnpm --filter soul test:character` (stampa, per gosino, parole, deriva in unità di rumore e tassi dei marcatori, A→B, A→C, B→C: solo numeri).
2. Si scelgono le soglie **prima** di guardare un candidato: `maxDriftRatio` sopra il massimo osservato fra le coppie dello stesso modello, `maxRateDelta` e `maxWordsDelta` sopra la variazione osservata, `minOrderTau` e `minSpreadRatio` sotto il minimo osservato. Se il rumore è troppo alto per distinguere un altro modello, si alza N (fino a 6), **non** si allarga la soglia.
3. Si scrivono in `thresholds.json` con `"status": "calibrated"` e i numeri si annotano qui, con la data.
4. Prova che il controllo sa fallire: `UGO_CHARACTER_CANDIDATE=<un altro modello, di un'altra famiglia> pnpm --filter soul test:character` deve essere **bloccato**; col modello approvato contro sé stesso deve **passare**. I due risultati si annotano qui.

## Numeri
(nessuno)
