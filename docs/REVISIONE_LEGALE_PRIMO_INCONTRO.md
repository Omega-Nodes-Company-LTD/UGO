---
title: "Il fascicolo per la revisione legale del primo incontro"
description: "UGOMKT-11: cosa deve rileggere chi ha titolo legale prima delle sessioni con persone esterne, con i fatti ricavati dal codice, le divergenze trovate e le domande precise."
version: "0.1.0"
last_updated: "2026-11-29"
author: "Senior Principal Engineer & Privacy Officer"
---

# Il fascicolo per la revisione legale del primo incontro

**Cos'è.** Il materiale per chi rivede, non la revisione. **Non sono un legale e non l'ho
sostituito**: questo file mette in fila *cosa* va riletto, *cosa fa davvero il codice* (così il
revisore non deve leggerlo) e le *domande a cui solo lui può rispondere*. La revisione è fatta
quando chi ne ha titolo l'ha firmata nella sezione 6; fino ad allora, per UGOMKT-11 resta aperta
(`PRIMI_CINQUE_MINUTI.md` §10, punto 2) e **le sessioni con persone esterne non partono**.

Ogni fatto sotto porta la sua etichetta: `[CODICE]` letto nel codice o in un ADR, `[PAGINA]` letto
in una pagina utente, `[NON VERIFICATO]` non so.

## 1. Cosa va rivisto

| # | Documento | Perché |
|---|---|---|
| 1 | `documentation/05-legale/informativa-privacy.md` v1.1.0 | È quella a cui la schermata dei permessi rimanda |
| 2 | `documentation/05-legale/termini-d-uso.md` | Ha i segnaposto del fornitore |
| 3 | Il testo di `apps/face/index.html`, `#senses-overlay` («Prima di accendere i sensi») | Dice cosa succede a voce e volto *prima* del permesso del sistema |
| 4 | `documentation/02-core-features/il-primo-incontro.md` e `le-facce.md` | Dicono a chi entra in casa cosa viene tenuto |
| 5 | Il link d'ingresso (ADR-133) | Fa entrare una seconda persona, che l'informativa oggi non prevede |

## 2. Dati del titolare

**Compilati il 2026-11-29 dal proprietario** `[PAGINA]`: **titolare e fornitore sono la stessa
società**, OMEGA NODES COMPANY LIMITED (confermato dal proprietario), sede Kawempe division, Kawempe 1,
Kakungulu 1, Central, Kampala, Uganda (P.O. Box 172130, Luweero), privacy@omeganodes.ai
(informativa), info@omeganodes.ai (termini). Il proprietario aveva citato per un momento una persona
fisica come fornitore e poi ha chiarito che **non è così**: nelle pagine non compare nessun
altro soggetto. **Il foro è stato indicato dal
proprietario: Kampala** (termini, riga «Legge italiana. Foro competente»). Nessun segnaposto resta
nelle due pagine.

Cose che il revisore deve vedere **perché i dati sono questi**:

- titolare con sede in **Uganda** che offre un servizio a persone in Italia/UE: serve un
  **rappresentante nell'Unione** (art. 27 GDPR)? `[NON VERIFICATO]`;
- i termini dicono **«Legge italiana»** con foro **Kampala**: legge di un Paese e foro di un altro.
  È coerente, e vale anche per i consumatori residenti in Italia/UE, a cui il foro del loro
  Paese non si può togliere? `[NON VERIFICATO]`;
- l'indirizzo ha una **casella postale a Luweero** e una sede a Kampala: quale va indicata
  come sede, e un P.O. Box basta per l'art. 13? `[NON VERIFICATO]`.

## 3. Divergenze tra le pagine e il codice

Trovate leggendo; **nessuna è stata corretta**, perché cosa sia giusto lo decide il revisore.

1. **Volti di sconosciuti.** `[CODICE]` (ADR-057) Quando il muso vede una faccia che non conosce,
   un ritaglio 112×112 va a soul, che ne tiene un'**impronta cifrata** senza che la persona abbia
   fatto o detto nulla; scade **30 giorni dall'ultimo passaggio**, si cancella una per una dal
   pannello, e **l'oblio le distrugge tutte** (quelle della casa, non solo «sue»). `[PAGINA]`
   L'informativa elenca la biometria solo come «La voce e il volto di chi vive in casa, **se li
   insegni**», base art. 9.2.a, «mai per i minori». Le due cose non coincidono: l'ADR stesso
   scrive che sono «dati biometrici di chi non ha acconsentito», scelta del proprietario.
   *Domanda al revisore:* è sostenibile? con quale base? o va tolta/limitata (ad esempio: nessuna
   impronta per chi non ha mai ricevuto la spiegazione)?
2. **«Un solo utente».** `[PAGINA]` L'informativa dice che oggi UGO ha un solo utente. `[CODICE]`
   Con il link d'ingresso (ADR-133) una seconda persona entra con un token `member`. Non ha un
   suo profilo né un account, ma ha un accesso e un indirizzo IP trattato nei tentativi.
   *Domanda:* la frase va riscritta? chi è l'interessato per quella persona?
3. **Il link d'ingresso non è nella tabella dei tempi.** `[CODICE]` Dura 24 h, si conserva solo
   l'impronta, il riscatto è monouso, l'audit registra emissione e riscatto **senza il segreto**.
   `[PAGINA]` L'informativa elenca codice di abbinamento (10 min) e link via email (15 min), non
   questo.
4. **Immagini intere.** `[CODICE]` La schermata dice che un'immagine intera parte solo quando UGO
   «ti guarda per davvero» e va a un servizio che la descrive, non salvata. `[PAGINA]`
   L'informativa dice «le foto che mandi o che lui guarda» a OpenRouter. Coerenti; resta da dire
   se «non viene salvata» valga *anche presso il fornitore* `[NON VERIFICATO]` (l'informativa
   parla di «nessuna conservazione» richiesta, non garantita).
5. **Dettatura.** `[PAGINA]` L'informativa dice che per la dettatura di casa la «nessuna
   conservazione» **non è disponibile** su OpenAI. La schermata dice solo «un servizio esterno».
   *Domanda:* basta, o la schermata deve dirlo prima del permesso?
6. **Il minore.** `[CODICE]` `is_minor` ferma il riconoscimento a monte per chi è registrato come
   tale. Un bambino che non è registrato (l'ospite, il figlio di un ospite) **non è riconosciuto
   come minore**: il muso lo vede come uno sconosciuto qualunque (punto 1). `[NON VERIFICATO]` se
   questo basti.

### Stato delle sei divergenze (2026-11-29, dopo le correzioni di testo)

| # | Divergenza | Stato |
|---|---|---|
| 1 | Impronte di sconosciuti senza consenso | **Dichiarata, non risolta.** L'informativa v1.2.0 ora lo dice (sezione «Chi passa da casa»: 30 giorni, senza nome, senza consenso, cancellazione di tutte le impronte). **Dirlo non dà una base giuridica**: resta la domanda 2 del §5. Se si vuole **cambiare il comportamento** (non conservare l'impronta di chi non ha acconsentito), è una modifica di ADR-057, decisione del proprietario |
| 2 | «Un solo utente» | **Corretta nel testo** (informativa v1.2.0, termini v1.0.3): proprietario della casa + persone invitate; «titolare della casa» ora è «proprietario della casa» |
| 3 | Link d'ingresso fuori dalla tabella | **Corretta nel testo**: righe nella tabella dei dati e dei tempi (24 h, si consuma al primo uso) |
| 4 | Minore non registrato | **Dichiarata, non risolta.** Il testo dice che un minore non indicato è trattato come ogni sconosciuto; è un fatto, non una tutela |
| 5 | Dettatura senza «nessuna conservazione» | **Risolta**: la schermata dei permessi lo dice (commit d6fb5a4); l'informativa lo diceva già |
| 6 | «Non viene salvata» per le immagini intere | **Corretta nel testo della schermata** («UGO non la salva»: non si dice nulla di ciò che fa il fornitore); da ricostruire il bundle |

Anche corretti nel testo: C1 («titolare» per due cose), C2 (sezione «Chi passa da casa»), C4 (avviso su salute e
convinzioni dette a voce, **solo come avviso**: non è un consenso art. 9), C5 (link d'ingresso), C9 (i termini dicono che UGO è
un'IA anche quando saluta per primo). **Restano al revisore, e non sono testo:** B1 (base giuridica o comportamento), B2
(rappresentante UE, trasferimento verso l'Uganda), C6 (indirizzo), C7 (legge e foro), C8 (valutazione d'impatto).

## 4. Il testo della schermata dei permessi, parola per parola

È in `apps/face/index.html`, `#senses-overlay` `[CODICE]`. Compare **una volta per dispositivo**,
prima dei due permessi del sistema; «Non adesso» non apre nulla e non la segna come letta.

> **Prima di accendere i sensi**
> - **Microfono, per sentirti.** Quello che dici diventa testo. Di norma lo fa il server di UGO
>   con un servizio esterno; se quella strada non funziona, il riconoscimento del tuo browser (su
>   Chrome passa dai server di Google). Il testo arriva a UGO.
> - **Fotocamera, per seguirti con lo sguardo.** Il volto è guardato sul tuo telefono, per muovere
>   le pupille. Quando compari, un ritaglio piccolo del volto può andare al server di UGO per
>   capire se ti conosce; se non ti conosce, ne tiene solo un'impronta cifrata. Un'immagine intera
>   parte solo quando UGO ti guarda per davvero, e va a un servizio che la descrive: non viene
>   salvata.
> - Per fermarti: **ti ascolto** spegne le orecchie, **Metti in privacy** spegne tutto. Il
>   telefono ti chiederà il permesso, uno alla volta.
>
> Cosa si conserva e per quanto è scritto nell'informativa sulla privacy.

Cosa il testo **non** dice: per quanto tempo si conserva l'impronta di chi non conosce (30 giorni),
né che la dettatura di casa passa da OpenAI senza «nessuna conservazione». Il rimando finale è a
un'informativa che non è ancora compilabile (§2).

## 5. Le domande, in una lista

1. Chi è il titolare e dove si scrive? (§2 — serve il proprietario, non il revisore.)
2. Le impronte di sconosciuti (§3.1): base giuridica, o va ristretto il comportamento?
3. Come si informa chi entra col link d'ingresso (§3.2, §3.3), e dove: schermata di ingresso,
   informativa, o entrambe?
4. La schermata dei permessi (§4) è un'informativa sufficiente prima del consenso, o serve il testo
   completo o un rimando cliccabile? Oggi il rimando non è un link.
5. Il registro del trattamento (art. 30) e la valutazione d'impatto (art. 35) per i dati biometrici
   e la sorveglianza domestica: servono? `[NON VERIFICATO]` non ne esiste una.
6. Il quadro per l'Uganda (Data Protection and Privacy Act 2019, ADR-010): serve per
   interlocutori fuori dall'UE? `[NON VERIFICATO]`.

## 6. Esito (da compilare dal revisore)

| Revisore | Titolo | Data | Esito | Modifiche richieste |
|---|---|---|---|---|
| | | | | |

Finché la riga è vuota, la revisione legale **non è fatta**. Le sessioni con persone esterne non
partono prima, e chi le conduce lo sa.

## 7. Cosa non è in questo fascicolo

- Nessuna modifica alle pagine legali: ogni correzione di §3 aspetta il revisore.
- Nessun testo legale scritto da me da pubblicare come tale.
- Nessuna verifica di cosa conservino davvero i fornitori (OpenRouter, OpenAI, ElevenLabs,
  Resend, Hetzner): è nei loro contratti, non nel nostro codice.
