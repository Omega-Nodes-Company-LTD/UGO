# ADR-141 — Il carattere al cambio di modello: una promessa che si misura

**Stato**: In lavoro (UGOMKT-9). **Non ancora in vigore**: le soglie non sono calibrate (manca la prova sul modello vero, vedi «Cosa NON è fatto»), quindi il controllo rifiuta di dare un verdetto e non va reso obbligatorio finché non lo sono.

## Contesto
La lamentela n.1 sui concorrenti è «me l'hanno cambiato dopo un aggiornamento» (6 riscontri). «Nessun aggiornamento cambierà il suo carattere» regge solo se misurata, e la chat gira su un modello di terzi via OpenRouter (ADR-125), scelto da **una variabile d'ambiente** (`OPENROUTER_CHAT_MODEL`) che si cambia in Coolify, dove il repository non la vede: nessun controllo, nessuna lista, nessun registro. La stessa variabile guida anche il sogno, il giudice dell'astensione e l'iniziativa.

Al modello arriva poco carattere: il blocco di identità condiviso, una riga di persona per gosino (`characterFrom`), l'etichetta d'animo e un tetto di parole (18–60). Un cambio di modello può appiattire questa differenza senza che nessuno se ne accorga.

## Decisione
1. **Un modello approvato, scritto nel repository** (`packages/memory/src/approvedModel.ts`). Non è derivato da `DEFAULT_CHAT_MODEL`: un test unitario li tiene uguali, quindi cambiarne uno senza l'altro è una modifica visibile in una PR.
2. **Un controllo all'avvio**: `OPENROUTER_CHAT_MODEL` diverso dall'approvato ferma il boot di soul (`env.ts`), salvo `UGO_ALLOW_UNAPPROVED_MODEL=on`, una scelta a occhi aperti. **Tensione con ADR-132** («Scegli un fornitore» vale per il modello, per chi ospita in casa): quella casa può scegliere, ma deve accendere il permesso e sapere che il carattere non è misurato; la riga «Il provider della chat» di `/admin` lo dice.
3. **Un test sul modello vero** (`pnpm --filter soul test:character`, fuori da `test:integration` perché costa): cinque gosini (`ARCHETYPES`, tratti fissi, mai dal database: regola 13) × sei situazioni × N campioni, col blocco dinamico vero (`buildDynamicSystem`). Il modello approvato e il candidato girano **nello stesso giro**, senza istantanee da tenere aggiornate né deriva del fornitore fra «allora» e «adesso».
4. **Tre misure, tutte funzioni pure** (`characterMetrics.ts`, `characterVerdict.ts`):
   - **marcatori di stile** (parole contro tetto, frasi, «grunf», markdown, emoji, servilismo, promesse di ricordare): deterministici, confrontati fra approvato e candidato, non contro un assoluto (il modello di oggi non rispetta già tutte le regole: la regola 1 di `rules.it.md` non basta a ottenere «due frasi»);
   - **distinzione fra i gosini**: l'ordine per lunghezza deve reggere (Kendall tau) e la distanza fra il più e il meno loquace non deve schiacciarsi;
   - **deriva semantica**: distanza fra i centri degli embedding, situazione per situazione, divisa per il rumore del modello su sé stesso. Gli embedding misurano il significato, non il tono: stanno accanto ai marcatori, non al posto.
5. **Soglie calibrate prima di guardare un candidato** (`tests/character/thresholds.json`): il modello approvato contro sé stesso, tre volte, dà il rumore; le soglie si ricavano da lì e non si adattano al candidato. Finché lo stato non è `calibrated` il test **rifiuta** di dare un verdetto.
6. **Il controllo in CI** (`.github/workflows/character-regression.yml`): su PR che toccano il modello approvato, i prompt o ciò che compone il carattere, e a mano.
   - **Il «prima» è il modello approvato nel ramo BASE**, non nel ramo della PR: se la PR cambiasse anche la costante, confrontare il nuovo con sé stesso passerebbe sempre.
   - **Le soglie sono quelle del ramo BASE**, per la stessa ragione: una PR che cambia modello non deve poter allargare la propria soglia nello stesso colpo. `parseThresholdsFile` (pura) rifiuta in più una soglia «calibrata» che non può mai far fallire niente (tasso massimo 1, ordine minimo −1…) o che fa fallire tutto (zero).
   - **Uovo e gallina**: finché il ramo BASE non ha soglie **calibrate** (file assente o `uncalibrated`), valgono quelle della PR; senza questa regola la PR che calibra non potrebbe mai passare il proprio controllo, giudicata da un file «non calibrato». Dopo la prima calibrazione unita, valgono sempre quelle del ramo BASE. Provato in locale nei tre casi (file assente, `uncalibrated`, `calibrated`).
   - **Il ramo BASE senza il file** (la PR che introduce il controllo, una volta sola): il «prima» è il `DEFAULT_CHAT_MODEL` di quel ramo, cioè il modello che ha girato fino a oggi, e le soglie sono quelle della PR; il giro lo dice. Il primo giro in CI era caduto proprio qui (`git show` su un file che sul ramo base non c'era); ora entrambi i casi sono stati eseguiti in locale.
   - **Le PR da fork non hanno il segreto**: il job è saltato, e **per GitHub un controllo obbligatorio saltato conta come superato**. Una PR da fork va quindi fatta girare a mano (`workflow_dispatch`) da chi la unisce: non si può contare sul controllo per fermarla.
7. **Una sola verità per il sogno**: `ops/jobs` legge la stessa variabile con un suo valore predefinito in Python. Un test unitario lo tiene uguale al modello approvato; un valore diverso messo in Coolify per il sogno, invece, **non** ferma niente (il boot check è di soul).

## Cosa NON è fatto (e perché)
- **La calibrazione sul modello vero non è stata fatta.** Il tentativo di questa sessione ha dato **401** da OpenRouter con la chiave del `.env` locale: il codice, i test puri e il giro con Postgres arrivano fin lì, ma non ci sono numeri. Finché non ci sono, il controllo non dà verdetti e **la promessa non va scritta in nessuna pagina**.
- **Non prova che nessun aggiornamento cambi il carattere**: dice se, su un insieme fisso di situazioni, due modelli si comportano da gosini che restano sé stessi.
- **Il sogno, il giudice e l'iniziativa** usano lo stesso modello e non sono coperti (il banco della memoria copre in parte il giudice).
- **Un cambio di prompt** (`identity.it.md`, `rules.it.md`) è anch'esso un cambio di carattere, ma non è un cambio di modello: il workflow parte anche su quei file (stesso modello, prima e dopo del codice), senza però un confronto fra due versioni del prompt. Da fare a parte.
- Rendere il controllo **obbligatorio** è una regola del ramo su GitHub, fuori dal repository: va fatta da chi può. Manca anche un `CODEOWNERS` su `thresholds.json`, `approvedModel.ts` e il workflow (serve il nome di chi li approva: non lo invento).
- **Il rumore è sottostimato con pochi campioni** (ogni campione è più vicino al centro del proprio gruppo che a uno nuovo): i rapporti di un modello contro sé stesso stanno sopra 1. È una ragione in più per ricavare le soglie dalla calibrazione e non da un numero scelto.

## Alternative scartate
1. **Istantanee delle risposte «di prima» nel repository.** Si invecchiano, e confrontano un fornitore di ieri con uno di oggi.
2. **Un giudice LLM sul carattere.** Più caro e più soggettivo; usa un altro modello da tenere fermo. Resta possibile in seguito.
3. **Una soglia scelta a mano.** Più fine del rumore non vale niente; più larga lascia passare un'altra voce.
4. **Seme e temperatura fissi.** Il seme è best-effort fra fornitori e `chat()` non li espone; si misura la distribuzione con N campioni.
5. **Solo il controllo in CI.** Non vede un cambio fatto in Coolify.

## Conseguenze
- Nuova variabile `UGO_ALLOW_UNAPPROVED_MODEL` (`on|off`, default `off`); `.env.example` aggiornato.
- Un nuovo modello si approva così: `UGO_CHARACTER_CANDIDATE=<modello> pnpm --filter soul test:character`; se passa, si aggiorna `APPROVED_CHAT_MODEL` e `DEFAULT_CHAT_MODEL` insieme e si annotano i numeri in `tests/character/BASELINE.md`.
- Costo: ~5×6×3×2 = 180 chiamate di chat e altrettanti embedding per giro, spiccioli sul modello di oggi; tetto duro di 2 USD per giro e al massimo 6 campioni. Una risposta del salvadanaio o vuota **ferma** il giro, non viene misurata.
- Regola 6: il testo delle risposte non esce mai dal test, nemmeno nei messaggi d'errore; si stampano numeri e nomi di gosini.
