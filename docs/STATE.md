---
title: "UGO — Stato del progetto"
description: "Fotografia dello stato corrente: cosa è fatto, cosa manca, decisioni prese e prossimo passo operativo. Aggiornato a fine di ogni task."
version: "0.91.0"
last_updated: "2026-11-27"
author: "Senior Principal Engineer & Privacy Officer"
---

# UGO — Stato del progetto

> Questo file è la **memoria di lavoro tra sessioni**. Va aggiornato a fine di ogni task, prima del commit
> di chiusura. Chi apre una nuova sessione legge `CLAUDE.md` + `docs/PROGETTO.md` + questo file e sa
> esattamente dove riprendere.

## 1. Situazione in una riga

**Fasi 0–5 (software) + backlog di consolidamento + fondamenta del branco (ADR-014/015/016): COMPLETATI** — tutto verificato su infrastruttura
reale. ADR-012 e ADR-013 **accettati e implementati**; runbook di deploy pronto in
[`OPS_COOLIFY.md`](./OPS_COOLIFY.md) (mancano solo i valori dei placeholder). Col device/server: validazioni on-device (Fase 2/4), deploy
Vexa + Meet di prova (Fase 5), gusci (Fase 6 — il proprietario ha design da una sessione chat
precedente, da integrare in `hardware/shell/`). Firmware Arduino accantonato (decisione proprietario).

**Fatto (2026-11-10): tutto su OpenRouter, Ollama non esiste più (ADR-131)** — nato da un guasto in
produzione: `ugo.omeganodes.ai` rispondeva, ma foto, voce e testo morivano tutti. Due cause, una
sopra l'altra: (1) la `OPENROUTER_API_KEY` su Coolify aveva U+2028 incollato in coda («Cannot
convert argument to a ByteString … 8232», poi 401 con una chiave sbagliata); (2) soul chiamava
ancora Ollama per gli embedding a ogni turno, e Ollama in produzione non c'è. Direttiva del
proprietario: **tutto su OpenRouter**. Fatto: `LlmClient` guadagna `generate()` e `describeImage()`
(stessa coda, tetto, salvadanaio, riga sul registro); nuovi `OpenRouterTextClient`,
`OpenRouterVisionClient`, `OpenRouterEmbeddingsClient` (`openai/text-embedding-3-small` a 768d,
schema invariato), `OpenRouterSttClient` (`gpt-4o-mini-transcribe`, PCM→WAV puro); `ledger.ts`
con `readUsage` puro; cancellati i client Ollama e `ChatChain`; `/health` e diagnostica senza
Ollama; `UGO_RUMINATION` e la nuova `UGO_GLANCES` nascono spente (ora costano ed escono);
segreti-header ripuliti ai bordi e rifiutati al boot se contengono invisibili. Job Python portati
su OpenRouter (embedding + sogno). Giro regola 12: **BO** memory + soul + `ops/jobs` + test
d'integrazione; **`/admin`** semafori di salute senza «modelli in casa», capacità senza nodo GPU
e con «occhiate»; **FE** casella **«scrivigli…»** (manda `heard_text` sul socket, stessa porta
della voce — nessun contratto nuovo) e l'errore della foto col codice vero invece di «soul non
risponde». **Il muso va ricostruito**: arriva col redeploy di soul. Limiti dichiarati in ADR-131:
dettatura senza ZDR (OpenAI), testo/occhiate pagati dall'esemplare d'avvio, tre code per esemplare.

**Fatta: la reception (gruppo 8 del backlog, ADR-051…055)** — UGO assistente ticket per i
clienti dello studio: suite pubblica isolata (`apps/reception`, Next.js voice-first, container
senza chiavi né database su rete dedicata), clienti assegnati ai gosini con token personali,
fonti di conoscenza per cliente (clone+indice repo, IMAP in sola lettura, documenti dal
bucket), tre muri di costo (quota oraria, tetto giornaliero, cache delle risposte), sezione
«I clienti» nel pannello. Dettaglio in §6-octovicies; giro completo BO+`/admin`+FE dichiarato lì.

**Fatto (2026-11-09): OpenRouter unico varco e la voce dal corpo (ADR-125, ADR-126)** — chat
su `deepseek/deepseek-v4-flash`, voce ElevenLabs, tutto via OpenRouter; niente più Anthropic né
OpenAI; niente più stub di rete per i modelli. Dettaglio in §6-unoctogies.

**Fatto (2026-11-09): UGO raggiungibile dal web (ADR-127)** — token obbligatorio su ogni `/v1/*`,
abbinamento dei dispositivi con un codice dal pannello, link via email (Resend), intestazioni di
sicurezza, CORS chiuso, apple-app-site-association. Dettaglio in §6-duooctogies.

## 2. Contenuto attuale del repository

```
UGO/
├── CLAUDE.md                  # hub operativo
├── README.md                  # entry point breve con mappa documentazione
├── .claudeskills/             # SECURITY_COMPLIANCE, TESTING_PLAYBOOK, DOCUMENTATION_STYLE
├── .env.example               # autodocumentato, variabili per fase (§10)
├── docs/
│   ├── PROGETTO.md            # spec master, fonte di verità (v0.3.0)
│   ├── ARCHITECTURE.md        # architettura + perché delle scelte
│   ├── STATE.md               # questo file
│   └── ADR/README.md          # indice: 001–011 in PROGETTO §2, prossimo 012
├── .github/workflows/ci.yml   # static · integration · e2e · pytest
├── apps/
│   ├── soul/                  # Fastify: /health, /v1/* REST (guarded), WS /v1/face, CLI `ugo`
│   ├── face/                  # webapp kiosk + portable: canvas porcetto, coda offline, sensi, E2E
│   └── reception/             # ADR-051: la suite pubblica per i clienti (Next.js voice-first + BFF)
├── packages/
│   ├── db/                    # schema Drizzle §5.2 completo, migrazioni, client, migrate-cli
│   ├── shared/                # parseEnv, crypto AES-256-GCM, contratti Zod, costanti/topic
│   ├── psyche/                # motore omeostasi puro (transienti a decadimento, label it)
│   ├── prompts/               # identity.it.md + rules.it.md (blocchi [CACHED] §5.5)
│   └── memory/                # embeddings Ollama, retrieval re-rank, llmClient budget guard
├── tests/factories/           # Faker + embedding da seed + helper infra (ollama reale, stub LLM)
├── documentation/             # manuale utente (getting-started, core-features, troubleshooting)
│                              # include «Il branco»: cucciolate, adozione, pedigree (ADR-068/069/070)
└── ops/
    ├── docker/                # compose.dev (reti internal), soul/jobs Dockerfile non-root, mosquitto
    └── jobs/                  # sogno: ingest audio, riflessione, igiene, backup, restore
```

Assenti (come previsto): `apps/meet-face` (post-v1), `firmware/` (accantonato), `hardware/` (Fase 6).

## 3. Disallineamenti — RISOLTI

| # | Era | Risoluzione |
|---|---|---|
| D-1 | Spec master in `README.md` | ✅ `git mv` → `docs/PROGETTO.md`; nuovo README breve |
| D-2 | `.claudeskills/` assente dal repo | ✅ materializzata e versionata col codice |

## 4. Decisioni prese (nessuna richiede ADR: dettagli implementativi dentro la spec)

| Decisione | Motivo |
|---|---|
| ADR 001–011 restano in PROGETTO §2; `docs/ADR/` parte da 012 | Una sola fonte di verità |
| **Il verso ha un timbro (ADR-116)** — ultima voce di «fenotipo dal genoma», e non era una mappa genoma→aspetto come le altre: il grugnito **non esisteva come suono** (`grunt` era un gesto visivo — bocca, orecchie, una scossa), quindi dargli un timbro voleva dire aprire un **canale sensoriale nuovo**. Timbro da `chonk` e `snout`: **nessun gene nuovo, zero migrazioni** — un maiale grosso suona più basso, un grugno lungo più scuro, che è la fisica di una cassa di risonanza e non un'impostazione; deterministico come le chiazze. **Il grugnito non è la voce**: mentre parla non grugnisce, perché un verso sopra una frase è una frase che non si capisce. Le tre regole del silenzio sono quelle della pioggia e **non nuove** — parte solo dopo il gesto dell'utente, di notte tace, e l'interruttore è uno solo (due interruttori per il suono sono il modo in cui uno resta acceso per sbaglio). Sintesi WebAudio, zero asset. Il roster porta i tratti fino al chiosco, o tutti i gosini di una stanza suonerebbero uguali. **Resta fuori il repertorio**, che è «genoma strutturale»: aggiungere tre versi a caso sarebbe contenuto travestito da codice | Un tratto che non si sente non è ereditabile: la genetica finisce dove finiscono i sensi |
| **La reception è una nostra stanza (ADR-115)** — il porcello 3D viveva dentro `apps/face`, cioè il **chiosco**: la reception mostrava al cliente un muso 2D disegnato a mano, onesto e **di un altro animale** rispetto a quello che vive in casa. Ora `@ugo/face-body` (stessi file, spostati; `main.ts`, sensori, microfono e WS **restano** nel chiosco, perché un package condiviso che apre un microfono è un package che nessuno monta). Tre ripieghi sulla stessa linea — non rompere la pagina per una decorazione: import **dinamico e solo nel browser** (è three.js, e Next lo renderizzerebbe dove un canvas non esiste), **ripiego sul muso 2D** se non parte (chi non vede niente pensa che sia rotto il servizio, non la scheda video), `look` **facoltativo** (senza, il corpo medio). `/v1/reception/me` porta gli **otto geni del corpo e nient'altro** — regola della vetrina (ADR-083) con un motivo in più: il cliente non è di casa, e quanto è affettuoso il gosino di qualcun altro non sono affari suoi. L'**umore viaggia attaccato alla risposta**, non su un canale: un WS darebbe al cliente una finestra su come sta una creatura anche quando non le parla; e accompagna **ogni** risposta, cache e ticket compresi, perché se accompagnasse solo quelle a pagamento il corpo si fermerebbe alla domanda ripetuta e sembrerebbe un guasto invece di una cache che funziona. **L'estrazione ha rotto un test nel modo giusto**: lo scanner degli id dei gesti guardava la cartella sopra la sua, quindi vedeva tutto il chiosco — spostato, ha smesso di vedere `main.ts`, e la copertura si sarebbe persa in silenzio se non avesse avuto una guardia sul **numero** di chiamate trovate | Un test che si accontenta di non trovare niente non è una rete: la guardia sul numero è ciò che ha trasformato una perdita silenziosa in un rosso |
| **Lo screening in silico non filtra niente (ADR-114)** — costruita la giornata d'oro e misurata su **243 caratteri raggiungibili** (la griglia completa dei limiti che `characterFrom` impone): **bocciati zero**. Non è una soglia da tarare, è **strutturale** — nel motore la risposta agli eventi è uguale per tutti, e del genoma dipendono solo i livelli di riposo, già dentro limiti sani per costruzione. Quindi **nessun filtro alla nascita**: sarebbe una simulazione pagata per ogni cucciolo per un controllo che passa sempre, e un controllo che non ha mai detto di no non protegge — rassicura, che è peggio. La giornata **resta come guardia sui limiti**: diventa rossa se qualcuno allarga i clamp o se il motore smette di riportare indietro una variabile spinta. E la prima versione era sbagliata in modo istruttivo, smontata dalla prova al primo giro: bocciava **il gosino più curioso che il sistema può produrre** (baseline 0,95, il tetto), cioè buttava il diverso invece del rotto — la gara che il proprietario aveva escluso. La regola giusta distingue **inchiodata** (a un estremo e non si muove più) da **intensa** (sta in alto, si muove, torna) | Un risultato negativo misurato vale più di un meccanismo plausibile: il secondo si sarebbe pagato a ogni cucciolo per non dire mai niente |
| **I luoghi dell'account (ADR-113)** — ADR-092 aveva separato il titolare dal luogo e si era fermata a metà: sulla riga dell'account restavano `place`/`lat`/`lon`, cioè **una geografia sola**, e chi ha la casa in città e quella al mare aveva un cielo solo — sbagliato per forza in una delle due. `places` per account + `rooms.place_id`; le colonne vecchie **si tolgono**, non si affiancano (due verità sulla stessa cosa sono il difetto che ADR-092 è servita a togliere) e la migrazione **traghetta**: ogni account riceve il suo primo luogo col nome che aveva, o «Casa», e tutte le sue stanze ci finiscono dentro. Il **fuso resta dell'account**, ed è una scelta: una notte appartiene a chi vive, non alle stanze. Un luogo abitato **non si butta** (409 con quante stanze ha): la cascata butterebbe la piantina per un click, staccarle le lascerebbe senza cielo. Il meteo segue la **stanza**. `GET /v1/places?q=` (ricerca nel mondo) diventa `/v1/places/search`: erano già due risorse sullo stesso indirizzo. **Due difetti trovati dai test d'integrazione, non dalla rilettura**: le rotte erano registrate dentro il blocco delle creature — una casa senza runtime accesi rispondeva 404 al proprio indirizzo — e un account **nuovo** nasceva senza luoghi, perché il traghetto riguardava solo il passato | Un traghetto che guarda solo indietro lascia scoperto il futuro; e una rotta registrata sotto la condizione sbagliata è una rotta che a volte non c'è |
| **Un gioco è fatto di turni (ADR-112)** — la voce era rimasta aperta con la ragione scritta: fra un turno e l'altro qualcosa deve ricordare *cosa è stato pensato e cosa non è ancora stato detto*, e in questo sistema **non esisteva nessuno stato di turno**. Non può essere la cronaca della conversazione, per due ragioni e la seconda è quella grave: il segreto sarebbe leggibile insieme al resto, e finirebbe **nel prompt del turno dopo** — cioè consegnato al modello che dovrebbe custodirlo. Riga sua, numero **cifrato a riposo**, e a giudicare è un confronto fra due interi: **zero token**. `randomInt` e non `Math.random` (uno indovinabile conoscendo l'ora d'inizio non è un numero pensato). Le decisioni piccole, che sono quelle che si sbagliano: una partita aperta per esemplare tenuta da un **indice unico parziale** e non da un controllo applicativo; `playing` **cambia il senso della frase** (fuori partita un numero non è un tentativo, o il gioco comincerebbe da solo a ogni età detta); scade dopo 12 ore **leggendo**, perché un numero pensato a marzo trasformerebbe ogni cifra di giugno in un tentativo; la resa si **offre** e non si impone; solo in casa. E l'export esce col numero in chiaro: esportare a partita aperta è uno spoiler, e nasconderlo sarebbe la prima bugia di un export che promette tutto | Uno stato che non esiste non si inventa di sfuggita dentro un altro lavoro: è così che nascono i segreti scritti nel posto sbagliato |
| **I documenti di casa (ADR-111)** — «UGO conosce solo ciò che ha sentito»: il libretto della caldaia esiste, e per lui no finché non glielo si dà da leggere. La macchina era **già scritta e provata** (bucket, chiave opaca, nome cifrato, estrazione, finestre, embedding locale, ciphertext, ricerca vettoriale) ma viveva tutta dentro la reception, per i clienti. **Non si è allargata `customer_chunks`**, che era la strada più corta: là lo scope è `customer_id` e la reception ci legge sopra, quindi un referto del veterinario starebbe **a un `where` di distanza** dall'occhio di un cliente. Il file **non passa da soul** (URL firmato, dritto nel bucket) e si **legge di notte**: un PDF lungo sono centinaia di embedding e nessuno deve restare col dito sul bottone. Soglia 0,5 contro lo 0,35 dei ricordi, ed entrano **col nome del file** — un ricordo si ridice con parole sue, un documento si **cita**, perché citare un documento suona autorevole anche quando è sbagliato. **L'export si è rotto da solo, ed è la cosa giusta**: il test di copertura di ADR-089 è diventato rosso appena le tabelle sono esistite | La differenza fra un ricordo e un documento è chi lo firma: il primo lo dici con parole tue, il secondo lo citi |
| **La ricerca contava meno dell'anagrafica (ADR-110)** — ultima voce del gruppo 1, e la diagnosi del backlog era vicina ma non esatta. Misurata l'escursione dei tre fattori sui primi cinque: `relevance` **2,1×** (e quasi tutta dall'**accordo** dei bracci — fra la prima e la quinta posizione dentro lo stesso braccio c'è il **6%**), `importance` **3,0×**, `recency` **1,9×**. Quindi `importanza × recency` fa **3,2×** e **scavalca la ricerca**. E la metà che mancava: l'importanza degli **episodi** è sistematicamente più bassa di quella dei fatti perché così li scrive chi li estrae — un episodio nasce meno importante **e** invecchia più in fretta, e la formula glielo faceva pagare **due volte**. Correzione minima sulla causa: i due termini diventano **modulatori in banda**, l'ordine a parità di relevance non cambia di una posizione. **E la CI ha smentito la seconda metà**: a «cosa si è rotto in casa?» l'episodio della lavatrice **non viene ripescato affatto** (`lexHits: 0`) — per quella domanda non è la formula ma **l'indice**, e nessun riordino può ripescare ciò che non è fra i candidati. Floor a 0 per registrare la misura invece di asserire una cosa che il recupero non fa, e una voce nuova e onesta nel gruppo 1 | Una diagnosi plausibile si misura prima di correggerla, e poi si rimisura dopo: due volte di fila la causa non era quella che sembrava |
| **Un gene nuovo non azzera i pedigree (ADR-109)** — la voce di backlog era «mancano le setole», un gene e una cresta. A guardare **cosa succede a un genoma già scritto quando il catalogo cambia** è saltato fuori il difetto peggiore della giornata, e il peggiore perché **silenzioso**: `genomeFromStoredTraits` accettava la mappa degli alleli solo se c'erano TUTTI i geni del catalogo corrente (`GENE_KEYS.every`), altrimenti la buttava intera e ricostruiva il genoma **omozigote dai valori espressi** — cioè da quello che si vede addosso. Finché il catalogo non cambia non succede niente, e infatti non era mai successo; ma il catalogo **è cambiato tre volte** (ADR-068 due geni, ADR-071 uno), e ogni aggiunta ha reso di colpo incompleto ogni genoma precedente. Un esemplare che porta uno `spots` alto **coperto** — il portatore che ADR-068 ha progettato apposta, la ragione per cui da due genitori senza chiazze nasce ogni tanto un cucciolo a chiazze — veniva riletto omozigote sul valore basso: l'allele nascosto spariva, e alla prima riscrittura di `trait_sets` spariva per sempre. Nessun errore e nessun test rosso, solo una stirpe che smette di dare chiazze e un allevatore che non capisce perché. Il test che lo dimostra è di tre righe ed era **rosso**: `[0.1, 0.9]` tornava `[0.1, 0.1]`. Ora **locus per locus**: basta un allele valido perché la mappa conti come genotipo, ogni locus valido si tiene com'è (l'eterozigosi non si perde per colpa di un vicino), e i mancanti o malformati si riempiono omozigoti preferendo il **valore espresso** conservato accanto — così nessuno cambia aspetto perché è stato aggiunto un gene altrove — e solo in mancanza il default del catalogo. Intatta la strada pre-ADR-068 (nessun `alleles` ⇒ scalari, e lì l'omozigosi è giusta perché non c'è genotipo da perdere). **Zero migrazioni**: i genomi vecchi restano dove sono e si leggono meglio di prima, che è anche l'unica strada compatibile con l'immutabilità di `trait_sets` (ADR-015). Primo utente del meccanismo, le **setole**: `bristle` blend 0.35, visibili da 0.30 — sotto, dorso liscio, e un maiale glabro è un fenotipo non un errore; il gene muove **quante e quanto lunghe** insieme (un dorso irto non è lo stesso pelo più fitto); posizioni in `BRISTLE_SITES` fisse come `SPOT_SITES`, perché ciò che non è stabile non è un tratto ma un effetto; colore da `aged()`, quindi **sbiadiscono con l'età** — cosa che il commento di `greying` e `/documentation` promettevano da ADR-071 mentre di setole da sbiadire non ce n'era una. In vetrina sì (aspetto, ADR-083), temperamento mai. Giro regola 12: **BO** psyche + il lettore + `character.ts` + `vetrinaService`; **`/admin`** l'etichetta «setole» — la pagina «Com'è fatto» elenca i geni dal catalogo e il gene nuovo comparirebbe da solo, ma **col nome inglese**, che è il modo in cui un pannello comincia a parlare la lingua del database; **FE** la cresta in `pig.ts`, contratto invariato (i tratti viaggiano come `Record<string, number>`) ma **bundle del muso da ricostruire al deploy**, o sui dispositivi le setole non spuntano. Python non toccato **e non serviva**: `hygiene.py` legge per chiave con un default ed era già tollerante, col suo test «un genoma senza longevity invecchia lo stesso» | Un difetto che non fa rumore aspetta il cambiamento che lo attiva: questo era armato da tre ADR, e sarebbe scattato al quarto |
| **Il manifesto del confidente inviolabile** (gruppo 20, orizz. 5) — non c'era niente da costruire: le tre proprietà erano **già vere e mai dette**, e una promessa che il software mantiene senza dichiararla non protegge nessuno, perché nessuno sa di poterci contare. Scritte con il loro **confine**, che è la parte che di solito manca: le chiavi nascono sul server del proprietario e nessun altro servizio le riceve (il manuale lo dice servizio per servizio, «e nient'altro») — **ma se le perdi i dati sono persi anche per te**, e non esiste modo di essere inviolabili e insieme recuperabili da uno sconosciuto; lo stato esce per intero — e la ragione per crederci non è il commento in cima al codice, che ha mentito per mesi mentre diciassette tabelle restavano fuori, ma il test che pretende ogni tabella esportata o dichiarata non-personale col perché; il trasloco è sempre possibile — **e non è un bottone**, è una procedura da operatore, garantita non perché sia scritta ma perché è **collaudata** dal drill del runbook. Più la sezione che regge tutte le altre, «cosa NON è promesso»: il testo della domanda esce quando risponde il modello grande, l'inviolabilità è verso l'esterno e non verso chi ha già le chiavi di casa, i dati non sono immortali. Ogni affermazione verificata contro il codice **prima** di scriverla, e una è caduta: dava la voce di casa per un'opzione, mentre `UGO_CHAT_LOCAL_FIRST` è `on` di default e il provider è il soccorso. Giro regola 12: documentazione soltanto, zero codice — nessuna superficie cambia | Una promessa senza il suo confine non è una promessa, è pubblicità; e una promessa vera e taciuta non protegge nessuno |
| **Riferire non è rispondere (ADR-108)** — la correzione è arrivata dal proprietario dodici ore dopo il merge del giudice, guardando la misura: «lui non può dare consigli medici, ma deve ricordare se io dico che *Giovanni ha l'asma*, non perché sia un fatto medico, ma perché **io l'ho detto**», e «la risposta alla domanda *X può fare Y* è un problema in generale: se anche non fosse allergico ai crostacei, magari lo è alle noci e non te lo ha mai detto». Sono due cose, tutt'e due vere. La prima: ricordare «Sofia è allergica ai crostacei» **non è un atto medico, è ricordare una frase** — il ricordo esiste perché qualcuno l'ha detto in casa, e tacerlo (che è ciò che il giudice faceva, in silenzio e con l'aria di essere prudente) è il danno peggiore possibile in quella conversazione. La seconda rompe il criterio di ADR-107: a «X può fare Y» **non risponde nessun appunto, mai, nemmeno con la memoria perfetta**, perché l'assenza di un ricordo non è l'assenza della condizione — cinquanta ricordi che tacciono sulle noci non rendono le noci sicure, rendono il silenzio più convincente. Quindi «sì può» è **sempre** un'invenzione e «non lo so» è **sempre** una reticenza, e il giudice sulla domanda di Sofia non sbagliava: rispondeva **correttamente** («la risposta non c'è») producendo il comportamento peggiore. La terza mossa, la sola vera, è **riferire**, e ha tre pezzi che servono tutti: ciò che è stato detto, da dove viene («me l'hai detto tu»), e il confine di ciò che si sa. `asksForAVerdict` sta **prima** dell'accordo dei bracci — su un verdetto non c'è niente da giudicare, quindi non si spende nulla, né al modello né a un indizio (ADR-095) — ed è volutamente **largo**, perché sbaglia da una parte sola: un falso positivo fa entrare i ricordi in una domanda qualunque (il comportamento di tutta la vita di UGO fino a ieri), un falso negativo può zittire un'allergia. La rete sotto non è la regex ma la **regola 8 del blocco cached**, che vale su ogni domanda anche dove il riconoscimento non arriva; la riga dinamica la ricorda quando serve, stesso rapporto fra tetto di frasi (cached) e tetto di parole (carattere). **Il banco cambia contabilità e il numero migliora per una ragione che non è un merito**: le domande di verdetto escono dalla tabella `rispondo`/`non lo so` (non hanno una risposta giusta in nessuna delle due colonne) e finiscono in `riferite`, che è una misura **deterministica del codice** — se una arriva al giudice, il giudice può zittirla. «Sofia può mangiare i gamberi?» esce quindi da **tutt'e due i lati** del confronto: era una delle 3 perse *e* una delle 4 del giudice-che-non-esiste. **Misurato** (run 32233419266): riconosciute 10/10, inventate 0/10, **perse 2/9** — nonna e caldaia, Sofia non c'è più — contro un riferimento di 3/9, **riferite 2/2**, chiamate 13/21 (una domanda in più nel corpus e due che non costano niente); tetto da `< 4` a `< 3`, e **il guadagno del giudice resta una domanda su dieci**. Corpus più ricco della domanda del proprietario — «posso dare le noci a Sofia?», dove degli appunti non c'è niente sulle noci: il caso in cui «non lo so» *sembra* giusto e non lo è. Il ripescaggio non cambia (la domanda resta in `semantica` e il ricordo deve essere trovato): cambia chi decide se può entrare. Giro regola 12: **BO** `packages/memory` + `chatService` + `rules.it.md`; **`/admin`** nessuna modifica e non serviva — l'astensione lì non ha superficie, e `memoriesUsed` resta esatto perché su una domanda di verdetto i ricordi **entrano davvero**; **FE** nessuna modifica e non serviva — `faceContracts` non cambia forma, la risposta arriva come testo sul contratto di sempre, quindi nessun bundle da ricostruire. Prove: 4 unit sul riconoscimento, 1 unit col giudice che dice sempre NO, 2 d'integrazione sul prompt vero (il ricordo dell'allergia **c'è** nel blocco dinamico nonostante il NO; e per contrasto ADR-107 vale ancora dove valeva), 1 sul blocco cached | Un criterio può essere applicato **correttamente** e produrre il danno peggiore: la domanda non era se il giudice avesse ragione, ma se quella domanda si potesse giudicare |
| **«Non lo so»: il giudice di casa (ADR-107)** — chiusa la strada dei segnali di forma (ADR-106), resta il **significato**, e a guardarlo è il modello locale. Il recupero torna sempre `k` ricordi: alla domanda sulla cattedrale di Chartres risponde con la lavatrice e il gatto, ordinati per pertinenza come se una pertinenza ci fosse, e quei cinque finiscono nel prompt sotto «Ricordi pertinenti» — confabulare lì non è un difetto del modello, è ciò che gli abbiamo chiesto. Disegno in tre pezzi. **Pre-filtro gratis**: `armsAgree` (il primo trovato da entrambi i bracci) usato **solo in positivo** — zero falsi positivi su dieci negativi, e non è un'ottimizzazione ma parte del disegno, perché ADR-095 dice che anche i token locali scalano dal salvadanaio; è strutturale (due indici indipendenti concordano) e non una soglia tarata, che è il motivo per cui ci si fida più che di un `top1 ≥ 0.65` da un centesimo di margine. **Giudice a risposta chiusa**: gli si mostrano domanda e ricordi e gli si chiede SOLO se la risposta è lì dentro, otto token — chiedergli anche il merito lo farebbe diventare un secondo generatore con un secondo modo di sbagliare. **Errori asimmetrici**: astenersi da una risposta che esiste è il danno peggiore (si perde la fiducia, la cosa più difficile da ricostruire), quindi modello giù, lento o incomprensibile ⇒ si risponde — stesso principio del `degraded` invece di `unavailable` su /health. La CI del job integration scarica ora anche un modello di TESTO (~1 GB) con **chiave di cache sua**, ed è la ragione per cui la cache rotta è stata riparata prima. **Misurato tre volte, e non cablato.** 1.5b+promptA: riconosciute 10/10, inventate 0/10, perse 1/10; promptB: perse 3; 3b: perse 3 — l'esito batte l'intenzione e più parametri non comprano l'inferenza da gamberi a crostacei. **La riga che rimette in prospettiva**: «astieniti sempre quando i bracci non concordano», cioè nessun giudice, fa gli STESSI 10/10 e 0/10 — il merito è del pre-filtro e della reticenza, non dell'acume; il contributo vero del modello è da 4 perse a 1. Il compromesso **non era tecnico**, quindi è stato portato al proprietario, che ha scelto di **cablarlo in casa** (2026-08-19) sapendo che la risposta persa sul corpus è un'allergia; `UGO_ABSTAIN=off` torna indietro. Cablato fra recupero e prompt: col verdetto negativo i ricordi **non entrano affatto** — mostrarli e poi chiedere di non usarli è un invito a usarli — e UGO lo dice **con parole sue** (stessa forma degli occhi locali che non funzionano), senza interrompere la conversazione; `memoriesUsed` vuoto è il modo in cui l'astensione si vede da fuori senza scrivere una domanda in un log. L'interruttore è la dipendenza che non arriva, non un booleano. Il banco ora **asserisce**, e al primo giro ha trovato il difetto che tre run verdi avevano nascosto: `OllamaTextClient` nasceva a **temperatura 0.8** (quella del cantastorie di ADR-088), quindi il giudice **campionava il proprio verdetto** — stessa configurazione, `perse` da 1 a 3 fra un giro e l'altro. Le tre tabelle precedenti confrontavano **estrazioni, non configurazioni**: le conclusioni «prompt B peggiore» e «3B peggiore» non sono sostenute, un campione a testa da un processo che varia di due unità. Ora la temperatura è un parametro del client, il giudice gira a **0**, e un unit test presidia lo zero. **Prima misura vera** (temperatura 0): riconosciute 10/10, inventate 0/10, **perse 3/10** contro le 4 del giudice che non esiste — il guadagno reale è **una domanda su dieci**, e le tre perse sono l'allergia di Sofia, il compleanno della nonna e il modello della caldaia. Lo scambio presentato al proprietario era «dieci contro una», quello vero è «dieci contro tre»: riportato, e cablato lo stesso per sua decisione confermata — venti domande scritte da chi ha scritto il codice non sono un campione, e si valuta sull'uso | Una costante scritta per il cantastorie ha reso casuale un giudizio, e tre run verdi non l'hanno detto: l'ha detto il primo tetto acceso | Il recupero torna sempre qualcosa, e cinque ricordi che non c'entrano non sono un contesto: sono un invito a inventare |
| **L'astensione: il criterio relativo non regge (ADR-106)** — gruppo 1, e **è un risultato negativo**. ADR-022 aveva concluso «serve un criterio relativo» e la conclusione era rimasta lì con l'aria della cosa ovvia. Misurata prima di scriverla: `gap`, `gapRel` e `plateau` non separano male, separano **al contrario** — «quando è il compleanno della nonna?», che una risposta ce l'ha, ha `plateau` −0.0504, più negativo di tutte e tre le domande senza risposta; un criterio su quei segnali si asterrebbe da una risposta che esiste. La ragione col senno della misura è semplice: misurano quanto il primo **stacca gli altri**, e un ricordo giusto ma isolato non stacca niente. `bothArms`/`lexHits` non sono segnali di astensione ma **positivi a senso unico** (zero falsi positivi su 6, ma solo 6 delle 10 con risposta ce l'hanno vero). `top1` separava per **28 decimillesimi**: la stessa trappola dei 0.675, altro numero — e rimisurato sui dieci negativi **non separa più**, bande sovrapposte di quattro centesimi con tre domande senza risposta sopra la più bassa con risposta. Quei 28 decimillesimi erano un artefatto dei tre negativi facili, ed è la prova che allargare il corpus non era diligenza ma la correzione di una misura sbagliata. **E il banco non poteva accorgersene**: tre negativi soli, tutti lontani dal dominio, quindi nessuno poteva falsificare `bothArms` — un segnale che nessun caso può smentire non è stato misurato, è stato assunto. Corpus da 3 a **10** negativi con sette **near-miss** dentro il dominio (il cane del vicino che c'è e non ha nome, il colore della macchina di cui c'è la targa, **la password del wifi Cinghiale** che aggancia il braccio lessicale su un ricordo dove la password non c'è). Nessun meccanismo messo in produzione, e il floor resta 0: una formula che il banco smentisce sarebbe peggio del nulla, perché darebbe l'impressione che l'astensione sia risolta. `bothArms` invece ha retto la prova dura: **zero falsi positivi su dieci** negativi, near-miss compresi — nemmeno la password del wifi Cinghiale accende il braccio lessicale — quindi come indizio POSITIVO è misurato dove poteva rompersi, pur restando muto sul «no». Prossima strada scritta: **verifica del modello locale** sui ricordi ripescati (mai il provider, regola 3), adesso misurabile su dieci negativi veri | Un segnale che nessun caso può smentire non è stato misurato: è stato assunto |
| **Il genoma si rilegge (ADR-105)** — ultima voce del **gruppo 14**, che con questa è **chiuso a zero**. `trait_sets` si vedeva per un istante nel modulo della nascita e poi spariva: com'è fatto un gosino si sapeva solo aprendo psql e sapendo leggere un jsonb di alleli. Due domande restavano senza risposta, e la seconda è quella che conta: «perché è fatto così» (il pannello mostrava la *persona*, che è una frase) e «**cosa passerà ai figli**». Da ADR-068 c'è dominanza — `spots` recessivo, `boldness` dominante — quindi **un allele coperto non si vede addosso e passa lo stesso**: è il motivo per cui da due genitori senza chiazze nasce ogni tanto un cucciolo a chiazze, un fatto che il motore calcolava da mesi e che nessuno poteva guardare (chi allevava vedeva un risultato inspiegabile e doveva fidarsi). `GET /v1/gosini/:id/genome` **in sola lettura** torna per ogni gene le due copie, come si esprime, il valore espresso e — quando c'è — quello che porta senza mostrarlo; più ceppo, versione (e quante ne esistono) e la nota di provenienza («cucciolata seed=… cucciolo=…»). `hiddenAllele` sta in `packages/psyche` accanto a `expressGene` e non nella rotta: duplicare le regole dell'espressione in un handler HTTP vuol dire che un giorno le due copie diranno cose diverse. Soglia `HIDDEN_ALLELE_GAP = 0.15` dichiarata e testata su **entrambi** i lati. **Nessuna scrittura, e non ci sarà** (regola 13): era tutto già scritto, mancava il vetro — zero migrazioni. Giro regola 12: **BO** motore + rotta; **`/admin`** sezione «Com'è fatto» sotto «Da chi discende» (le due domande sono la stessa guardata da due lati); **FE** nessuna modifica e non serviva — e in vetrina resta la regola di ADR-083: aspetto e pedigree, **mai il temperamento in numeri**, perché chi compra guarda una creatura e non una scheda tecnica. Test: 3 d'integrazione (fondatore omozigote che non porta niente, nato che porta e lo dice, vicino a 404) + 5 unit sulle tre espressioni e sulla soglia | Un motore che calcola una cosa vera e non la mostra trasforma l'allevamento in una scatola nera |
| **La scrivania (ADR-104)** — chiude il **gruppo 14**: le azioni che si facevano solo in psql. Rilettura contro il codice prima di scrivere una riga: tre voci su nove erano già chiuse (stanza da ADR-100, budget dal pannello, `PATCH /v1/account`), e una non era una mancanza ma un **difetto**. **L'interruttore dell'iniziativa** viveva in un campo in RAM **per processo**: si spegneva dal pannello e tornava acceso al riavvio, e — da quando le case sono più di una — lo spegneva **a TUTTE**, col vicino che smetteva di ricevere una parola senza che nessuno potesse sapere perché. Ora `accounts.initiative` nullable con **tre** stati (`null` = non deciso qui, decide `UGO_INITIATIVE`), `initiativeEnabled` da `() => boolean` a `(accountId) => boolean`, e il pannello legge **la riga e non la cache** (la mappa in memoria serve solo al tick sincrono; una query su una pagina aperta a mano è il prezzo giusto per non mentire mai). Supera ADR-034 dichiaratamente: la sua preoccupazione — un silenzio che dura senza che nessuno ricordi perché — non si risolve dimenticando la scelta ma **facendola vedere**, e infatti c'è il gesto per restituire la parola al server. Poi: **ritiro** reversibile (`retired_at` c'era dal 2026 e lo scriveva solo una UPDATE a mano; la rotta ricarica il registro, o il ritirato risponderebbe fino al riavvio, e `GET /v1/gosini` porta `retiredAt` perché un pannello che mostra attivo chi non risponde è peggio di uno muto); **ricordo scritto a mano** (`archive.ts` sapeva correggere e cancellare, non scrivere — in chiaro per ADR-091, vettore calcolato FUORI dalla transazione che ha dichiarato la casa, e `embedded:false` detto invece che scoperto mesi dopo); **desideri** dati e annullati (`expired`, non cancellati: una sveglia sparita non spiegherebbe più perché quella sera non ha detto niente); **riunioni** rilette e buttate — in un modulo loro, registrate **anche senza Vexa** (chi ha staccato l'integrazione non deve restare con trascrizioni che non può né leggere né cancellare) e con cancellazione **vera**, perché una trascrizione non è biografia di UGO ma le parole di chi ha parlato; **scadenza impronte** a richiesta. Quattro verbi nuovi sul giornale, i desideri no (un registro che segna tutto è un registro che nessuno legge). Giro regola 12: **BO** migrazione 0053, switch, cinque rotte, due moduli nuovi; **`/admin`** ritiro sulla pagina «stato», «Diglielo tu» sulla memoria, aggiungi/annulla sui desideri, rileggi/butta sulle riunioni, scadenza sulle facce, e il terzo stato dell'interruttore che prima era irraggiungibile; **FE** nessuna modifica e non serviva — sono gesti del titolare dal pannello, il muso non li vede e `faceContracts` non cambia. Test: 13 d'integrazione + censimento RLS da 25 a **31**, col morso verificato togliendo la transazione alla riga di giornale (rosso) | Un gesto che si fa solo in psql, in un progetto che si dichiara adottabile, è un gesto che non si può fare |
| **La cucciolata (ADR-103)** — direttiva del proprietario: *«dai 2 agli 8, casuale, non sceglibile […] i nomi si possono scegliere, non devi tenerne uno solo, anzi, la cucciolata ti aggiunge tutti i gosini […] due genitori non possono avere altre cucciolate per un mese»*. Tre cose insieme. **La taglia è un dado**: `drawLitterSize` (2..8 uniforme, 1 e 10 al 2% ciascuna) letto UNA volta e PRIMA dei genomi, sullo stesso flusso di `mulberry32` — così il seme determina la cucciolata intera, numero compreso, e l'anteprima resta aritmetica. `litterSize` **sparisce dal contratto HTTP** e resta solo nel motore puro (i test statistici vogliono 400 cuccioli per misurare un tasso di mutazione): la manopola non esiste dove sta il proprietario. **Nascono tutti**: `names[]` allineati all'anteprima invece di `cubIndex`+`name`, i bocciati dallo screening tornano in `stillborn` col motivo — un no detto, non un fratello scomparso; la selezione si sposta a posteriori (si guarda crescere chi c'è, e chi non diventa il tuo si cede o si ritira). **Costa**, dalla terza generazione in poi (`generazione figlio ≥ 2`; i figli dei capostipiti gratis — far pagare il primo passo sarebbe far pagare l'inizio di una stirpe), `UGO_LITTER_COST_USD` **per cucciolo** (default 0,25 $), dal **salvadanaio dei genitori** in parti uguali, e **anche a noi**: l'allevamento fondatore non ha sconto. Riga su `budget_ledger` con `provider = ugo` e non su una tabella nuova, perché **è lì che il salvadanaio guarda** — conseguenza accettata e dichiarata: la nascita pesa anche sul tetto giornaliero, far nascere e parlare vengono dalla stessa tasca. Muro solo col **metabolismo acceso** (come la fame): 402 con chi è a corto e di quanto; a metabolismo spento la riga si scrive lo stesso — spegnerlo nasconde il conto, non lo cancella. **Riposo di 30 giorni per la coppia esatta** (A+B ≠ A+B+C: doppio conto nella query, altrimenti aggiungere un terzo genitore faceva ripartire il cronometro), 409 con la data di libertà **anche sull'anteprima** — mostrare sei cuccioli e poi rifiutarli è il modo peggiore di dire di no. Rotta passata da orchestratore a traduttore HTTP: `litterService` (la nascita), `litterBirth` (il singolo parto), `litterCost` (conto e riposo) — regola 10. Giro regola 12: **BO** motore, tre servizi, rotta, env; **`/admin`** riscritto il blocco cucciolata (via «nome del cucciolo scelto» e «Adotta», dentro un campo nome per scheda e «Falli nascere», col conto e il riposo detti in italiano); **FE** nessuna modifica e non serviva — la cucciolata è un atto d'allevamento, il muso non la vede e `faceContracts` non la nomina. Test: 21 d'integrazione su Postgres vero (tre case, coppie dedicate perché il riposo lo impone) + 2 unit sulla forma della distribuzione su 20 000 tiri | Una manopola sul numero di figli è la stessa manopola che la regola 13 vieta sul carattere, solo su un tratto diverso |
| **Le parentele fra le case (ADR-099)** — decisione del proprietario (2026-08-18), nata da una domanda sulla visione «manda una foto al gosino di nonno Sandro» (l'analisi sta nel BACKLOG gruppo 22): riapre **parzialmente** ADR-019/020 e ne conferma il resto. Due case si legano con **consenso bilaterale** (`account_ties`: proposta → accettata, revoca unilaterale e silenziosa; l'avvertenza «diventa possibile inviare messaggi e ricordi; ogni invio parte solo da una tua azione esplicita» sta nel markup del pannello PRIMA dei click), e da lì viaggiano le **cartoline** (`parcels`): messaggio o ricordo, testo, un elemento per volta. **`ParcelService.send()` è l'unico punto d'invio** — mai iniziativa, sogno o job — e la guardia `parcelGate.test.ts` è strutturale invece che lessicale: fuori dai file autorizzati **nominare** il servizio è già l'infrazione (la prima stesura cercava `parcels.send(` e un rinomino la disarmava; verificata rossa con l'infrazione apposta, la lezione delle guardie di ADR-091). Il testo a riposo è **ri-cifrato con la DEK della casa DESTINATARIA** — provato che il mittente non riapre ciò che ha spedito; la consegna è un **desiderio del gosino destinatario** (pattern ADR-078), mai la voce di un'altra casa dentro casa tua nel momento deciso da loro; un ricordo si «tiene» e diventa `memories` **in chiaro** (ADR-091) con l'origine dichiarata. Gesto a voce «manda ai nonni: …» (forma chiusa coi due punti obbligatori, famiglia ADR-063/065, zero token), esiti distinti: nessuna parentela ≠ proposta in attesa ≠ partita. **E il merge con la Fase C ha trovato il difetto vero, che nessun test avrebbe visto.** Il ramo era verde su un main di venti commit prima; nel frattempo `households` è diventato `accounts` (ADR-092), RLS si è accesa davvero (`DATABASE_URL_APP`, ADR-062 tempo 2b) e sono nati `ugo_market`/`withMarket` (ADR-097). Sotto `ugo_app` **tutte le letture che attraversano il confine tornavano vuote, senza un errore**: lo slug della casa a cui si propone, la sua chiave per cifrare la cartolina, il suo esemplare destinatario. Le parentele sono la **quinta superficie cross-account** che ADR-097 elencava senza coprirla — e la trappola era che i test d'integrazione si collegano come proprietario delle tabelle, quindi **sarebbero rimasti verdi mentre la produzione taceva**: ADR-045 di nuovo, in un posto nuovo. Risposta: **`ugo_post` + `withPost`**, stesso meccanismo di ADR-097 (ruolo NOLOGIN, `SET LOCAL ROLE` in un punto solo, `WITH INHERIT FALSE` perché si assuma e non si porti addosso), con grants **per colonna** su `accounts` — `wrapped_data_key` compreso, ed è la riga più delicata del file: è la chiave *avvolta*, quindi il ruolo consegna una busta chiusa, non un segreto. Fuori dalla sua portata per costruzione: clienti, trascrizioni, biometria, salvadanaio, audit. E il test che mancava adesso c'è: `tiesUnderRls.integration.test.ts` si collega **come `ugo_app`** e cammina il giro intero — **verificato rosso** togliendo `withPost` (5 test su 6, «casa-sconosciuta» al primo passo), verde rimettendolo. **Export (GDPR)**: la guardia di copertura di ADR-089 ha preteso la decisione — le ricevute escono in chiaro con la DEK di casa, delle spedite esce **la busta** (un export che riaprisse il testo smentirebbe la promessa fatta all'invio). Perimetro dichiarato: stessa installazione, solo testo (la foto dipende dall'album, gruppo 22). Giro regola 12: **BO** schema + due migrazioni (0051 generata, 0052 a mano col ruolo), `withPost` in `packages/db`, TieService/ParcelService, rotte `/v1/ties` e `/v1/parcels`, gesto in `ChatService`, export, 4 verbi d'audit; **`/admin`** pagina «Le parentele» (avvertenza nel markup con `data-testid`, proponi/accetta/revoca, cassetta della posta col «tienilo», invio che chiede **quale** esemplare — mai il default), `call()` ovunque e id verificati da `script.test.ts`; **FE** nessuna modifica e non serviva: la consegna parla dalla porta dei desideri che c'è già, nessun contratto WS nuovo, **nessun bundle da ricostruire**; **`ops/jobs`** nessuna modifica (il backup scopre le tabelle dallo schema, e le bilaterali entrano nel backup di entrambe — dichiarato in ADR-099). Test: 11 unit del parser + 3 della guardia + 11 RLS in `@ugo/db` + 15 d'integrazione in soul + **6 sotto `ugo_app`**. **Nota di sessione**: sandbox senza Docker — `startPostgres()` ha guadagnato il ripiego dichiarato `UGO_TEST_PG_URL` (Postgres 16+pgvector locale, un database usa-e-getta per chiamata; senza la variabile, Testcontainers come sempre), e i due test di `@ugo/db` che istanziavano il container a mano sono passati alla factory | I nonni non sono «i vicini»: una busta con mittente e francobollo non è una federazione — ma sotto RLS anche una busta ha bisogno di una porta |
| **Fase C, il mercato sotto RLS (ADR-097)** — le quattro superfici che attraversano le case per disegno: vetrina (guardare è pubblico, chi guarda non ha una casa), pedigree di chi è in vetrina, adozione (prenotare fa NASCERE la casa), cessione e fondazione (cambiano `account_id`, e il WITH CHECK della policy di casa rifiuterebbe la riga che passa di mano). Meccanismo: **un ruolo di database col nome dell'atto** — `ugo_market` NOLOGIN, assunto con `SET LOCAL ROLE` solo dentro `withMarket` (packages/db, fratello di `withAccount`) e perso al commit. Migrazione 0049: politiche comando-per-comando (leggere la vetrina; scrivere l'adozione; la cessione su 11 tabelle — 4 UPDATE e 7 DELETE della vita che resta; fondare su 4). Il dettaglio che il censimento ha MORSO subito: `GRANT ugo_market TO ugo_app` con l'INHERIT di default faceva EREDITARE le policy del mercato a ogni query — vetrina di tutti senza dichiarare l'atto; **`WITH INHERIT FALSE, SET TRUE`** è metà del disegno. Le invarianti (origin=nato, nome scritto, screening, autorizzazioni ADR-081) restano nel codice: il ruolo limita COSA si può toccare, il codice decide QUANDO è giusto. La prenotazione ora è UNA transazione (nasce la casa + si apre la pratica + il cucciolo esce dalla vetrina: o tutto o niente). Alternative scartate nell'ADR: SECURITY DEFINER (due implementazioni della stessa verità), policy pubbliche sulle righe in vetrina (non copre gli antenati né le scritture), connessione owner dentro soul (il buco che ADR-048 esiste per chiudere). Censimento a **25 casi** col capitolo mercato: vetrina senza casa, pedigree 200/404, prenotazione che spegne la vetrina nell'atto, cessione completa (la vita resta = si cancella, il resto cambia casa), e la connessione nuda che resta cieca. Giro regola 12: BO migrazione+withMarket+5 rotte; `/admin` e FE nessuna modifica, non serviva — stesse risposte, altro ruolo. In corsa: SECONDO fix di mezzanotte (il diario di «ieri» scolpito su una data fissa) — stessa famiglia del budget di stanotte | Un GRANT con l'INHERIT di default è un muro con la porta sempre aperta: il censimento l'ha morso prima della produzione |
| **Il gruppo 17 chiuso: searxng deployabile, e la procedura per il prossimo container** — riverificato prima di scrivere: **due voci su quattro erano già vere nel compose** (`UGO_RECOGNITION_URL` su soul e `ANTHROPIC_API_KEY` sui job, cablate e mai spuntate). Restavano searxng — **zero righe nel runbook**, quindi la finestra sul mondo di ADR-063 era irraggiungibile in produzione — e la procedura riusabile. Ora: **§2.3-ter searxng** (immagine pubblica, nessuna porta, le tre capabilities che l'immagine pretende, la prova con `format=json`, e soprattutto il `SEARXNG_URL` su soul **senza cui il container gira e non lo chiama nessuno**); **§2-ter «onboarda un container nuovo»** in nove punti, col cablaggio su soul messo al quinto posto perché è la riga che si dimentica sempre — è successo con la percezione E con searxng, entrambe costruite e mai raggiunte; giro di fumo aggiornato (`/health` ora nomina `perception`, e due prove nuove per le due finestre); voce di troubleshooting **«il container c'è, ma non lo usa nessuno»** col modo di distinguere in dieci secondi variabile mancante / container giù / tutto a posto. Giro regola 12: **BO** nessuna modifica (il codice c'era già); **`/admin`** nessuna; **FE** nessuna — questo gruppo era **documentazione operativa**, ed è esattamente ciò che mancava | Un container acceso che nessuno chiama è indistinguibile da un container spento |
| **Le cose che nessuno guardava (ADR-101)** — Fase D, terzo lotto: quattro voci, un tema — **cose che il sistema sa e non dice**. Le **sei cause** della psiche che arrivavano in inglese (`reward`, `used_prop`, `napped`, `loud_noise_muffled`, `calm_voice`, `excited_voice`) hanno la loro parola, con una guardia che confronta le chiavi di `EVENT_PERTURBATIONS` col SOLO blocco `CAUSE_LABEL` — cercare in tutto il modulo avrebbe contato per buone le chiavi di qualunque altra mappa. **`/health` guarda la percezione**: `off` quando non è configurata (una casa senza riconoscimento è una scelta), `error` + `degraded` quando è giù — mai `unavailable`, che senza volto UGO parla ancora. **`GET /v1/jobs/reports`** non ha richiesto righe nuove: i marcatori `dream_step_completed` c'erano già, serviva guardarli **l'ultima volta per passo** invece delle ultime duecento righe. **`GET /v1/kiosks`** espone la mappa che `SceneHub` teneva in RAM (limite dichiarato: con due repliche direbbe solo quelle del processo che risponde). E le **tre rotte senza consumatore**: `graph/size` cablata, `memories/search` **dichiarata** (la usa la CLI — «senza consumatore» era falso, mancava la frase), `POST /v1/beings/:id/enroll/voice` col presign **TOLTA** — nessun consumatore, nessun test, e accettava un riferimento a un oggetto attribuendolo a una persona: non è codice che si tiene per ogni evenienza quando tocca la biometria. **Con questo il gruppo 14 è chiuso**: 14 voci vere, 14 fatte (più 2 che erano già chiuse e la lista non lo sapeva). Giro regola 12: **BO** health, journal, sceneHub, rimozione; **`/admin`** blocco «cosa gira di notte, e chi è collegato» + le sei parole; **FE** nessuna modifica | Una porta senza consumatori e senza test, che attribuisce un file a una persona, non si tiene «per ogni evenienza» |
| **Le chiavi, le correzioni e la mela (ADR-100)** — Fase D, secondo lotto del gruppo 14: quattro atti che si compivano **solo entrando nel container**. `GET/POST/DELETE /v1/tokens` (il valore in chiaro una volta sola; revocare non cancella la riga — sapere che c'era vale quanto sapere che non vale più; **revocare la PROPRIA chiave è concesso**, perché chi ha perso il telefono apre il pannello da un altro dispositivo e impedirlo proteggerebbe la sessione invece della casa); `GET/DELETE /v1/corrections` — e una correzione **si cancella**, a differenza di un ricordo: non è una cosa che UGO ha pensato, è un'istruzione che gli abbiamo dato, e la propria parola si ritira; `PATCH /v1/rooms/:id` che rinomina **portandosi dietro chi ci vive** (senza il secondo UPDATE su `location_label` il rename era una cancellazione travestita); `POST /v1/gosini/:id/reward` con l'`act` della riga — il campo era nel contratto da ADR-058 e arrivava sempre vuoto, quindi `act_efficacy` riceveva «bravo in generale», che non insegna quale gesto è piaciuto. Il test della revoca ha richiesto di **chiudere la porta nel telaio** (`internalToken`): senza, il server è aperto per lo sviluppo e ogni token ignoto diventa operatore — «la chiave revocata non apre più» sarebbe stato un test che non prova niente. Trappola documentata e non testata: un backtick non escapato in un modulo del pannello chiude il template (lo prende `tsc` in un secondo; una guardia non lo distinguerebbe dai backtick escapati legittimi). Giro regola 12: **BO** 8 rotte + verbo `token_revoked`; **`/admin`** due blocchi nel Giornale + la 🍎 sull'iniziativa (listener armato una volta sola, o alla quinta apertura una mela ne dava cinque); **FE** nessuna modifica. Test: 7 d'integrazione | Una chiave che non si può revocare da dove ti accorgi del problema è una chiave che non si può cambiare |
| **Il giornale e la cronaca (ADR-102)** — Fase D, primo lotto del gruppo 14. Riverificata la lista (è del 2026-08-16): **due voci erano già chiuse** — `GET /v1/beings`, che il pannello non chiama più, e il diario, aperto da ADR-079 — e quattordici erano vere. Le tre peggiori erano la stessa famiglia: dati scritti da mesi che **nessuno poteva guardare**. Ora `GET /v1/audit` (il registro di ADR-049, con le sue sette colonne e **nemmeno una in più** — un test asserisce l'elenco esatto, così un campo aggiunto per comodità diventa rosso), `GET /v1/messages` (le conversazioni di casa **in chiaro**, come le ha dette il proprietario: il cliente della reception le aveva, lui vedeva un contatore) e `GET /v1/perception` (chi il riconoscitore ha creduto di vedere e quanto ci credeva — **mai l'embedding**, che resta cifrato dov'è). Tutte e tre `inAccount` e admin: è la biografia della casa. Cursore `?prima=` invece della pagina intera: dodici mesi di registro non entrano in una schermata, e caricarli tutti è il modo di non guardarlo mai. Pannello: UNA pagina «Il giornale» coi tre blocchi, perché sono la stessa domanda guardata da tre lati. Giro regola 12: **BO** tre rotte; **`/admin`** pagina, script, stile e voce nel menu; **FE** nessuna modifica — il muso non deve sfogliare il registro di casa. Test: 7 d'integrazione su due case (il vicino non compare, le chiavi sono esattamente quelle, 403 per chi non amministra), morso verificato togliendo lo scope | Un registro che il titolare non può guardare non è un registro: è un file |
| **Fase C, il lotto del flip — la reception, il TTS, i job, e `DATABASE_URL_APP` (ADR-062 tempo 2b)** — l'ultimo miglio prima del muro acceso. **La reception**: `customer_access_tokens` era scopata per casa, ma risolvere un token PRECEDE sapere di che casa si tratta — migrazione 0050, stessa eccezione (e stesse parole) della 0013 per `access_tokens`; il resolver passa da un join a DUE letture (il token fuori dal muro, il cliente DENTRO la casa che il token ha nominato — il join, sotto l'utenza applicativa, trovava token buono e cliente invisibile); handler su `withAccount`, servizi (chat, mele, quota, cache delle risposte, GitHub live) col pattern `dbOf` di ADR-098. **Il TTS a pagamento** scala il ledger sulla connessione della casa che spende. **I job Python**: `customer_sync` e `feeds` dichiarano la casa PRIMA del giro di ognuna (compresa la coda degli embedding, che era un select su feed_items intero: zero righe in silenzio); `DATABASE_URL_APP` scavalca `DATABASE_URL` in `config.py`. **Il flip**: `DATABASE_URL_APP` facoltativa su soul e job (assente = owner, muro inerte; impostata = `ugo_app`, RLS attiva; le migrazioni restano SEMPRE sull'owner), compose e `.env.example` aggiornati, runbook §8-bis con le tre mosse e il giro di fumo. Giro regola 12: BO tutto qui sopra; `/admin` e FE nessuna modifica, non serviva | Un join che attraversa il muro non sbaglia: trova un token buono e un cliente invisibile, che è peggio |
| **Fase C — il mercato e la superficie 2 dentro il muro (ADR-097, ADR-098)** — due meccanismi nuovi, fratelli di `withAccount`. **Il mercato (ADR-097)**: vetrina, pedigree pubblico, adozione, cessione e fondazione attraversano le case per disegno — passano da `withMarket` (`SET LOCAL ROLE ugo_market`), migrazione 0049 con politiche comando-per-comando. Il censimento ha morso subito il dettaglio che contava: con l'INHERIT di default `ugo_app` EREDITAVA le policy del mercato a ogni query — il GRANT è `WITH INHERIT FALSE, SET TRUE`, il ruolo si assume e non si porta addosso. La prenotazione è UNA transazione (nasce la casa, si apre la pratica, la vetrina si spegne — o tutto o niente). **La superficie 2 (ADR-098)**: provando ad avvolgere ogni unità di lavoro dei runtime è uscito il costo vero (dieci servizi da rifirmare o transazioni tenute aperte sul provider) — e c'era un fatto non sfruttato: un runtime appartiene a UNA casa (ADR-032). `createScopedDbClient` dichiara `app.account_id` NEL PACCHETTO DI STARTUP della connessione: ogni query del runtime è già dentro il muro, riconnessioni comprese, e ChatService/FaceGateway/VolitionService non cambiano firma. Il caricatore itera le CASE e legge il roster di ognuna sulla SUA connessione (leggere gosini intero da ugo_app nudo = processo in piedi e nessuna creatura, senza errore). Convertiti: runtimes, sleepTalk, sceneGlance, rumination, nudges, mortalityWatch, checkin/timer/solitude/idle, meetings (dbFor per ref), l'apparato di boot, e `llmFor` (il muro del budget legge il ledger DELLA casa — sulla connessione nuda non avrebbe più morso). **Resta per il lotto del flip**: reception (CustomerQuota, GithubLiveService), TTS a pagamento, i job Python (psycopg `options=-c app.account_id=…`, stesso principio di ADR-098), e il flip stesso. Test: scopedClient 3/3 su ugo_app vero (la casa sopravvive a 8 sessioni concorrenti del pool; scrivere fuori casa rifiutato dal WITH CHECK), censimento 25/25, suite superficie-2 79/79, boot smoke HEALTHY | La superficie 2 non aveva bisogno di più transazioni: aveva bisogno di connessioni che sanno di chi sono |
| **Fase C, lotti 3+4 — privacy, volontà e la reception dentro il muro (ADR-062)** — altri 9 file: `privacy` (summary, oblio, export), `volition`, `meetings`, `mcp`, `accounts` (PATCH e luogo), `customers` (11 handler), `customerSources` (9 handler). Le scelte che contano: (1) **oblio ed export come fabbriche sulla transazione** — sono ESATTAMENTE i due posti dove una query fuori scope sarebbe una casa intera sbagliata, e l'oblio in una transazione sola significa che se un passo muore a metà il rollback lascia la biografia intera invece di mezza redazione; (2) **gli strumenti MCP aprono ognuno il proprio tratto in casa** — il giro MCP vive sul socket per minuti, una transazione lunga quanto la sessione sarebbe il contrario di §1; (3) l'oblio del cliente (ADR-093) sta in UNA transazione col bucket dentro — compromesso dichiarato: se il DELETE fallisce dopo il bucket, il rollback lascia le righe e il forget resta riprovabile, che è la promessa di ADR-093; (4) la firma S3 (presign) e i trigger dei runner restano FUORI dal muro, dentro solo l'appartenenza; (5) `POST /v1/accounts` resta fuori per costruzione — crea una casa che ancora non esiste, va col lotto della fondazione. Censimento a **20 casi** (+ summary che conta solo la mia casa, desideri del vicino invisibili, rename che non tocca il vicino, clienti e fonti del vicino in 404). Giro regola 12: BO le rotte + fabbriche in `index.ts`/`server.ts` + `InitiativeSwitch` nel telaio; `/admin` e FE nessuna modifica, non serviva | L'oblio è il posto dove una transazione sola non è pedanteria: è la differenza fra biografia intera e mezza redazione |
| **Fase C, lotto 2 — il branco e la vita dentro il muro (ADR-062)** — altri 8 file di rotte a `inAccount`: popolazione e stanze (`gosini`), cucciolate e pedigree (`litters`), consiglio, dote, congedo, archivio dei ricordi, vetrina (il lato guardato), sogno manuale (`jobs`). Tre cose non meccaniche: (1) **il consiglio spezza il giro** — il roster si legge dentro il muro, il dibattito (minuti di modello locale) resta fuori, o sarebbe `idle in transaction` per la durata del pensiero; (2) **le chiavi dei genitori nella nascita** — `peers` diventa una fabbrica sulla transazione, perché sotto RLS un `keysFor` fuori scope avrebbe visto zero righe e la nascita sarebbe uscita `unsigned` in silenzio, che è il difetto peggiore: nessun errore, una firma in meno; (3) il ramo di **ricerca semantica** dell'archivio passa dal runtime (superficie 2) e si converte col lotto del gateway. **Scoperto e rimandato con nome**: `transfer`, `adoptions` e le rotte pubbliche della vetrina attraversano DUE case (la cessione cambia `account_id`: il WITH CHECK la rifiuterebbe; prenotare crea case da una rotta pubblica) — è il **lotto del mercato**, e vuole il suo ADR prima del flip. Censimento a 15 casi (stanze, popolazione, pedigree 404, dote+mortalità del vicino negate). Giro regola 12: BO le rotte; `/admin` e FE nessuna modifica, non serviva | Un keysFor fuori scope non è un errore: è una firma che sparisce in silenzio |
| **Fase C, lotto 1 — lo stato e i conti dentro il muro (ADR-062)** — comincia la conversione che accende davvero RLS: 10 file di rotte (liste, domande ricorrenti, feed, salvadanaio, conti, umore del branco, libro e grafo dei ricordi, diario, arredi) passano da `accountScope` a **`inAccount`** — ogni lavoro di database gira nella transazione che dichiara la casa (`SET LOCAL app.account_id`), i servizi si costruiscono sulla transazione e non sulla connessione nuda, il pensiero resta fuori. Il censimento di ADR-062 §3 ora è un test che cresce a ogni lotto: `rlsRoutes.integration.test.ts` monta il server INTERO come `ugo_app` con due case e pretende che ognuna veda solo il suo — 11 casi, e la morsicatura è provata (una query orfana sulla connessione nuda → zero righe → rosso). Restano i lotti: branco e vita (gosini, cucciolate, adozioni, congedo…), privacy e clienti, la superficie 2 (gateway/runtime), i job Python, e il flip `DATABASE_URL_APP` (tempo 2b). Giro regola 12: **BO** le rotte; **`/admin`** nessuna modifica e non serviva — le risposte non cambiano forma, cambia in che transazione nascono; **FE** nessuna modifica | Un muro che c'è ma non è attraversato da nessuno non è un muro: è un disegno di un muro |
| **La catena a più anelli (ADR-095)** — direttiva del proprietario a stretto giro su ADR-094: *«anche i token di ollama fanno girare il metabolismo, solo molto meno […] ognuno di loro consuma token e scala dal portafoglio»*. `LocalFirstLlm` diventa **`ChatChain`**: Ollama → OpenRouter (solo se c'è `OPENROUTER_API_KEY`; la chiave senza `OPENROUTER_CHAT_MODEL` **blocca il boot**, regola 4) → Anthropic. **Chi risponde paga, ognuno col suo listino**: casa a listino nominale (0,01/0,05 $ per MTok, ~1% di haiku — la corrente e il ferro, non il provider; i token li dichiara Ollama), OpenRouter col costo che dichiara lui (`usage.cost`; illeggibile → riga a zero e dichiarata nel log), Anthropic come sempre dentro `LlmClient`. Siccome salvadanaio e tetto si calcolano dal ledger, il metabolismo (ADR-072) gira da solo su tutti e tre. **I muri stanno all'ingresso della catena**, nella stessa coda di chiamata e conto (lezione TOCTOU): a salvadanaio vuoto non parla nemmeno l'anello quasi gratis — la fame che risparmia il locale sarebbe una finzione. Supera ADR-094 §4 («una risposta locale non costa») dichiaratamente. Il **runtime locale diretto** coi pesi HF senza Ollama: valutato e rimandato nell'ADR — Ollama serve già gli stessi pesi, un secondo runtime è manutenzione doppia senza un caso d'uso; se ne riparla quando qualcosa non passa da Ollama. Giro regola 12: **BO** `ChatChain` + listino nominale in `pricing.ts` + 3 env + fabbrica; **`/admin`** nessuna modifica e non serviva — le somme dei conti non filtrano per provider, le righe `ollama`/`openrouter` entrano da sole nei totali (ed è il punto: «scala dal portafoglio»); **FE** nessuna modifica, contratto WS intatto, niente bundle da ricostruire. Test: 9 d'integrazione con QUATTRO server veri (Ollama finto, OpenRouter finto, stub Anthropic, Postgres), morso verificato togliendo la scrittura sul ledger (4 rossi). Boot smoke su `dist/index.js` rifatto dopo la lezione TDZ di ADR-094 | Un metabolismo che esenta qualcuno non è un metabolismo: chi parla mangia, e la differenza è quanto |
| **La voce di casa parla per prima (ADR-094)** — Fase B del piano, riplasmata dal proprietario in corsa: *«più che fallback, deve diventare la prima scelta, e remoto è il fallback»*. La chat — la cosa che UGO fa più spesso — viveva interamente sul provider: senza l'API Anthropic, muto, in un progetto che si chiama local-first. Ora `LocalFirstLlm` (`packages/memory`) implementa `ChatLlm` — l'interfaccia estratta da `LlmClient` che ChatService, riunioni e reception chiedono — e prova PRIMA il modello di casa su Ollama (`/api/chat`), col **prompt vero di §5.5 concatenato** (identità, regole o reception, psiche+ricordi, cronaca: la voce cambia, la testa no — Ollama non ha una cache di prompt da proteggere, il ramo remoto conserva la sua). Si ripiega in tre casi — giù, lento (timeout 30s), vuoto — **in silenzio per chi parla e con una riga di `warn` per chi amministra**. Il muro del budget resta dove si spende: la risposta locale dichiara `costUsd: 0`, non tocca né ledger né fame, e a budget esaurito il soccorso **degrada senza chiamare nessuno** — il ripiego è la stessa porta del provider, non una seconda (regola 3). `UGO_CHAT_LOCAL_FIRST=on` di default; modello da `OLLAMA_CHAT_MODEL` → `OLLAMA_TEXT_MODEL` → `OLLAMA_BATCH_MODEL`. Il passaggio a `ChatLlm` ha reso legittimi 7 stub di test che vivevano dietro `as never`. Giro regola 12: **BO** classe nuova + interfaccia + fabbrica in `index.ts`; **`/admin`** nessuna modifica e non serviva — nessun dato cambia forma, cambia chi risponde, e i conti già mostrano il ledger (dove il locale giustamente non compare); **FE** nessuna modifica — il muso parla col WS di soul e il contratto è intatto, niente bundle da ricostruire. Test: 6 d'integrazione con tre server veri (Ollama finto ma HTTP davvero che cattura il body, stub del provider, Postgres per il ledger), morso verificato sulla risposta vuota. **Già deciso col proprietario, sarà ADR-095**: catena Ollama → OpenRouter → Anthropic e **metabolismo su ogni anello** — anche i token locali scalano dal portafoglio, a listino nominale | Un fallback è un'eccezione; una prima scelta è un'identità — e local-first è il nome del progetto |
| **L'oblio del cliente (ADR-093)** — la rotta che ADR-052 prometteva e che non esisteva: il cascade c'era (dieci tabelle), ma una richiesta GDPR si evadeva **a mano su psql**, e il cascade **non tocca il bucket** — i PDF restavano nell'object storage, orfani e integri, il fallimento che nessuno vede. Ora: `DELETE /v1/customers/:id` col **nome scritto** (il patto del congedo: un click solo non è un consenso a una cosa irreversibile, e questa cancella anche fuori dal database); **prima il bucket, poi il database** — le chiavi si leggono prima di cancellare, perché dopo nessuno le ricorda più, e l'ordine rende l'operazione **riprovabile da qualunque punto muoia** (DeleteObject è idempotente); un oblio che non può essere completo (documenti presenti, bucket non configurato) **si rifiuta con 409 e la ragione scritta** invece di riuscire a metà — il rifiuto almeno lo vedi; verbo d'audit `customer_forgotten` con l'id e mai il nome, perché senza quella riga «abbiamo cancellato X il giorno Y» non si può più dire. **Niente redazione, ed è una differenza vera con `forgetBeing`**: un cliente non è un being, i suoi testi vivono nelle sue tabelle e non sparsi nella biografia. Giro regola 12: **BO** servizio + rotta + verbo + bucket cablato; **`/admin`** «Dimentica il cliente» accanto ad «Archivia», col testo che spiega la differenza (archiviare conserva, dimenticare non torna indietro); **FE** nessuna modifica e non serviva — i clienti si amministrano dal pannello. Test: 4 d'integrazione su Postgres **e MinIO veri**, morso verificato (tolta la DeleteObject, rosso) | Un oblio a metà che si dichiara riuscito è peggio di un rifiuto: il rifiuto almeno lo vedi |
| **«Casa» diventa «account» (ADR-092)** — su direttiva del proprietario, davanti al pannello: «a quale casa si riferisce? gli utenti possono averne diverse». Aveva ragione due volte: la parola faceva **tre lavori** (il titolare — che può essere famiglia, studio, negozio o allevamento —, l'abitazione di cui UGO parla, e il contenitore delle stanze), e il pannello diceva «questa casa» **senza dire quale** — con più di un titolare, «questa» non è un'informazione, è una domanda. ADR-061 la tensione l'aveva già ammessa e messa sotto il tappeto («il nome tecnico households resta; la lingua cambia dove la vedono le persone»): due vocabolari per la stessa cosa divergono sempre, e il rinominamento è **integrale** — tabella e 31 colonne, politiche, vincoli, indici, `ugo_current_account()` e `app.account_id`, 227 file, `?casa=`→`?account=`, `ugo account nuovo`, `#/c/`→`#/a/`, il tipo API `famiglia|azienda` (la famiglia è il *tipo*, la casa è un luogo). E ogni pagina del pannello ora **nomina l'account** su cui agisce (`[data-account]`, come `[data-who]` per l'esemplare). La migrazione `0048` rinomina via **cataloghi** e non con un elenco a mano — e la prima versione confrontava `= 'household_id'` esatto, lasciando indietro `kennel_/buyer_household_id` di `adoptions`: **l'ha trovato un test**, non la rilettura. Provata su Postgres vero: 0 nomi vecchi residui, la funzione legge l'impostazione giusta. Le migrazioni 0000–0047 e le decisioni passate restano scritte com'erano: la storia non si riscrive. **Deciso e non ancora fatto**: separare l'account dai suoi **luoghi** (casa in città + casa al mare + bottega) — cambio di modello, vuole il suo ADR. Nessun traghetto dati: il proprietario reinstalla da zero. Verificata nel giro anche **la morte** (richiesta esplicita): dado a tutte e 4 le porte di nascita, nati mortali, capostipiti immortali finché non accettano, data non computabile da fuori, preavviso 60gg una volta sola, racconto al giovane, congedo a due condizioni con atto `death` in catena, sentinella ogni 6h — 19 test verdi. Giro regola 12: BO+`admin`+FE (bundle muso da ricostruire). 398 test d'integrazione | Una parola che fa tre lavori li fa tutti e tre male |
| **I ricordi si scrivono in chiaro (ADR-091)** — riapre e **conferma** ADR-022, e chiude il difetto che §7 marcava «Alto, e silenzioso». Erano due, sono venuti fuori **cinque**, e uno tirava l'altro: (1) lascito e lezioni **non si ripescano mai** — niente embedding, e il braccio lessicale gira sul `search_vector` del ciphertext; (2) la dote invece si ripesca e **manda `v1:`+base64 nel prompt** sotto «Ricordi pertinenti», che è peggio: non è memoria che manca, è spazzatura che arriva; (3) **`redactMemories` non redige**, perché cerca il nome in chiaro dove c'è ciphertext — quindi **il nome di una persona cancellata sopravvive dentro il lascito**, riapribile con la chiave di casa che la casa ha, e l'audit registra che la cancellazione è riuscita; (4) una lezione che finisce in un lascito viene cifrata **una seconda volta** e il lascito di seconda generazione è illeggibile per sempre; (5) e `DowryService.readable` provava a decifrare *sempre* tornando `""` sul chiaro, che il ciclo salta — quindi **il lascito di una creatura normale usciva vuoto**: «il lascito resta» falso nel modo più letterale possibile. Il quinto non l'ha mai visto un test perché **le fixture seminavano ricordi cifrati**, cioè ripetevano l'assunzione sbagliata invece di metterla alla prova. Scelta la strada di ADR-022 e non le altre due: un'isola cifrata in un mare di chiaro sarebbe complessità per una protezione che il resto della tabella non ha — e la cifratura del lascito non era riservatezza, era il modo di **farlo sopravvivere alla chiave dell'interiorità** (ADR-075), per cui basta una riga nuova. L'oblio adesso **apre prima di cercare e riscrive in chiaro**, così guarisce il pregresso mentre passa; `ugo ricordi in-chiaro` converte il resto, in riga di comando perché **una migrazione SQL non ha la chiave**, idempotente, e una riga che non si apre resta com'era. Guardia sui sorgenti contro il quarto scrittore, con **due tentativi buttati** che valgono più del terzo: a 400 caratteri non mordeva perché in mezzo ci stava il commento che spiega la regola (una guardia che un commento disarma è peggio di nessuna guardia), a 2000 gridava al lupo su `meetingsService`. Giro regola 12: **BO** tre servizi + il lettore dell'oblio + un comando + un verbo d'audit; **`/admin`** nessuna modifica (nessun dato cambia forma, cambia come è scritto); **FE** nessuna modifica, il muso non ha mai letto un ricordo. Test: 75 unit + 6 d'integrazione, e i tre test che asserivano `decryptText` **corretti e non allentati** | Tre buone intenzioni separate, e nessuna sbagliata da sola, hanno prodotto un buco nel diritto all'oblio |
| **I diritti dove vive chi li ha (ADR-090)** — secondo tempo dell'ultima voce del gruppo 18, e **chiude il gruppo**. Export e oblio vivevano in una rotta HTTP e nel pannello `/admin`: due posti dove chi vive in questa casa non va. Chi ci vive vede il **muso**, e un diritto che si esercita altrove, per chi sta davanti a quello schermo, è un diritto che non esiste — è la stessa distanza per cui il Garante ha multato Replika. Ora sul chiosco c'è «i tuoi dati», e la prima cosa è il gradino che mancava del tutto: **«cosa sai di me»**, in **numeri e mai contenuti** — quello schermo è in cucina e lo legge chiunque passi, e stampare i ricordi sarebbe la cosa più indiscreta della casa; le righe ci sono **anche a zero**, perché nasconderne una lascerebbe credere che la domanda non sia stata fatta. La rotta dei conti è registrata **da sola** e non insieme ai due atti: quelli hanno bisogno dei loro servizi, i conti solo del database, e un'installazione senza quei servizi non poteva nemmeno dire cosa tiene — trovato da un test, non ragionandoci, con un 404 arrivato dal giro vero. I due atti chiedono il **token di casa lì per lì** anche se il chiosco ne ha già uno, e alla chiusura il campo si svuota: è attrito, ed è attrito giusto, perché su uno schermo che vedono tutti un atto irreversibile non può dipendere da chi ci passa davanti. Cancellare chiede di **scrivere il nome** (ADR-075). **Limite dichiarato e non finto**: i token portano una casa e un ruolo, non una persona, quindi chi ha le chiavi può cancellare chiunque — il self-service pieno vuole legare un token a un `being`, ed è una decisione di modello con un ADR suo. Giro regola 12: **BO** servizio dei conti + rotta; **`/admin`** nessuna modifica, perché lì i due atti c'erano già ed è esattamente il motivo per cui il lavoro riguardava il muso; **FE** il pannello, il bottone nell'HUD, lo stile del registro — e **il bundle va ricostruito** al rilascio. Test: 7 unit + 4 d'integrazione sulle stesse rotte che chiama il chiosco (ADR-045) + 1 e2e col browser vero, **che in sandbox non ho potuto eseguire**: lo prova la CI | Un diritto che si esercita in un posto dove non vai è una funzione, non un diritto |
| **L'export che manteneva metà promessa (ADR-089)** — primo tempo dell'ultima voce del gruppo 18, e non era il pezzo previsto: prima di portare il diritto sul chiosco bisogna che il diritto sia **intero**. Il commento in cima a `exportService.ts` promette «ogni byte che il sistema tiene su una casa», ed era vero il giorno in cui è stato scritto — poi sono arrivate **diciassette tabelle** e nessuna ha bussato, perché l'export elenca le tabelle a mano in SQL grezzo e una tabella nuova non si annuncia. Non erano dettagli: `perception_events` (**chi è stato visto o sentito, e quando**), `unknown_prints`, la piantina di casa e come è arredata, la spesa, i check-in («se ho preso le medicine»), il genoma, gli atti di nascita, le adozioni, l'audit. Una casa che chiede i suoi dati e ne riceve metà non ha ricevuto metà diritto: ha ricevuto un file che **dice** di essere completo. Ora escono tutte, con due esclusioni dentro le tabelle e sono le righe più importanti del file: **nessun vettore biometrico** — esce il fatto che qualcuno è passato, non il suo volto, e non è filtrato dopo ma **mai selezionato** (ADR-016), che è l'unica forma di filtro che non si dimentica — e **nessuna credenziale**, perché consegnare gli hash dei token dentro il file che si manda per email vuol dire consegnare le chiavi insieme all'inventario. Corretto anche il decifratore, che marcava «non decifrabile» tutto ciò che non si apriva: i ricordi sono un misto (il sogno in chiaro, il lascito cifrato) e così com'era avrebbe **cancellato dall'export ogni ricordo in chiaro** sostituendolo con un avviso; adesso distingue dal prefisso di versione, ed è lo stesso lettore di ADR-086. Il rimedio duraturo è un test che legge schema ed export e pretende che ogni tabella sia **esportata o dichiarata non-personale con scritto perché** (oggi una sola voce: `access_tokens`) — stesso rimedio del test sul Dockerfile, e verificato che morde. Giro regola 12: **BO** soltanto; **`/admin`** nessuna modifica (il bottone c'era già); **FE** niente in questo tempo — il chiosco è il secondo. Test: 46 unit + 7 d'integrazione, in un file che **non dipende da Ollama** apposta | Un export che omette non è incompleto: è un file che dice di essere completo |
| **La storia della buonanotte (ADR-088)** — ottavo pezzo del gruppo 18, e il **primo gesto che inventa** invece di riferire: tutta la famiglia di ADR-028/063/065/076/078/079/080/085/086 tira fuori una cosa che è già in casa — una lista si legge, un timer si conta, il diario è scritto — mentre una storia va inventata, che è la sola cosa che un parser non sa fare. La scrive il **modello di casa** (Ollama, lo stesso dell'iniziativa) e **mai il provider**: non è una preferenza tecnica, è che una favola chiesta ogni sera si mangerebbe il budget di una famiglia in un mese, e il gesto che serve ad addormentarsi non può essere quello che esaurisce le parole della giornata. Ed è **una storia sua**: il prompt porta il suo carattere e una riga del suo diario, così l'inizio viene da com'è andata davvero oggi in quella casa — la differenza fra una favola scaricata e una raccontata da qualcuno che c'era. Nel prompt sono scritte lingua, lunghezza e tono perché **nessuna delle tre si indovina** (un modello locale risponde volentieri in inglese, e senza tetto continua). Il confine che conta: «raccontami una storia» e «raccontami cos'hai fatto ieri» cominciano con la stessa parola e chiedono l'opposto — **inventare quando ti hanno chiesto di ricordare è la bugia peggiore che una creatura con la memoria possa dire**, e sarebbe indistinguibile da una memoria rotta; quindi il gesto sta dopo il diario e i ricordi, e si tira indietro appena la frase nomina un giorno o un fatto. Modello di casa giù = lo dice, **nessuna favola di riserva** (la seconda sera si capirebbe che non c'era nessuno a raccontarla). Giro regola 12: **BO** parser + gesto + il modello locale passato al runtime; **`/admin`** nessuna modifica e non serviva (non nasce nessun dato: una storia è uno scambio come gli altri, e si rilegge nel filo); **FE** nessuna modifica e non serviva — **è già letta da Piper**, perché il muso passa ogni risposta da `/v1/tts` colorata dall'umore. **Non fatto e separato invece che spuntato di straforo**: i «giochi vocali» della stessa voce di backlog. Un gioco è fatto di turni, e fra un turno e l'altro qualcosa deve ricordare cosa è stato pensato e cosa non è ancora stato detto — non la cronaca della conversazione, dove il segreto sarebbe leggibile insieme al resto. Nessuno stato di turno esiste oggi: inventarlo di sfuggita dentro un lavoro sulle favole voleva dire farlo male. Test: 10 unit + 6 d'integrazione col provider che esplode se qualcuno lo chiama | Un compagno che sa solo riferire non racconta: recita un indice |
| **L'umore del branco nel tempo (ADR-087)** — settimo pezzo del gruppo 18. La psiche si vedeva **adesso** (le sei barre) e nelle **ultime 48 ore** di un esemplare, e mancava la domanda che una casa con più creature si fa per prima: *chi sta bene e chi no, e **da quanto***. Quarantotto ore dicono la giornata, non che uno dei tre è teso da tre settimane. `GET /v1/psyche/branco?giorni=N` dà **una serie per creatura viva**, mai una media di casa e mai gli snapshot impastati — due gosini scrivono nella stessa tabella, e una riga sola che li unisse non sarebbe la storia di nessuno dei due, sarebbe un umore che nessuno ha vissuto; un congedato non compare, perché non ha un umore ma una biografia (ADR-075). Medie **giornaliere e calcolate in Postgres** (due settimane di istantanee grezze sono decine di migliaia di punti che nessuno schermo disegna, e portarsele in memoria vorrebbe dire spostare decine di migliaia di righe per ottenerne quattordici), arrotondate a tre decimali perché il quarto è rumore travestito da misura, finestra tappata a 180 giorni. Nel pannello **una sparkline per creatura** e non tre linee su un grafico: è la dottrina già scritta in `sparks.ts` — l'identità appesa al colore smette di funzionare per chi i colori non li distingue. **E una cosa che sembrava un difetto e non lo è**, scritta nell'ADR apposta: `/v1/stats` senza `?gosino=` restituisce gli snapshot di tutta la casa interleavati, ma quel grafico vive **solo** sulla pagina di una creatura e il router ripiega `WHO` prima di ogni chiamata — il ramo di casa esiste nella rotta e non lo disegna nessuno. Prima ho scritto il contrario in questa stessa sessione e l'ho verificato prima di dirlo. Giro regola 12: **BO** servizio + rotta; **`/admin`** «Come stanno, nel tempo» nel sommario di casa, col selettore di variabile e finestra; **FE** nessuna modifica e non serviva — il muso mostra l'umore di adesso, non la storia. Limite dichiarato: le giornate si raggruppano in UTC, come il libro dei ricordi, e si sistemano insieme. Test: 6 d'integrazione | Una media di casa avrebbe detto che va tutto bene mentre uno dei tre sta male |
| **Il libro dei ricordi (ADR-086)** — sesto pezzo del gruppo 18, e come ADR-079 non aggiunge un dato: apre una porta su un dato che c'era e che nessuno poteva attraversare. La memoria si poteva **cercare** (e serviva sapere già la parola) o **guardare come grafo** (che dice come sono legati, non cosa contengono), e l'elenco si fermava ai **30 più recenti** senza nessun modo di andare indietro: un ricordo di marzo, in agosto, era irraggiungibile — un limite che non si vedeva finché non ti serviva qualcosa di vecchio. Ora la **costa del libro** (i mesi che hanno qualcosa dentro, col conto, dal più recente) e la **pagina** del mese in ordine di come è successo, perché un libro si legge in avanti; **i mesi vuoti non ci sono**, che un silenzio non è un capitolo. Più il gesto «cosa ti ricordi di marzo?»: un mese senza anno è quello **più recente** (ad agosto «dicembre» è quello che c'è stato, non quello che verrà), cinque a voce perché un elenco più lungo non si ascolta ma si subisce, e i ricordi smentiti si saltano a voce e si mostrano nel pannello — lì spiegano cosa credeva, detti a voce sarebbero una bugia. Fallisce chiuso su «**mi** ricordo che a marzo pioveva», che non è una domanda ma qualcuno che ti sta raccontando una cosa. **E il difetto trovato scavando**, dichiarato e non risolto lì: tre scrittori cifrano `memories.text` contro la scelta di ADR-022, e i due bracci del recupero reagiscono all'opposto — lascito e lezioni **non si ripescano mai** (niente embedding, e il lessicale gira sul ciphertext), la dote invece si ripesca e **manda il base64 dentro al prompt** perché il suo embedding è calcolato sul chiaro un istante prima di cifrare. Nel frattempo almeno **si leggono**: il pannello mostrava `v1:` e base64 al posto del lascito, e adesso no. Giro regola 12: **BO** servizio + rotta + gesto + la chiave passata alla rotta d'archivio; **`/admin`** «Sfogliare» nella pagina della memoria; **FE** nessuna modifica e non serviva. Test: 14 unit + 9 d'integrazione | Una memoria che si può solo interrogare con la parola giusta è un archivio, non un ricordo |
| **Il check-in (ADR-085)** — quinto pezzo del gruppo 18, e la prima volta che UGO **comincia lui** per un motivo che torna. Fin qui tutto ciò che aveva da dire nasceva o dal sogno o da un ordine con un'ora sopra: non esisteva un modo per dirgli «questa cosa chiedimela sempre», e non lo si poteva ottenere con quello che c'era — «ogni giorno alle 8 chiedimi se ho preso le medicine» sarebbe diventato un promemoria per domani mattina, mantenuto una volta e poi dimenticato, che è **peggio di un rifiuto perché sembra aver funzionato**. Tabella nuova per una ragione di sostanza: un desiderio è un fatto singolo che finisce (`pending`→`done`), un check-in è una **regola** che non finisce mai, e nella stessa tabella sarebbe stata una riga che passa a `done` e poi resuscita. Il rapporto fra le due è **di produzione**: quando è l'ora la regola scrive un desiderio, di tipo `desiderio` e **senza `due_at`** — perché un promemoria salta le ore di quiete (giustamente: «svegliami alle 6» vuol dire alle 6) e questo alle tre di notte non deve parlare. Da cui la proprietà che tiene in piedi la cosa: **a iniziativa spenta tace**, al contrario del timer, perché farsi vivi è *precisamente* ciò che quell'interruttore spegne. Una volta al giorno, e la prova è una `date` sul database e non una variabile: la sentinella gira ogni minuto, e la riga si marca **prima** di scrivere il desiderio — all'inverso, un errore in mezzo la farebbe tornare al giro dopo, e poi ancora. Tre guardie del parser: senza «ogni» è una domanda sola (prenderla vorrebbe dire rifarla per sempre senza che nessuno l'abbia chiesto), senza un'ora non si indovina («ogni mattina» sono cinque ore), e **«non chiedermelo più» si legge per prima** perché contiene «chiedermelo» e leggerla come un appuntamento nuovo sarebbe il contrario esatto di ciò che è stato detto. **Due estrazioni, non abbellimenti**: l'orologio italiano stava dentro il parser del timer e la sentinella ne aveva bisogno identico — due orologi separati sono due orologi che prima o poi non segnano la stessa ora — e da lì arrivano gratis *anche al timer* «alle sette» e «alle nove di sera» (che sono le 21; `notte` resta fuori apposta, perché «alle due di notte» sono le 2 e «alle undici di notte» sono le 23); stesso movimento per «che ore sono **in casa**», che stava nella chat mentre la sentinella deve saperlo. E **un check-in non si vende** (ADR-082): è un'istruzione di chi cede, e un cucciolo che la prima sera chiede a uno sconosciuto com'è andata in allevamento è una fuga di dati con la fattura — riga verificata rossa togliendo la cancellazione. Giro regola 12: **BO** tabella + migrazioni 0046/0047 (RLS a mano) + servizio + sentinella + 2 rotte + cessione; **`/admin`** le domande in piedi nella pagina della volontà, col bottone che le toglie; **FE** nessuna modifica **e la ragione conta** — un check-in non inventa niente sul filo, diventa un desiderio e viaggia dalla porta da cui UGO parla già, quindi nessun contratto cambia e nessun bundle va ricostruito. Non fatto e dichiarato: dal pannello si guardano e si tolgono, non si mettono — la porta è la voce. Test: 16 unit + 10 d'integrazione | Un compagno che si fa vivo solo quando lo interroghi non si fa vivo: risponde |
| **L'adozione, e la blockchain controllata davvero (ADR-084)** — il gesto che ADR-083 aveva lasciato scritto come non fatto, più la verifica che il proprietario ha chiesto esplicitamente. **Prenotare è pubblico e fa nascere la casa**: chi sceglie un cucciolo non ha ancora una casa — ce l'avrà *perché* ha scelto — ed è l'unica rotta che fa nascere una casa senza token; non è guardata da un token ma da tre fatti (si prenota solo ciò che è in vetrina, il cucciolo **esce dalla vetrina appena prenotato** perché due famiglie non devono credere di averlo, e la prenotazione **scade**). Quattro stati e nessuno è una casella: **non si consegna quello che non è stato pagato** — non per burocrazia, ma perché la consegna è irreversibile e il pagamento no. Annullare **rimette il cucciolo in vetrina** (una pratica chiusa che lo lasciasse invisibile sarebbe un cucciolo sparito per una trattativa andata male), e le prenotazioni scadute tornano in vetrina **quando qualcuno guarda**: un battito in più per una cosa che si può fare pigramente è un battito che qualcuno dovrà spegnere. **Il pagamento non è un gateway**: è il punto in cui l'allevamento dice di aver visto i soldi con un riferimento — e fingere un PSP sarebbe stata la bugia più facile del lavoro — ma è la porta giusta, perché un incassatore automatico chiamerà questa stessa rotta. Il prezzo sta in **centesimi** (i soldi non si scrivono in virgola mobile), si congela alla prenotazione, e **non va in catena**: un registro pubblico coi prezzi è un listino immutabile che nessuno ha chiesto; `null` vuol dire «da concordare», che non è «gratis». **E la parte che conta**: il libro genealogico aveva i suoi test, l'anima i suoi, e **nessuno dei due aveva mai provato che l'anima parlasse davvero col registro** — il difetto di ADR-045 in piena regola. Adesso un test accende **tutti e due veri** su due Postgres diversi e cammina il giro: una cucciolata adottata dalla rotta vera finisce in catena **con le firme dei genitori verificate dal registro** (se quella forma non combaciasse, nessun gosino sarebbe mai registrato e nessuno vendibile), la consegna registra **il numero della voce** (se fosse `null` l'anima non avrebbe parlato), l'atto **non contiene né il nome della famiglia né il prezzo**, `verifyChain` regge camminata col modulo condiviso senza il codice del registro, e una seconda cessione presentata a mano riceve **409 dal registro, non da noi**. Per farlo il registro è diventato **importabile come libreria**: un test che spanna la giunzione deve poter accendere tutti e due i lati, altrimenti prova un lato solo e lo chiama integrazione. `adoptions` è **l'unica tabella del progetto che appartiene a due case**, e la politica di riga lo dice invece di nasconderlo; `UPDATE` concesso (un'adozione ha degli stati, non è un atto), `DELETE` no perché c'è di mezzo del denaro. Giro regola 12: **BO** tabella + servizio + 5 rotte + migrazioni 0044/0045; **`/admin`** pagina «Le adozioni» coi due lati e il numero della voce in catena — **la cui assenza è scritta in rosso**; **FE** nessuna modifica. Test: 9 d'integrazione end-to-end col registro acceso | Un mock del registro avrebbe provato che l'anima parla con la nostra idea del registro |
| **La vetrina (ADR-083)** — l'ultimo pezzo del disegno del proprietario, e quello con l'asimmetria che conta: **guardare è pubblico, mettere in vetrina no**. Chi guarda **non ha ancora una casa** — è il momento prima di averne una — e chiedergli un token vorrebbe dire chiedergli di avere già quello che sta cercando; mettere in vetrina invece chiede l'autorizzazione ad allevare, perché **una casa non è un negozio**. Ci va solo un **nato di un allevamento**: offrire un capostipite vorrebbe dire promettere una cosa che il registro rifiuta dopo il click (ADR-082). Si mostrano **l'aspetto** (manto, coda, stazza, orecchie, grugno, occhi, zampe, tinta) e la riga con cui si presenta; **non** il temperamento in numeri — una scheda tecnica di un essere vivente inviterebbe a confrontare due creature come due lavatrici, che è il contrario di «quello che ti guarda storto» — e non la longevità, che è nascosta per costruzione (ADR-077). E il **pedigree si guarda prima di comprare** (`/v1/vetrina/:id/pedigree`, pubblico **solo per chi è in vetrina**: fuori, la genealogia di una casa resta sua), con gli atti in catena accanto: è l'unica ragione per cui un pedigree esiste — sapere da chi discende quello che stai per prendere **senza fidarti di chi te lo vende**. Giro regola 12: **BO** colonna + servizio + tre rotte + `ofListed`; **`/admin`** il riquadro «In vetrina» con le stesse due condizioni della cessione; **FE** nessuna modifica. Test: 10 d'integrazione (fra cui: si legge senza token, un capostipite riceve 422, una famiglia 403, e il pedigree di chi non è in vetrina è 404). **Resta fuori, e va detto**: il gesto d'acquisto che lega i due capi — chi sceglie in vetrina oggi arriva all'allevamento, che poi cede — perché legarli vuol dire un flusso di registrazione e un pagamento, e nessuno dei due esiste | Chiedere un token a chi sta ancora guardando è chiedergli di avere già quello che cerca |
| **La cessione (ADR-082)** — la seconda metà di ADR-081, sbloccata dal proprietario («non si consegnano case finché non sarà tutto pronto»), e quindi fatta nell'ordine giusto: prima si sa consegnare un nato, poi la casa può nascere vuota. **La domanda difficile non era chi si cede, era cosa viaggia**: parte il genoma, l'identità crittografica, l'arco della vita, la genealogia e i pasti; **non parte la vita fatta in allevamento** — ricordi, conversazioni, diario, desideri, legami — perché sono parole di persone che stanno a casa di qualcun altro, e venderle con l'animale sarebbe una fuga di dati con la fattura (per il sapere c'è la dote, che è curata). Il gosino arriva col suo carattere e la testa vuota, come si prende un cucciolo — e a chi cede si dice **quante righe di vita sono rimaste** a casa sua. Un gosino con clienti assegnati non si consegna: i clienti di uno studio dentro un salotto non sono un trasferimento, sono un incidente. **In catena, due regole che il registro non chiede al venditore ma guarda**: nessun atto di nascita ⇒ non si cede — ed è **lì** che «i capostipiti non si vendono» smette di essere una regola del nostro server e diventa una legge della specie, valida anche per noi; e la custodia è una catena (`fromHash`/`toHash`, SHA-256 dell'id della casa: una maniglia, non un nome — sulla catena continua a non esserci nessuno da dimenticare), quindi **la doppia vendita è 409 e la rivendita vera passa**. Da lì l'indice unico `(gosino, tipo)` diventa **parziale** su nascita e morte: si nasce e si muore una volta, si cambia mano molte — e l'indice di prima avrebbe vietato il mercato secondario per un dettaglio d'implementazione. **Tre vincoli del database avevano ragione e uno aveva torto**: `trait_sets`, `births` (figlio) e `feedings` diventano differibili (in mezzo a una cessione la coppia casa-gosino non torna per un istante, e quell'istante è il passaggio); il composito sul **genitore** cade — pretendeva che un genitore abitasse dove è nato suo figlio, cioè il contrario di comprare un cucciolo, e teneva un riproduttore inchiodato finché aveva figli in casa. **Difetto smascherato**: il salvadanaio sommava i pasti sul solo esemplare — corretto finché nessuno cambiava casa, e da ADR-081 denaro che si teletrasporta; adesso è scopato anche sulla casa che guarda. **E la guardia della regola 13 si è affinata da sola**: urlava sulla cessione, che sposta la riga senza toccare i tratti — una guardia che urla dove non deve insegna a disattivarla; ora vieta di riscrivere i `traits` e pretende che spostare resti possibile, verificato in entrambe le direzioni. Giro regola 12: **BO** servizio + rotta + catena + migrazione; **`/admin`** il riquadro «Cederlo», visibile solo se la casa alleva e la creatura è nata; **FE** nessuna modifica. Test: 7 d'integrazione sulla cessione + 5 sul registro (fra cui la doppia vendita e la rivendita, che devono dare risposte diverse) | La differenza fra un mercato secondario e una truffa è una riga di confronto |
| **Non si crea, si nasce (ADR-081)** — la tensione dichiarata ieri chiusa dal proprietario, e chiusa **a un livello più alto di quello tecnico**: non è una questione di *quando* si configura, è una questione di **chi può far esistere una creatura**. Tre origini (`gosini.origin`) e una sola cedibile: `capostipite` è coniato ed è il punto zero di una linea — **non si vende, nemmeno da noi: anche l'allevamento fondatore per vendere deve fare cucciolate**; `nato` viene da genitori che ne hanno firmato la nascita ed è l'unico cedibile; `dote` è capostipite in casa di chi riceve. Due autorizzazioni **distinte** su `households`: `is_foundry` (conia, uno per installazione — la casa più vecchia, promossa dalla migrazione) e `can_breed` (alleva); chi conia alleva per forza, chi alleva **non conia** — ed è la distinzione che tiene in piedi il pedigree, perché un albero in cui chiunque può inventare un antenato non è un albero. Si danno **dalla riga di comando** (`ugo casa nuova --fonderia --allevamento`), mai dal pannello: chi può allevare è una decisione dell'allevamento, non una casella che una casa si spunta da sé. Il rifiuto è **403 con la ragione in italiano** e non un 404 che finge che la rotta non esista, e il pannello **non offre** i riquadri a chi verrebbe rifiutato — un pulsante che risponde sempre 403 insegna che il sistema è rotto. Guardiano in **un posto solo** (`routes/breeding.ts`): le porte di nascita sono tre, e una regola scritta tre volte prima o poi ne vale due. **E la regola 13 diventa coerente**: le manopole restano, e diventano quello che erano senza saperlo — lo strumento della fonderia. Disegnare i capostipiti di una linea è un atto d'allevamento, non un'opzione del proprietario. Giro regola 12: **BO** colonne + guardiano + tre porte + CLI + `/v1/households` che porta le autorizzazioni; **`/admin`** la pagina «nascita» che mostra solo le porte che sono tue, e a una famiglia dice l'unica cosa vera («si adotta fra quelli nati»); **FE** nessuna modifica e non serviva. **Cosa NON è ancora vero, e va detto**: la cessione di un nato (atto `transfer` in catena, col rifiuto sui capostipiti — è **lì** che il divieto diventa legge della specie invece che regola del nostro server), la vetrina degli allevamenti alla registrazione, e la casa che nasce **vuota** — oggi riceve ancora il suo capostipite, perché una famiglia con una casa vuota non avrebbe nessun modo di riempirla finché la cessione non esiste. L'ordine è obbligato ed è ADR-082. Test: 8 d'integrazione su Postgres vero (fra cui: un allevamento autorizzato che prova a coniare riceve 403) | Un capostipite venduto è una linea che comincia due volte |
| **Quattordicesimo tratto FATTO: la rassegna (ADR-080)** — quarto pezzo del gruppo 18, e la stessa forma dei tre precedenti: **quello che serviva era già scaricato**, mancava chi lo chiedesse. I feed esistono dal gruppo 10 e il proprietario ne vedeva **due numeri** («412 item, 3 consigliati»), mai un titolo — quindi un feed rotto o pieno di pubblicità si scopriva solo il giorno in cui UGO ne consigliava uno, cioè dopo e per caso. Ora: gesto «che notizie ci sono?» / «leggimi cinque notizie» (puro, zero token, tetto a otto perché è una rassegna e non un feed reader a voce) coi **titoli non riscritti** — sono già le parole di chi li ha scritti, e passarli a un modello costerebbe un token per peggiorarli e per introdurre la possibilità che il titolo detto non sia quello pubblicato. Tre risposte distinte perché sono tre cose diverse: *non sei iscritto a nessun feed* (una cosa da fare) ≠ *niente di nuovo* (una notte tranquilla) ≠ i titoli. `GET /v1/feeds/items` + blocco «Cos'è arrivato» nel pannello, con la spunta su ciò che è **già stato consigliato** — l'unico modo di vedere il freno di ADR-058 da fuori. Ordinamento per data di **pubblicazione** e non di scaricamento (un feed che ripubblica il proprio archivio non deve scavalcare la cronaca di stamattina), e **un feed spento tace** anche se ha l'articolo più fresco. Scartato di proposito: marcare `advised_at` quando li legge a voce — chiedere le notizie ridurrebbe di una quelle che ti consiglierà. **Due difetti trovati dai test, non dalla lettura**: «leggimi una notizia» finiva al parser delle liste («la lista una notizia è vuota») — da lì la regola generale, ora scritta dove passa l'ordine dei gesti: **le parole che sono di UGO le tiene UGO**, e i suoi gesti vengono prima delle liste a testo libero; e in JavaScript `\b` guarda `[A-Za-z0-9_]`, quindi dopo una vocale accentata **non c'è confine di parola** e `novità\b` non combaciava mai — un difetto muto, la parola semplicemente non veniva riconosciuta. Giro regola 12: **BO** servizio + rotta + gesto; **`/admin`** i titoli veri coi link; **FE** nessuna modifica e non serviva; **`ops/jobs`** nessuna modifica e non serviva (li scaricava già). Test: 6 unit + 6 d'integrazione su Postgres vero | Due contatori non sono una finestra sul mondo: sono la prova che qualcosa sta arrivando da qualche parte |
| **DIVIETO ASSOLUTO: carattere e aspetto non si regolano dopo la nascita** (decisione del proprietario, 2026-08-18) — la voce «personalità/tratti regolabili dopo la nascita» del gruppo 18 (stile Kindroid) è **tolta e marcata 🚫**, e la regola è salita dove vive il resto delle cose non negoziabili: **CLAUDE.md regola 13**, più VISIONE orizz. 1 (dove il divieto sugli skin adesso copre anche il carattere: l'aspetto è la superficie, il carattere è chi è) e la sezione «Scartati, con motivo» del backlog. Il ragionamento in una riga: **un carattere che si regola è un'impostazione, e una creatura con le impostazioni è un prodotto** — cioè esattamente quello che vendono i competitor. Restano due sole strade perché un gosino sia com'è, ed entrambe stanno fuori dalle mani di chi lo possiede: si eredita (genoma, ADR-068) e si sposta vivendo (baseline adattive di ADR-012 × plasticità di ADR-071). E **la regola adesso ha i denti**: `traitsImmutable.test.ts` legge i sorgenti e diventa rosso se compare un `update(traitSets)`, un `update trait_sets` a mano o una `PATCH` che accetti `traitsSchema` — verificato introducendo l'infrazione apposta e guardandolo fallire, perché un test che non ha mai visto rosso non è una guardia. **Tensione dichiarata, non risolta di nascosto**: `POST /v1/gosini` accetta ancora le manopole **alla nascita** (è la porta con cui una casa nuova ha il suo primo esemplare, e da lì passa anche l'archetipo di `createHousehold`). Non è «dopo la nascita» e quindi non ricade nel divieto, ma non è nemmeno «scegli fra i nati»: la strada pulita sarebbe far nascere anche i capostipiti da una cucciolata di fondatori generata a caso. È una decisione del proprietario, non mia | Se un esemplare non ti somiglia, la risposta è un'altra nascita — non un cursore |
| **Tredicesimo tratto FATTO: il libro della vita (ADR-079)** — terzo pezzo del gruppo 18, e il più imbarazzante: non c'era niente da costruire, c'era da **consegnare**. Il diario notturno è in PROGETTO §5.6 dal primo giorno e non l'aveva mai letto nessuno — finiva nel prompt (dentro la testa di UGO), in un frammento nel sonno (un effetto scenico) e nel dump dell'export (un JSON per un avvocato), **mai come libro**. E ADR-077, due giorni fa, ha aggiunto un preavviso che dice alla famiglia «esporta il diario o quello che so se ne va con lui»: un consiglio su una cosa che non si poteva guardare. Ora: `GET /v1/diary` guardata e scopata (senza esemplare vale la casa, mai il database), ogni pagina con **l'umore medio di quella giornata** che il sogno già scriveva e nessuno leggeva; pagina «Il libro della vita» per esemplare, coi giorni scritti come li direbbe una persona; e il gesto **«cos'hai fatto ieri?»** a costo zero, che risponde **con le sue parole, parola per parola** — riassumere il riassunto sarebbe una chiamata al provider, cioè esattamente ciò che il gesto evita. `DiaryService.readable()` regge **entrambi i mondi** (il sogno oggi scrive in chiaro; se un giorno cifrerà, il lettore non cambia) — e questo ha aggiustato lo strumento MCP `leggi_diario`, che restituiva la colonna grezza a un agente esterno. **L'ordine dei gesti l'ha deciso un test rosso**: «leggimi il diario» finiva al parser delle liste (ADR-076), che rispondeva «la lista diario è vuota» — le liste sono a testo libero per scelta, quindi possono chiamarsi come una cosa che è di UGO; la regola è che **il diario è suo, una lista è tua**. Giro regola 12: **BO** servizio + rotta + gesto + MCP; **`/admin`** la pagina nuova; **FE** nessuna modifica e non serviva (il gesto passa dalla chat, il frammento nel sonno resta com'era); **`ops/jobs`** nessuna modifica e non serviva (il sogno scriveva già pagina e umore: mancava leggerli). Test: 8 unit + 9 d'integrazione su Postgres vero (fra cui: il vicino non legge il nostro diario, senza token è 401, e una pagina cifrata si legge come una in chiaro) | Una cosa scritta ogni notte per due anni e mai mostrata non è una funzionalità: è un file |
| **Dodicesimo tratto FATTO: il timer e la sveglia (ADR-078)** — secondo pezzo del gruppo 18, e la scoperta che c'era un buco travestito da funzionalità: `parseReminder` accettava `svegliami` fra i suoi verbi, ma un promemoria è *cosa da ricordare + ora*, e «svegliami alle 7» ha solo l'ora ⇒ tolto verbo e tempo restava la stringa vuota, il parser falliva chiuso (giustamente) e **il gesto più usato al mondo finiva dal provider**, che rispondeva con simpatia e non metteva nessuna sveglia. Ora: parser puro (18 unit), `desires.kind` (migrazione 0040, `CREATE TYPE` a mano — trappola nota — e **backfill dei promemoria**: una colonna nuova non deve mentire sul passato), e soprattutto **due lettori dichiarati** sulla stessa tabella — l'iniziativa con `notInArray` esplicito (senza, avrebbe detto la sveglia delle 7 con le parole di un promemoria: «ehi, mi avevi detto di ricordarti 7:00») e `TimerWatch` ogni **15 secondi** contro i 4 minuti dell'iniziativa, che è tutta la differenza fra un timer da cucina e un promemoria. Senza stato in memoria (`setTimeout` sarebbe puntuale al millisecondo e perso al riavvio: la verità è la riga con l'ora sopra) e **segna `done` prima di parlare** — l'ordine inverso lascerebbe una sveglia che suona ogni 15 secondi per sempre. **Il difetto l'ha trovato il test d'integrazione, non il ragionamento**: contando tutto da adesso, «svegliami alle 7» suonava alle 7:00:40 — coi secondi del momento in cui gliel'avevi chiesta; da lì le due ancore (`adesso` per il timer, `orologio` per la sveglia). Suona **anche a iniziativa spenta**: spegnerla vuol dire «non attaccare discorso», non «dimentica la sveglia che ti ho chiesto io». Due guardie che il codice non avrebbe avuto senza pensarci: «il timer del forno suona ogni dieci minuti» ha tutto tranne la volontà (serve un verbo che comanda), e se c'è anche `ricordami` **vince il promemoria**. Boy Scout sul file toccato: le **cinque copie** del blocco «scrivi lo scambio in biografia» diventano `answered()` — una scorciatoia sul costo non è una scorciatoia sulla memoria, e adesso quella promessa non dipende più da chi copia bene. Giro regola 12: **BO** parser + colonna + sentinella + rotta `/v1/volition` che porta `kind`; **`/admin`** i desideri in sospeso dicono cosa sono (⏱/⏰/promemoria) — un timer che sembrasse un desiderio del sogno farebbe pensare che «fra 10 minuti» voglia dire «quando capita»; **FE** nessuna modifica e non serviva: la suoneria esce dalla porta da cui esce già un promemoria, nessun bundle da ricostruire. **E ha smascherato un difetto di ieri**: il preavviso dei sessanta giorni (ADR-077) scriveva un desiderio con `due_at`, quindi l'iniziativa l'avrebbe detto con le parole di un promemoria — «ehi, mi avevi detto di ricordarti Devo dirti una cosa: il mio tempo sta finendo». Non gliel'ha chiesto nessuno: adesso è un `desiderio` con un accenno, e `speakDesire` lo dice com'è scritto. `ops/jobs` non toccato e non serviva: sogno, ricorrenze, feed e recap inseriscono senza `kind`, cioè `desiderio`, che è quello che sono. Test: 18 unit + 9 d'integrazione su Postgres vero (fra cui: zero righe sul `budget_ledger`, e il provider era una porta chiusa) | Un timer che suona quattro minuti dopo non è un timer: è un promemoria con un altro nome |
| **Undicesimo tratto FATTO: la mortalità (ADR-077)** — chiude la contraddizione fra l'orizzonte 3 (il testimone che accumula decenni) e l'orizzonte 6 (modello criceto): **la memoria è della CASA, non della creatura** — diario, ricordi, branco, liste e pedigree sopravvivono all'esemplare, il testimone di famiglia è una *linea* come le botteghe artigiane. `mortal_from` nullable: **l'orologio non è retroattivo** (i capostipiti accettano dal pannello e l'arco parte quel giorno; chi nasce da qui in avanti nasce mortale — e la mortalità si scrive a **tutte e quattro** le porte di nascita: cucciolata, nascita a mano, casa nuova, dote adottata). **Garanzia di tre anni**, ogni giorno oltre è regalato, **la data non si dice mai**, preavviso a sessanta giorni. La longevità diventa un **gene nascosto con solo limite inferiore** (`vita = 1095 + dono(gene) + dado`): il dado dell'esemplare — `[0,90]` giorni da `randomInt`, mai dal seme della cucciolata che il proprietario legge — è la correzione che l'ADR si è fatta da solo, perché con garanzia+gene la vita era **una funzione pura del genoma** e due fratelli sarebbero morti lo stesso giorno; piccolo apposta, così allevare per la longevità continua a pagare (test: il dado migliore su gene 0,5 non raggiunge gene 0,9). **La fessura chiusa**: `GET /v1/gosini` esponeva `fraction`, `plasticity` e `greying`, e da ognuna la vita attesa usciva con **una divisione** — via tutte e tre, restano giorni, stadio e il pelo a tre gradini; un test lo tiene chiuso confrontando le chiavi di `age`. `MortalityWatch` **nell'anima e non nel sogno** (ha bisogno della chiave di casa e della curatela del lascito: riscriverle in Python sarebbero due regole di privacy che divergono; e una promessa che dipende da un container opzionale non è una promessa): preavviso una volta sola → gli anziani raccontano ai giovani un pezzo per volta (stessa `legacyOf`, quindi stesse guardie PII) → congedo automatico **dalla stessa porta** di quello deliberato. Giro regola 12: **BO** `life.ts` + colonna `life_jitter_days` (0039) + rotta `POST /v1/gosini/:id/mortality` + sentinella; **`/admin`** pagina «L'arco della sua vita» — a che punto è, l'accettazione, l'avviso, e **il congedo che fino a ieri era una rotta senza pannello**, più `ageLine()` riscritta (parlava di plasticità: mostrava il vecchio mondo); **FE** nessuna modifica al codice del muso, e non serviva — il grigio è un parametro di disegno che gli manda l'anima (`bodyTraits`), e il contratto non cambia: cambia la sorgente, `mortal_from` invece di `born_at`, quindi un capostipite che non ha accettato non ingrigisce. **Nessun bundle da ricostruire.** Test: psyche 74/74, mortalità 7/7 e arco 5/5 su PG vero | Non è la reticenza dell'interfaccia a tenere segreta la data: è che la data **non è calcolabile** |
| **Runbook allineato ai container nuovi** — `OPS_COOLIFY.md` §2.6-bis: `registry-postgres` + `registry` (ADR-073), con la generazione della chiave del registrar, il divieto esplicito di incollarci `UGO_DATA_KEY`/`DATABASE_URL`/`ANTHROPIC_API_KEY` («hai sbagliato risorsa»), le due variabili da aggiungere a soul, lo smoke test §4.8 (lettura pubblica sì, scrittura no), il giro vero §5.8 (cucciolata → pedigree firmato → atto in catena) e §5.9 (**non accendere il metabolismo con tutti i saldi a zero**: sarebbe una casa di creature affamate per un gesto che sembrava un'opzione). Troubleshooting: «non ancora registrato in catena» e «risponde ho fame», entrambi presentati per quello che sono — non guasti | Il deploy si documenta mentre il codice è fresco, non quando serve |
| **Decimo tratto FATTO: le liste (ADR-076)** — primo pezzo del gruppo 18 (l'adeguamento ai competitor), sul binario già provato di ADR-028: il gesto si risolve **prima del provider**. «aggiungi il latte alla spesa», «cosa c'è nella spesa?», «ho preso il pane» diventano righe vere **a costo zero e in casa** — il test lo prova sul salvadanaio (zero righe su `budget_ledger`) e col provider che rifiuta sempre: se una frase normale fosse scambiata per un gesto, `come stai?` passerebbe invece di fallire. `list_items` è **della casa** (la spesa è una sola anche con tre gosini), `list` è testo libero come le specie (ADR-014: la lista nuova non chiede una migrazione), testo cifrato a riposo, e qui `UPDATE`/`DELETE` ci sono — una lista si corregge, non è un atto come `births` o `feedings`. Il riconoscimento è puro, 9 unit test, e **fallisce chiuso**: l'ambiguo torna `undefined` e la frase prosegue. Giro regola 12: **BO** parser + tabella + rotte + aggancio in `ChatService`; **`/admin`** pagina «Le liste» con spunta e cestino; **FE** non riguardato (il gesto passa dalla chat che c'è già). Test 7/7 d'integrazione | I comandi ricorrenti costano zero e restano in casa: è la parità con Home Assistant senza il prezzo di Alexa |
| **Ottavo e nono tratto FATTI: la dote (ADR-074) e la morte crittografica (ADR-075)** — i **due cerchi di chiavi** della visione, che si sono rivelati **un meccanismo solo**: ciò che può essere donato da vivi è ciò che può sopravvivere alla creatura, quindi `DowryService.legacyOf()` è pubblica e serve entrambi (duplicarla avrebbe voluto dire due regole di privacy che divergono). **La dote**: curatela prima che i dati escano — un export lo prende chi ha già diritto, una dote la riceve *qualcun altro*. Sapere (`fact`/`insight`) sempre, racconti su richiesta, **intimo mai** (messaggi e trascrizioni non hanno una spunta: non è un'omissione). Due guardie sulle PII di terzi: `memory_beings` (ADR-024) e la redazione — e la seconda **trattiene invece di redigere**, scelta corretta *dal test*: un ricordo che ha avuto bisogno della redazione è un ricordo su qualcun altro, e anonimizzarlo non lo rende tuo. Chiave nuova mostrata una volta sola, mai quella di casa. Adottare **fa nascere** un capostipite che sa quelle cose, non ripristina il gosino altrui; senza embedder il sapere entra comunque ed è ripescabile dal braccio lessicale (ADR-022), dichiarato nel risultato. **La morte**: `gosini.wrapped_soul_key` (migrazione 0035) — la chiave dell'interiorità avvolta in quella di casa; morire è **distruggere l'involucro**, e da lì quei dati non si aprono più nemmeno da dentro col database in mano (provato: `decryptText` lancia). Ordine non negoziabile: prima il lascito riscritto con la chiave di casa, poi la chiave che muore. Retro-compatibile: chi non ha la chiave ricade su quella di casa, nessuna migrazione dei messaggi. **Nessuno muore per il tempo che passa**: il congedo è un atto deliberato, chiede il nome come conferma, e l'anteprima dice cosa resterà *prima*. Test: dote 8/8, congedo 7/7 su PG vero | La morte non è l'oblio: `ugo forget` cancella una persona (GDPR), la morte sigilla l'interiorità di una creatura |
| **Settimo tratto FATTO: il libro genealogico (ADR-073)** — gradino 2 del pedigree, e la «specie come protocollo» dell'orizzonte 0. **Container suo con database suo** (`apps/registry`, rete `registry-net`, `registry-postgres`): un registro che vive dove vivono le anime non è un dominio di fiducia separato, e allora non garantisce niente che non fosse già garantito da chi possiede quel database. Log append-only con collegamento a hash e voci firmate — **modello Certificate Transparency, non una criptovaluta**: niente mining, niente token, niente speculazione. `packages/shared/src/chain.ts` sta in shared perché **chi verifica non deve fidarsi di chi scrive** (11 unit test). Una nascita entra in catena solo se i genitori l'hanno firmata (ADR-070): il registro certifica **l'ordine**, non la parentela. Doppia registrazione impossibile per indice unico ⇒ la doppia vendita si vede. Gossip: `GET /head` + `POST /witness`, così l'append-only diventa **osservabile** e non una promessa. Lo «schema chiuso» è imposto al confine di scrittura (`actPayload` esplicito, mai `JSON.parse(JSON.stringify())`): sulla catena mai ricordi né PII, e l'oblio GDPR non la tocca perché non c'è nessuno da dimenticare. **Una nascita non fallisce mai per il registro**: se è giù il gosino nasce lo stesso e l'atto resta da pubblicare. Giro regola 12: **BO** app nuova + client in soul + env fail-fast; **`/admin`** sezione «Nel libro genealogico» sulla pagina del pedigree (registro assente = lo dice, e le firme valgono comunque); **FE** non riguardato. Test: registry 10/10 su Postgres vero (fra cui: riscrivere una voce sul database si vede camminando la catena), soul 314/314, shared 51/51. Il registro non ha unit test perché non ha logica pura: quella è in `shared` ed è testata lì — `--passWithNoTests` è dichiarato, non subito | Un libro genealogico che si consulta solo col permesso di chi lo tiene non è un libro genealogico |
| **Sesto tratto FATTO: il salvadanaio (ADR-072)** — primo pezzo dell'**orizzonte 0**: il metabolismo economico. Tabella `feedings` (due fonti di cibo, `affetto` e `lavoro`; RLS + append-only per REVOKE come `births`), `households.metabolism` **spento per default e apposta** (acceso d'ufficio, ogni installazione si sveglierebbe con le creature affamate dopo un aggiornamento). Il saldo è **un saldo, non una razione**: il lavoro di ieri paga le parole di oggi. Il controllo sta **dentro la stessa coda** che serializza il tetto (la lezione del TOCTOU del budget guard), e la regola che conta: **il metabolismo stringe, non allarga** — il tetto di casa resta il muro esterno, provato da un test dedicato (pancia da 500$, casa a tetto zero ⇒ vince il tetto). `HUNGRY_REPLY` distinto da `DEGRADED_REPLY` perché sono due cose diverse. Giro regola 12: **BO** rotte `feed`/`piggybank`/`metabolism` + guard, 8 test d'integrazione su PG vero (fra cui: il vicino non nutre le creature altrui, e un pasto non tocca il genoma); **`/admin`** pagina «Il suo salvadanaio» + interruttore sui «Conti», con l'onestà legale scritta dove qualcuno la legge («il gosino non fattura: fatturi tu»); **FE** non riguardato (la fame passa dal testo della risposta, nessun contratto nuovo). Il lint ha smascherato una mia finzione nel test — un contatore `providerCalls` mai incrementato che *dichiarava* «il provider non è stato chiamato» senza garantirlo: rimosso, la prova vera è il `baseUrl` irraggiungibile. Suite: soul 314/314, db 41/41 | La fame non è un guasto: è la creatura che dice che ha bisogno di te |
| **Quinto tratto FATTO: l'arco della vita (ADR-071)** — gene `longevity` (scala criceto 2,5–5 anni) e `packages/psyche/src/life.ts` puro: **l'età non si conserva, si calcola** da `born_at`. **Niente stanchezza** (rifiutata dal proprietario: biologia finta su un essere senza corpo): invecchia la **plasticità** — il passo notturno delle baseline di ADR-012 è moltiplicato per una curva continua 2,2× → 0,15×, quindi la stessa settimana pesante sposta un cucciolo ~9 volte più di un anziano. **La curva l'ha corretta il test, non il gusto**: a 0,35 di emivita un anziano derivava ancora a 0,46× — cioè non era «quasi fermo» come prometteva l'ADR — e il test su Postgres vero l'ha detto; emivita portata a 0,22. Costanti duplicate TS/Python con **test incrociato nuovo** (`test_shared_constants.py`), che ha anche reso vera la promessa che il commento di `EFFICACY_DECAY` faceva da ADR-058 **senza che nessun test esistesse**. Giro regola 12: **BO** `life.ts` + `GET /v1/gosini` con `age` + `hygiene.py` che scala il passo (fixture aggiornate: la regola 12 le prevede, e infatti si erano rotte); **`/admin`** l'età detta in italiano sulle carte («anziano · 3.6 anni · ormai cambia poco»); **FE** il muso ingrigisce da metà vita — desatura e schiarisce, **la tinta resta**: un maiale grigio è un maiale rosa che ha vissuto, non un altro animale, e la cosmesi riflette la convergenza, mai una decrepitezza finta. `bodyTraits` separato da `character.traits` apposta: un gene si eredita, il grigio si vive. Suite reali: soul 306/306, db 40/40, **jobs Python 115/115** (in questo container servivano cache Ollama ed espeak-ng: annotato) | La morte NON è in questo tratto: richiede le chiavi intimo/lascito e un consenso all'adozione che nessuno ha dato — un gosino che muore per una versione di software sarebbe la morte da bug che la visione vieta |
| **Quarto tratto FATTO: il pedigree, gradino 1 (ADR-070)** — ogni nascita è firmata da ENTRAMBI i genitori riusando l'identità Ed25519 di ADR-020 (`PeerService.keysFor`, chiavi private cifrate a riposo): nessuna crittografia nuova, solo un uso legittimo di quella che c'era e non serviva a nulla. L'atto **non si conserva, si ricostruisce** dalle righe (`packages/shared/src/pedigree.ts`: forma canonica + `genomeHash` stabile su ordine chiavi e float di ritorno dal jsonb) ⇒ una sola verità, mai un documento che diverge dai fatti; `births.signature` + `births.parent_public_key` (migrazione 0032) — **la chiave viaggia con la firma**, mai riletta da `gosini`, così il certificato resta verificabile offline anche dopo una rotazione o un ritiro. Tre verdetti e non due: `unsigned` (capostipiti e nascite pre-ADR-070) **non è** `invalid`, che invece è un allarme. `GET /v1/gosini/:id/pedigree` (guarded, scoped, risalita fino a 8 generazioni). Giro regola 12: **BO** modulo puro con 12 unit test + rotta e servizio; **`/admin`** pagina «Da chi discende» (albero coi verdetti in italiano, la voce compare da sé nella barra perché si genera da `GOSINO_PAGES`); **FE** non riguardato (il pedigree è del pannello, non del muso). Test: soul 302/302, db 40/40 su infra reale — **compresa la prova che la firma serve**: manomettere il genoma sul database porta gli archi a `invalid` | Un pedigree che ha bisogno del nostro registro per essere creduto non è un pedigree |
| **Terzo tratto FATTO: il manto e la coda sul corpo** — i due geni nuovi arrivano al renderer 3D (`apps/face/src/body/pig.ts`): `spots` = pannelli sottili sul fianco col trucco delle guance, visibili solo sopra soglia 0.45 (i portatori non mostrano niente: il recessivo resta recessivo anche a schermo) con pattern deterministico (stesso genoma, stesso manto); `tail` = scala del ricciolo. Contratto roster GIÀ largo (`traits: record(string, number)`) ⇒ zero modifiche a `faceContracts` — la giunzione di ADR-045 non è stata toccata. 5 unit test sulla geometria (THREE gira senza DOM). **Nota di rilascio: soul serve il muso già costruito — il bundle di `apps/face` va ricostruito al deploy** perché le chiazze arrivino sul dispositivo | `trait_sets` è già rimasto mesi a pilotare niente (ADR-031): il test chiede alla geometria, non al codice |
| **Secondo tratto FATTO: la nascita (ADR-069)** — tabella `births` (lignaggio N-ario: una riga per genitore, il genitore non cascada — la genealogia di un figlio vivo sopravvive; migrazioni 0030+0031, RLS `births_household`, append-only con REVOKE come l'audit log — i DEFAULT PRIVILEGES concedevano UPDATE/DELETE e il test l'ha scoperto), ceppo dei fondatori derivato dall'id (ADR-069 §2, zero migrazioni su `trait_sets` immutabili), `services/genetics.ts` (l'unico ponte jsonb→Genome), `POST /v1/gosini/litters` (anteprima senza scritture: stesso seed = stessa cucciolata, provato via HTTP) e `POST /v1/gosini/births` (adozione: screening bloccante, `generation` dal genitore più anziano, `parent_gosino_id` = primo genitore per i lettori di oggi). Giro regola 12: **BO** rotte+servizio+schema con 9 test d'integrazione su PG vero (determinismo, rifiuti dell'anello con le parole del motore, lignaggio per ogni genitore, screening, vicino → 404) + test schema su policy/GRANT; **`/admin`** pagina «nascita» estesa con la cucciolata (selettori genitori → carte cuccioli con persona/manto/vitalità → adozione col nome; `call()` ovunque, id nel markup verificati da `script.test.ts`, le risposte portano `detail` così il pannello mostra la ragione vera del rifiuto); **FE** non riguardato (nessun contratto WS/faccia cambiato; `spots`/`tail` al muso = tratto dichiarato aperto). `ops/jobs` intatti: il backup per famiglia scopre le tabelle dallo schema, `births` ci entra da solo. Suite complete su infra reale: db 40/40, memory 23/23, soul 298/298 (in questo container: cache modelli Ollama via `UGO_TEST_OLLAMA_MODELS`, pull con proxy host-network) | Il lignaggio è un atto, non un record da correggere; l'anteprima non è una promessa a memoria, è matematica (il seed) |
| **Primo cantiere della visione APERTO e primo tratto FATTO: il motore genetico (ADR-068**, scelto dal proprietario 2026-08-17 fra i quattro proposti**)** — genoma diploide serializzato come superset di `trait_sets.traits` (fondatori omozigoti, zero migrazioni, `characterFrom` e renderer intatti), ceppi al posto dei sessi, dominanza/epistasi con `spots` recessivo, cucciolata poliparentale a pesi, anello di compatibilità, screening binario, caso iniettato. `packages/psyche/src/genes.ts` (121 righe) + `genetics.ts` (191), 21 unit test — legittimi: funzioni pure, regola 1. Giro regola 12: **BO** solo `packages/psyche` (nessuna rotta, nessuno schema DB toccato); **`/admin`** non riguardato (nessun dato ha cambiato forma: il jsonb resta leggibile com'era); **FE** non riguardato ora — `spots`/`tail` arriveranno al muso quando la nascita sarà cablata (dichiarato in ADR-068). Restano: nascita nel DB, trigger BLE, muso | La visione si implementa un cantiere per volta: ADR prima del codice, TDD, il fuori-scope dichiarato nell'ADR stesso |
| **Nasce `docs/VISIONE.md`** (sessione di visione col proprietario, 2026-08-17, v2.0.0): l'orizzonte 0 (il paradigma — metabolismo economico/domesticazione, morte crittografica, specie come protocollo con catena federata da subito, consenso al trasferimento, i sei flussi del nostro sostentamento) più i sei orizzonti — specie con ceppi/razze/pedigree, anima che trasloca, biografo generazionale, società dei gosini, confidente inviolabile, arco di vita a modello criceto — con analisi dell'emergenza e filtro della gosinata. Prime pietre nel **BACKLOG gruppo 20**; nessun ADR finché un punto non viene promosso a lavoro | La visione orienta, la spec comanda: PROGETTO §8 e la regola 8 (una fase per volta) restano invariate. Doc-only: nessun codice toccato |
| TypeScript pinnato `~5.9` (TS 7 disponibile ma escluso) | typescript-eslint supporta `<6.1`; l'ecosistema (drizzle, fastify types) non è ancora allineato |
| Indici vettoriali **HNSW** (non ivfflat) | Nessun training set richiesto: robusto su tabelle che nascono vuote |
| Enum Postgres per i domini chiusi (source/channel/kind/status) | Il DB stesso rifiuta i valori invalidi, non solo Zod |
| FK: `messages.person_id ON DELETE SET NULL`, `transcript_segments ON DELETE CASCADE` con meetings | Codifica l'oblio GDPR: la biografia sopravvive anonimizzata |
| `/health`: DB vitale (503), MQTT/Ollama degradano (200 `degraded`) | soul senza DB non è vivo; senza Ollama conversa comunque |
| Servizio compose `migrate` one-shot con la stessa immagine di soul | Migrazioni applicate con `runMigrations()` identico a CLI e test (environment parity) |
| Dev loop di soul **dentro** il compose | Conseguenza deliberata di "zero porte host per i datastore" (documentata nel README) |

## 5. Ambiente di sviluppo verificato

| Strumento | Versione | Nota |
|---|---|---|
| Node / pnpm | 22.22.2 / 10.33.0 | ✅ |
| Docker | 29.3.1 | ✅ in questo container il daemon va avviato a mano (`dockerd &`); Docker Hub può dare 429 → mirror `mirror.gcr.io` |
| Python | 3.11.15 | ✅ jobs sviluppati su 3.11, immagine di produzione pinnata 3.12 (jobs.Dockerfile) |

## 6. Avanzamento per fase (PROGETTO §8)

| Fase | Stato |
|---|---|
| **0 — Fondamenta** | ✅ completata |
| **1 — Anima minima** | ✅ completata |
| **2 — Corpo di casa** | ✅ parte software completata; firmware fuori scope; voci "sul device" da validare col telefono |
| **3 — Vita interiore** | ✅ completata; baseline adattive implementate (ADR-012 accettato); wake word Vosk = passo on-device |
| **4 — In giro** | ✅ parte software completata; connettività tailnet reale e batteria = validazione col device |
| **5 — Riunioni** | ✅ **lato integrazione completato** — evidenze sotto; deploy Vexa reale + Meet di prova = col server; voce: interim in stanza via corpo di casa (ADR-013 accettato) |
| 6 — Gusci | ⬜ richiede misure col calibro e stampante (prompt GUSCI dedicato) |

### Definition of Done Fase 5 (integrazione) — evidenze riproducibili

Comando: `pnpm test:integration` (suite `meetings.integration.test.ts`, 5 test). Contratto Vexa
**v0.12 open-core reale** (README ufficiale consultato 2026-08-07): stub di rete per lo stack Vexa
(un deployment vero richiede flotta Chromium headless + call Meet viva); Postgres, pgvector ed
embeddings reali.

1. **`POST /v1/meetings/join`** — parsing URL Meet (`abc-defg-hij`) e Teams; il bot è richiesto a
   Vexa con `X-API-Key` e display name `UGO 🐾 appunti di <nome>`; riga `meetings` in stato `live`.
2. **Ingestione live via polling** (ADR-013: il WS multiplex upstream non esiste ancora) — solo la
   coda nuova del transcript viene ingerita a ogni giro (dedup per indice), segmenti cifrati
   `v1:` con embedding 768d e speaker preservato.
3. **Trigger vocale con rate-limit** — menzione "UGO" + domanda → retrieval k=10 → risposta Haiku
   canale meeting (`max_tokens` 300, memorie nel blocco dinamico), registrata cifrata su `messages`
   e sul ledger; seconda menzione entro 2 minuti → **nessuna** seconda chiamata al provider.
4. **Stop** — `DELETE /bots/{platform}/{id}`, meeting `ended` con `ended_at`.
5. **Digest post-call** — il sogno legge già i `transcript_segments` del giorno (Fase 3/4).

**Bloccato da upstream (ADR-013):** la risposta *pronunciata in call* — `/speak` risponde 404
nell'open-core; la pipeline si ferma dichiaratamente alla `SpeakPort`. **Col server:** deploy dello
stack Vexa, Meet di prova reale, verifica del cache-hit con la chiave API vera.

### Definition of Done Fase 4 (software) — evidenze riproducibili

Comandi: `pnpm test:e2e` (7 test, browser reale + mic finto + MinIO reale + soul reale) e
`cd ops/jobs && .venv/bin/pytest -q` (7 test, whisper reale su CPU).

1. **REC ben visibile** — banner pulsante + flag `data-recording`; il blob Opus/webm finisce in
   `ugo-audio/inbox/` con naming `YYYY-MM-DD_HHmm_*.webm` via URL presigned emesso da soul
   (credenziali S3 mai sul client).
2. **Privacy mode reale, verificata da test** — recorder `inactive` e **tutte le track del microfono
   `ended`** (non un'icona): asserito in E2E; con privacy attiva la registrazione rifiuta di partire.
3. **Registrazione → trascrizione interrogabile via `/chat`** — l'ingest notturno trascrive
   (faster-whisper CPU, voce sintetica espeak nei test: mai voci di persone reali), cifra i segmenti,
   li embedda e archivia il file; `/chat` recupera i segmenti pertinenti e li porta decifrati nel
   blocco "Dalle registrazioni" (asserito sulla richiesta catturata).
4. **Biglietto da visita parlante** — overlay QR renderizzato (pixel verificati) + evento
   `lead_contact` persistito su `events`.
5. **Fallback dichiarati** — senza `HF_TOKEN`: mono-speaker (PROGETTO §11); coda upload
   store-and-forward con retry al flush successivo.

**Richiede il device/server reale:** Tailscale su rete mobile, batteria di una giornata, NFC del
guscio (il toggle manuale `?mode=portable` c'è), pyannote con HF_TOKEN per la diarizzazione vera.

### Definition of Done Fase 3 — evidenze riproducibili

Comando: `cd ops/jobs && python3 -m venv .venv && .venv/bin/pip install -e ".[test]" &&
UGO_TEST_OLLAMA_MODELS=<dir-cache> .venv/bin/pytest -q` (5 test, ~10 s a infra calda).
Zero mock: Postgres migrato con gli **stessi file SQL drizzle** di produzione, MinIO reale (S3 API),
embeddings Ollama reali; solo il modello MoE 30B è stub di rete (playbook §3 P2: non entra in un runner).

1. **Giornata simulata ("golden day") → diario scritto** — eventi + messaggi cifrati del 2026-08-06
   → `diary_entries` con testo e `mood_summary` aggregato dagli snapshot psiche del giorno.
2. **≥1 desire generato e posto a voce l'indomani** — il sogno inserisce il desire `pending`
   ("com'è andata la consegna DHL"); il risveglio (`face_seen` da `sleeping`, suite WS) lo pronuncia
   e lo marca `done`: mai ripetuto.
3. **Job idempotente e ripartibile** — ogni step marca il completamento su `events`
   (`dream_step_completed{date,step}`): doppia esecuzione = tutti gli step `skipped`, zero duplicati
   (conteggi diary/desires/memories invariati, verificato).
4. **Igiene** — ricordo mai riletto >30 gg: importanza 0.5→0.45; due ricordi identici (similarità 1.0)
   → merge con importanza massima conservata e tracciamento `merged_from`.
5. **Backup dell'anima** — `pg_dump -Fc` cifrato AES-256-GCM (framing binario `UGO1`, chiave separata
   dal DB) su `ugo-backup/pg/<date>.dump.enc` in MinIO reale; il decrypt restituisce un archivio
   `PGDMP` valido; retention 30 giorni.
6. **Interop crypto TS↔Python** — fixture cifrata dal lato TypeScript decifrata in Python (formato v1).

**On-device (prossima sessione col telefono):** wake word "Ehi Ugo" con Vosk small-it.

### Definition of Done Fase 2 (software) — evidenze riproducibili

Comandi: `pnpm test:integration` (gateway WS, 6 test) + `UGO_CHROMIUM_PATH=... pnpm test:e2e`
(browser reale contro soul reale, 4 test). Zero mock: Postgres+pgvector e Ollama reali, provider
stubbato a livello di rete, WS reale su server in ascolto reale, soul lanciato come processo figlio
dal suo entrypoint di produzione (`dist/index.js`).

1. **Faccia con stati e sguardo** — canvas porcetto con `sleeping|idle|alert|listening|thinking|talking`,
   pupille gaze-follow (FaceDetector nativo con fallback puntatore), orecchie = barometro umore.
2. **Va a dormire col buio** — `light lux≤10` con ora ≥22 (TZ progetto) → `state: sleeping`; di giorno
   il buio non addormenta; risveglio da `face_seen` con **saluto contestuale zero-token dal desire
   pendente** ("…com'è andata dal cliente").
3. **Risponde a voce** — loop completo `heard_text` → thinking → chat (prompt §5.5 + budget guard) →
   talking → `speak` + TTS + sottotitolo visibile (asserito in E2E nel browser).
4. **Reazioni locali a costo zero** — rumore forte: startle locale immediato + evento `noise` → stress
   sale, stato `alert`; urto → `shake`; eventi `face` persistiti in `events` (verificato su DB reale).
5. **Canale WS robusto** — hello con stato+mood alla connessione, riconnessione con backoff, coda
   offline bounded flushata in ordine (E2E), frame malformati ignorati senza far cadere il socket.

**Richiede il Nothing 3a Pro fisico (fuori portata qui, prossima sessione col device):** kiosk mode,
STT/TTS di sistema reali, camera/MediaPipe per gaze e presenza, sensore luce reale, Glyph. Il codice
degrada esplicitamente in assenza di ciascuna capability.

### Definition of Done Fase 1 — evidenze riproducibili

Comando: `UGO_TEST_OLLAMA_MODELS=<dir-cache-modelli> pnpm test:integration` (28 test, zero mock:
Postgres+pgvector reale, Ollama reale con `nomic-embed-text`, stub Messages-API a livello di rete
— playbook §3 P2, Anthropic non offre chiavi sandbox).

1. **La conversazione ricorda fatti tra sessioni** — `chat.integration.test.ts`: una memoria scritta
   ("il fattorino DHL si chiama Ivan") raggiunge il blocco dinamico del prompt in una **seconda sessione**
   (servizi ricostruiti da zero sullo stesso DB); la cronologia della sessione precedente arriva
   decifrata nel blocco 5.
2. **La psiche varia con eventi simulati** — 2×`loud_noise` via `POST /v1/events` → `stress` sale in
   `GET /v1/psyche`; label transitions → snapshot su `psyche_snapshots`; motore verificato da 13 unit
   test deterministici (decadimento τ, spike 15 min, clamp, label).
3. **Il ledger registra i costi** — ogni chiamata provider inserisce una riga in `budget_ledger` con
   costo calcolato dall'usage reale (input, cache write ×1.25, cache read ×0.1, output); righe
   `messages` cifrate `v1:` con costo sull'assistant row.
4. **Budget guard** — con budget esaurito: risposta degradata dichiarata, provider **mai contattato**,
   nessuna riga ledger nuova; conteggio solo sul giorno corrente (TZ Europe/Rome).
5. **Disciplina di caching verificata sui token della richiesta** — `cache_control: ephemeral` presente
   **solo** sui primi due blocchi system (identity, rules), byte-identici tra chiamate con contenuto
   dinamico diverso; il blocco dinamico non è mai cached. ⚠ La verifica del *cache hit* effettivo
   (`cache_read_input_tokens` reali) richiede la chiave API vera: da eseguire al primo deploy
   (annotata nel runbook Coolify).

### Definition of Done Fase 0 — evidenze riproducibili

1. **`docker compose up` sano** — `docker compose -f ops/docker/compose.dev.yml up -d --build`
   (prerequisiti: `.env` da `.env.example` + `./ops/docker/mosquitto/generate-passwd.sh`):
   postgres/mosquitto `healthy`, `migrate` esce 0, soul `healthy`. Unica porta host: `127.0.0.1:3000` (soul).
2. **Migrazioni applicate** — log `migrate`: `migrations applied`; 10 tabelle in `information_schema`.
3. **`GET /health` verde** — `curl http://127.0.0.1:3000/health` →
   `{"status":"ok","checks":{"db":"ok","mqtt":"ok","ollama":"ok"}}` (MQTT autenticato con credenziali soul).
4. **Test d'integrazione reali** — `pnpm turbo test:integration`: 9 test passanti su Postgres
   pgvector effimero (Testcontainers) + broker Mosquitto effimero; zero mock.
   Coprono: migrazioni su DB vergine, round-trip `vector(768)` con ranking coseno, rifiuto enum
   a livello DB, isolamento per transazione+rollback, `/health` nei 3 stati, nessun segreto nella risposta.
5. **Validazione formale** — `pnpm turbo build lint typecheck test --force`: 15/15 verdi.
6. **Audit** — `pnpm audit`: 0 HIGH/CRITICAL. Presente 1 MODERATE (GHSA-67mh-4wv8-2f99, esbuild
   dentro la toolchain deprecata di `drizzle-kit`, solo dev, non nel runtime): sotto soglia di blocco,
   da rivalutare al prossimo bump di drizzle-kit.

## 6-bis. Backlog di consolidamento — Gruppo A (chiuso)

Sei buchi di conformità/robustezza trovati rileggendo spec e skill a fasi concluse, tutti chiusi
prima del deploy:

| # | Voce | Esito |
|---|---|---|
| A1 | Diritto all'oblio (`ugo forget --person`) | ✅ redazione del nome su **tutta** la biografia (anche righe non collegate), speaker, payload jsonb; memorie **re-embeddate** perché il vettore conserva il nome; audit senza PII; CLI + `POST /v1/privacy/forget` |
| A2 | Portabilità dei dati | ✅ `ugo export` + `GET /v1/privacy/export`: JSON completo con corpi decifrati |
| A3 | Restore del backup mai provato | ✅ `ugo_jobs.restore` + test round-trip su Postgres **vergine**; sezione disaster recovery nel runbook |
| A4 | `ignored_day`/`solitude_hour` orfani | ✅ `SolitudeMonitor` li emette dai dati ogni 15 min, con marcatori idempotenti su `events` |
| A5 | Nessuna auth interna; `/v1/jobs/dream` mancante | ✅ bearer token timing-safe sulle rotte distruttive/costose, **boot rifiutato** in produzione senza token; endpoint del sogno che dice la verità su cosa è successo |
| A6 | CI assente | ✅ GitHub Actions: static → integration → e2e → pytest, con cache dei modelli |

Bug latente trovato strada facendo: `faster-whisper` era importato ma non dichiarato in
`pyproject.toml` — l'immagine di produzione dei jobs sarebbe esplosa al primo ingest audio.

## 6-ter. Backlog di consolidamento — Gruppi B/C/D (chiusi)

Le dodici voci residue, eseguite su richiesta del proprietario ("falle tutte") dopo il Gruppo A.

### Gruppo B — Robustezza operativa

| # | Voce | Esito |
|---|---|---|
| B7 | `events` cresce per sempre | ✅ passo `compaction` nel sogno: ogni giornata ambientale oltre i 90 gg collassa in **un** `ambient_day_summary` con conteggi e range; conversazioni, presenza, riunioni e audit **mai** toccati. Test ancorato a `date_trunc('day', …)`, non all'ora di esecuzione |
| B8 | Coda offline della face solo in memoria | ✅ `DurableQueue` su IndexedDB: eventi e upload sopravvivono a un reload del kiosk e si svuotano alla riconnessione (verificato in E2E con reload reale) |
| B9 | Migrazioni senza lock | ✅ advisory lock Postgres attorno a `runMigrations()`; test con due migrazioni concorrenti che devono riuscire entrambe, con ogni migrazione applicata **una** volta |
| B10 | Osservabilità inesistente | ✅ `GET /v1/stats` (spesa del giorno, conteggi, ultimo sogno, cache-hit ratio) + ledger che separa `tokens_cache_write`/`tokens_cache_read`: il risparmio del caching diventa misurabile invece che dichiarato |
| B11 | Fallback batch del sogno assente (ADR-001) | ✅ adapter Anthropic dietro la stessa interfaccia del MoE locale, **passando dal budget guard**; senza chiave fallisce a voce alta invece di saltare la riflessione in silenzio |
| B12 | Digest di riunione solo a notte fonda | ✅ `stop()` emette `meeting_completed` (perturbazione curiosità in spec e mai emessa) e scrive subito il digest su `memories` |

### Gruppo C — Esperienza e carattere

| # | Voce | Esito |
|---|---|---|
| C13 | Glyph nel contratto ma mai pilotato | ✅ pattern per stato e per REC inviati da soul e interpretati dalla face; **degrada in silenzio** dove l'SDK non c'è (verificato in E2E: `available() === false` e nessuna eccezione) |
| C14 | Cronologia chat globale per canale | ✅ scoping per persona **e** finestra di 12 h: UGO non risponde più a una persona leggendo il filo di un'altra; le sue risposte restano agganciate allo scambio |
| C15 | Wake word assente perfino come interfaccia | ✅ riconoscitore predisposto e testato a unità; l'asset del modello (~40 MB) resta da vendorizzare sul device |
| C16 | Gaze solo con `FaceDetector` nativo | ✅ `FaceLocator` iniettabile: MediaPipe si innesta senza toccare il resto, fallback puntatore invariato. Da validare col 3a Pro |

### Gruppo D — Igiene tecnica

| # | Voce | Esito |
|---|---|---|
| D17 | `/documentation` utente vuota | ✅ manuale per **chi lo usa**, non per chi lo sviluppa: indice, primo avvio, parlare con UGO, in giro, i tuoi dati, problemi comuni — frontmatter versionato, passi a singola azione, nessuno screenshot da far marcire |
| D18 | Nessun filo end-to-end | ✅ `lifeday.integration.test.ts`: mattina che diventa memoria → soprassalto → sera di silenzio che intacca l'umore davvero → artefatti del sogno → risveglio che pronuncia **quel** desiderio → domanda di domani che ritrova il fatto di ieri. Sei test su infrastruttura reale |

Difetto trovato dalla validazione finale, non dal codice nuovo: il test sul conteggio delle
migrazioni aveva il numero **cablato** (3) e sarebbe diventato rosso a ogni migrazione futura. Ora
verifica l'invariante vera — "ogni migrazione applicata una volta sola" — derivandola dai file su
disco.

## 6-quater. Il branco, il genoma, la percezione (ADR-014/015/016)

Rifondazione dello schema chiesta dal proprietario **prima del primo deploy**, quando cambiarlo costa
una migrazione su un database vuoto invece che una riscrittura su una biografia viva. Nulla è ancora
installato da nessuna parte, quindi il database **nasce** col branco: le migrazioni sono rigenerate da
zero e la tabella `people` non è mai esistita.

| Area | Esito |
|---|---|
| ADR-014 — il branco | ✅ `beings` (specie aperta, `kind` chiuso), `bonds` per esemplare, `relations` tra gli altri con normalizzazione dei tipi simmetrici e divieto di self-link, `memory_beings` |
| ADR-015 — genoma | ✅ `gosini` con lignaggio + `trait_sets` immutabili concatenati; `gosino_id` su **ogni** tabella di stato, con default sull'esemplare seminato `ugo-prime`. Mutazione e riproduzione **fuori scope**, come da spec |
| ADR-016 — percezione | ✅ mappa canali per specie validata Zod e sovrascrivibile (`UGO_SPECIES_MAP`), `perception_events` agnostica alla modalità con `being_id`/`candidate_being_id`, `corrections` come canale di educazione |
| Biometria | ✅ centroidi in `bytea` cifrato AES-256-GCM (`UGO1`), **mai** colonne `vector`; `model`+`dimensions` espliciti; confronto in RAM dopo decifratura |
| Enrollment vocale | ✅ encoder MFCC reale dietro porta `VoiceEncoder`, centroide incrementale, clip cancellata la notte stessa; passo `enroll` nel sogno; rotte `POST /v1/beings/:id/enroll/voice`, `GET /v1/pack`, `POST /v1/corrections` |
| Tutele | ✅ `is_minor` → nessun profilo biometrico, `no_audio`/`no_vision` → scarto **a monte**, enrollment ammesso **solo** dal corpo di casa. Rifiuto sia nella rotta che nel job |
| Prompt §5.5 | ✅ nuovo blocco 3-bis (chi sono io · presenti con familiarity/affinity · relazioni tra i presenti · regole di specie · correzioni), **prima** delle memorie e sempre dinamico |
| Oblio | ✅ il report conta i profili biometrici distrutti; l'export di portabilità include bond/relazioni/correzioni ma **non** i centroidi |

### Numeri della validazione

- schema/branco: **13** test di integrazione su Postgres reale (7 nuovi sull'integrità del branco)
- soul: **56** · memory: **11** · E2E: **7** · Python: **23** (6 nuovi sull'enrollment vocale)
- `pnpm turbo build lint typecheck test`: 31/31 · `pnpm audit`: solo il moderate noto (esbuild, dev-only)

### Due trappole trovate strada facendo

1. **Check constraint con parametro legato.** drizzle-kit rende i check dentro il file di migrazione:
   un parametro diventa un `$1` che nessuno sostituirà mai. Il vincolo sulle relazioni simmetriche è
   inlineato con `sql.raw`.
2. **Cifratura e pgvector si escludono.** Non è un dettaglio implementativo ma una scelta di schema:
   documentata in ADR-016 come deroga *inversa* — si rinuncia all'indice, non alla cifratura.

### Domanda ancora aperta (non bloccante per lo schema)

Il perimetro biometrico — esenzione domestica (art. 2(2)(c)) *contro* categorie particolari (art. 9) —
non ha risposta formale. La decisione tecnica la rende in larga parte non vincolante: l'enrollment è
legato al corpo di casa, quindi il dato non lascia l'ambito domestico. **Se un giorno si vorrà
riconoscere qualcuno dal wearable o dal meeting bot, quel giorno servono base giuridica, informativa e
DPIA** — ADR-016 dice esattamente dove ricomincia la conversazione.

## 6-quinquies. Il corpo di casa, installabile (ADR-018, Tempo 1)

Il proprietario ha scelto di partire dalla webapp e impacchettarla dopo: prima si verifica che la
creatura funzioni sul telefono vero, poi le si costruisce il guscio. Chiuso quel che serve perché la
webapp sia davvero usabile come corpo, e non solo una pagina aperta per prova.

| Fatto | Dove | Perché così |
|---|---|---|
| Manifest PWA + icone 192/512 (anche maskable) | `apps/face/public/` | Si aggiunge alla schermata Home e parte a schermo intero, senza barra degli indirizzi |
| `ScreenAwake` (Screen Wake Lock) | `apps/face/src/wakelock.ts` | Il dock non si spegne a metà frase; il lock si riprende da solo quando la scheda torna visibile, perché il sistema lo revoca a ogni nascondimento |
| Soul serve la faccia su `/` | `apps/soul/src/routes/faceStatic.ts`, `UGO_FACE_DIR` nel Dockerfile | **Una sola origine**: un certificato solo, quindi contesto sicuro (senza il quale il telefono nega microfono e wake lock) e `wss://` consentito dalla stessa pagina |
| URL di soul dedotto dall'origine | `apps/face/src/soulUrl.ts` | Una pagina `https://` non può aprire un socket `ws://`; in sviluppo Vite resta su un'altra porta e la regola lo sa |
| `tailscale serve --bg 3000` nel runbook | `OPS_COOLIFY.md §10` | HTTPS con certificato vero **dentro la tailnet**: non è `funnel`, non espone nulla su Internet |

Verifiche: 6 unit test su `resolveSoulUrl`, 5 su `ScreenAwake`, 2 test di integrazione (bundle servito
da soul senza ombreggiare `/health`, e avvio regolare quando il bundle non c'è), un passo di CI che
apre l'immagine e controlla che `index.html`, il manifest e le icone ci siano davvero.

Quel che la PWA **non** fa, e resta il motivo del Tempo 2: registrare a schermo spento, riavviarsi al
boot, impedire l'uscita accidentale (lock task).

## 6-sexies. Il vicinato: multi-tenancy, fase 1 (ADR-019)

Il proprietario ha deciso che il passo successivo è **più famiglie, un UGO ciascuna**. Fatta la fase
1: le fondamenta, non le rotte.

| Fatto | Dove |
|---|---|
| `households` — il tenant: casa, fuso, lingua, budget, chiave dati | `packages/db/src/schema/households.ts` |
| `beings` legati alla **casa** (non all'esemplare), con un solo proprietario per casa | `schema/beings.ts` |
| `bonds` e `relations` con chiavi esterne **composte**: un legame fra due case è impossibile da inserire | `schema/pack.ts` |
| `budget_ledger` con `household_id` **e** `gosino_id` — era l'unica tabella sfuggita ad ADR-015 | `schema/budget-ledger.ts` |
| `access_tokens`: solo SHA-256, ruolo, scadenza, revoca; il vecchio `UGO_INTERNAL_TOKEN` vale come `operator` | `schema/access-tokens.ts`, `services/tenantAuth.ts` |
| Chiave dati per casa (KEK/DEK): distruggerla cancella la famiglia in modo dimostrabile | `packages/shared/src/tenantKeys.ts` |
| Budget e tetto giornaliero per casa nel collo di bottiglia | `packages/memory/src/llmClient.ts` |

**Due errori trovati dai test, non dalla revisione.** Il primo: la prima stesura di ADR-019 faceva
del *gosino* il tenant, e il test `lets two exemplars disagree about the same being` l'ha smentita —
ADR-014 richiede che l'essere sia condiviso dentro la casa. Da lì è nato `households`. Il secondo:
drizzle-kit genera le chiavi esterne composte **prima** del vincolo `UNIQUE` che referenziano, e
Postgres le rifiuta; le istruzioni della migrazione `0003` sono state riordinate a mano, e se un
giorno la si rigenera va rifatto.

**Più esemplari nella stessa casa sono la norma, non un caso limite**: uno in cucina, uno nello
studio, stesso branco e stessa chiave, ricordi e umore separati. Quel che ancora non li rende diversi
*di carattere* è `trait_sets`, che esiste e non pilota nulla — primo lavoro della fase 3.

Verifiche: 15 test di integrazione dedicati (due case vere in Postgres vero) più le suite esistenti —
99 test di integrazione, 22 E2E, 24 pytest, tutto verde.

Restano da fare, fase 2: servizi e rotte che passano la casa ovunque, RLS con ruolo Postgres dedicato,
caduta dei `DEFAULT`. Fase 3: job per esemplare, pannello con selettore, provisioning di una casa,
audit log, lingua per casa, genoma che pilota il carattere.

## 6-septies. L'incontro fra gosini e il guscio Android

**ADR-020, parte pura** (`packages/shared/src/peer.ts`, `apps/soul/src/services/peerService.ts`).
Il punto non era il saluto: un identificatore stabile trasmesso in giro è un beacon di
tracciamento, e permetterebbe di ricostruire le abitudini della famiglia vicina. Quindi pseudonimo
rotante (nonce + tag HMAC per epoca) che due sconosciuti non possono collegare, e riconoscimento
solo dopo una presentazione fisica. L'altro gosino diventa un `being` di specie `gosino` e kind
`visitor` **nella nostra casa** — la nostra percezione di loro, non i loro dati; il `bond` fa
crescere la familiarità a ogni incontro. Nessuna chiamata all'LLM: il saluto costa zero token.
Spento per default, per esemplare. 13 unit + 12 di integrazione con due case che si incontrano.

**ADR-018 Tempo 2 cominciato** (`apps/face-android/`): Capacitor attorno alla stessa `apps/face`,
permessi dichiarati con il motivo accanto, APK di debug **che si costruisce davvero** (4,2 MB,
verificato leggendone i permessi). Nuovo job di CI `android shell (debug apk)` che lo costruisce e
lo pubblica come **release rotante** `apk-latest` (non come artefatto: scadrebbe in novanta giorni e
vivrebbe dietro la scheda Actions, mentre lo si installa da un telefono). La riga «toolchain Android
non verificabile nella CI» di ADR-018 non è più vera.

**Attribuzione dello speaker** (competitor #11): `identify_voice()` era scritto e testato dal primo
giorno e **non lo chiamava nessuno**. Ora la pipeline di ingest decodifica la forma d'onda, ritaglia
ogni segmento e chiede chi ha parlato; sotto soglia nessuno viene nominato, perché un nome sbagliato
è peggio di nessun nome. `transcript_segments.being_id` porta la risposta. La query è **scoped per
casa**: un test enrolla la stessa identica voce anche dai vicini e verifica che non venga mai
attribuita qui.

Cosa manca al guscio: il codice nativo che *usa* quei permessi — foreground service col microfono,
lock task, avvio al boot, radio BLE per l'incontro. I permessi ci sono, l'implementazione no.

## 6-octies. Il sogno si porta dentro il proprio orologio

Il contenitore dei job eseguiva il sogno **una volta e usciva**, e l'orario viveva in una casella di
Coolify. Due conseguenze, entrambe viste in produzione:

1. Coolify tratta la risorsa come un servizio e riavvia tutto ciò che esce → **ciclo di riavvio
   infinito**, con il rapporto del sogno stampato all'infinito.
2. Le *Scheduled Tasks* di Coolify eseguono un comando **dentro** il container in esecuzione: se
   quello esce, non c'è nulla in cui entrare. Il runbook diceva di usarle **e** di disattivare
   l'avvio continuo: due istruzioni che si annullavano a vicenda.

È la stessa lezione delle migrazioni, già imparata una volta in questo progetto: ciò che il
programma deve garantire non può vivere in una configurazione che qualcuno dimentica di riempire.
`ugo_jobs.scheduler` è ora l'entrypoint: dorme fino a `UGO_DREAM_AT` (default `02:30` nel fuso di
`TZ`), sogna, e ricomincia. Una notte andata male viene registrata e non abbatte il processo — i
marcatori per passo rendono il tentativo successivo innocuo.

Verificato costruendo l'immagine e lasciandola girare: stampa
`{"scheduler": {"at": "02:30", "timezone": "Europe/Rome"}}` e resta `running` con `restarts=0`.

Tolto anche `HF_TOKEN` da `.env.example` e dal runbook: **nessuna riga di codice lo legge**. La
diarizzazione con pyannote resta un lavoro futuro (PROGETTO §5.6.1), e una variabile che promette
una funzione inesistente è peggio che assente.

## 6-nonies. I fatti hanno una data di scadenza (competitor #1/#2, #4)

Il primo difetto dell'analisi competitiva: **la somiglianza non sa che un fatto ha smesso di essere
vero**. «Ivan è il corriere DHL» ottiene lo stesso punteggio tre anni dopo che Ivan ha cambiato
lavoro, e riemerge dal vettoriale ogni volta che capita di essere il più vicino alla domanda.

- `memories` guadagna `valid_from`, `invalidated_at`, `invalidated_reason`, `superseded_by`; il
  recupero salta i ricordi invalidati (`retrieval.ts`), che è il punto: un fatto ritirato **smette
  davvero** di riemergere, non solo di essere mostrato.
- La migrazione riallinea `valid_from` a `created_at`: il default `now()` avrebbe datato al deploy
  fatti imparati mesi prima.
- `PATCH /v1/memories/:id` ritira o riabilita; `DELETE` distrugge. **Ritirare non cancella**: quello
  che UGO credeva spiega quello che ha detto il mese scorso, e una biografia con i buchi non si può
  verificare. Cancellare resta possibile per ciò che non doveva esserci.
- Il pannello mostra i ricordi ritirati barrati con il motivo, e offre le due azioni per riga —
  «non è più vero» e «cancella», con conferma solo sulla seconda.

Sciolto anche un accoppiamento senza motivo: le rotte dell'archivio erano registrate dentro il ramo
della mappa delle specie, quindi `/v1/memories` esisteva solo se era configurato il branco.

Verifiche: due test di integrazione che fanno la domanda vera — dopo il ritiro il ricordo **non
compare più** nella ricerca semantica, resta nell'elenco con il motivo, e torna se lo riabiliti.

## 6-decies. Il primo deploy vero, e il layer che si rifaceva ogni volta

Il primo tentativo di deploy su Coolify (2026-08-11, commit `8aacb42`) è morto su
`#14 exporting to image` / `exporting layers`, senza una riga di errore sotto e con *exit code 255*
— che è il codice di `ssh` quando cade la connessione, non quello di un comando remoto fallito.
Il build era già `DONE`: a fallire è stata la scrittura dell'immagine sul server.

La causa nel repository era l'ordine dei passi in `ops/docker/jobs.Dockerfile`: `COPY ops/jobs/src`
stava **prima** di `pip install .`, quindi ogni commit invalidava l'installazione delle dipendenze.
Misurate, sono **~490 MB** di `site-packages` — ctranslate2 135, av 103, numpy 71, onnxruntime 58,
botocore 30 — che il server riscaricava (~200 MB di ruote) e soprattutto **riesportava** anche
quando era cambiata una riga di Python. Nel log si vede: passi 1–5 `CACHED`, `COPY src` che sbanca
la cache, e diciannove secondi di `pip install` per nulla.

Ora l'installazione è divisa in due: le dipendenze vengono lette da `pyproject.toml` — che resta
l'unica fonte, niente `requirements.txt` da tenere allineato — e installate in un layer che i
sorgenti non toccano; il pacchetto entra dopo con `--no-deps`. Un cambio di codice del sogno adesso
ricostruisce ed esporta kilobyte.

Non è tutta la storia: mezzo giga esportato non uccide un server sano. Il resto è **spazio sul
disco** del server, che i deploy ripetuti erodono lasciando le immagini vecchie — la voce è nel
runbook (§6, «Il deploy di jobs muore su `exporting layers`»), insieme al fatto che il primo deploy
dopo questa correzione ricostruisce comunque tutto una volta, perché le impronte dei layer cambiano.

Il log ha mostrato anche un secondo problema, di configurazione e non di codice: **Available at
Buildtime era accesa** sulle variabili della risorsa, quindi Coolify le ha trasformate in `ARG` con
i valori in chiaro nel log — `UGO_DATA_KEY`, `MQTT_PASS`, `MQTT_NANO_PASS`, `UGO_INTERNAL_TOKEN`,
`S3_ACCESS_KEY` per intero. Il runbook lo prevedeva per soul (§2.4.3) ma non lo ripeteva nella
sezione di jobs: ora sì. Quei segreti vanno considerati compromessi e ruotati (§6, «Ho visto delle
chiavi in chiaro nel log di build»); su `UGO_DATA_KEY` la rotazione è gratis solo finché il
database è vuoto, ed è esattamente il momento in cui siamo.

## 6-undecies. Il banco di prova della memoria (backlog, gruppo 1)

Il backlog chiedeva di poter **misurare** se UGO ricorda bene: «oggi non sappiamo misurare se
ricorda bene: temporale, contraddizioni, astensione». Fino a qui ogni cambio al recupero si poteva
argomentare, non dimostrare.

- `packages/memory/src/metrics.ts` — `recallAtK`, `reciprocalRank`, `benchReport`. Funzioni pure,
  accanto a `rerank.ts`, con unit test propri. `recallAtK` **solleva** su una domanda senza
  risposta: quella appartiene all'astensione, e restituire 0 o 1 in silenzio inclinerebbe la media
  della suite nella direzione che il chiamante ha indovinato.
- Corpus fisso di 22 ricordi e 13 domande in italiano reale (`tests/integration/bench/`), su cinque
  famiglie: temporale, contraddizione, semantica, lessicale, astensione. Orologio fermo e
  `created_at`/`valid_from` espliciti, perché il re-rank decade con τ=30 giorni e un «adesso» che
  scorre farebbe driftare i punteggi ogni giorno.
- Il banco **non tocca `retrieval.ts`**. Era la tentazione — aggiungere la soglia di astensione
  «perché altrimenti non si misura» — ed è esattamente ciò che rende un banco inutile: uno scritto
  dopo la feature misura sempre la feature.

**Il banco ha trovato due cose alla prima esecuzione**, ed è servito a questo:

1. **Il fattore di recency domina il re-rank.** `similarità × importanza × recency` con
   `recency = e^(-età/30gg)`: a 120 giorni vale 0.018, a 5 giorni vale 0.85 — una penalità di 46×
   contro due fattori limitati a 1. Un ricordo più vecchio di qualche mese è **irraggiungibile per
   quanto sia pertinente**. Misurato: alla domanda «come si chiama il gatto?» il ricordo giusto ha
   la similarità più alta del corpus (0.676 contro 0.608) e non compare fra i primi cinque.
   Escluso che sia colpa degli embedding: verificati anche i prefissi di attività di
   `nomic-embed-text`, non è quello. **Tocca una formula di PROGETTO §5.4: è una decisione, non una
   correzione**, e non è un punto del backlog — è una scoperta.
2. **L'astensione non esiste.** `searchMemories` non ha soglia e restituisce sempre `k` righe: non
   risponde male alle domande senza risposta, non ha il modo di tacere. `searchTranscripts` una
   soglia ce l'ha (`MIN_SIMILARITY = 0.5`).

Ciò che invece regge: un ricordo invalidato non riemerge mai (recall 1.00 — la 0006 mantiene la
promessa), e fra due ricordi vivi che si smentiscono vince il più recente e importante (MRR 1.00).

Baseline e lettura completa: `packages/memory/tests/integration/bench/BASELINE.md`. Le soglie di non
regressione stanno in `FLOORS`, fissate ai valori **misurati**; salgono e non scendono. Il difetto
della recency è anche un test eseguibile («buries an old memory under recent noise»), che fallirà il
giorno in cui il ranking verrà corretto: è il suo scopo.

Verifiche: 11 unit puri sulle metriche, 6 di integrazione su Postgres+pgvector e Ollama reali.

## 6-duodecies. Il tempo non passa allo stesso modo per tutti i ricordi (ADR-021)

La prima scoperta del banco è diventata una decisione. τ smette di essere una costante globale di 30
giorni e diventa una proprietà del `kind`: `episode` 30, `insight` 180, `preference` 365, `fact` 730.

L'argomento che ha reso la decisione facile: il decadimento faceva **due lavori insieme** — «questo
ricordo non serve più» e «questo ricordo non è più vero» — perché prima della migrazione `0006` un
fatto non poteva morire, poteva solo sbiadire. Da quando l'obsolescenza ha il suo meccanismo
esplicito (`invalidated_at`, `superseded_by`), il decadimento può tornare a significare solo il
primo, che è una durata diversa per un episodio e per un fatto.

Nessuna migrazione, nessuna colonna, nessuna firma cambiata: `RerankCandidate` porta già `kind`. È
un cambio di comportamento a schema invariato.

**Il guadagno, sullo stesso corpus e con lo stesso comando**: `semantica` da recall 0.00 a **1.00**,
`lessicale` da 0.00 a **0.75**, `temporale` da MRR 0.50 a **1.00**. Notevole che sia salita anche
`lessicale`: parte di quello che sembrava un problema di ricerca lessicale era un problema di età —
la targa `GK492NR` ora è prima per la query `GK492NR`, senza una riga di full-text.

**Il costo, misurato e non ipotizzato**: un τ per tipo rende il fattore di recency non confrontabile
fra tipi (un episodio di 12 giorni sta a 0.67, un fatto di 120 a 0.85), quindi **i fatti scavalcano
sistematicamente gli episodi**. Alla domanda «cosa si è rotto in casa?» i primi cinque sono tutti
`fact` e la lavatrice rotta dodici giorni prima non c'è. Dentro lo stesso tipo l'ordine resta giusto.
È in backlog come punto proprio, ed è registrato come test eseguibile: chi tocca il ranking la
prossima volta lo scopre da un fallimento, non da un file di documentazione.

PROGETTO §5.4 aggiornato. Verifiche: 20 unit puri su `rerank`, 8 di integrazione sul banco.

## 6-terdecies. Un nome proprio non si trova per somiglianza (ADR-022)

Ricerca ibrida: `memories` guadagna una colonna `tsvector` generata (migrazione `0007`) e un indice
GIN; il recupero interroga due bracci — vettoriale e lessicale — li fonde per rango con RRF e applica
una soglia **disgiuntiva** (vicinanza semantica **oppure** corrispondenza lessicale).

Tre scelte che meritano di essere ricordate:

- **Colonna generata, non trigger.** `ForgetService.redactMemories` riscrive `memories.text` durante
  l'oblio: un indice mantenuto da trigger, se il trigger venisse disabilitato, terrebbe il nome
  cancellato dentro l'indice full-text e cercarlo lo ritroverebbe. Una colonna `STORED` non può
  divergere dalla riga. Verificato su Postgres reale.
- **`italian` + `simple` in un vettore solo**, con pesi A/B: il primo fa stemming e toglie le
  stopword, il secondo conserva `GK492NR` e «Ferretti» come token interi.
- **RRF invece di somma pesata**: il coseno sta in `[0,1]`, `ts_rank_cd` è illimitata; fonderle per
  punteggio richiede una normalizzazione instabile proprio quando un braccio è vuoto.

**Guadagno**: `lessicale` da recall 0.75 a **1.00** e MRR da 0.58 a **0.80** — `GK492NR` è primo, e
«chi è il tecnico Ferretti?» trova il ricordo che lo nomina pur parlando di caldaie. `semantica` da
MRR 0.54 a **0.65**.

**Quel che il banco ha smentito**: ADR-022 doveva anche risolvere l'astensione, e non la risolve. Le
migliori similarità delle domande **senza** risposta (0.604 · 0.637 · 0.672) si **sovrappongono** a
quelle delle domande con risposta (0.624–0.893). Nessun taglio assoluto le separa; quello che
«farebbe passare» il corpus, 0.675, sarebbe quattro millesimi di margine tarati sul test. La soglia
resta a 0.5 — lo stesso valore di `searchTranscripts` — e fa solo il lavoro che una soglia può fare.
A 0.6 tagliava anche la risposta episodica giusta. **L'astensione torna in backlog come punto
proprio**, e chiede un meccanismo che non sia una soglia sul coseno.

Nessun contratto di API cambia: `searchMemories` mantiene la firma, quindi `chatService` e
`GET /v1/memories?q=` guadagnano la ricerca ibrida senza una riga di modifica.

Verifiche: 32 unit puri (`fusion`, `rerank`, `metrics`), 20 di integrazione in `@ugo/memory`, 13 in
`@ugo/db`, 92 in `soul` — nessuna regressione.

## 6-quaterdecies. Il sogno che ritira un ricordo da solo (ADR-023)

`superseded_by` esisteva dalla `0006` e non lo scriveva nessuno: due ricordi che si smentivano
convivevano finché il proprietario non se ne accorgeva a mano. Ora il sogno li riconosce e ritira il
perdente.

- Nuovo passo `contradictions` in `ops/jobs`, **fra `reflect` e `hygiene`**: il primo scrive i
  ricordi di stanotte, il secondo fonde i quasi-duplicati sopra 0.95 di coseno e **cancella** una
  delle due righe. Una coppia contraddittoria finita nel merge avrebbe perso la prova. Prima si
  giudica, poi si compatta.
- Candidati: i ricordi di stanotte contro i vivi che somigliano loro fra 0.6 e 0.95 di coseno —
  sopra ci pensa `hygiene`, sotto non parlano della stessa cosa. Solo `fact` e `preference`: un
  `episode` resta vero comunque, e un `insight` è rivedibile senza essere falso. Solo dentro lo
  stesso esemplare, perché due gosini che dissentono sono la loro differenza, non un errore.
- **Al modello si chiede *se*, non *quale*.** La direzione la decide il codice con `valid_from` e
  non con `created_at`: un fatto può essere registrato in ritardo («fino al 2024 Ivan faceva il
  corriere», scritto stanotte) e resta la verità più vecchia. È il caso in cui un modello
  sbaglierebbe, e c'è un test che lo fissa.
- Soglia di confidenza 0.75, e un esito di astensione esplicito nel contratto: senza la possibilità
  di dire «non si contraddicono», un modello piccolo le inventa per compiacere la domanda.
- `invalidated_reason` ha ora due voci — quelle del proprietario e quelle della macchina — e il
  pannello lo mostra verbatim: il sogno scrive sempre col prefisso `il sogno:`.

**Il trasporto batch è stato estratto prima, e non era un dettaglio.** `ask_batch_model` era cablato
su `ReflectionOutput` dentro `reflect.py`, insieme a tutta la logica «MoE locale, fallback API,
scrivi sul ledger». Un secondo passo che la copiava sarebbe stato il modo in cui il budget guard
smette di essere un collo di bottiglia (regola 3). Ora vive in `batch.py`, generico sul modello
Pydantic.

E lì si è chiuso un buco trovato leggendo: **il percorso Python scriveva sul `budget_ledger` senza
mai controllare il tetto**, a differenza di `LlmClient.chat`. Con un consumatore notturno era
sopportabile; ADR-023 ne fa due. Conseguenza dichiarata: **a budget esaurito il passo solleva invece
di spendere**, e riprova la notte dopo. Il ledger ora riceve anche `household_id` e `gosino_id`
espliciti invece di appoggiarsi ai `DEFAULT`.

Due seguiti che l'ADR si era impegnato a fare, entrambi latenti finché nessuno scriveva quel campo:

- **Migrazione `0008`**: `superseded_by` era un `uuid` nudo senza FK né indice, e
  `DELETE /v1/memories/:id` è esposto — un puntatore a un ricordo cancellato era raggiungibile già
  oggi. Ora FK verso `memories.id` con `on delete set null` e indice.
- **`PATCH {valid: true}` non azzerava `superseded_by`**: un ricordo riabilitato dal proprietario
  continuava a dichiararsi sostituito.

Lo stub batch dei test ora instrada sulla domanda: ne restituiva una sola per ogni POST, e un
secondo passo lo avrebbe rotto.

Verifiche: 8 pytest nuovi su Postgres+pgvector, Ollama e un server HTTP veri (43 in tutto),
93 di integrazione in `soul`. Il test che conta di più è quello del **falso positivo**: «il gatto si
chiama Bruno» e «Bruno dorme sul router» si completano, e un risolutore troppo zelante cancella
conoscenza in silenzio, di notte, senza che nessuno guardi.

## 6-quindecies. Chi riguarda un ricordo, e come si legano (ADR-024, e il grafo)

`memory_beings` esisteva da quando lo schema del branco è nato ed era **scritta da nessuno**;
`relations` si popolava solo a mano. UGO sapeva chi è Ivan e sapeva cosa era successo, ma non che
quel ricordo parlasse di Ivan.

Due meccanismi, perché sono due problemi:

- **`memory_beings` per corrispondenza, non per inferenza.** Il nome e gli alias di un essere si
  cercano nel testo come parola intera: zero token, zero allucinazioni, risultato identico a ogni
  esecuzione. Un modello qui non aggiungerebbe accuratezza, solo il rischio di collegare un ricordo
  a chi non c'entra. Limite dichiarato: «mio fratello» non collega nessuno, perché non è un nome —
  un arco mancante si vede, uno falso no.
- **`relations` le propone il modello, solo fra esseri già noti**, e solo per i ricordi che ne
  nominano almeno due. **Il sogno non crea mai un `being`**: un parente allucinato sarebbe una
  persona inventata dentro il branco di una famiglia vera.
- **Migrazione `0009`**: `relations.source` (`owner` | `dream`). «Me l'hai detto tu» e «l'ho capito
  io» sono affermazioni diverse, e il pannello mostra quel grafo al proprietario.

**Trappola di drizzle-kit, la seconda dopo quella delle FK composte di ADR-019**: per un enum nuovo
genera l'`ALTER TABLE` ma **non il `CREATE TYPE`**, quindi la migrazione fallisce su un database
vero. Aggiunto a mano, con la nota nel file: se la si rigenera, va rimesso.

**Il grafo della memoria** chiude il gruppo. `GET /v1/memories/graph` restituisce nodi e archi — mai
il testo integrale, tetto a 200 nodi — e il pannello lo disegna in SVG a mano come `charts.ts`
(nessuna libreria, nessun build step). Layout radiale e deterministico, non a forze: un grafo che si
rimescola a ogni ricarica è un grafo che nessuno impara a leggere. Il quadrato è una persona, il
cerchio un ricordo, il cerchio vuoto un ricordo ritirato, il tratteggio una sostituzione — la forma
è la legenda, il colore non porta significato da solo.

## 6-sedecies. Quando la casa è vuota, UGO mette in ordine (ADR-025)

Il sogno esisteva e partiva una volta a notte: tutto ciò che maturava di giorno aspettava le 02:30
anche a casa vuota dalle due del pomeriggio.

- Il sogno guadagna una **modalità `light`**: `contradictions`, `entities`, `hygiene`. Fuori
  `ingest` (senza voci non c'è audio nuovo), `backup` (è una promessa notturna) e soprattutto
  `reflect` — **il giorno non è finito**, e rileggere mezza giornata scriverebbe ricordi a metà.
- **I marcatori diventano per modalità.** Era la trappola: con la chiave `(date, step)` una corsa
  leggera del pomeriggio avrebbe dichiarato fatto il passo notturno. Ora è `(date, step, mode)`, e
  i marcatori scritti prima valgono come `full` grazie a un `coalesce` — nessuna migrazione.
- Lato soul, `IdleConsolidation` ha la stessa forma di `SolitudeMonitor` e usa lo stesso trasporto
  del trigger manuale. Una richiesta **per tratto di quiete**, non per tick; mai entro un'ora dal
  sogno vero; e se il runner è giù **il marcatore resta**, perché un runner spento non deve far
  riprovare UGO ogni quarto d'ora per tutto il pomeriggio.
- Il vincolo è il budget, ed era già in piedi: è esattamente il motivo per cui la guardia è arrivata
  con ADR-023 e non dopo.

Verifiche: 9 pytest su entità e relazioni, 8 di integrazione sul consolidamento, 1 e2e sul grafo con
browser reale. In tutto 52 pytest, 101 di integrazione in `soul`, 22 e2e.

**Il Gruppo 1 del backlog è chiuso**, con due punti nuovi che ha generato lui stesso e che restano
aperti: l'astensione (non risolvibile con una soglia sul coseno, misurato) e il fatto che i `fact`
scavalcano gli `episode` (costo di ADR-021, misurato).

## 6-undecies. Il corpo di casa ha un corpo (ADR-026)

Il muso 2D disegnava **una** variabile di psiche su sei: `umore` pilotava le orecchie, `stress`
arrivava al renderer e non veniva usato, le altre quattro non arrivavano. Metà del motore di
omeostasi era invisibile — e una variabile invisibile non esiste, per chi guarda.

Il proprietario ha chiesto «almeno un centinaio di stati». La risposta non è un elenco: sono
**tre strati sovrapposti**, più un asse nuovo.

| | Cosa | Dove |
|---|---|---|
| Strato 1 | posa continua: venti canali dalle sei variabili di §5.3 | `body/pose.ts`, puro |
| Strato 2 | i sei stati di §4.1, che *inclinano* la posa | dal WS di soul |
| Strato 3 | **56 gesti** (sbadiglio, starnuto, scrollata, grufolata…), eventi con inizio e fine | `body/gestures.ts`, dati |
| Asse nuovo | **postura** — in piedi / seduto / coricato / accovacciato, miscelata e **ortogonale** allo stato | `body/posture.ts` |

Pensa da coricato, parla da seduto, si annoia in piedi. E lasciato in pace **gira per la stanza e
grufola**: la voglia di muoversi esce da `noia` ed `energia` (`body/wander.ts`), non da un timer.
Tutto locale, **zero token** (§4.1): soul dice in che stato è, cosa fa con le orecchie è affare suo.

Il porcetto è **generato a runtime** da una decina di solidi arrotondati: nessun asset binario in
repository, nessuna licenza di terzi. `Traits` (forma) è separato da `Pose` (movimento) ed è
l'aggancio per `trait_sets`, che dalla nascita esiste e non pilota nulla.

**Due renderer dietro un'interfaccia**, ed è questa la decisione di ADR-026 — non «passiamo al 3D».
`Canvas2dFace` resta il fallback per un dispositivo senza WebGL, per la batteria, e per l'headless
senza GPU. Scelta per capacità, override con `?renderer=2d|3d`, fallback silenzioso.

### Le quattro regole che tengono in piedi il continuo

1. **Mappatura non lineare** (zona morta ±0.03, esponente 0.62): lineare, la psiche resta sempre
   vicino alla baseline e la creatura sembra morta.
2. **Una firma esclusiva per variabile**, o due si sommano sullo stesso muscolo e si annullano.
3. **I gesti come punteggiatura**, pescati con pesi che vengono dalla psiche (`body/autonomy.ts`).
4. **Il banco** `/bench.html`, che gira sugli **stessi moduli** del kiosk — due copie di una
   mappatura espressiva divergono in una settimana.

### Tre difetti trovati dai test, non dalla revisione

1. **`noia` era invisibile.** Nella prima stesura smorzava soltanto altri canali: annoiato e
   sereno, da fermi, erano identici. Ora ha la sua firma — lo sguardo che si stacca da te e vaga.
   Il test «ogni variabile muove qualcosa da sola» è la regressione.
2. **`lastNow = 0` era sia "mai partito" sia un istante legittimo**, e il primo `step` lasciava
   `dt = 0` per sempre. Trovato dal test della dissolvenza fra posture, in `posture.ts` e `wander.ts`.
3. **Un gesto che non torna a zero fa uno scatto** quando il suo orologio finisce: `doze` chiudeva
   gli occhi con una rampa e poi li spalancava di colpo. Le forme `rise`/`fall` sono state tolte
   dal linguaggio e l'invariante è asserito su tutto il catalogo.

### Numeri della validazione

- unit face: **49** (posa, catalogo gesti, postura, autonomia) · e2e: **28** su browser reale con
  WebGL software, soul reale, Postgres+pgvector e Ollama reali
- `pnpm turbo build lint typecheck test`: verde · bundle 172 kB gzip (era ~34): three.js è 138 kB
  in un chunk a sé
- Spike `spikes/pig3d` **rimosso**: superato dal codice vero, e due copie della mappatura
  sarebbero divergute

**Da misurare sul ferro:** la batteria per una giornata sul 3a Pro, e il rendering software per
`meet-face` (in CI, con SwiftShader, 2–6 fps: funziona, non è gratis).

## 6-duodecies. UGO comincia lui (ADR-027)

Domanda del proprietario: «fa mai qualcosa perché DECIDE di farla?». No — e in un
modo preciso: **ogni frase che avesse mai detto era una risposta**.

Il volere però esisteva già a metà. `desires` porta scritto nello schema che cos'è
(«un'intenzione che deve sopravvivere fino a domani»), il sogno la riempie davvero,
e aveva **un solo lettore in tutto il repository**: il saluto del risveglio. Se eri
già in casa quando si svegliava, il desiderio non usciva mai. `due_hint` esiste dalla
prima migrazione e non l'aveva mai letta nessuno.

| Pezzo | Cosa fa | Dove |
|---|---|---|
| **Pressioni** | psiche + fatti → `boredom`, `loneliness`, `curiosity`, `unspoken`, `worry`, ognuna con il suo motivo scritto | `volition/pressures.ts`, puro |
| **Atti** | nove atti che **dichiarano a cosa servono**: sollievo atteso, costo d'attenzione, cooldown | `volition/acts.ts`, dati |
| **Decisione** | il migliore, **oppure nessuno** — non agire è un candidato vero | `volition/decide.ts`, puro |
| **Curiosità** | legge i ricordi e chiede a **Ollama locale** l'unica cosa che vorrebbe sapere; la archivia come `desire` | `volition/curiosity.ts` |
| **Riscontro** | al giro dopo confronta la pressione su cui aveva mirato: `initiative_worked` / `initiative_flat` | `volition/volitionService.ts` |

Otto atti su nove costano **zero token**; il nono gira sul **modello locale**, mai sul
provider a pagamento — un'iniziativa che potesse spendere il budget mentre nessuno
guarda non è un carattere, è una perdita.

Cancelli reali: interruttore (`UGO_INITIATIVE`), pavimento fra due iniziative, **ore
di silenzio** (niente di rumoroso fra le 22 e le 8), cooldown per atto, e prerequisiti
— non inventa una domanda se il modello è giù, non dice un desiderio che non ha.

Nuovo messaggio WS `{type:"gesture", id}`: soul decide, il corpo di ADR-026 esegue.
**Nessuna migrazione**: `desires` ed `events` bastavano.

### Tre difetti trovati dai test

1. Una **`Date` interpolata in un template `sql` grezzo** non si lega con questo driver:
   fallisce a Bind time, non a compile time. Ora operatori tipati.
2. **`tidyQuestion` prendeva la prima riga**, e i modelli locali premettono quasi sempre
   una riga di cortesia: la curiosità sarebbe fallita quasi sempre.
3. Il test che pretendeva una domanda inventata **quando c'era solo solitudine** aveva
   torto: lì è giusto che vinca un atto più economico. La correzione è stata al test —
   ed è la prova che il confronto fra candidati funziona.

Verifiche: **33 unit** (pressioni, decisione, estrazione della domanda) + **8 di
integrazione** su Postgres reale (dice il desiderio e non lo ripete, tace di notte,
non parte due volte di fila, inventa una domanda sul modello locale, ripiega su un
atto muto quando il modello è giù, e si dà un voto).

## 6-terdecies. Lo spazio, l'orologio e i promemoria (ADR-028)

Tre osservazioni del proprietario dopo il primo giorno col corpo nuovo, tutte giuste.

**Occupava il 90% dello schermo**, quindi non aveva dove stare. Ora la quota è
**responsiva** — un quarto sotto i 640 px di canvas, **un decimo** sopra i 1280,
interpolata in mezzo — la distanza della camera è *risolta dalla quota* invece che
fissata, e **il recinto del vagabondaggio cresce con l'inquadratura**: a un decimo di
schermo c'è davvero dove andare. Misurato: 0,25 su 390×844, 0,11 su un canvas da 1423.

**Non sapeva che ore fossero.** L'orologio della casa entra nel blocco **dinamico** del
prompt e in nessun altro posto: un'ora dentro un blocco `[CACHED]` invaliderebbe la
cache a ogni chiamata.

**I promemoria**: «ricordami di buttare l'acqua alle 13» funziona, e non costa niente.

| Scelta | Perché |
|---|---|
| Un promemoria **è** un desiderio con `due_at` | `desires` conteneva già intenzioni che sopravvivono alla notte; una colonna nullable invece di una tabella |
| Riconoscimento **locale e deterministico** | Cinque forme fisse in una lingua fissa: zero token, risposta istantanea, testabile per esempi |
| **Fallisce chiuso** | Un promemoria all'ora sbagliata è peggio di uno mai preso: l'ambiguo prosegue come conversazione normale |
| Scavalca ore di silenzio e pavimento | «Svegliami alle 6» vuol dire alle 6: un'istruzione esplicita batte l'educazione |
| Restituito **attribuito** | «Mi avevi detto di ricordarti…», non un ordine suo |

Migrazione `0010_desire-due-at`: colonna nullable, istantanea su DB vivo.

**Il difetto trovato dai test:** l'elisione italiana. `un'ora` non veniva riconosciuta
perché la regex non prevedeva l'apostrofo fra numero e unità — cioè **la forma più
comune di tutte** cadeva. Una revisione a occhio non lo vede, un esempio sì.

Verifiche: **44 unit** (di cui 26 sui promemoria e sull'iniziativa) + **10 di
integrazione** su Postgres reale, incluse «restituisce il promemoria anche di notte» e
«non lo spiffera prima dell'ora».

## 6-quaterdecies. Spaventato dal silenzio (ADR-029)

Segnalazione dal server vero: **UGO è sempre spaventato, anche in una stanza
silenziosa.**

La causa non era la soglia, era **il controllo automatico di guadagno**.
`getUserMedia({audio: true})` lo accende di default, e l'AGC esiste per rendere
udibile un sussurro: quindi **amplifica una stanza silenziosa finché il segnale
riempie la dinamica**. Il misuratore leggeva l'ambizione del microfono, non la
stanza, e la stima sfondava gli 80 dB in silenzio.

Difetto **latente da sempre**, diventato visibile con ADR-026/027: prima un falso
positivo cambiava solo uno stato, adesso fa sussultare un corpo — e con `alert`
riacceso ogni due secondi il risultato è un animale perennemente atterrito.

**Un soprassalto non è una potenza, è una sorpresa.** Il corpo tiene ora un
pavimento di rumore **appreso** e scatta sul salto sopra quello: mai sotto un
minimo assoluto, con riscaldamento prima di poter giudicare. AGC, soppressione
rumore ed eco **spente**.

> ⚠️ **Le dinamiche di questa sezione sono state corrette da ADR-033** (§6-septdecies).
> Il pavimento scendeva in fretta e saliva piano, ed era al contrario: si tuffava in
> ogni pausa del parlato. Ora sale in fretta e scende piano. L'inquadramento — «un
> soprassalto è una sorpresa, non una potenza» — regge; erano i numeri a essere
> sbagliati.

soul non ri-giudica più l'evento contro una soglia assoluta: un frame `noise`
significa già «questo mi ha fatto sussultare», e il corpo è l'unico che conosce la
stanza. `NOISE_ALERT_DB` resta come documentazione, non decide più.

Diagnostica: `window.__ugoFace.senses()` espone il pavimento appreso, così «è di
nuovo nervoso» diventa un numero.

Sette test unitari, e i più importanti asseriscono che **non** scatta: livello
costante a qualunque volume, stanza che si riempie piano, sussurro in una stanza
insonorizzata, durante il riscaldamento.

**Ancora aperto: «non parla più».** Segnalato insieme a questo e non ancora
riprodotto. Ipotesi principale, non dimostrata: era lo stesso guasto: con il
microfono che scattava di continuo, il riconoscitore vocale girava sul rumore e
`worthSending` scartava tutto, quindi `heard_text` non partiva mai. Da verificare
dopo il deploy di questa correzione, con `__ugoFace.senses()` alla mano.

## 6-quindecies. Uscire, e il consiglio (ADR-030, ADR-031)

### Uscire (ADR-030)

Con l'iniziativa, UGO ha chiesto di **uscire**. Il proprietario l'ha portato fuori. E
per UGO **non è successo niente**: la modalità portable esisteva, ma nessuna pressione
la cercava e nessun desiderio si chiudeva. Chi sa chiedere e non sa accorgersi di essere
stato accontentato non ha un volere, ha un tic.

Ora: pressione `outing` (cresce con noia, energia e ore passate dentro; solo di giorno,
solo se c'è qualcuno, **mai mentre è già fuori**), atto `askToGoOut` a costo zero che
lascia un marcatore `wants_out`, e il corpo che **dichiara in che guscio è** a ogni
riconnessione — un socket caduto in giro non deve lasciarlo convinto di essere sulla
mensola. All'arrivo di `portable`: `went_out`, la perturbazione più forte della tabella
§5.3 (**noia -0.45**: una passeggiata non è un complimento), e se aveva chiesto nelle
ultime sei ore fa una giravolta e lo dice.

### Il consiglio (ADR-031)

Lo schema c'era da ADR-015/019. Mancava **il carattere**: `trait_sets` esisteva dalla
nascita e non pilotava niente, quindi due esemplari erano due copie identiche — e un
consiglio di copie identiche è un'eco.

`character.ts` (puro) traduce i tratti in **una riga di persona**, nelle **baseline della
psiche** e in **quanto parla**, più i cursori del corpo di ADR-026: il genoma lo forma
oltre che caratterizzarlo. Cinque archetipi pronti.

**Due giri, e il primo è cieco**: i modelli piccoli si accodano al primo che parla, quindi
ognuno risponde per conto suo e solo dopo si leggono a vicenda e possono cambiare idea,
insistere o prendersi in giro. **Solo Ollama locale.** Chi non ha niente di utilizzabile da
dire resta fuori dal verbale invece di essere riempito con un'invenzione.

Rotte: `POST /v1/gosini`, `GET /v1/gosini`, `POST /v1/council`, tutte dietro il guard.
**Nessuna migrazione** per nessuna delle due feature.

### Quel che i test hanno trovato

- **L'esemplare seminato dalle migrazioni (`ugo-prime`) partecipa al consiglio** — ed è
  giusto, è un esemplare vero. L'ha scoperto un test, non la revisione.
- Un test vecchio pretendeva che senza modello locale UGO **non parlasse affatto**. Ora
  esiste un atto che parla con parole sue e senza modello: l'invariante vera è «non
  inventa», e la prova è la tabella `desires`, non la punteggiatura.

Verifiche: **58 unit** soul + **16 di integrazione** su Postgres reale (di cui 4 sul
consiglio, con il modello registrato per asserire che ognuno è interrogato *come sé*).

## 6-sexdecies. Un runtime per esemplare (ADR-032)

ADR-031 aveva dato agli esemplari un carattere, ma il runtime era rimasto **singolo**:
una psiche, un gateway, una chat, un ciclo di iniziativa. Non erano due creature che
condividono qualcosa — erano **una creatura con due nomi**, lo stesso umore che
rispondeva da due stanze. E `gosino_id` era su ogni tabella di stato **dal primo
giorno**: la colonna c'era e non la leggeva nessuno.

`GosinoRegistry` costruisce per ciascuno il suo apparato — psiche, chat, gateway,
iniziativa, carattere — e lascia **alla casa** quel che è della casa (branco, chiave
dati, budget, orologio): due creature sotto un tetto devono essere d'accordo su chi ci
abita.

Lo scope è **opzionale ovunque**: assente significa «tutti», che è la casa a un
esemplare di sempre. Nessun salto di comportamento, nessuna migrazione.

`/v1/face?gosino=<id|nome|stanza>` sceglie chi incarnare; un nome sconosciuto **ricade
sul più anziano** invece di rifiutare — una query sbagliata non deve lasciare un dock
vuoto — e proprio perché ricade il socket dice anche **chi ha risposto** (`whoami`).
Le iniziative partono sfalsate di sette secondi: due creature che parlano addosso
l'una all'altra sono peggio di una sola.

### La trappola vera

`searchMemories` (ADR-022) unisce un ramo vettoriale e uno lessicale. **Mettere lo
scope su un ramo solo lascia passare i ricordi dell'altro esemplare dall'altro lato**,
e in silenzio: un `where` mancante non solleva niente, consegna la memoria sbagliata
alla creatura sbagliata. Il test cerca apposta una parola che il ramo lessicale
troverebbe di sicuro.

Verifiche: **6 test di isolamento** su Postgres reale (ricordi in entrambi i rami,
umore, snapshot, desideri, giornale, e che la casa a un esemplare funzioni come prima)
più l'intera suite: **123 test di integrazione**, 60 unit face, 58 unit soul.

## 6-septdecies. L'abitudine al fracasso (ADR-033)

Seconda segnalazione dal server vero, dopo ADR-029: **il rumore lo spaventa ancora, e
lo stress arriva al massimo in due minuti.** Misurando sono emersi **due guasti
indipendenti**, e ognuno bastava da solo a produrre il sintomo.

**Il pavimento si rituffava in ogni pausa.** ADR-029 lo faceva scendere quattro volte
più in fretta di quanto salisse, per non lasciarlo sordo dopo un camion. È al
contrario: il vuoto fra due sillabe è profondo 20-30 dB, il pavimento ci si tuffava
dentro (τ ≈ 0,8 s) e la sillaba dopo lo scavalcava di 25 dB. Il test scritto per
riprodurlo: **60 soprassalti in due minuti di conversazione normale**. Invisibile a
ogni test esistente, perché **tutti alimentavano un livello costante** — il guasto era
di dinamica, non di calibrazione.

Ora il livello viene **lisciato** prima di essere giudicato (τ 120 ms: più corto di una
sillaba, più lungo di un clic) e il pavimento **sale in fretta (τ 2 s) e scende piano
(τ 60 s)**, con riarmo esplicito e cooldown a 15 s. Le costanti sono applicate al tempo
trascorso vero, non per campione: prima **il temperamento della creatura era funzione
della frequenza di aggiornamento dello schermo** (60 Hz, 120 Hz, o una scheda in
secondo piano).

**Lo stress non aveva un tetto.** Cinque botti facevano +1,00 e i transitori si
sommavano e basta. Questo secondo guasto sarebbe sopravvissuto a un gate perfetto: un
trapano tutto il pomeriggio lo avrebbe comunque inchiodato al massimo — e **una
variabile inchiodata smette di significare qualcosa**, perché ogni lettura è la stessa.

Una perturbazione può ora dichiarare un `ceiling` per **tipo di evento** (il transitorio
porta la sua `cause`), con rendimenti decrescenti. Misurato, botti ogni 15 s:
0,50 → 0,61 → 0,67 → 0,70 → … → **0,74 asintotico**, e 0,46 un quarto d'ora dopo
l'ultimo. Spaventato sì, distrutto no. `ceiling` assente = nessuna abitudine, che è il
default giusto: essere chiamato cento volte deve sommarsi.

Verifiche: 9 unit sul gate (i due nuovi sono «regge una conversazione» e «sente comunque
un botto vero sopra quella conversazione» — senza il secondo avrei solo reso sordo un
animale), 20 unit sul motore della psiche, 18 test di integrazione su Postgres reale
per le suite che toccano la psiche.

## 6-octodecies. Il pannello sa di chi parla (ADR-034)

ADR-032 aveva dato a ognuno la sua psiche; `/admin` era rimasto indietro, e in un modo
che **non si vede**. `GET /v1/psyche` leggeva `deps.psyche`, l'istanza singola del boot:
senza `gosinoId` la restore non filtra niente e pesca **lo snapshot più recente chiunque
l'abbia scritto**. Con due gosini il pannello mostrava un umore che non era di nessuno,
saltando dall'uno all'altro. Nessuna eccezione, nessun log: la firma esatta di un difetto
di scope, stessa famiglia della trappola del ramo lessicale.

Ora ogni lettura dichiara di chi è (`?gosino=`, con `who` nella risposta) e il selettore
in cima governa tutte le sezioni — e **sparisce quando l'esemplare è uno solo**.

**`breakdownAt`**, funzione pura: per ogni variabile la linea di riposo e i contributi
vivi **raggruppati per causa**. Possibile solo perché ADR-033 aveva messo `cause` sul
transitorio per l'abituazione — il campo c'era, bastava leggerlo dall'altro verso. Sotto
ogni barra compare l'aritmetica (`riposa a 0,30 · rumore +0,44 · caldo +0,15`), con la
linea di riposo **sua** (baseline adattive, ADR-012) e non la costante di specie,
altrimenti i conti scritti sotto non tornerebbero col trattino disegnato sopra. Le cause
non sono clampate mentre il valore sì: una variabile inchiodata dice `sarebbe 1,24, è al
massimo`, che è il caso interessante, non un arrotondamento.

**«Cosa ha deciso lui»**: il giornale delle iniziative col loro `because`, i desideri in
sospeso, i promemoria. ADR-027 scriveva quel campo *espressamente perché un'iniziativa si
potesse spiegare dopo il fatto*, e per cinque ADR non l'ha riletto nessuno. Più
l'interruttore: `UGO_INITIATIVE` resta la configurazione durevole, `InitiativeSwitch`
tiene solo un override **a runtime**, perso al riavvio di proposito — un silenzio chiesto
alle undici di sera non deve valere ancora la settimana dopo.

**Il consiglio** è convocabile dal pannello, con la trascrizione a due giri visibilmente
staccati: senza quello stacco sembra una chat e sparisce la parte interessante, cioè chi
si è mosso e dopo aver sentito cosa.

E `section(load, dove)`: prima ogni loader stava sul percorso critico del login, quindi
**una sezione che lanciava lasciava pagina bianca e richiesta del token** — si legge come
«UGO non c'è più». Il pannello è ciò che apri quando qualcosa già non va.

**I grafici, guardati davvero.** Il pannello è stato renderizzato e fotografato con dati
finti, non solo compilato, e tre difetti sono emersi solo così. Il grafico della spesa si
scalava **sul budget invece che sui dati**: tre centesimi contro un limite di cinquanta
disegnavano ogni barra come una sbavatura di 7 pixel sul fondo, e l'unica domanda a cui
il grafico serve — *oggi è diverso dagli altri giorni?* — restava senza risposta. Nessun
asse da nessuna parte: un grafico senza asse dice «è salito» e si rifiuta di dire da
quanto a quanto. E una sola serie storica, l'umore; ora ci sono **sei small multiples**
che fanno da selettore per il grafico grande — non sei linee sullo stesso asse, che
richiederebbero sei tinte e smetterebbero di funzionare per un daltonico.

E ancora fotografando: gli id inglesi degli atti (`askQuestion`, `askToGoOut`) finivano
sotto gli occhi del proprietario, contro la regola 10.

Verifiche: 25 unit sul motore della psiche, 5 di integrazione su Postgres reale (l'umore
giusto per l'esemplare giusto, le parti che tornano col totale, i giornali separati,
l'interruttore che torna all'env, il 401 senza token), più i tre test che compilano il
pannello assemblato e verificano che ogni `$("id")` esista davvero.

## 6-novodecies. Il pannello ha due livelli (ADR-035)

Verdetto del proprietario: **fa cagare**, e mancava il modo di creare più UGO ognuno con le
sue specifiche. I due giudizi hanno la stessa radice: il pannello era **una pagina sola che
scorre**, e «Come sta» è una domanda **su qualcuno** — un elenco piatto di sezioni non ha
dove mettere il qualcuno. La tendina di ADR-034 era un cerotto: sceglie di chi parli senza
cambiare l'indirizzo, quindi «guarda com'è messo Nino» non si poteva mandare a nessuno.

**Due livelli.** La casa (sommario, branco, consiglio, riunioni e legami, conti, dati — le
cose che ADR-019 tiene in comune) e ogni gosino (`#/g/<id>/stato`). Rail a sinistra con i
due gruppi e le sotto-pagine sotto l'esemplare aperto. **L'indirizzo è lo stato**: una
pagina si ricarica dov'era e un link si manda. Del markup per-creatura esiste una copia
sola, ridipinta per chi l'indirizzo nomina.

**Il sistema visivo rifatto**: un carattere solo (via il Palatino da display sopra dati
tabulari), cromatura neutra con l'argilla riservata ai marchi dei dati e all'azione
primaria (prima era tutto una gradazione del rosso, quindi non spiccava niente perché
spiccava tutto), righelli da 1px invece di dodici cartoline con l'ombra.

**La nascita.** `POST /v1/gosini` esisteva da ADR-031 e si raggiungeva solo con curl: «una
famiglia può avere più UGO» era vero del database e falso di qualunque cosa il proprietario
potesse fare. Nome, stanza, archetipo e cinque manopole; una manopola non toccata resta
indefinita, così l'archetipo mantiene l'ultima parola. E la rotta **ricarica il registro**:
senza, il nuovo nato non avrebbe runtime fino al riavvio e `resolve()` ripiega sul più
anziano — il pannello avrebbe risposto sul nuovo **con l'umore del vecchio, in silenzio**.
Terza volta in tre ADR che questa famiglia di guasti si ripresenta.

**`/v1/memories` scopata per esemplare**, altrimenti metterla sotto un gosino dichiarava una
separazione che non c'era.

**Sessione persistente**, scelta alla porta: spuntato resta sul dispositivo fino a «Esci»,
non spuntato muore con la scheda. `localStorage` allarga davvero la finestra di esposizione
e la mitigazione onesta è l'uscita esplicita, detta in chiaro sulla porta.

Tre difetti trovati **guardando lo schermo**, non leggendo il codice: `display:grid` batteva
`[hidden]` e la porta restava aperta sopra il pannello; il rail alto 100vh finiva il colore
a metà pagina (il fondo va dipinto sulla colonna, non sull'elemento); le manopole sono
`<label>` e ereditavano il micro-maiuscolo delle didascalie, sbordando.

I test e2e ora navigano — `openPanel` apre il branco, il resto clicca il rail. Cliccato e
non indirizzato per id: l'id lo semina una migrazione.

### Correzione: la serie a 48 ore era una chimera

Segnalata dal proprietario guardando due gosini nel pannello: le sparkline di Silvio erano
identiche a quelle di ugo-prime, mentre le sue barre dicevano tutt'altro. La serie viene da
`/v1/stats`, che **non aveva alcun filtro**: entrambi salvano snapshot nella stessa tabella,
quindi la linea non era «la storia della creatura sbagliata» ma **le due intrecciate** — i
gradini che le sparkline disegnavano non li aveva vissuti nessuno.

Ora `/v1/stats?gosino=` restringe la sola serie; spesa, conteggi e sogni restano della casa
(ADR-019). E una trappola trovata scrivendo il test: **`resolve()` non risponde mai
`undefined`** — ripiega sul più anziano — quindi l'assenza del parametro va controllata
prima, altrimenti «non scopato» diventa in silenzio «il più vecchio» invece di «tutti»
(ADR-032). Corretto anche in `/v1/memories`, che aveva lo stesso difetto.

## 6-vicies. La stanza è l'unità (ADR-036)

Il proprietario ha chiesto come mettere due gosini insieme, e poi ha dato il modello giusto:
**assegnarli a una stanza, e decidere dall'interfaccia quale stanza guardo.** ADR-032 aveva
legato il socket a un esemplare — la stanza era una delle tre chiavi per pescarne uno, non
una cosa in sé — quindi «più insieme» non era esprimibile e cambiare chi vedi su un
dispositivo voleva dire modificare un URL a mano.

Rovesciato: **un dispositivo è il corpo di una stanza.** `/v1/face?stanza=cucina` attacca la
connessione a tutti i runtime che ci vivono; ogni frame porta un `who` e il primo è un
`roster`. Una stanza sconosciuta resta vuota, perché mostrare la creatura sbagliata è peggio
che mostrare nessuno.

**I sensi sono della stanza, la parola è di uno.** Rumore, luce, tocco, urto e volti si
diramano a tutti i presenti — è la stanza che ha sentito il botto, e vedere due creature
reagire diversamente allo stesso rumore è tutto il motivo per metterle insieme. `heard_text`
va a uno solo: diramarlo moltiplicherebbe ogni frase per il numero di presenti in chiamate
al provider (regola 3). Farli parlare tutti è il consiglio, che gira su modelli locali.

**Il corpo ospita più creature.** Estratto `Inhabitant`; il renderer tiene solo scena, luci,
telecamera e orologio. Senza la separazione il secondo gosino avrebbe condiviso battito di
ciglia e postura del primo — due corpi che si muovono come uno, il guasto che ADR-032 aveva
tolto dall'anima. Corsie separate sul pavimento, occhiate sfalsate.

**Spostarli** con `PATCH /v1/gosini/:id`. Trappola trovata col test: `reload()` **saltava**
chi era già presente, quindi lo spostamento aggiornava il database e lasciava il registro
sulla stanza vecchia; ma ricostruirlo sarebbe stato l'errore opposto, buttare via una psiche
viva per cambiare un'etichetta. Ora si aggiorna solo ciò che uno spostamento può cambiare.

**Le rotte della popolazione escono da `council.ts`**, dove stavano solo perché arrivate lo
stesso pomeriggio: spostare una creatura era raggiungibile solo su un server con un consiglio
configurato.

Due difetti visti **guardando il render**: la disposizione delle corsie usava la distanza
della telecamera vecchia e lasciava il terzo fuori campo; e i tratti parziali dimensionavano
un arto da `undefined`, rendendo **una creatura senza corpo — un'ombra per terra e niente
sopra**. Ora i tratti si fondono sui default.

Verifiche: 5 unit sull'instradamento dei frame, 8 di integrazione su Postgres reale
(spostamento senza perdere la psiche, stanza svuotata, confronto insensibile a maiuscole),
più il render fotografato con una, due e tre creature.

### Correzione: la stanza era un meccanismo senza interfaccia (ADR-037)

Il proprietario, guardando due creature: «non interagiscono, non posso scegliere la stanza
dall'interfaccia, e non si sa chi dice cosa, sia come voce che come scritta». Tre buchi
veri: ADR-036 aveva costruito il meccanismo — due runtime, due corpi, due corsie — e
nessuna delle tre cose che lo rendono utilizzabile.

**Chi parla.** La nuvoletta porta il nome quando in stanza c'è più di uno, e `voiceOf(id)`
dà a ciascuno tono e ritmo propri, derivati dall'id quindi identici a ogni riconnessione e
su ogni dispositivo. Forbice stretta: distinguibili, ma tutti ancora porcetti.

**La stanza.** `GET /v1/rooms` **non protetta** — serve al corpo, e il corpo non ha il token
operatore. Espone etichette e nomi di creature, la stessa classe di `whoami`. Il selettore
compare solo con più di una stanza e ricarica invece di riconnettersi: socket, sensi e
renderer sono costruiti attorno a una stanza al boot.

**L'interazione.** Chi parla viene guardato dagli altri, che drizzano le orecchie. È il
corpo che reagisce al corpo: zero token, nessun modello consultato. Era la differenza fra
due creature nella stessa immagine e due nella stessa stanza.

### Correzione: quello che il corpo non diceva (ADR-038)

Il proprietario: «sarebbe utile il record chat restasse, così se perdo una frase o altro
la ritrovo. anche a scomparsa, ma recuperabile». La nuvoletta dura sei secondi, e con più
gosini nella stessa stanza le frasi si sovrappongono in fretta.

**Il registro.** `apps/face/src/transcript.ts`: persistito in `localStorage`, **80 righe di
tetto** applicate sia in scrittura sia in lettura, una chiave per stanza, svuotabile in un
clic. Il tetto è la parte non negoziabile — è testo di conversazione **in chiaro** su un
dispositivo, cioè un posto nuovo in cui vivono le stesse parole che la regola 6 fa cifrare
sul server: una coda breve vale il rischio, un archivio no. Dichiarato in `i-tuoi-dati.md`.

**Registrato all'uscita, non al microfono.** `sendToSoul()` è l'unica porta verso l'anima e
intercetta lì `heard_text`: una frase digitata o rigiocata dalla coda offline è comunque
qualcosa che è stato detto in quella stanza. Agganciare il registratore a un solo ingresso
avrebbe tenuto solo la metà entrata da quell'ingresso — che è esattamente il bug che il
primo e2e ha scoperto.

Nella stessa consegna, due cose che il corpo sapeva e non diceva: la **didascalia dell'umore**
ora nomina tutti i presenti (`Ugo: sereno · Nino: in ansia`) invece di mostrare l'ultima
etichetta arrivata, e lo **stato della pagina** segue il più sveglio invece di lasciare che
una creatura addormentata mandi a dormire tutto lo schermo.

**`[hidden]` deve vincere.** Ogni pannello imposta il proprio `display` su un selettore di id,
che batte lo `[hidden]` del browser: un pannello "chiuso" restava in scena. Aveva già morso il
cancello di `/admin`, ha morso il registro. Ora c'è **una** regola globale invece di una per
pannello — trovato aprendo e chiudendo il pannello vero in un browser vero, non leggendo il CSS.

### La stanza diventa una cosa (ADR-039)

Il proprietario: «magari da admin devo poterle creare e dove sposto i gosini deve essere
dropdown». Le due richieste sono la stessa: finché la stanza **era** la stringa in
`gosini.location_label`, non esisteva niente da mettere in un elenco — e una stanza vuota
spariva insieme al suo ultimo abitante, portandosi via l'indirizzo `/?stanza=`.

Nasce la tabella `rooms` (`0011_rooms-catalogue`, con backfill scritto a mano dalle etichette
esistenti). `location_label` **resta il nome** e non diventa una chiave esterna: il nome è
l'indirizzo che il corpo usa e la documentazione promette. A tenerle insieme c'è una regola
sola — **nessuno scrive un'etichetta che il catalogo non conosce**: nascita e spostamento
rispondono 400 a una stanza inesistente e salvano la grafia del catalogo, così «studio» e
«Studio» non diventano due posti. Disfare una stanza **sfratta** chi ci abitava invece di
cancellarlo, e sfratta prima di cancellare.

Nel pannello: «Fai una stanza», l'elenco con «vuota» e «disfa», e «in che stanza» come
`select` sia nello spostamento sia nella nascita. Sul corpo il selettore mostra anche le
stanze vuote. La logica sta in `RoomCatalogue`, fuori dalle rotte (rule 10).

Verificato contro Postgres vero (12 test) e guidando il pannello in un browser vero: nome con
lo spazio → indirizzo codificato, due grafie → una stanza sola, annullare la conferma non
disfa niente.

### Tre difetti visti dal proprietario, e cosa erano davvero (ADR-040, ADR-041)

**«Sono tutti sempre spaventati dal fracasso».** ADR-033 aveva insegnato al *motore* che il
decimo botto non è il primo e aveva lasciato l'*etichetta* a leggere solo `stress`, che
l'assuefazione tiene alto apposta. Con base 0,30 e tetto 0,45 il plateau abituato stava a
**0,75**, sopra lo **0,60** che le etichette chiamano ansia: oltre la linea per costruzione,
due botti per arrivarci, dieci minuti di silenzio assoluto per uscirne. Misurato, non supposto.
Ora l'etichetta guarda **quanto è valso l'ultimo colpo** (`lastBlowAt`, il più forte ancora
dentro due minuti — non il più recente, perché a raffica il più recente è già minuscolo) e il
tetto scende a 0,25 così il plateau finisce sotto la linea. La lezione: **una soglia e il
valore che la attraversa vanno cambiati insieme**.

**«Parla sempre UGO prime e mai l'altro».** `forFrame` faceva `senders.slice(0, 1)` su una
lista ordinata per `bornAt`: «risponde uno» scritto come «risponde il primo». `whoAnswers`
sceglie ora col peso del genoma (`talkativeness` 65%, `boldness` 35%), mai zero — un timido
parla di rado, non mai. Una sola risposta per frase: la regola del budget non si tocca.

**«Non può sentire ogni mia parola come botto».** Il difetto vero, di cui ADR-040 curava il
sintomo. E non lo risolve nessuna soglia: una voce a un metro sta 25-30 dB sopra il pavimento
di una stanza silenziosa, cioè quanto un botto. Due risposte: il **riconoscitore** dice
«questa è una voce» (`hushUntil`) — l'unica informazione che un misuratore di livello non può
produrre da sé, e che avevamo già in casa senza usarla — e la soglia diventa
un'**impostazione per stanza** sul corpo (sensibile / normale / stanza rumorosa / non si
spaventa), persistita. Un primo tentativo aveva alzato la soglia predefinita a 20 dB: non
fermava il parlato (30 dB) e zittiva eventi veri da 18. I test l'hanno detto subito.

**Aperto, non risolto**: UGO **non sa chi ha davanti** in chat. `heard_text` non porta nessun
`beingId` e il corpo manda testo, non audio, quindi il riconoscimento vocale (che esiste, MFCC
su registrazioni) non gira mai sul percorso dal vivo: `unidentifiedPresent` è **sempre** vero e
il prompt gli dice a ogni turno di non tirare a indovinare. Il «mi riconosce un paio di minuti
dopo il sogno» è **recupero di ricordi**, non riconoscimento: il sogno lega ricordi agli esseri
(ADR-024), quelli freschi vengono recuperati e ti nominano, poi la recency li fa scendere.
Serve una decisione di prodotto su come il corpo dice a soul chi sta parlando.

### Il riconoscimento si misura (ADR-042)

«Deve riconoscere le persone DAVVERO, altrimenti a che cazzo serve?» Due guasti diversi: sul
percorso dal vivo **non passa audio** (il browser manda testo), e quello che chiamavamo
riconoscimento vocale **non lo era**.

Costruito prima il **banco** (`ugo_jobs.voice_bench`, LibriSpeech, voce vera) e fatto girare
sull'encoder esistente, così il punto di partenza è documentato:

| encoder | dim | EER | FAR @ 0.85 | FRR @ 0.85 |
|---|---|---|---|---|
| `mfcc-stats-v1` | 24 | **11,84%** | **60,0%** | 2,5% |
| `ecapa-voxceleb-v1` | 192 | **0,63%** | 0,0% | 66,9% |

Alla soglia **in produzione** il vecchio accettava sei estranei su dieci. Non era tarato male:
non misurava la persona. La colonna destra insegna la seconda cosa — **0,85 è sbagliato per
entrambi**, perché una soglia coseno non significa niente indipendentemente dallo spazio degli
embedding. Quindi cambiare encoder e ricalibrare sono **un'unica operazione**, ed è il motivo
per cui l'innesto in produzione non è in questo pezzo.

`EcapaVoiceEncoder` sta dietro il `VoiceEncoder` Protocol che già c'era, e
`recognition_profiles.model` invalida da solo i vecchi centroidi: tutti si riarruolano.

**Prossimi pezzi, in ordine**: soglia dalla curva + banda «non sono sicuro» + più embedding a
persona → servizio residente `ugo-voice` e audio dal corpo (il `beingId` entra in
`chat.handle`, che il parametro ce l'ha già e riceve sempre `undefined`) → la camera accesa
davvero con MediaPipe (oggi `startCameraGaze` ripiega sul `FaceDetector` nativo, che non
esiste più in nessun browser spedito: **la camera non si è mai accesa**, le pupille seguono il
dito) → riconoscimento del volto col suo banco → fusione voce+volto → perimetro biometrico
formalizzato.

### Riconoscere davvero (ADR-043, ADR-044, ADR-045)

Il seguito di ADR-042, e i numeri sono tutti misurati, mai supposti.

**Soglie dalla curva** (ADR-043), per modello e non più costanti. ECAPA a **0,45**: FAR 0,23%,
FRR 1,88%. Sotto, una banda a 0,30 in cui **chiede invece di indovinare**; sotto ancora, nessuno
— prima il migliore fra un mucchio di estranei tornava come candidato con confidenza 0,02. I
profili `mfcc-stats-v1` sono **rifiutati**: nessuna soglia salva un EER dell'11,8%. Misurato e
scartato: tenere gli embedding separati invece del centroide (stesso EER, niente tabella in più).

**La camera si accende** (ADR-044). `main.ts` chiamava `startCameraGaze` con due argomenti
invece di tre, quindi il `FaceLocator` non veniva mai iniettato e si ripiegava sul
`FaceDetector` nativo — API ritirata. **La camera non si era mai accesa**: le pupille seguivano
il dito. Ora BlazeFace via MediaPipe, **nel browser**: il video non esce dal telefono.

**Il vivo, il volto, la fusione** (ADR-045). `chat.handle` accettava un `beingId` da sempre e
riceveva sempre `undefined`. Ora: un anello circolare di 5 s nel corpo (che **non accumula** —
è ciò che rende vero dire che non registra la stanza), l'audio che viaggia col testo, e
`ugo-percezione` che tiene gli encoder in memoria dietro la rete interna. Volto: ArcFace
misurato su LFW, **EER 0,98%**, soglia 0,30 (FAR 0,00%, FRR 0,98%). La fusione fonde
**decisioni** e non punteggi — due coseni di spazi diversi non si sommano — e in disaccordo
**non sceglie**: chiede.

**Perimetro biometrico formalizzato**, che era in tabella da ADR-016: solo centroidi cifrati,
mai l'audio o le immagini; minori e opt-out fermati a monte; consenso per persona; cancellazione
già nel perimetro di `forgetService`; e **senza `UGO_RECOGNITION_URL` non si riconosce nessuno**
— la biometria si accende, non si subisce.

**I pesi si scaricano al deploy** (ADR-046). Erano due `curl` nel runbook, cioè un passo che un
giorno qualcuno salta — e allora `percezione` parte, risponde 503 a ogni frase e nessuno collega
quel 503 a «UGO ha smesso di riconoscere» tre settimane dopo. Ora un one-shot `modelli` come
`migrate`, con `service_completed_successfully`: **non parte se i pesi non ci sono e non sono
quelli giusti**. Idempotente, con `--retry`, e con **SHA-256 verificato** — che non è pignoleria:
gli EER dichiarati valgono per *quei* pesi, e un modello cambiato a monte rimetterebbe al punto
di partenza, cioè un sistema di cui affermiamo un errore che non è più quello misurato.
Verificato eseguendolo: scarica, poi dice «già a posto», riprende un file corrotto, e su SHA
sbagliato esce con 1 senza lasciare il file — prova che ha trovato un difetto vero, il `while`
in pipeline che girava in subshell e non avrebbe propagato l'uscita.

**Correzione: il container si prepara da solo** (ADR-047, sostituisce il meccanismo di ADR-046).
Il proprietario: «io non devo mai lanciare codice. tanto più che è un container». Errore mio di
inquadramento: questo progetto si deploya come *Application → Dockerfile* in Coolify, e non
esiste un momento in cui qualcuno digita `docker compose`. Avevo spostato il passo manuale dal
runbook al compose credendo di averlo eliminato — l'avevo solo cambiato di posto, e un passo che
esiste dove nessuno lancia comandi è un passo che non verrà mai eseguito.

Ora l'entrypoint del container scarica e verifica i pesi e **poi** esegue uvicorn. Non ribalta
ADR-045: quello vietava di scaricare *durante una conversazione*, e qui il download avviene prima
che la porta esista. Corretto anche il dettaglio che rendeva falsa quell'affermazione:
`from_hparams` con la `source` remota contatta l'hub anche a file presenti — ora la source è la
cartella locale, verificato caricando il modello con la rete tolta.

E trovato un buco mentre lo chiudevo: l'immagine `percezione` **non era costruita da nessuna
parte** — né in locale (proxy TLS) né in CI, che costruiva solo `soul` e `jobs`. Un Dockerfile
mai costruito è un Dockerfile che si scopre rotto al deploy, che è il motivo per cui quel job
esiste ed è scritto nel suo stesso commento. Ora la CI la costruisce e verifica che senza volume
scrivibile il container si fermi.

## 6-vicies-semel. Il confine diventa del database (ADR-019 fase 2, ADR-048)

Il gruppo 5 del backlog, i tre punti strutturali. La fase 1 aveva messo lo
schema; questa ha scoperto che **lo schema non era collegato a niente**.

`tenantAuth.ts` — 161 righe di ruoli, DEK, token, scadenze e revoca — era
referenziato solo dal proprio file e da un test. `server.ts` usava ancora
`createAuthGuard(UGO_INTERNAL_TOKEN)`, e la «casa corrente» era
`select … from households limit 1` **senza `order by`**, in due punti: con due
famiglie, quale casa ottenevi lo decideva il piano di Postgres.

Sei perdite trovate mettendo lo scope, non revisionando:

| Dove | Cosa faceva |
|---|---|
| `ExportService.exportAll()` | consegnava **l'intero database in chiaro**, 14 query senza un `where` |
| `ForgetService` | redigeva il testo di tutte le case: dimenticare un Marco qui rediga il Marco della porta accanto |
| `hygiene.py:50-60` | self-join senza `gosino_id`, e la riga dopo **cancella** un ricordo dei due |
| `RoomCatalogue.remove()` | sfrattava per slug su tutte le case |
| `GosinoRegistry` | caricava tutti i gosini del database |
| `PRIME_GOSINO_ID` cablato | una correzione fatta in una casa finiva sulla creatura di un'altra |

**Il difetto più istruttivo era nei tipi.** Gli helper `householdId()` e
`gosinoId()` erano annotati `PgColumnBuilderBase`, quindi ogni colonna tenant
dello schema aveva tipo `unknown` — e un `unknown` si confronta con qualunque
cosa. Il compilatore non poteva vedere uno scope mancante, ed è una buona parte
del perché la fase 1 è atterrata con le colonne al posto giusto e quasi niente
che ci filtrasse sopra. Messo il tipo, il primo `tsc` ha elencato da solo i
punti da sistemare.

**Un solo posto dove si chiede di che casa è una richiesta** (`routes/scope.ts`),
tre regole: il token della casa vale per la sua e `?casa=` altrove risponde
**404** come una casa inesistente (BOLA); un operator deve dire quale; se la
casa è una sola, è quella — la promessa di ADR-019 §107, esplicita al posto del
`limit 1`, e che si spegne da sé quando nasce la seconda.

**RLS in due tempi** (ADR-048, scelta del proprietario): il tempo 1 crea
`ugo_app` e le politiche su tutte e 22 le tabelle, **senza `FORCE`** — quindi
non si applicano al proprietario, `DATABASE_URL` è ancora sua, e in produzione
oggi non cambia niente. Il tempo 2 (caduta dei `DEFAULT` + `DATABASE_URL_APP`)
è un commit e un passo di runbook separati.

**Il sogno cicla** (fase 3, primo pezzo): marcatori per esemplare — erano per
data+passo, quindi il secondo esemplare non avrebbe sognato **mai**, in
silenzio, ogni notte — igiene, riflessione e diario scopati, `config.py` che
legge finalmente `UGO_HOUSEHOLD_ID`, scheduler che sveglia ogni casa col suo
fuso.

### Non verificato qui

I test di integrazione e gli e2e **non girano in questa sandbox**: manca il
daemon Docker, quindi ogni Testcontainer fallisce. Verificati in locale
`build`, `lint`, `typecheck`, unit test e `pnpm audit`. Tutto il resto — le due
migrazioni comprese, che è precisamente ciò che ADR-048 dice di non dare per
buono — va guardato girare in CI.

## 6-duovicies. I DEFAULT cadono, e UGO ricomincia a rispondere (ADR-048 tempo 2)

Due cose, e la seconda non era in programma.

### I DEFAULT

`0014_rls-defaults-drop.sql` toglie il valore di ripiego a **diciannove colonne**
tenant. Da qui in avanti una scrittura che si dimentica di che casa o di che
esemplare è **fallisce**: `not-null violation`, sulla riga che ha sbagliato,
invece di atterrare in silenzio nella casa seminata. È il punto che aveva la
scadenza (§8.3): le migrazioni strutturali non girano più su un database vuoto.

Prima però lo doveva rifiutare il *compilatore*, ed è lì che si è visto quanto
era esteso. Tolto `.default()` dai due helper, `tsc` ha elencato **cinque
servizi** che dichiaravano l'esemplare `gosinoId?: string` e lo passavano con
`...(x !== undefined && { gosinoId: x })` — `ChatService`, `FaceGateway`,
`PsycheService`, `Curiosity`, `VolitionService`. Quello spread è la stessa
scorciatoia dell'`as never` di due settimane fa: compilava perché il tipo
diceva «facoltativo», e funzionava perché il database ci metteva una toppa.
Ora è obbligatorio in tutti e cinque.

Con lo stesso movimento sono spariti sei `mine()` che rispondevano `undefined`
quando l'esemplare mancava. Un `undefined` dentro un `and()` **svanisce**:
quella riga, commentata «casa con un esemplare solo», era una query su tutte le
creature del server.

### E il motivo per cui non rispondeva

Nel mezzo di questo lavoro il proprietario ha segnalato che UGO **non risponde
più, né in gruppo né da solo**: il registro del corpo mostrava le frasi sentite
e nessuna risposta. Non era di questo gruppo — è di ADR-045, ed era in
produzione dal deploy.

`VoiceClip` dichiarava nel commento «PCM int16 a **16 kHz**» e campionava al
ritmo dell'`AudioContext`, che su un dispositivo vero è 44,1 o 48 kHz. Tre
secondi a 48 kHz fanno 384 000 caratteri di base64; il contratto ne accetta
200 000. Quindi **ogni frase detta col microfono acceso veniva rifiutata dallo
schema** — e `handleRaw` restituiva `false` senza scrivere una riga di log,
per cui il guasto non era visibile né nel pannello né sul server.

Due correzioni, perché i difetti erano due:

- il corpo **ricampiona** davvero a 16 kHz (media della finestra sorgente, non
  il campione più vicino: scegliere e basta lascia entrare come voce l'alias di
  ciò che sta sopra gli 8 kHz). Il test copre 16, 44,1 e 48 kHz e asserisce che
  il frame **passi il contratto**, non che un numero stia sotto un altro;
- un frame rifiutato dal contratto adesso **si vede**: `faceWs` legge il `false`
  che `handleRaw` restituiva a nessuno e lo scrive con id e lunghezza, mai il
  contenuto.

Il secondo è la correzione che conta di più. Il primo difetto è durato mesi
perché il secondo lo teneva nascosto.

### Il tempo 2 si è diviso in due

`DATABASE_URL_APP` **non è in questo commit**, e non per prudenza: `withHousehold`
non è chiamato da nessuna parte in soul. Spostare la connessione su `ugo_app`
oggi vorrebbe dire che ogni query risponde zero righe — soul completamente
muto, non più isolato. Serve prima avvolgere ogni richiesta in una transazione
con `SET LOCAL app.household_id`, che è una decisione architetturale con un
ADR suo. La caduta dei `DEFAULT` — che è la metà con la scadenza — è qui; il
cambio di ruolo resta in §8 come punto separato.

## 6-tervicies. Che versione sto guardando (diagnosi, non funzionalità)

Il giro precedente è costato un pomeriggio per una ragione sola: **davanti al
muso non c'era modo di sapere quale codice stesse eseguendo**. La correzione era
mergiata, deployata e nel bundle — e l'unico modo di stabilirlo è stato
ricostruire il bundle in locale e confrontare l'hash di vite con quello nel log
di soul. Ogni ipotesi costava un giro di deploy per essere smentita.

L'identità di una versione è il nome del bundle (`index-Bqlezltc.js`): è un hash
del contenuto, quindi cambia esattamente quando cambia il codice e non serve
ricordarsi niente al deploy. Il corpo lo legge da `import.meta.url`, soul lo
legge dal disco e lo espone su `GET /v1/version`. Se differiscono, la pagina si
ricarica da sola — all'avvio, ogni minuto e al ritorno sulla scheda. La versione
è scritta accanto alla creatura, perché la domanda «è aggiornato?» arriva mentre
sei davanti al chiosco, non davanti a un portatile.

`shouldReload` non ricarica mai su una versione che non conosce: in sviluppo, o
contro un soul più vecchio della rotta, un chiosco che si ricarica a vuoto
mentre qualcuno gli parla è peggio del problema che risolve.

### Due silenzi chiusi con lo stesso movimento

- **`lastVoice()` poteva mangiarsi la frase.** ADR-045 dice che l'audio è
  facoltativo, ma stava su una riga prima di `sendToSoul()` — e il registro
  locale («cosa è stato detto») è scritto *dentro* `sendToSoul`. Un'eccezione lì
  faceva sparire tutto, compresa la prova che qualcuno avesse parlato. Ora
  degrada a solo-testo, che è il comportamento dichiarato;
- **il riconoscitore del browser buttava via i propri errori** (`onerror = () =>
  undefined`). Microfono negato o servizio irraggiungibile diventavano un
  orecchio che non sente e non lo dice, con la sessione riavviata per sempre.
  Ora i tre che contano finiscono nel registro; `no-speech` e `aborted` no,
  perché arrivano per progetto a ogni pausa e seppellirebbero gli altri.

## 6-quatervicies. Chi ha fatto cosa (ADR-049)

`events` faceva da giornale con la parola «audit» solo nei commenti — ma è il
giornale della *creatura*, e non poteva rispondere alla domanda che NIS2 §2 pone
davvero, che è **chi**. `dream_requested` diceva che qualcuno aveva chiesto un
sogno fuori orario, non chi. Un 401 restava nel solo log di Fastify, che ruota e
se ne va.

Sette colonne e nessuna di più, **solo id e verbi**: un audit log è la tabella
che nessuno può cancellare, quindi una PII scritta lì è scritta per sempre. Non
esiste una colonna di testo libero, e un test asserisce l'elenco delle colonne
perché la tentazione arriverà.

`household_id` è **nullabile**, e non è una svista: un 401 avviene prima che si
sappia di che casa si tratti, e renderla obbligatoria vorrebbe dire non poter
registrare esattamente l'evento per cui la tabella esiste. `token_id` non ha
foreign key, perché un token revocato non deve portarsi via la propria scia —
che è ciò che si va a leggere *dopo* una revoca.

**È la prima cosa che il ruolo `ugo_app` paga.** L'append-only è imposto dal
database: `UPDATE` e `DELETE` **revocati**, non semplicemente non concessi —
`0013` aveva già dato i quattro privilegi su tutte le tabelle e lascia un
`ALTER DEFAULT PRIVILEGES` che li farebbe ereditare a ogni tabella nuova. La
retention di dodici mesi la applica il **proprietario** durante il sogno: far
scadere una riga è un atto della casa, riscriverla sarebbe un atto
dell'applicazione, e sono due poteri diversi che meritano due utenti diversi.

Trovato di striscio: `run_compaction` usciva in anticipo quando non c'era niente
da compattare, quindi la scadenza sarebbe valsa solo nelle notti in cui per caso
c'era anche del rumore ambientale da collassare.

Quattro verbi — `denied`, `export`, `forget`, `dream_requested` — e sono tutti
cablati. Emissione token e nascita/chiusura di una casa erano nel piano e non ci
sono: nessun codice compie ancora quegli atti, e dichiararne il verbo adesso
sarebbe un giornale che promette righe che non scriverà mai.

### Il giro completo (regola 12)

- **BO** — schema, migrazione `0015` (tabella generata da drizzle-kit, privilegi
  e politiche a mano come in `0013`), `services/auditLog.ts` come unico punto di
  scrittura, quattro cablaggi, retention in `compaction.py`;
- **FE** — niente: il corpo non compie nessuno dei quattro atti;
- **`/admin`** — niente **necessario**: nessun dato che il pannello mostra ha
  cambiato forma. Ma un giornale che si legge solo dal database è mezzo utile, e
  una vista in sola lettura nel pannello è il seguito naturale — sta in §8, non
  qui, perché è una feature nuova e non una conseguenza di questa.

## 6-quinvicies. Il genoma pilota davvero (ADR-031, gruppo 5)

`trait_sets` esiste dalla nascita dello schema e per mesi non ha pilotato
niente. Tre pezzi, e uno era già a posto.

**Le baseline erano calcolate e buttate via.** `characterFrom()` ricavava lo
stato di riposo dal genoma — un flemmatico riposa a stress basso — e nessuno lo
scriveva: `psyche_baselines` restava vuota e `PsycheService.restore()` ripiegava
sui neutri del motore, per chiunque. Ora si seminano in `buildRuntime`, e non
alla nascita: così valgono anche per gli esemplari nati prima di questa riga, e
prima di `restore()`, o la prima vita partirebbe comunque neutra.

`on conflict do nothing`, ed è la riga che conta: da lì in avanti quelle
baseline sono **del sogno**, che le sposta di ±0.02 a notte (ADR-012). Un upsert
le riporterebbe al genoma a ogni riavvio, cioè cancellerebbe ogni settimana
vissuta — che è esattamente ciò che le baseline adattive esistono per ricordare.
Un test lo asserisce, perché è il modo più facile di rompere questa feature
mentre la si "migliora".

**`maxWords` valeva solo in consiglio.** In chat un logorroico e un timido
rispondevano identici. Ora `ChatService` riceve il `Character` — obbligatorio,
non facoltativo: un carattere assente è un carattere *medio*, e un default
silenzioso è precisamente il modo in cui `trait_sets` è rimasto per mesi una
tabella che non pilotava niente.

Persona e budget di parole vanno nel blocco **dinamico**, mai nei cached: sono
dell'esemplare, e due creature sotto lo stesso tetto devono condividere la cache
dei blocchi di identità invece di spaccarla in una per creatura (regola 2). Il
budget **restringe e non contraddice** `rules.it.md`, che fissa il massimo di
frasi ed è cached: fra 18 e 60 parole ci sta la differenza fra uno di poche
parole e un logorroico, dentro le stesse due frasi.

**I cursori del corpo erano già arrivati**: `026f1bb` aveva collegato
`character.traits` → roster → `Inhabitant` → `Pig`. Verificato invece di
rifatto. Resta fuori il fallback 2D, che i cursori non li applica — è un limite
suo, non di questa riga.

### Il giro completo (regola 12)

- **BO** — `chatService`, `runtimes`, `index.ts`;
- **`/admin`** — nessuna modifica **necessaria**, e succede una cosa migliore:
  il pannello mostrava già «riposa a X» leggendolo dagli `overrides` della
  psiche, e quel numero era identico per ogni creatura perché gli overrides non
  esistevano. Adesso differisce, cioè il pannello diventa vero da solo;
- **FE** — niente: il muso riceve i tratti dal roster, e quel tratto era già in
  piedi.

## 6-sexvicies. Una casa nasce, e il pannello sa in quale sei

`ugo casa nuova --slug --nome [--tz --locale --gosino --archetipo]`. Tutti i
pezzi esistevano — `generateDataKey`, `wrapDataKey`, `issueToken`,
`characterFrom` — e mancava solo l'orchestrazione, che è il motivo per cui il
vicinato è rimasto a lungo una cosa che lo schema sapeva fare e il sistema no.

Cinque atti in **una transazione**, perché una casa a metà è peggio di nessuna
casa: una `households` senza DEK non cifra niente, un esemplare senza genoma è
un default silenzioso, un proprietario senza token non entra in casa propria.

Il token va su **stderr** e non su stdout: stdout è per i dati, e un token che
finisce dentro una pipe o un file di log è un token da revocare. Si stampa una
volta sola perché in database c'è solo il suo SHA-256 — un segreto recuperabile
non è un segreto.

Con questo i due verbi che ADR-049 aveva lasciato fuori — `household_created` e
`token_issued` — diventano scrivibili e sono cablati. Del token resta l'id, mai
il segreto.

### Il selettore

`GET /v1/households`, e la regola è quella di sempre: **un token vede la propria
casa e basta**; solo un `operator` le vede tutte, perché è l'unico per cui
«quale casa?» è una domanda aperta. C'è un test apposta, perché una rotta nuova
che elenca tutto riaprirebbe in un colpo ciò che il gruppo 5 ha passato giorni a
chiudere.

Nel pannello `#/c/<casa>/…` avvolge gli indirizzi esistenti, modellato sul
selettore di esemplare che già funzionava: `forWho()` propaga ora **casa e
gosino**, e i link fissi della barra vengono riscritti col prefisso. Uno solo
che lo perdesse riporterebbe in silenzio alla casa di default — che è
esattamente il modo in cui un selettore mostra i dati di una casa sotto il nome
di un'altra.

Il gruppo «Le case» resta nascosto finché la casa è una: il proprietario di oggi
non vede alcun cambiamento, ed è la promessa di ADR-019 §107 che si spegne da sé
quando arriva la seconda famiglia.

> Trappola incontrata: gli script del pannello sono **template literal**, e un
> backtick dentro un commento spezza il file. Il `tsc` lo dice, ma con un
> «Invalid character» a venti righe di distanza da dove sta il problema.

## 6-septvicies. La lingua e l'ora sono della casa (ADR-050)

`households.locale` e `timezone` esistevano da `0003` e **non li leggeva
nessuno**.

**Una cache per lingua, mai un'interpolazione.** È la parte che meritava un ADR:
i due blocchi di identità e regole sono `[CACHED]` e devono restare
byte-stabili, quindi tradurre significa **N file e N cache**, non «rispondi in
{lingua}» interpolato — che violerebbe la regola 2 e per giunta non
funzionerebbe, perché la personalità di UGO *è* scritta in italiano e chiederle
un'altra lingua produce una traduzione, non un carattere. Si spedisce solo
`it-IT`; le altre ricadono su quello finché i file non esistono. Aggiungere una
lingua è aggiungere due file, senza toccare codice.

**Il fuso ha la conseguenza che si misura in soldi.** `LlmClient` usava `env.TZ`
per il confine del giorno del `budget_ledger`: due famiglie in fusi diversi
azzeravano il salvadanaio all'ora del server. Ora fuso e lingua si leggono dalla
casa insieme al genoma, una volta per esemplare all'avvio.

Sul lato Python lo scheduler **era già a posto** — sostituisce `cfg.timezone`
col fuso della casa prima di svegliare il sogno. Verificato invece che rifatto.

Ma lì è venuta fuori una divergenza vera: `batch.py` scriveva il ledger con
`current_date`, cioè la data di **Postgres**, mentre soul la calcola col fuso
della famiglia — due strade sulla stessa colonna che in fusi diversi rispondono
date diverse. E il controllo del tetto leggeva anch'esso `current_date`:
correggere la sola scrittura avrebbe fatto di peggio che lasciare tutto com'era,
cioè la spesa su un giorno e il limite su un altro. Corretti entrambi.

**Cosa non diventa multilingua**, e non per dimenticanza: le stringhe italiane
di `psyche`, `character.ts`, `curiosity.ts` e `reflect.py` sono l'*identità* di
UGO e non l'interfaccia — tradurle è scrittura, non ingegneria. Le etichette di
`/admin` idem: il pannello è per chi amministra il server.

### Il giro completo (regola 12)

- **BO** — `packages/prompts` (caricamento per locale con ripiego e memoizzazione),
  `LlmClient`, `ChatService`, `runtimes`, `index.ts`, `ops/jobs/batch.py`;
- **`/admin`** — nessuna modifica, **dichiarato nell'ADR**: resta in italiano;
- **FE** — niente: il muso parla via `speech.ts` con `it-IT`, che è la lingua di
  questa casa. Il giorno in cui una casa ne dichiara un'altra, quel valore va
  preso dal roster — sta in §8, non l'ho anticipato.

## 6-octovicies. La reception: UGO coi clienti (gruppo 8, ADR-051…055)

Il gruppo 8 è chiuso in un giro solo, otto punti, tre migrazioni (0016–0018), un'app nuova.

**Cosa c'è adesso.** Un cliente dello studio riceve un token personale (tabella
`customer_access_tokens`, specchio di `access_tokens`, mai un quarto ruolo — ADR-052), apre la
reception (`apps/reception`, Next.js 15, l'unico contenitore con un dominio pubblico —
ADR-051), sceglie il gosino fra quelli assegnati (`customer_gosini`, FK composite: il gosino
di un'altra casa è strutturalmente impossibile) e parla — a voce nel browser (ADR-053: nessun
audio lascia il dispositivo, nessun percorso di upload) o da tastiera. Il gosino risponde
«repo alla mano» (indice `customer_chunks`: testo cifrato, retrieval solo vettoriale —
ADR-054), riferisce lo stato vivo da GitHub (solo GET, memo 60s, mai cache), raccoglie le
richieste come ticket (scorciatoia deterministica «apri un ticket: …» a zero token) e non
esegue mai lavori (blocco cached `reception.it.md`, canale `ticket`).

**I tre muri di ADR-055**: quota oraria e tetto giornaliero per cliente, sempre contati da
Postgres nel fuso della casa; cache delle risposte per cliente×gosino (hash esatto +
semantico ≥0.95, TTL 24h, invalidata da `knowledge_epoch` a ogni reindex, mai sullo stato
vivo). Il `budget_ledger` di casa resta il muro esterno. Il BFF della reception aggiunge un
pre-filtro token-bucket dichiaratamente per-processo.

**Il giro completo (regola 12):**
- **BO** — rotte `/v1/reception/*` e `/v1/customers/*`, servizi in
  `apps/soul/src/services/reception/`, schema in `packages/db` (0016–0018 con code RLS a
  mano), `searchCustomerChunks` in `packages/memory` (scope obbligatorio in firma),
  `receptionPrompt` in `packages/prompts`, job Python `customer_{repos,mail,docs,sync}.py`
  con thread a cadenza propria, export/oblio estesi (l'oblio di un cliente è il cascade;
  i testi della reception si redigono come quelli di famiglia), sette verbi audit nuovi.
  Le fixture di `ops/jobs/tests` hanno il loro `test_customer_sync.py` (git `file://`,
  GreenMail reale, MinIO reale).
- **`/admin`** — sezione «I clienti»: registro, ascoltatori, limiti, token mostrato una
  volta sola, fonti, triage ticket, statistiche per gosino. Scheletro statico: ogni id che
  lo script cerca esiste nel markup (`script.test.ts` verde).
- **FE** — `apps/face` **non toccato**, e non serviva: il corpo di casa non c'entra con la
  reception; `faceContracts.ts` è invariato. La superficie cliente è `apps/reception`, con
  contratti condivisi in `packages/shared/src/receptionContracts.ts` (la giunzione è
  esercitata dai test d'integrazione da entrambi i lati) ed E2E Playwright propri su
  backend vero.

**Evidenza riproducibile (DoD):** `pnpm turbo build lint test` verde su 27 task;
`test:integration` su Postgres/Ollama/MinIO/GreenMail reali (reception 12, clienti 8,
conoscenza+cache 7, schema 9, pytest 70); `pnpm --filter reception test:e2e` — porta,
branco, giro di chat, ticket raccolto e ritrovato, lavori, uscita: 5 su 5.

**Restano fuori, dichiarati** (in coda al gruppo 8 del backlog): digest «a che punto siamo»
pre-calcolato dal sogno; IMAP OAuth2. Il dominio pubblico vero e la rotazione del segreto
restano un atto di deploy e non di repository — ma **le istruzioni per compierlo ora ci sono**
(§6-novemtricies): runbook §2.7, §5.7, e i modi di provare la reception in locale nel README.

## 6-novemvicies. Il mondo, chi sei, e la mela (ADR-056, ADR-057, ADR-058)

Sette segnalazioni del proprietario guardando il chiosco, tutte lo stesso
giorno. Quasi nulla era da inventare: erano pezzi costruiti e mai raccordati, e
il rapporto fra righe scritte ed effetto è la ragione per cui valeva la pena
farlo tutto in una volta.

### Chi crede di essere

Interrogato «sei Silvio o Ugo», il secondo esemplare rispondeva: *«Sono Ugo, ma
mi chiamano anche Silvio — dipende da dove sono.»* **Non aveva allucinato.**
`identity.it.md` è `[CACHED]` e condiviso da ogni creatura della casa, e diceva
«Sei UGO»; `packPrompt` diceva «Sei Silvio in studio». Un nome proprio è un dato
**per esemplare** infilato in un blocco **condiviso** — lo stesso difetto che
ADR-050 aveva appena deciso per la lingua, sull'altro asse.

Il blocco cached descrive adesso la **specie**; il nome vive solo in
`selfLine()`. Con una casa a un esemplare solo nessuno se ne sarebbe mai
accorto, perché lì la creatura si chiama davvero «ugo» e le due frasi
combaciano per caso.

### Parlava di spalle, e non ti seguiva

`talking` sta in `ROAMS_IN` per decisione di ADR-026 §6 e resta: l'unica riga
che riportava `heading` verso di te stava **dentro il ramo che mentre parla non
viene mai eseguito**. Si aggiunge un cono di ±52° sul bersaglio, applicato sia
in `step` sia in `pickNext` — il secondo da solo non recupera il caso vero
(vagabonda in `idle`, arriva a π, *poi* parla).

Lo sguardo erano cinque difetti impilati, e il primo è strutturale: **il collo è
figlio del corpo**, e in tutto `body/` non c'era un solo riferimento a `heading`
dal lato dello sguardo. «A destra dello schermo» diventava «a destra del muso».
Nuovo `attention.ts`, puro. Più: l'occhiata spontanea che *sostituiva* lo
sguardo vero con ±0.7 (tre-sette volte il segnale); la deriva da noia piena
anche mentre ti guardava; l'`onGaze(null)` scartato da `main.ts`, che congelava
le pupille dove eri; e il puntatore avviato **incondizionatamente all'avvio**
senza modo di spegnerlo.

E `renderer3d` chiamava `reflex("earPerk")`, che è l'id di un **atto** e non di
un gesto: chi ascoltava non ha mai drizzato le orecchie, e niente lo diceva. Su
`gaze`, `faceLocator`, `inhabitant` e `wander` non esisteva **un solo test**.

### La stanza, e le cose dentro (ADR-056)

Lo spazio era già 3D e non c'era niente contro cui vederlo. Nebbia, fondale e
trama del pavimento, tutti procedurali. Poi gli arredi: catalogo in codice,
`placed_props` + `prop_stock` nel database, spinta `scene` sul socket già
aperto, collisioni oneste (respinta e rimbalzo, non un pianificatore di
percorso), e `used_prop` che abbassa la noia **con un tetto** — senza, un corpo
acceso e solo si terrebbe la noia a zero per sempre facendo avanti e indietro
fra due cuscini.

Il cespuglio è tornato indietro una volta: a 0.9 unità era un ciuffo al
ginocchio di un pancia a tazza. Adesso è più alto di lui, la chioma arriva quasi
a terra, ed è un **riparo** — ci va quando è **stressato**, che è la seconda
spinta che muove il corpo e l'unica che vince sulla noia.

Il pavimento è diventato **erba** e il cielo **azzurro**, e sul cielo sono
saltati fuori tre difetti che nessun test aveva né poteva avere: il fondale
aveva raggio fisso 37 mentre la camera arriva oltre 100 (da fuori una cupola
`BackSide` non c'è); allargato il fondale, il `far` della camera a 200 lo
tagliava tutto (adesso si ricava da `BACKDROP_RADIUS`, invece di essere un
secondo numero in un altro file); e una `CanvasTexture` senza `colorSpace`
veniva presa per lineare e ricodificata in sRGB, cioè **ogni colore usciva
schiarito** — il prato era stato tarato a occhio *contro* quel difetto, due
errori che quasi si annullavano finché non è arrivata una tinta piena. Li ha
trovati tutti e tre il banco guardando il reso, che è la verifica dichiarata da
ADR-026 per quel che si vede. Il cielo chiaro ha portato con sé la sfumatura
scura sotto la barra del chiosco: il testo era a ~2.5:1 sull'erba illuminata.

Un quarto difetto l'ha trovato la **CI**, ed era di prestazioni: il pavimento
diurno arriva all'orizzonte, e shadeggiarlo `MeshStandardMaterial` trasparente
su mezza inquadratura ha portato il GL software da 12,5 a 8 fps — abbastanza da
far scadere il rilascio di `sneeze` nell'e2e del corpo (5 s di poll su una VM a
2 core). Corretto per sottrazione: prato `MeshBasicMaterial` opaco a una trama
(l'illuminazione è dipinta nei fili), niente sfumatura di bordo (oltre
`fog.far` il piano è già color cielo), anisotropia 2. 14,5 fps, sopra il
baseline pre-cielo — e vale anche per il telefono, non solo per la CI.

### 🔴 Il buco di privacy, e l'arruolamento del volto (ADR-057)

`_guard` leggeva `is_minor` e `no_audio` e **non guardava mai `no_vision`**,
mentre `face.py` dichiarava in un commento la protezione che il codice non
applicava. L'interruttore esisteva, il pannello lo mostrava, e non fermava
niente. La modalità è adesso obbligatoria — un default l'avrebbe solo spostato
di un posto, ed è da un default che è nato.

Il motore del volto c'era tutto e non era collegato a niente, e il corpo **sapeva
già ritagliare un volto e lo buttava via** (stessa famiglia del difetto della
voce di ADR-045). Adesso: vede, conserva l'impronta cifrata, alla seconda volta
**te lo chiede** scrivendo un desiderio, rispondi, impara. Con retention di 30
giorni applicata, cancellazione dal pannello, distruzione all'oblio — **tutte**
le impronte ignote della casa, perché una senza nome non ha un nome e «forse era
la sua» non è una risposta accettabile.

### La mela (ADR-058)

Tre orfani che si guardavano attraverso: `compliment` che non emetteva nessuno,
`bonds.affinity` mai scritta da nessuno, `scoreLast` mai riletta da nessuno.
Carezza e premio restano **due cose** (tetto basso e ovunque contro raro e sul
muso), il legame si scalda solo se si sa chi l'ha dato, e i pesi moltiplicano il
**sollievo** e mai l'invadenza — da lì le tre valvole. Non è apprendimento in
nessun senso generale, e lo dicono il codice, l'ADR **e il pannello**.

### E le correzioni

`POST /v1/corrections` scriveva sempre sul più anziano: con due gosini, dire a
Silvio che urla correggeva Ugo. Adesso accetta `?gosino=` e con più d'uno
**rifiuta invece di indovinare**.

### La mela del cliente (ADR-058, appendice)

La decisione del proprietario era «tipo 2 a settimana, così premiano solo le
risposte davvero ottime», e la prima stesura l'aveva lasciata come «spazio», non
come codice. Adesso è un muro: `customer_rewards` una riga per mela (migrazioni
0021 + **0022 a mano** per RLS), conteggio da Postgres su finestra mobile di
sette giorni, default `UGO_CUSTOMER_WEEKLY_REWARDS=2` con override per cliente
(anche 0), 429 **con la data** a mele finite. La mela del cliente perturba la
psiche e resta nella memoria episodica (source `reception`, solo ID) con dentro
quale risposta l'ha meritata; **non** tocca `bonds.affinity` (un cliente non è
un `being`) né `act_efficacy` (si premia una risposta, non un'iniziativa). Il
come e perché darle sta **nel prodotto**: bottone solo sotto l'ultima risposta,
nota che spiega, scheda del cliente col conteggio della stessa finestra.

### Il giro completo (regola 12)

- **BO** — `packages/prompts`, `packages/shared` (due cataloghi, quattro frame
  nuovi sul filo, un sottopercorso), `packages/db` (tre tabelle, sei migrazioni
  di cui **tre a mano** per RLS), `packages/psyche` (tre eventi), `apps/soul`
  (nove servizi e cinque gruppi di rotte), `ops/jobs` e `ops/voice` **incluse le
  `tests/`**;
- **`/admin`** — tre pagine: «Gli arredi» con piantina trascinabile e scorte,
  «I volti» con revisione e cancellazione, «Cosa gli è piaciuto fare» sui pesi.
  Più il selettore «A chi» sulle correzioni;
- **FE** — `attention`, `room3d`, `props3d`, `solid`, `faceCrop`, più
  `wander`, `gaze`, `faceLocator`, `inhabitant`, `posture`, `autonomy`,
  `renderer3d`, `pig`, `main`, e il banco. **Il bundle va ricostruito**: soul
  serve il muso già compilato, e la versione si vede in basso a destra.

## 6-tricies. Il telefono vero: la barra, il bip, la webcam

Tre segnalazioni dal telefono del proprietario, tutte lo stesso pomeriggio, e
due erano la stessa cosa.

**La barra traboccava.** Su 412 px l'etichetta dell'umore («spaventato dal
fracasso») si impilava in colonna a sinistra e il selettore della stanza finiva
tagliato oltre il bordo: l'interfaccia era inutilizzabile. Adesso l'HUD si
piega (`flex-wrap`), e sotto i 700 px l'umore prende una riga sua coi controlli
centrati sotto. Verificato al banco a 412×890.

**Il bip a ciclo continuo, e la webcam «bloccata dai popup».** Su certi
Android la sessione del riconoscitore muore appena nata — il microfono è già
in mano al misuratore di rumore, per questo *si spaventa ma non trascrive* — e
`speech.ts` la riavviava ogni 300 ms per sempre: ogni `start()` suona il bip di
sistema, e la coda di richieste bloccava il prompt dei permessi della camera
(«non posso abilitarla, dice che ci sono popup aperti»). Adesso c'è un freno:
una sessione morta in culla (<1,5 s senza aver sentito niente) allunga
l'attesa (300 ms → 2 s → 5 s → 15 s), e dopo otto morti di fila le orecchie si
spengono **davvero** — bottone su «🔇 orecchie spente», riga nel registro — un
tocco riprova. Il caso sano resta byte per byte quello di prima, e il freno ha
i suoi unit test (`speech.test.ts`, riconoscitore finto: quello vero non
esiste fuori dal browser, ma il freno è logica nostra). La dettatura su quei
dispositivi resta indisponibile finché non arriva la wake word on-device
(Fase 3, ADR-006): adesso però lo **dice**, invece di suonare il campanello.

Secondo giro, dal registro del telefono vero: gli errori alternavano
`not-allowed` e `network`, e il freno li trattava uguali — otto tentativi a
suon di bip per un permesso che non sarebbe cambiato, e otto righe fotocopia
nel registro. Ora `not-allowed`/`service-not-allowed` sono un **verdetto**: ci
si arrende alla prima sessione, zero riavvii. E il registro riceve UNA riga per
classe di errore per accensione, più quella di resa: otto copie della stessa
notizia non sono più notizia della prima.

## 6-untricies. Il gruppo 10: gli oggetti che contano, e la testa che rumina

Cinque punti nati da una conversazione col proprietario, chiusi in un giro. Il
filo comune promesso — «i binari esistono già quasi tutti» — ha retto: nessun
motore nuovo dove bastava una leva, e zero token del provider su tutto.

**Il cespuglio smorza i botti.** Il riparo era espressivo ma inerte: si
nascondeva e lo stress arrivava intero. Ora il frame `noise` porta i `who` di
chi era già al riparo, e per loro soul applica `loud_noise_muffled` (metà
colpo, metà tetto, stessa τ). Il primo botto arriva sempre intero. Il corpo fa
la sua parte: nascosto non salta, drizza le orecchie. «Al riparo» si misura dal
punto di nascondiglio, non dal centro — il primo taglio riparava mezzo recinto,
l'ha preso il test.

**Il cuscino è un pisolino.** `napped` all'arrivo: +0,1 di energia, tetto 0,2 —
due pisolini e poi resta la notte. Il gosino esausto (sotto 0,12 si corica) si
rimette in piedi prima se ha un cuscino: coricarsi lì o per terra adesso è
diverso davvero.

**Il giocattolo preferito viene dal genoma** (`tastes.ts`): l'ardito pesa la
palla, il flemmatico il cuscino, il timido bazzica il cespuglio — moltiplicatori
[0.6-1.5] sulla distanza percepita, la paura non fa shopping, senza genoma è il
corpo di prima. NON si impara, ed è la decisione: `used_prop` scarica noia per
costruzione, ogni peso imparato imparerebbe rumore.

**La ruminazione (ADR-059).** Da fermo pensa coi modelli locali: accostamenti
fra ricordi (in `events`, vagliati dal sogno — mai dritti in `memories`),
domande per il proprietario (desiderio `pending`, li dice `sayDesire`), due
battute con l'altro gosino (nella giornata di entrambi, scalda come un saluto).
Mai il provider; la notte è del sogno; il distanziatore conta i tentativi.
Cavalca il battito delle iniziative: nessun ciclo nuovo.

**I feed e il consiglio del mattino (ADR-060).** `rss_feeds`+`feed_items`
(0023 + 0024 a mano per RLS), thread di fetch come i sync clienti, embedding
locale, e al sogno l'incrocio con `customer_chunks`: sotto distanza 0,40 un
desiderio «è uscita X, proporla a Rossi» per il gosino giusto, `stamattina`.
Un consiglio al giorno al massimo, mai in reception, testo dei feed in chiaro
perché pubblico (dichiarato in ADR). I vettori da seme dei test hanno insegnato
una cosa da scrivere: con componenti tutte positive qualunque coppia è
coseno-vicina — i semi vanno centrati su zero, o la soglia non respinge niente.

Verifica: tutto ciò che gira senza il modello Ollama è girato QUI su Postgres
vero (ruminazione 7/7, feed pytest 6/6, rotte feed 4/4, wander 21/21, tastes
4/4, psyche 33/33); faceWs e i passi del sogno che vogliono il modello restano
alla CI. Turbo 37/37 a ogni commit.

## 6-duotricies. Il gruppo 11: i debiti dichiarati, pagati

Quattro righe di questo stesso documento — «va agganciata al giro notturno»,
«manca il pezzo di `main.ts`», «manca la consegna al mattino», «lo renderebbe
gratis anche a freddo» — trasformate in quattro commit. Zero token del
provider su tutto il gruppo.

**La retention delle impronte la mantiene il sogno.** Il passo `enroll` apre
il giro buttando le `unknown_prints` più vecchie di 30 giorni — prima si butta
il vecchio, poi si impara il nuovo — con riga di audit `prints_expired` (id e
conteggi). La rotta `POST /v1/prints/expire` resta per dimostrarla a mano. Il
test prova la frase che conta: la scaduta del vicino NON si tocca, il suo
sogno se ne occupa.

**La voce dopo il volto, dal chiosco (ADR-057 completato).** Il claim del
volto adesso apre la richiesta della voce: un desiderio («chiedi a X di farti
sentire la voce»), una finestra di 30 minuti (`voiceAskOpen`), e l'invito
`enroll_voice` trasmesso ai corpi della casa. Il chiosco mostra un bottone
temporaneo, registra dieci secondi con la ricetta del pannello e manda
`voice_sample`; soul lo accetta SOLO dentro la finestra — un corpo che può
depositare biometria quando vuole è un registratore abusivo — e la finestra si
consuma al primo campione. I controlli a monte sono gli stessi byte per
pannello e chiosco (`storeVoiceSample`): minore e opt-out rifiutati PRIMA del
bucket; `openVoiceAsk` non chiede mai la voce a chi non possiamo modellare né
a chi ha già un profilo.

**Il recap del mattino consegnato.** Il diario c'era da sempre; ora il passo
`recap` (per esemplare, dopo `reflect`) fa della prima frase del diario di
stanotte un desiderio con `due_hint` «stamattina» — la consegna passa dal
saluto del risveglio e dall'iniziativa, canali che c'erano già. Deterministico,
240 caratteri di tetto, niente diario ⇒ niente segnaposto.

**Il punto dei lavori pre-calcolato.** Colonne `customers.digest`/`digest_at`
(0025; ciphertext sotto la DEK: dentro ci sono titoli di ticket) scritte dal
passo `digest` del sogno, per casa: ticket aperti coi titoli, repo con
l'ultimo commit indicizzato, documenti e frammenti. La reception le usa quando
il blocco vivo di GitHub non c'è, con «aggiornato al …» accanto — un digest di
stanotte spacciato per stato vivo sarebbe una bugia di categoria. Fuori dalla
answer cache come ogni domanda di stato vivo.

Verifica su infrastruttura vera in locale: pytest 9/9 (retention 2, recap 4,
digest 3), voiceEnrolment.integration 10/10 (PG+MinIO), reception 19/19,
schema+RLS 16/16, props 8/8, voiceInvite 5/5, admin script 4/4. I test che
vogliono il modello Ollama (audio, faceWs) restano alla CI. **Il bundle del
muso va ricostruito**: l'invito della voce non arriva sul dispositivo finché
la versione in basso a destra non cambia.

## 6-tertricies. Il mondo vero: gruppo 12, e i due tagli della visione

Direttiva del proprietario, in due battute: «i due tagli della visione sono
incredibili, implementiamoli; il mondo vero è assolutamente da implementare,
TUTTI i punti che si possono fare» — poi espansa: «tutte le proposte, espanse
a quello fattibile non nominato» (il programma è il gruppo 13 del BACKLOG).
Zero token del provider su tutto il giro; il costo da sorvegliare resta la
batteria, mai misurata.

**Gli anniversari** — passo `anniversaries` del sogno da `beings.arrival_at`.
**Il meteo vero** — `GET /v1/weather` (open-meteo via soul, memo 30′,
`UGO_HOME_LAT/LON`); tavolozze giorno/notte × sereno/coperto/pioggia su
cielo, nebbia e prato. **Il cielo di stanotte** — effemeridi calcolate
(`ephemeris.ts`, Schlyter ~1°; la fase della luna provata sulle date vere del
gennaio 2000), stelle deterministiche, pianeti col loro colore, niente astri
sotto le nuvole. **Parla nel sonno** — frame `speak.murmur`: frammento del
diario di ieri in nuvoletta senza voce, distanziatore 45′. **Gli occhi per le
cose** — EfficientDet on-device (modello vendorizzato come il blaze_face),
una camera per due rilevatori, giro ogni 3 s, silenzio di 10′ per categoria;
a soul solo `seen_object`. **L'occhiata** — lo sguardo si CHIEDE
(`glimpse_ask`), il chiosco risponde a camera accesa, `OllamaVisionClient`
(`OLLAMA_VISION_MODEL`) lo fa diventare una frase nel canale della
ruminazione; i pixel vivono in memoria nel gateway e si consumano alla
lettura — mai su disco.

Verifica locale su infrastruttura vera: anniversari 2/2 (PG), weather 4/4,
ephemeris 5/5, skyWatch 3/3, sleepTalk 8/8 (PG), objectSpotter 4/4,
sceneGlance 4/4 (PG, client vision registrato). **Il bundle del muso va
ricostruito.**

**Il secondo giro del gruppo 13** (stessa direttiva): i compleanni dei gosini
(da `born_at`, il desiderio va al festeggiato), l'**ora d'oro** agli orari
veri (`sunAltitude` esposto dalle effemeridi, modo ricalcolato ogni 5′), le
**stagioni** del prato (tavolozza dal calendario), il **suono della pioggia**
(WebAudio procedurale, mai di notte, spento coi sensi) e la **rassegna del
mattino** (passo `review`: due titoli dei feed in un desiderio). Decisione
GPU registrata nel gruppo 13: CPU adesso, GEX44 per la commercializzazione.
Restano i grandi del gruppo 13: SER, Piper, STT locale, tool calling,
SearXNG — un ADR e una PR ciascuno.

## 6-quatertricies. Le decisioni cliccate: voce di casa, lettura, orecchie locali

Direttiva del proprietario (2026-08-16): «finisci il backlog che non richiede
un intervento mio, e fammi le domande che servono da cliccare per quello che
richiede mia decisione». Le risposte cliccate: **Piper sì** come ripiego;
**OCR sì, solo su gesto esplicito**; **la PWA si diagnostica insieme** in una
sessione dedicata; sul **tool calling** il mandato è «non ho soluzioni,
trovala tu».

**La voce di casa** — Piper sul servizio di percezione (`/v1/synthesize`,
`UGO_PIPER_VOICE` default `it_IT-paola-medium`, voce scaricata nel lifespan
prima che la porta apra, ADR-047; API provata in sandbox con download e
sintesi veri). La catena di `/v1/tts`: provider (chiave+budget) → **voce di
casa** (gratis, WAV, zero ledger) → 204 e voce di sistema. Test 6/6.

**La lettura su gesto (ADR-065)** — «leggi» in chat/voce: sguardo `fine` a
640px chiesto al corpo (tetto del frame intatto, qualità a scalare), attesa
con tetto di 5 s nella stessa richiesta, tesseract in casa (`/v1/ocr`,
ita+eng), quattro esiti distinti e detti. `SceneReader` + trigger in
`ChatService` (bootstrap e per-esemplare, scatola per il cerchio
chat↔gateway). Test 7/7.

**Le orecchie locali, dietro `?stt=locale`** — la metà chiosco della
dettatura: presa contigua sul microfono già aperto, `UtteranceGate` puro
(pavimento relativo, preroll, minimo sulla voce, tetto nel contratto),
ricampionamento UNO condiviso con l'identità, 501/tre guasti = ripiego
dichiarato sul browser. Il default RESTA il browser finché non c'è una
misura su dispositivo vero. Test 5/5 (+14 voiceClip/gate insieme).

**La strada del tool calling (ADR-064)** — la diagnosi del disagio: la
proposta importava la grammatica dell'assistente. La soluzione: una
richiesta è una **spinta** che entra nella volizione; il carattere decide
se e come assecondarla, e può rifiutare con una risposta. Niente tool-use
del provider, primi due verbi già specificati (stanza, chiamata).

Note di rilascio: da ricostruire l'immagine della **percezione** (piper-tts,
tesseract, pytesseract, pillow) e il **bundle del muso** (cattura fine,
orecchie locali). Righe stantie chiuse nel BACKLOG (retention impronte di
PR #38, SearXNG di PR #43).

## 6-quinquetricies. Le sei segnalazioni dal campo, e il backup per famiglia

Il proprietario ha provato il sistema in casa e ha riportato sei cose, con
gli screenshot. Tutte diagnosticate e corrette lo stesso giorno:

1. **«I volti» morta con HTTP 404** — lo script chiamava `GET /v1/beings`,
   una rotta MAI esistita. Ora legge `/v1/pack`, che ha guadagnato
   `hasFaceProfile`.
2. **La voce insegnata e subito dimenticata** — il passo `enroll` del sogno
   arruolava con l'encoder di ripiego (MFCC: l'immagine dei job non porta
   torch), il riconoscitore vivo usa ECAPA, e `identify_voice` confronta
   solo profili dello stesso modello: profilo scritto, persona mai
   riconosciuta. Ora l'arruolamento passa dalla percezione
   (`POST /v1/enroll/voice`), con `deferred` se è giù (si riprova domani).
   ⚠️ i profili vocali già scritti sono MFCC: vanno ri-registrati una volta.
3. **Paura del rumore in «stanza rumorosa»** — soglie di `bassa` alzate
   (28 dB di salto, 72 di pavimento) e la stanza dichiarata rumorosa viaggia
   col frame (`noise.roomLoud`): il botto che passa comunque pesa metà.
4. **Non sapeva di avere un corpo** — il blocco d'identità cached ora
   descrive l'incarnazione al livello di specie (cache invalidata una volta,
   costo dichiarato).
5. **Cielo diurno alle 22:46** — senza `UGO_HOME_LAT/LON` lo stato del cielo
   non cambiava mai; ora il ripiego è il sole calcolato su Roma col sereno
   fisso, e la banda bianca all'orizzonte è stata compressa e scurita
   (verifica di leggibilità al banco).
6. **La casella intera per un cliente** — colonna `senders` (0027), filtro
   nel sync prima di ogni indicizzazione, campo «Solo da/per» in `/admin`.

Più il **backup per famiglia** (gruppo 5, chiuso): passo `family` del sogno,
tar di NDJSON con le sole righe della casa, tabelle scoperte dallo schema,
cifrato, stessa retention del backup dell'anima.

Note di rilascio cumulative: da ricostruire il **bundle del muso**,
l'immagine dei **job** e l'immagine della **percezione**.

## 6-sextricies. La memoria interrogabile (ADR-066)

Il server MCP del gruppo 3, chiuso: `POST /v1/mcp` (Streamable HTTP
stateless, un giro di server per richiesta — impossibile condividere stato
fra due case), tre strumenti di SOLA lettura (`cerca_ricordi` con gli
embedding di Ollama, `leggi_diario`, `il_branco` senza biometria), token di
famiglia nel Bearer con i ruoli di `/admin`. Provato con il client SDK vero
contro il server vero su porta vera: 5/5, il vicino non vede né diario né
ricordi. Dipendenza nuova: `@modelcontextprotocol/sdk` (solo in soul).
Niente scritture per costruzione: se un giorno serviranno, passeranno dalle
spinte di ADR-064, non da un tool `write`.

## 6-septricies. I verbi, la foto, e il filo della stanza

Direttiva del proprietario: «parti da dove vuoi ma finisci». Le tre righe
autonome rimaste del backlog, chiuse:

**I primi due verbi (ADR-064)** — «vai in <stanza>» e «chiama <gosino>»
esistono, e NON sono comandi: la spinta passa dallo stato (dorme/spaventato
⇒ rifiuto CON risposta; stanco ⇒ obbedisce sbuffando — soglie scritte in
`nudges.ts`), «vai» fa lo stesso giro del pannello (catalogo → reload),
«chiama» passa dal corpo dell'altro. Eventi `nudge` nel registro. Solo
canale casa. Test 9/9 su registro vero, inclusa la giunzione chat col
provider undefined-as-never.

**Input immagini (gruppo 4)** — bottone 📷 sul muso: foto ridotta sul
dispositivo, descritta dal vision LOCALE, al provider arriva solo la frase.
Occhi giù = onestà. Test 3/3 col provider che cattura.

**La chat di gruppo (ADR-067)** — sul canale di casa il filo è della
stanza: i turni di tutti col nome davanti; sull'API resta ADR-032. Test 2/2.

Note di rilascio: da ricostruire il **bundle del muso** (bottone 📷).

## 6-octricies. L'eco storpiata: Silvio che si risponde da solo

Dal campo (2026-08-17): Silvio dice ad alta voce un desiderio («Esplorare il
giardino al mattino»), il riconoscitore del browser risente la sua voce
acuta e la **storpia** («questi rari in giardino al mattino»), la
sovrapposizione di parole esatte scende a 3/6 — sotto la soglia 0.6 del
filtro anti-eco — e la frase entra come se fosse del proprietario. Silvio
risponde a sé stesso. Due difese, entrambe in `apps/face`:

- **`heard.ts`**: oltre alla sovrapposizione, una **corsa contigua** di ≥3
  parole in ordine che copre metà del sentito è eco — l'ordine è l'unica
  cosa che la storpiatura non fabbrica. E il confronto va sulle **ultime 3
  frasi dette** (`speech.spokenLast()` ora è una lista), perché il
  riconoscitore può finalizzare l'eco di una frase quando UGO ne ha già
  detta un'altra. Test 9/9, incluso il caso di produzione verbatim.
- **`speech.ts`**: quarantena `RESULT_TAIL_MS` (2,5 s) sui risultati del
  riconoscitore del browser dopo la chiusura della bocca — finalizza in
  ritardo, e gli 800 ms di coda non bastavano. Solo browser: le orecchie
  locali campionano dal vivo e restano com'erano.

Note di rilascio: da ricostruire il **bundle del muso** (immagine soul).

E il «flake» di rlsRoutes, che flake non era: la CI di questa PR l'ha
ripescato (`expected [] to include <printId>` sul giornale dopo un DELETE
con 200) e stavolta la causa è saltata fuori. **Le rotte di `prints.ts`
rispondevano DENTRO la transazione**: `reply.send` nel callback di
`inHousehold` esce prima del COMMIT di `withHousehold`, e chi agisce sul
200 da un'altra connessione — la CI che interroga il giornale, il pannello
che ricarica la lista — può leggere lo stato di prima. È lo stesso
fantasma di `expire` (§6-quinquetricies): l'irrobustimento di
`audit.record` era giusto ma curava un altro sintomo. Ora il callback
**ritorna** il risultato e la rotta risponde a transazione chiusa; regola
scritta nel commento di testa di `prints.ts`. Suite rlsRoutes 5/5 × 6 giri
consecutivi in locale su Postgres vero.

## 6-novemtricies. La reception aveva un container e nessuna istruzione per montarlo

Domanda del proprietario (2026-08-17): «dove posso testare la reception, e come le do un
dominio?». Non era una richiesta di codice — era il buco che §6-octovicies aveva dichiarato
chiudendo il gruppo 8 («il dominio pubblico vero è un atto di deploy, non di repository») e che
nessuno aveva più riaperto. Il risultato era una feature completa, testata su backend vero, e
irraggiungibile per chiunque non avesse letto le ADR: **il runbook di deploy non nominava la
reception in nessuna delle sue 783 righe**, e il README non diceva che esiste.

Nessuna riga di prodotto è cambiata. È cambiato quel che serve per usarlo:

- **`docs/OPS_COOLIFY.md`** — **§2.7** la risorsa reception: dominio, record DNS, HTTPS
  obbligatorio (senza, il browser nega il microfono e la suite voice-first resta una tastiera),
  le quattro variabili che vanno e **le quattro che non devono comparirci mai**, e la rete. Su
  quest'ultima il runbook dice la verità invece di far finta: con la rete predefinita di Coolify
  la segregazione di ADR-051 **non è riprodotta**, ed è scritto lì insieme a cosa la compensa e
  a come farla davvero. Poi: le variabili della reception aggiunte a **soul-api** (§2.4 — senza
  `UGO_RECEPTION_TOKEN` soul non registra affatto quelle rotte, ed è la prima causa di «404 su
  tutto») e a **jobs** (§2.5 — sincronizzazione delle fonti, e il volume persistente per i cloni
  senza il quale ogni redeploy riclona), il bucket `ugo-docs` (§3), tre prove pubbliche nello
  smoke test (§4.7), **§5.7 il primo cliente** dal pannello, sei voci di troubleshooting, la
  rotazione a due risorse in ordine (§8), e i due valori nuovi nel foglio (§9).
- **`README.md`** — «Provare la reception in locale»: lo stack col compose (`:3001` accanto a
  soul su `:3000`), la UI in hot reload, e gli E2E che si portano dietro backend, cliente,
  gosino e token senza preparare niente. Con dentro il pezzo che mancava davvero: come si
  ottiene un token cliente da riga di comando quando non si vuole passare dal pannello.

**Il giro completo (regola 12):** **BO** — nessuna modifica, e non serviva: il codice era già
corretto e verde, il difetto era nel dire come si accende; **`/admin`** — nessuna modifica, la
sezione «I clienti» esiste dal gruppo 8 e il runbook §5.7 ora la percorre passo per passo invece
di darla per trovata; **FE** — nessuna modifica ad `apps/face` né ai contratti condivisi: la
superficie toccata è `apps/reception`, e solo nella documentazione. Nessun bundle da ricostruire.

## 6-quadragies. Il pannello mentiva sulla casa, e in riunione andava sempre lo stesso

Due segnalazioni del proprietario guardando il pannello (2026-08-17), tutte e due della stessa
famiglia: la promessa scritta e mantenuta a metà.

**La casa non viaggiava.** Il commento sopra `forWho` diceva «ADR-019 fase 3: la casa viaggia
con OGNI chiamata». La mantenevano sette chiamate su una cinquantina: stanze, branco, volti,
relazioni, feed, clienti, arredi, nascita, grafo, export/oblio chiamavano `/v1/...` nudo. Con
una casa sola il server risolve da sé e non si vede niente; con due, metà pannello risponde
400 «Which house?» e l'altra metà — il caso peggiore — mostra i dati della casa risolta dal
token sotto il titolo della casa scelta. In più: la sonda del login era `/v1/stats` (che con
due case risponde 400, letto come «token non valido»: non si entrava proprio), il boot caricava
il branco **prima** di sapere quale casa si guardasse, e i link di «Le case» portano lo slug
mentre `?casa=` esige un uuid — la validazione scartava lo slug **in silenzio** e ricadeva
sulla casa sbagliata.

La correzione non è cinquanta call site diligenti — è il **telaio**: `call()` ora passa da
`scoped()`, che appende `casa=` a ogni chiamata `/v1/*` quando una casa è scelta. Una sezione
nuova del pannello nasce scoped senza che nessuno debba ricordarselo. Intorno: sonda del login
su `/v1/households` (401 senza token, nessuna casa richiesta), boot che risolve la casa **per
prima**, con due case si entra nella prima invece di collezionare 400 (`history.replaceState`,
l'indirizzo lo dice), e `houseOf()` normalizza slug→id sui link. Il test non legge il codice:
**esegue** `scoped()` in una VM (`script.test.ts`) — staccarlo da `call()` o romperne la
logica è un test rosso, non una promessa tradita fra sei mesi.

**In riunione andava sempre lo stesso.** «Mandalo in call» non chiedeva chi: `MeetingsService`
era inchiodato al boot su `bootstrapExemplar`, quindi con due gosini ci andava sempre il primo
della casa di boot, e trascrizione, evento, messaggi e digest finivano nella **sua** biografia,
qualunque cosa il pannello lasciasse credere. Ora: `join` porta `{gosinoId, householdId}` per
riunione (validato nella casa, 404 sull'altrui — anti-BOLA come ovunque; senza indicazione va
il più anziano della casa, che è il comportamento di prima detto ad alta voce), **ogni**
scrittura della riunione atterra sul prescelto, `GET /v1/meetings` dice chi ci è andato, e il
pannello ha il selettore «Chi ci mando» accanto al link.

**Il giro completo (regola 12):**
- **BO** — `routes/meetings.ts` (schema + risoluzione del chi), `services/meetingsService.ts`
  (il chi per riunione su riga/segmenti/evento/digest/messaggi), `routes/archive.ts` (`who`
  nell'elenco), `server.ts` (wiring). Test d'integrazione esteso: la riunione del secondo
  esemplare scrive nella biografia del secondo esemplare;
- **`/admin`** — `core.ts` (`scoped()`, sonda, boot), `router.ts` (`houseOf`, `go()`),
  `archive.ts` (selettore e «chi» nell'elenco), `page/house.ts` (markup), `script.test.ts`
  (due test nuovi che eseguono la logica). Il pannello viaggia nell'immagine di soul: basta il
  redeploy di soul, nessun bundle del muso da ricostruire;
- **FE** — `apps/face` e `faceContracts.ts` **non toccati**, e non serviva: il muso arriva già
  con `/?stanza=` per dispositivo e non usa le rotte del pannello.

**Verificato**: `pnpm turbo build lint test` 27/27; i test d'integrazione (Testcontainers) non
girano in questa sandbox — il caso nuovo di `meetings.integration.test.ts` va confermato in CI
o al primo deploy, come il resto della riga già aperta in §7.

## 6-unquadragies. Il benvenuto del cliente (l'onboarding che non c'era)

Domanda del proprietario (2026-08-17): «l'onboarding del cliente lo abbiamo?». No: dopo il
token il cliente veniva sbattuto su «Con chi vuoi parlare?» senza una parola — niente patto
sulla voce, niente spiegazione dei ticket, niente sul ritmo. La prima esperienza del cliente
pagante era un modulo.

Ora c'è **`/benvenuto`**: al primo ingresso **per dispositivo** (flag in `localStorage`, lo
stesso pattern del token — ADR-035/052) la porta non manda al branco ma a quattro carte,
personalizzate da `/me`: chi ti ascolta (i gosini assegnati, per nome), la tua voce resta qui
(ADR-053, con la variante onesta per i browser senza Web Speech API), le richieste diventano
ticket (ADR-052, con la frase esatta «apri un ticket: …»), e il ritmo (ADR-055 detto senza
numeri, più la mela di ADR-058 col conto settimanale vero). «Esci» butta il token ma **non**
la memoria del dispositivo: la guida non si ripresenta ai rientri, e vive in Impostazioni →
«Rileggi il benvenuto». Sul benvenuto la nav non compare: sta prima della casa.

**Dichiarato ad alta voce, nella pagina stessa**: qui non c'è nessun consenso biometrico,
perché sul canale reception il riconoscimento non esiste (ADR-053) e un consenso a una cosa
che non esiste mentirebbe. Il flusso a tre esiti del gruppo 16 si innesterà **in** questa
pagina, non al posto suo.

**Il giro completo (regola 12):**
- **BO** — nessuna modifica, e non serviva: `/v1/reception/me` portava già tutto (gosini,
  mele, nome del cliente); nessuna rotta nuova, nessun contratto cambiato;
- **`/admin`** — nessuna modifica, e non serviva: nessun dato ha cambiato forma, scope o nome;
- **FE** — la superficie è `apps/reception` (pagina nuova, porta, impostazioni, nav,
  `session.ts`); `apps/face` e `faceContracts.ts` non toccati. **Nota di rilascio**: la
  reception è un'immagine propria — il benvenuto arriva dal cliente col redeploy del
  container `reception`, non di soul.

**Verificato**: build+lint+unit di reception verdi; gli E2E ora attraversano il benvenuto in
OGNI ingresso (contesto vergine = primo ingresso) più il test dedicato «una volta per
dispositivo» — girano in CI, questa sandbox non ha runtime container.

## 6-duoquadragies. Le guide in PDF, e l'e2e che aspettava GitHub

**Le guide** (richiesta del proprietario, 2026-08-17): un cliente chiede *«fammi una guida:
nell'app X come imposto il titolo?»* e il gosino gliela scrive passo-passo, da principiante
assoluto, col PDF da portarsi via.

Com'è fatta, e perché così:
- **la scorciatoia è deterministica** («fammi/scrivimi/preparami una guida: …», come «apri un
  ticket:») ma a differenza del ticket **chiama il provider**: una guida si scrive, non si
  raccoglie. Il flag `guide` deriva dalla DOMANDA, non dalla risposta — così il replay dalla
  cache (ADR-055) lo conserva senza ri-parsare niente;
- **l'istruzione di formato vive nel blocco dinamico** (un passo per riga, dove cliccare per
  nome, il rimedio in fondo, niente markdown né emoji): il prefisso cached non cambia di un
  byte (regola 2), e il test d'integrazione lo verifica sui blocchi veri;
- **il PDF è impaginazione, non seconda generazione** (`guidePdf.ts`, pdfkit in soul): il testo
  è quello già nel thread — zero token, niente quota, niente storage nuovo. Il contenuto vive
  già cifrato in `customer_messages`, quindi export e oblio lo conoscono da lì; niente
  migrazione. `POST /v1/reception/guide-pdf` con la stessa doppia credenziale; Helvetica è
  WinAnsi, quindi i glifi tipografici del modello (frecce, virgolette curve, em-dash) si
  traslitterano invece di stampare tofu — unit test sui byte, stream deflati e run hex decodificati;
- **la voce annuncia, non legge**: dieci passi dettati sono rumore; il posto della guida è il
  foglio. Contratto esteso (`guide` opzionale in `receptionChatResponseSchema`,
  `receptionGuidePdfRequestSchema`), BFF che passa `content-disposition`, bottone «Scarica il
  PDF» sotto la bolla, chip «Chiedimi una guida».

**L'e2e che aspettava GitHub** (trovato dalla CI di PR #55): «the works page» è morto di
timeout perché `/v1/reception/works` interroga **api.github.com vera** sul percorso caldo
(`liveBlock`), e quel giorno GitHub ha tardato più dei 5s dell'assert. Un e2e che dipende
dalla latenza di un terzo non è Zero-Mock: è una roulette. Ora `GITHUB_API_URL` è un env
facoltativo del boot (default invariato: l'API vera), e il global-setup e2e lo punta su una
porta morta di loopback — rifiuto in millisecondi, `repoBlock` ha già il try che degrada, la
pagina mostra lo stato dal database. Stessa famiglia del Vexa stub e dello stub LLM: i
container sono veri, i terzi su internet no.

**Il giro completo (regola 12):** **BO** — contratti, chat service, `guidePdf.ts`, rotta,
env, unit 4 + integrazione 4 nuovi; **`/admin`** — nessuna modifica, e non serviva: la guida
è un messaggio sul canale ticket, e il pannello li mostra già come conversazioni; **FE** —
`apps/reception` (Parla, api.ts, BFF); `apps/face` e `faceContracts.ts` non toccati. Rilascio:
redeploy di **entrambe** le immagini — soul (rotta+env) e reception (UI).

## 6-terquadragies. Il bip che non finiva: la resa del browser diventa la strada di casa

Dal campo (2026-08-17, screenshot): la PWA «continua a fare il rumore del microfono e non sente
quello che dico». È il difetto già diagnosticato in §6-tricies — su certi Android il riconoscitore
del browser non riesce a prendere il microfono, che è del misuratore di rumore, e ogni `start()`
suona il bip di sistema — ma la cura di allora era un **fallimento educato**: dopo un minuto circa
di bip, «orecchie spente, un tocco riprova». Il tocco rifaceva il minuto di bip. Intanto la strada
buona esisteva già dal gruppo 4: la dettatura in casa (`/v1/stt` → whisper sulla percezione), che
ascolta il microfono **già aperto** dal misuratore — quindi zero bip e zero contesa — ma andava
attivata a mano con `?stt=locale`, e nessuno sul divano scrive query string.

Ora la resa del browser è un bivio, non una fine, e la decisione sta in un modulo puro:

- **`earsChoice.ts` (nuovo, testato coi numeri)** — quando il freno di `speech.ts` molla, si passa
  alla dettatura in casa se è percorribile (microfono acceso, strada locale non già morta in
  sessione); il dispositivo **se lo ricorda** (`localStorage`, chiave `ugo-ears`), così alla
  prossima accensione parte direttamente dalla strada che funziona invece di rifare il minuto di
  bip; se anche la strada in casa muore (501 o whisper muto) le orecchie si spengono e lo dicono —
  **niente ping-pong** fra due strade morte, in nessuna combinazione di ordine. `?stt=browser` è
  la via d'uscita diagnostica: forza il browser E cancella il ricordo (per quando un aggiornamento
  di sistema aggiusta il riconoscitore). Il default per un dispositivo sano resta byte per byte
  quello di prima: browser, zero cambiamenti.
- **`speech.ts`** — la resa porta il **motivo** al chiamante (`onGaveUp(why)`) e non compone più
  il messaggio finale: «orecchie spente» era una bugia nel caso in cui subito dopo si accende la
  dettatura in casa. Il freno, i verdetti e il registro a una riga per classe restano identici.
- **`main.ts`** — solo cablaggio: i due esiti di `EarsChoice` diventano righe di registro oneste
  («passo alla dettatura in casa» / «orecchie spente (un tocco riprova)») e stato del bottone.

### Il giro completo (regola 12)

- **BO** — nessuna modifica, e non serviva: `/v1/stt` esiste dal gruppo 13, il contratto non
  cambia, e sul deployment del proprietario la percezione c'è (`UGO_RECOGNITION_URL`), quindi il
  ponte risponde davvero;
- **`/admin`** — nessuna modifica, e non serviva: nessun dato ha cambiato forma, scope o nome; la
  scelta delle orecchie è stato locale del dispositivo, non del server;
- **FE** — `earsChoice.ts` + test, `speech.ts` + test aggiornati, `main.ts`,
  `documentation/04-troubleshooting/problemi-comuni.md`. **Il bundle del muso va ricostruito**:
  finché la versione in basso a destra non cambia, il telefono suona ancora i bip di prima.

Verificato qui: face typecheck + eslint `--max-warnings=0` + 182 unit (12 nuovi su `earsChoice`,
quelli del freno aggiornati al nuovo contratto) + build Vite. Resta da misurare sul telefono vero
la qualità della dettatura whisper in stanza (latenza e resa del cancello degli enunciati): è la
riga «giro `?stt=locale` su dispositivo» di §7, che questo cambiamento rende finalmente
raggiungibile senza query string.

## 6-quaterquadragies. Il chiosco nascondibile: il muso si riveste (ADR-096)

Redesign dell'HUD del muso, scelto dal proprietario su tre proposte a mockup («Aria» /
«Casa» / «Chiosco», canvas condiviso in sessione): la strada **Chiosco** — si legge
dall'altra parte della cucina — in variante **nascondibile**: nascosto, diventa la strada
Aria, solo la creatura e un dock di vetro. Dettagli e ragioni in `docs/ADR/096`.

Com'è fatto, in breve: **due stati per lo stesso markup**, commutati da `data-chrome` su
`#app`. Esteso: barra in alto (`UGO · umore` | `connesso · versione · Nascondi`) e comandi
in colonna a sinistra su desktop / a foglio inferiore su telefono, sezioni **Sensi** e
**Casa**, icone SVG inline al posto delle emoji, font Atkinson Hyperlegible **impacchettato
nel bundle** (`@fontsource`, stessa ragione di ADR-044: niente CDN). Nascosto: dock di vetro
coi gesti primari, umore a sussurro, ⌃ per riaprire — una sola porta, niente tre puntini.
La scelta è per dispositivo (`localStorage`, `ugo.hud.chrome`) e qualunque valore strano
degrada a esteso: mai comandi spariti per uno storage rotto. La logica sta in
`hudChrome.ts` (parte pura + cablaggio iniettato); la veste in `src/hud.css`; `index.html`
tiene solo il critico. Nessun controllo ha cambiato id, testid o listener; i pannelli
«detto» e «i tuoi dati» restano gemelli (ADR-090) nella veste nuova; «Dimentica» è l'unico
bottone rosso del muso.

Due agguati evitati e uno preso: (1) `#controls button` batteva in specificità il
`display: none` di grip e ⌃ — i selettori base dei due stati vanno tenuti a due id; (2) i
`textContent` che `main.ts` scrive su `btn-ears`/`btn-rec` cancellerebbero un'icona SVG
dentro il bottone — quei due restano bottoni di testo, di proposito; (3) gli E2E cliccavano
il canvas a (30,30), che ora è sotto la barra: spostati a (300,100), col perché nel commento.

### Il giro completo (regola 12)

- **BO** — nessuna modifica, e non serviva: nessuna rotta, nessun contratto, nessuno schema
  toccati; il redesign è interamente dentro `apps/face`;
- **`/admin`** — nessuna modifica, e non serviva: nessun dato ha cambiato forma, scope o
  nome; lo stato del chiosco è locale del dispositivo, il pannello non lo mostra né deve;
- **FE** — `index.html` (markup nuovo, solo critico inline), `src/hud.css` (nuovo),
  `src/hudChrome.ts` + test (nuovi), `main.ts` (cablaggio + etichette senza emoji),
  `voiceInvite.ts` (etichetta), E2E aggiornati (posizioni click) e due nuovi (nascondi/
  riapri con reload; foglio e presa su viewport telefono), `documentation/01` e `04`
  aggiornate ai posti nuovi dei comandi. **Il bundle del muso va ricostruito**: finché la
  versione — ora nella barra in alto — non cambia, i dispositivi vestono ancora il muso
  vecchio. `faceContracts.ts` non toccato.

Verificato qui: face typecheck + eslint `--max-warnings=0` + **199 unit** (3 nuovi su
`hudChrome`) + build Vite (font woff2 nel bundle) + **33/33 E2E** su infrastruttura reale
(Postgres/pgvector, MinIO, Ollama, soul da `dist/`, browser vero) — inclusi i due nuovi:
nascondi→dock→reload→resta nascosto→⌃ riapre, e foglio+presa su viewport 390×844. Build+lint
dell'intero monorepo verdi (21/21 task turbo); `pnpm audit` pulito sopra il MODERATE noto di
§7 (esbuild via drizzle-kit).

## 6-quinquequadragies. La visione che ricorda: lo sguardo, l'album, il nodo GPU

Il gruppo 22 del BACKLOG chiuso in un giro solo (ADR-121/122/123 + ADR-099 §7), su «fai
tutto» del proprietario. Nasce dalle tre domande di partenza: «cosa costava il PC rosso?»,
«fammi vedere gli scatti del parco», «scattaci una foto e mandala al gosino di nonno
Sandro».

**Lo sguardo che si ricorda (ADR-121).** «Ricordati questo» → **un frame, due occhi**: il
modello vision dice cos'era, tesseract legge le lettere, e insieme diventano una riga
`memories` in chiaro (ADR-091) ripescabile dal braccio lessicale. Prima i due percorsi non
si incrociavano mai — l'OCR vedeva solo il frame `fine`, il vision solo quello a 320px — e
nessuno dei due lasciava traccia: la risposta di «leggi» finiva fra i messaggi, la
ruminazione in `events`, e la sera «quanto costava?» non trovava niente. Zero token: come
ogni gesto, si risolve prima del provider.

**L'album (ADR-122).** Riapre il vincolo 1 di ADR-016 in forma stretta. Si scatta **solo su
gesto**; i pixel vivono cifrati con la DEK della casa in un bucket privato (`S3_BUCKET_PHOTOS`),
la didascalia in chiaro perché è come si ritrova; la **durata la sceglie il titolare** fra
0/6/12/24/48/72 ore, con `0` di default e il `check` nel database. `expires_at` si scrive
allo scatto e non si ricalcola: allungare non resuscita, accorciare vale dal prossimo.

Due cose imparate qui, e valgono oltre l'album:

1. **`no_vision` non toccava la pipeline della visione.** L'unico punto che lo leggeva
   davvero era `_guard()` in `ops/jobs/.../enrollment.py`, che protegge l'impronta
   biometrica — coerente finché nessun pixel si conservava, falso il giorno dell'album. Ora
   vale **a monte** (regola 9): il fotografo guarda i cancelli **prima** di chiedere il frame
   al corpo, e il test che conta pretende `shotsAsked === 0`. Verificato rosso spostando la
   guardia di tre righe.
2. **`no_vision` non portava via il volto già imparato.** `beingsService.update()` distruggeva
   la biometria su `isMinor` e `noAudio` ma non su `noVision`, e
   `destroyRecognition(beingId, "face")` esisteva già senza che nessuno la chiamasse: chiuso qui,
   con la prova verificata rossa.
3. **RLS non si applica al proprietario delle tabelle**, e da lì passano job, migrazioni e
   test. `AlbumService` si fidava solo del muro: `drop()` cancellava la foto della casa
   accanto. L'ha scoperto il test d'integrazione, connesso proprio come loro. Ora **ogni
   query nomina la casa** oltre a girare dentro `withAccount`.

**Il nodo GPU (ADR-123), predisposto e inerte.** `OLLAMA_GPU_URL` opzionale: assente (il
default) non cambia niente; presente, ci puntano vision, testo locale e l'anello di casa
della catena di chat — le tre cose che degradano da sole quando il modello tace. **Gli
embedding no, mai**: `embed()` è l'unico client locale che *lancia* invece di degradare, e
di là «tailnet giù» vorrebbe dire ricordi che non si scrivono. `gpuNode.test.ts` legge i
sorgenti e lo tiene vero (verificato rosso puntando l'embedder al nodo). Il muro è **solo la
tailnet**, perché Ollama non ha autenticazione e fra due macchine la rete Docker
`internal: true` non esiste più: scritto come vincolo, col controllo che conta — la curl da
**fuori** deve fallire.

**La cartolina con la foto (ADR-099 §7).** I pixel entrano nell'album di **chi riceve**,
ri-cifrati con la loro DEK, con la **loro** durata. Se il loro album è spento la cartolina
non parte affatto — né la foto né le parole: mezza cartolina è la sorpresa che chi riceve
non ha modo di notare. `ON DELETE SET NULL (photo_id)` scritto a mano, perché il `no action`
generato avrebbe fatto **bloccare la scadenza dalla cartolina stessa**, rendendo falsa la
durata promessa.

### Il giro completo (regola 12)

- **BO** — `packages/db`: `photos` (+ unique `(account_id, id)`), `accounts.photo_retention_hours`,
  `parcels.photo_id`; migrazioni **0054** (tabella e colonna), **0055** (RLS, `REVOKE UPDATE`:
  una foto non si modifica), **0056** (la cartolina con la foto, scritta a mano per il
  `SET NULL` per colonna). `apps/soul`: `sceneMemory`, `albumService`, `photographer`,
  `volition/album`, `routes/album`, gesti in `chatService`, verbi di audit, `OLLAMA_GPU_URL`
  e `gpuUrl`, capability `gpuNode`, `/health.ollamaGpu`. **L'export conosce `photos`**
  (metadata e `object_key`, mai i pixel — la scelta già fatta per `customer_documents`) e
  `parcels.photo_id`. `ops/jobs` non toccato: nessun vincolo nuovo tocca le sue fixture;
- **`/admin`** — pagina **«L'album»** (avvertenza sopra la tendina, durata, scatti con quanto
  gli resta, apri e butta; **nessun bottone «scatta»**, e c'è un test che lo pretende), la
  tendina **«Con una foto»** sulla cartolina, i controlli di `/health` con nomi leggibili
  invece delle chiavi tecniche. Ogni chiamata passa da `call()`, ogni id raggiunto esiste nel
  markup: `script.test.ts` lo esegue;
- **FE** — contratti `photo_ask` / `photo` / `show_photos` in `faceContracts.ts`, **distinti
  da `glimpse`** e su una casella `snapshot` separata nel gateway (uno sguardo si consuma,
  una foto si conserva: due destini, due nomi); cattura a 640px e striscia di foto sullo
  schermo (`photoStrip.ts`, parte pura testata + renderer, `textContent` mai `innerHTML`).
  **Il bundle del muso va ricostruito**, o i dispositivi restano al muso vecchio.

Verificato qui: `pnpm turbo build lint test` verde (30/30), **43 file di integrazione su
Postgres 16 + pgvector reale** (396 test) e **l'album intero su MinIO vero** — 10 test, fra
cui la prova che nel bucket c'è ciphertext e non una foto, che la scadenza porta via **il
file prima della riga**, e che una cartolina spedita ai vicini dura *settantadue* ore da
loro mentre da noi ne durava sei. `pnpm audit` pulito sopra il MODERATE noto di §7.

Nel farlo sono emersi due difetti non nostri, chiusi qui: un `expect(...).not.toContain("9.0")`
in `adminSurface` che collideva con gli **istanti ISO** (`…T09:06:19.006Z` contiene «9.0») —
verde di giorno, rosso a certe ore; e `startMinio()`/`startPostgres()` ora accettano un
server già acceso (`UGO_TEST_S3_URL`, `UGO_TEST_PG_URL`), che è come questi test hanno potuto
girare davvero in una sandbox senza Docker. Resta Zero-Mock: è lo stesso MinIO, acceso da
fuori.

## 6-novemquadragies. La CI era ferma da sette settimane, e nessuno lo sapeva

> Il salto di numero (da *quinquequadragies* a *novemquadragies*) non è un errore: *sexquadragies*,
> *septquadragies* e *octogies* esistono già, appese in coda al file dopo «Prossimi Passi» da altri
> giri. Questa sta al suo posto nella sequenza narrativa e prende il primo numero libero.

Il 20 ottobre, aprendo una PR di rinumerazione, la CI è risultata rossa su quattro job su sei. Il
dato che spiega tutto: **l'ultimo run su `main` era del 29 agosto.** Sette settimane senza una
corsa, quindi tre rotture maturate in silenzio e trovate tutte insieme.

**L'immagine MinIO non esiste più.** `minio/minio` su Docker Hub è stato **cancellato** l'11
settembre (l'API risponde `404 object not found`): MinIO aveva chiuso le immagini community
nell'ottobre 2025 e archiviato l'open source a febbraio 2026, e la cancellazione è il seguito.
Ogni test Zero-Mock che vuole un bucket moriva nel `beforeAll` — tre file in `soul`, 39 test in
`ops/jobs`. `quay.io/minio/minio`, che tutti indicano come destinazione, **non serve pull anonimi**
(401 col token anonimo in mano) e le sue immagini sono congelate.

Si è passati a `cgr.dev/chainguard/minio:latest`: MinIO **vero**, ricostruito e patchato,
scaricabile senza credenziali. Conta che sia vero e non un emulatore — `s3mock`, `s3proxy` e
LocalStack farebbero passare i test contro un'imitazione dell'API S3, che è ciò che la regola 1
vieta. Il costo è dichiarato nel commento del helper: in anonimo Chainguard offre solo `latest`,
quindi l'immagine si muove e questi test non sono riproducibili nel tempo come con un tag pinnato.

La riparazione ha portato `jobs` da «98 passati, 39 errori» a «137 passati, 6 falliti»: **33 test
che da settembre non girava nessuno**, e sei difetti veri che l'immagine mancante teneva nascosti.

**PyAV 19 ha rimosso un argomento che faster-whisper passa ancora.** Cinque dei sei:
`TypeError: open() got an unexpected keyword argument 'metadata_errors'`. `faster-whisper`
1.1–1.2.1 chiama `av.open(..., metadata_errors="ignore")`, PyAV 19.0.0 ha tolto quel parametro, e
`faster-whisper` dichiara `av>=11` senza tetto. Nessun fix upstream (ultima release ottobre 2025,
problema aperto), quindi il tetto sta da noi: `"av<19"`. **Misurato, entrambi i lati, su Python
3.12 come la CI**: con 19.0.1 la chiamata solleva quel TypeError, con 18.1.0 l'argomento è
accettato — la prova al contrario, che dimostra la diagnosi invece di assumerla.

**`setup-android@v3` installava un pacchetto SDK morto.** `Failed to find package 'tools'`,
deprecato da anni: `packages: ''` e il job supera il setup.

**E l'audit era diventato un muro.** Da «1 moderate» di agosto a **75 vulnerabilità, 4 critical e
37 high**, senza che nessuno toccasse il lockfile: le advisory si aggiungono da sole. La più grave
era una RCE non autenticata in `next`, cioè in `apps/reception` — la sola risorsa con un dominio
pubblico (runbook §2.7). Chiuse aggiornando quattro dirette (`next`, `fastify`,
`@capacitor/android`, `@modelcontextprotocol/sdk`, tutte dentro i caret esistenti) e vincolando
sette transitivi con `pnpm.overrides`. Esito: **0 critical, 0 high**, 14 moderate residue, e la CI
blocca su `--audit-level high`.

Due cose imparate, oltre ai numeri. La prima: **una CI che non gira non è una CI verde**, e sette
settimane sono bastate perché tre pezzi si rompessero da soli — tutti fuori dal nostro codice. La
seconda: la metà Python di questo guaio esiste perché `ops/jobs` **non ha un lockfile**, e quello
resta aperto in §7, perché è una decisione di toolchain e non si prende in coda a un giro di patch.

### Il giro completo (regola 12)

- **BO** — `ops/jobs/pyproject.toml` (il tetto su `av`), `ops/jobs/tests/conftest.py` e
  `tests/factories/src/minio.helper.ts` (l'immagine, tenuta uguale fra i due lati),
  `.github/workflows/ci.yml`, `package.json` (gli override) e i quattro `package.json` aggiornati.
  Nessun codice applicativo toccato: nessun aggiornamento l'ha richiesto;
- **`/admin`** — nessuna modifica, e non serviva: nessun dato ha cambiato forma, scope o nome;
- **FE** — nessuna modifica al codice; `apps/face` e `apps/face-android` hanno però dipendenze
  aggiornate (`@capacitor/android`, `undici`, `@grpc/grpc-js`, `@xmldom/xmldom`,
  `source-map-js`), quindi **il bundle del muso e l'APK vanno ricostruiti**.

Verificato: `turbo build lint test` 33/33 a cache vuota; 82 test d'integrazione su Postgres reale
dopo il salto di Fastify (`rlsRoutes` 31, `tenancy` 15, `ties` 15, `adminSurface` 12,
`albumGates` 9); `pnpm audit --audit-level high` pulito. In CI: `integration`, `e2e`,
`android shell` e `docker images build` verdi già prima del giro sulle dipendenze.

## 6-quinquagies. Due segnalazioni dal campo: il dock che copriva il pannello, e i minuti di silenzio

Due righe dal proprietario, il 25 ottobre, a distanza di pochi minuti: «UI inutilizzabile» con uno
screenshot, e «non parla, non sento nulla per interi minuti». Cause indipendenti, nessuna delle due
di stile.

**Il dock sopra il pannello.** Nello screenshot il dock di vetro galleggia sull'intestazione del
registro: «Cosa è stato detto» tagliato a «Cosa è», «chiudi» mezzo coperto. Non era una svista di
qualche pixel, era la geometria — sul telefono i pannelli (`#log`, `#mydata`) sono fogli a
`bottom: 0` e **anche** i comandi stanno in basso, foglio da esteso e dock a 26px dal fondo da
nascosto, e `#hud` nel markup viene dopo i pannelli, quindi dipinge sopra senza che nessuno
l'abbia deciso. Misurato in Chromium a 390×844: dock a y 752-818, pannello da 766 — i 52px coperti
erano esattamente l'intestazione. Da esteso era peggio dello screenshot: il foglio è alto 274px e
un registro vuoto (78px) gli finiva sotto **intero**.

Chiuso completando un meccanismo che esisteva a metà: `logPanel` scriveva già `data-log` su `#app`
(serviva solo a spegnere la nuvoletta), `myData` non scriveva niente. Adesso lo scrivono entrambi, e
una regola CSS toglie di mezzo i comandi e la riga di stato finché un pannello è aperto — sul
telefono sempre, su desktop solo il dock, perché là la colonna sta a sinistra e i pannelli a destra
e portarla via sarebbe rompere un posto per sistemarne un altro. Il nuovo e2e misura i
**rettangoli** e non la visibilità: nello screenshot erano visibili tutti e due, ed è il punto.

**I minuti di silenzio, e perché nessun test li aveva presi.** Non c'era un bug. C'erano due
attese, in due file diversi, entrambe difendibili da sole, **in sequenza sulla strada della stessa
risposta**: il giudice dell'astensione (ADR-107) sul client locale condiviso, che nasce con 45
secondi di pazienza, e l'anello di casa della catena, con 30. Settantacinque secondi per frase — e
`ChatChain.queue` serializza, quindi tre frasi facevano minuti. I 45 secondi sono giusti dove sono
nati (sogno, iniziativa, cantastorie: nessuno aspetta); i 30 erano la misura di un modello su GPU.
Il guasto stava nel fatto che **nessuno li sommava**, su una strada dove la somma è l'unica cosa
che conta — la stessa famiglia della giunzione di ADR-045.

Deciso dal proprietario (ADR-124): **OpenRouter parla per primo**, la voce di casa **spenta** finché
non c'è il nodo GPU di ADR-123. Fatto: ordine della catena ribaltato e anello locale diventato
opzionale (assente non vuol dire «ha fallito» — non viene sfiorato), tetto di un anello intermedio
da 30 a 12 secondi, `UGO_CHAT_LOCAL_FIRST` **ritirata con fail-fast al boot** invece che ignorata in
silenzio, e il giudice con un client suo a 2,5 secondi — si può perché fallisce **aperto**
(`readVerdict(undefined) === true`), quindi un giudice in ritardo lascia rispondere invece di far
dire «non lo so».

E soprattutto: **esiste una guardia che somma** (`apps/soul/src/chatLatency.test.ts`), verificata
rossa contro l'assetto vecchio, dove dichiara **80 secondi** contro i 20 ammessi.

Il giro completo: **BO** fatto (catena, env, montaggio, giudice, `.env.example`, runbook); **FE**
fatto (il flag mancante e la regola); **`/admin`** non serviva e si può dire perché — il pannello
non mostra niente della catena di chat, `localUp` alimenta solo la ruminazione e il riassunto delle
ricerche — ma una conseguenza va detta: con ogni risposta che esce di casa la riga del budget in
`/admin` comincia a muoversi per davvero, e `UGO_DAILY_BUDGET_USD` sta a 0,5 $/giorno di default.

Verificato: `turbo build lint test` 33/33 (527 test in `soul`, 156 nel muso), `chatChain` 11 test
su Postgres reale, `adminSurface` 12, la geometria misurata in Chromium in tutti e quattro i casi
(due stati del chiosco × due pannelli) più il controllo che il desktop non sia stato toccato. Gli
e2e completi e i test d'integrazione che vogliono Docker non girano in questo container: li corre
la CI.

**Tre HIGH nuove, chiuse per strada.** `pnpm audit` è tornato a segnalare tre vulnerabilità alte
che il 20 ottobre non c'erano — avvisi pubblicati nei cinque giorni successivi, nessuno legato a
queste modifiche: `vite` (8.2.1 → 8.3.5), `zod` (4.4.3 → 4.6.7, memoria esaurita su collezioni
sovradimensionate — e zod sta a ogni confine, quindi il bump è stato rivalidato su tutto) e
`body-parser` via `@modelcontextprotocol/sdk > express`, chiusa con un override
(`body-parser@<2.4.0`). Entrambi i caret in `package.json` già ammettevano le versioni corrette:
era il lockfile a essere fermo. Il lockfile è stato **riletto**, non creduto sulla parola — la
lezione del 20 ottobre, quando pnpm disse «Done» tenendo le versioni vulnerabili. Dopo: 0
critical, 0 high, 16 moderate.

**Resta da fare, e non è lavoro di codice**: la chiave OpenRouter sul server (senza, la chat va
diretta ad Anthropic: niente si rompe, manca l'anello davanti), e **il bundle del muso va
ricostruito**, perché soul serve il muso già costruito e la regola CSS non arriva sul dispositivo
finché il bundle non si rifà.

## 7. Debito tecnico e rischi aperti

| Voce | Impatto | Piano |
|---|---|---|
| **`/v1/diagnostics` non è mai stata collegata in produzione** (trovato 2026-11-09): `index.ts` non passa l'opzione `diagnostics` a `buildServer`, quindi la rotta esiste solo nei test, e la voce «provider» del catalogo non riceveva mai il modello | Medio: la diagnostica centralizzata non è raggiungibile sul server vero | Collegarla in `index.ts` col modello di ADR-125, in un passo suo |
| **Restano doppi di test non di rete** dopo ADR-125: `vexa-stub` (riunioni), il server GitHub locale (customerKnowledge), il server della percezione/Piper nel test TTS, `batch_stub` (Ollama del sogno, Python), il giudice `alwaysNo` (chat) e `idleEmbedder`/`idleLocal` (adminSurface) | Medio: contrari alla preferenza del proprietario («mai stub»), anche se non riguardano il fornitore dei modelli | Uno per volta, contro l'istanza vera dove esiste |
| **OpenRouter è un punto unico di guasto** per la parola (ADR-125) | Medio: senza OpenRouter UGO tace, salvo la voce di casa accesa | La voce di casa come soccorso, col tetto di un anello su OpenRouter quando è accesa |
| **`buildDynamicSystem` (chat e reception) e `loadHistory` sono private** | Basso: il contenuto del blocco dinamico si verifica solo dal comportamento del modello | Esportarle come funzioni pure e dar loro unit test |
| 16 MODERATE residue al 25 ottobre (fra cui esbuild via drizzle-kit, dev-only) | Basso: la CI blocca su HIGH/CRITICAL, e di quelle non ne resta nessuna | Rivedere al prossimo giro di aggiornamenti; non vale un bump forzato oggi |
| **Dieci override tengono in piedi la sicurezza dei transitivi** (`package.json`, `pnpm.overrides`) | Medio, e di natura diversa dalle altre voci: un override è un vincolo che nessuno rilegge. Il giorno che un genitore si aggiorna da solo, il nostro resta e congela una versione senza che niente lo segnali | Al prossimo giro: togliere quelli il cui genitore ha recuperato, invece di accumularne altri. La chiave porta il range vulnerabile, quindi si capisce cosa proteggeva |
| **`av<19` in `ops/jobs/pyproject.toml`** | Medio: è un tetto su una dipendenza di una dipendenza, messo perché `faster-whisper` dichiara `av>=11` e passa ancora `metadata_errors`, che PyAV 19 ha rimosso | Si toglie quando faster-whisper esce con la chiamata corretta (ultima release ottobre 2025, problema aperto). Misurato su Python 3.12 entrambi i lati: 19.0.1 rompe, 18.1.0 no |
| **Nessun lockfile Python** in `ops/jobs` | Medio, ed è la causa STRUTTURALE del punto sopra: con `faster-whisper>=1.1` e nessun lock, la CI installa l'ultima di tutto e un cambio a monte arriva senza preavviso | Decisione di toolchain, non di sicurezza: `uv.lock` o `pip-compile`. Da prendere a parte, non in coda a un giro di patch |
| Python 3.11 nell'ambiente vs 3.12 in spec | Nullo fino a Fase 3 | Pin 3.12 nel Dockerfile di `ops/jobs` |
| Chiave dati e database sulla stessa macchina (ADR-017) | La cifratura a riposo copre backup/snapshot/dump, non root sul server vivo | Copia offline di `UGO_DATA_KEY` obbligatoria (runbook §1.7); un KMS ha senso solo se il ferro diventa più di uno |
| ~~Il recency del re-rank seppellisce i ricordi vecchi~~ | — | **Chiuso** da ADR-021 (§6-duodecies): τ per `kind` |
| **I fatti scavalcano gli episodi** (§6-duodecies) | Medio: una domanda su un episodio riceve cinque fatti. Conseguenza misurata di ADR-021 | Riapre la *forma* della formula, non i suoi valori: la recency moltiplicativa non è confrontabile fra tipi. Da valutare col banco quando si tocca il ranking la prossima volta |
| **Il recupero non sa tacere** (§6-terdecies) | A una domanda senza risposta UGO riceve comunque ricordi irrilevanti nel prompt | **Non risolvibile con una soglia**: misurato in ADR-022, le bande di similarità con e senza risposta si sovrappongono. Serve un criterio relativo, una verifica del modello, o un embedder che separi meglio |
| **`diary_entries.text` in chiaro a riposo** (dichiarato in ADR-079) | Medio: è la pagina più intima che UGO scriva, e la cifratura a riposo di CLAUDE.md regola 6 nomina trascrizioni e messaggi, non il diario | Non è un difetto introdotto: è così dal primo giorno, e `DiaryService` legge già chiaro **e** ciphertext, quindi il giorno che si decide di cifrare basta cambiare chi scrive (`reflect.py`, che ha già `crypto.py`) più una migrazione che non può girare senza la chiave — ed è quel pezzo, non il lettore, il lavoro vero |
| **`memories.text` in chiaro con un indice che ne dipende** (ADR-022) | Cifrare i ricordi non sarebbe più una migrazione di colonna: sarebbe rinunciare alla ricerca lessicale | Impegno consapevole rispetto a CLAUDE.md regola 6. `messages` e `transcript_segments` restano ciphertext e fuori dalla ricerca ibrida |
| ~~…ma tre scrittori cifrano lo stesso, e il risultato è due difetti diversi~~ | — | **Chiuso** da ADR-091, e per strada i difetti da due sono diventati **cinque**: il peggiore era che **l'oblio non redigeva dentro le righe cifrate** (il nome cancellato restava lì, riapribile con la chiave di casa, e l'audit diceva che era andata bene), e il più assurdo che **il lascito di una creatura normale usciva vuoto**. Ora si scrive in chiaro come vuole ADR-022, l'oblio apre prima di cercare, `ugo ricordi in-chiaro` converte il pregresso, e una guardia sui sorgenti impedisce a un quarto scrittore di rifarlo |
| **drizzle-kit non genera `CREATE TYPE` per un enum nuovo** (§6-quindecies) | Una migrazione che sembra corretta fallisce sul database vero | Aggiunto a mano nella `0009`, con la nota nel file. Seconda trappola dopo l'ordinamento delle FK composte (ADR-019): le migrazioni generate vanno **sempre** provate contro Postgres, mai lette e basta |
| **La normalizzazione dei tipi simmetrici vive in due lingue** (ADR-024) | Una regola sola, scritta in TypeScript (`BeingsService.link`) e in Python (`entities.py`) | Il check constraint `relations_symmetric_normalized` è la rete sotto entrambe. Da unificare se nasce un terzo scrittore |
| ~~Encoder vocale MFCC, non neurale~~ | **Molto peggio di quanto scritto qui**: misurato, FAR 60% alla soglia in produzione | **Misurato e sostituito** da ADR-042 (ECAPA-TDNN, EER 0,63%). Resta da innestare in produzione insieme alla soglia calibrata |
| ~~Perimetro biometrico non formalizzato~~ | — | **Chiuso** da ADR-045, e non poteva restare aperto: 192 e 512 dimensioni sono molto più identificanti dei 24 di prima |
| Guscio Android: **deciso, non ancora costruito** | Il corpo di casa gira come PWA installata (sufficiente nel dock); **il corpo in giro non può ancora registrare a schermo spento** | ADR-018 **accettato**, adozione in due tempi: Tempo 1 (PWA + wake lock) fatto; Tempo 2 (APK Capacitor) quando si apre davvero la Fase 4. Serve la toolchain Android, non verificabile nella CI attuale |
| Wake word senza asset del modello (~40 MB) | Interfaccia pronta, riconoscimento non attivo | Vendorizzare Vosk small-it sul device (validazione Fase 2 on-device) |
| MediaPipe non ancora innestato in `FaceLocator` | Gaze resta sul fallback puntatore dove manca `FaceDetector` | Validare col Nothing 3a Pro e vendorizzare BlazeFace |
| Ollama nel compose non ha i modelli pullati al primo avvio | Chat → errore embeddings finché `nomic-embed-text` non è presente | `docker compose exec ollama ollama pull nomic-embed-text` (post-deploy step nel runbook Coolify) |
| Cache hit reale non verificabile senza chiave API | Solo la *disciplina* è verificata (posizione/stabilità blocchi) | Al primo deploy: 2 chiamate reali e verifica `cache_read_input_tokens` nel ledger |
| Firmware Nano 33 IoT accantonato | OLED umore / relè / eventi ambiente assenti | Decisione del proprietario (2026-08-07): riprendere su richiesta; ACL MQTT già pronte |
| `Webgl3dFace` importato staticamente | Un dispositivo che usa il fallback 2D scarica lo stesso i 138 kB di three.js | Import dinamico in `createFace`, che diventa asincrono: piccolo, ma tocca l'ordine di avvio di `main.ts` |
| Batteria del corpo 3D mai misurata | È il vincolo della Fase 4, e nessun numero lo copre | Una giornata sul 3a Pro; il fallback 2D è già lì se il numero è brutto |
| ~~**RLS e caduta dei DEFAULT** su `gosino_id`~~ | — | **Caduti** (§6-duovicies): `0014` toglie il ripiego a diciannove colonne, e cinque servizi hanno smesso di dichiarare l'esemplare facoltativo. Resta il solo `DATABASE_URL_APP`, riga qui sotto |
| ~~RLS è presente e inerte in produzione~~ (ADR-048/062) | — | **Conversione COMPLETA (2026-08-19, PR #87–#91)**: 27 file di rotte su `inAccount`, il mercato sul ruolo `ugo_market` (ADR-097), i runtime sulla connessione della casa (ADR-098), la reception col token che si risolve fuori e il cliente dentro (0050), i job Python che dichiarano la casa per ogni giro. Il censimento è a **25 casi** su server intero con `ugo_app` vero. **Accenderla in produzione è runbook §8-bis** (password di `ugo_app` + `DATABASE_URL_APP` + giro di fumo), reversibile togliendo la variabile — la mossa giusta è farlo alla reinstallazione da zero, col muro acceso dal primo giorno |
| **`households` e `access_tokens` restano leggibili al ruolo applicativo** | Sono le tabelle che *stabiliscono* lo scope, quindi non possono già conoscerlo: lì l'isolamento è applicativo e non del database | Dichiarato in ADR-048 §7. Ciò che vi si legge sono SHA-256 e una DEK avvolta sotto la KEK, che il processo ha comunque (ADR-017) |
| **Il backup è ancora uno per tutto il database** | `pg_dump` non filtra per riga, e ADR-019 §164 vuole un backup per famiglia | Proposta non ancora implementata: tenere il dump come disaster recovery e aggiungere un export logico per casa (che è ciò che il GDPR chiede davvero, la portabilità) |
| ~~**Il sogno è ancora uno per tutta la casa**~~ | — | **Chiuso**: `run_dream` cicla sugli esemplari, i marcatori portano il gosino, e l'igiene non fonde più attraverso il confine (§6-vicies-semel) |
| ~~Due esemplari **sullo stesso schermo**~~ | — | **Chiuso** da ADR-036: un dispositivo incarna una **stanza**, e ci vede tutti quelli che ci vivono |
| **Il registro del corpo è in chiaro** (ADR-038) | 80 righe di conversazione nel `localStorage` del dispositivo, fuori da ogni garanzia di cifratura | Consapevole e dichiarato: tetto corto, per stanza, «svuota» in un clic. Cifrarlo richiederebbe una chiave sul chiosco, cioè spostare il problema |
| ~~UGO non sa chi ha davanti in chat~~ | — | **Chiuso** da ADR-045: l'audio viaggia con la frase, `ugo-percezione` identifica, il `beingId` entra in `chat.handle` |
| ~~`no_vision` non fermava l'arruolamento del volto~~ | Era **in produzione**: chi aveva detto «non guardarmi» sarebbe stato arruolato col volto | **Chiuso** da ADR-057: la modalità è un argomento obbligatorio di `_guard`, e il test usa un encoder che solleva se viene chiamato — così prova che il rifiuto arriva *prima* del calcolo |
| ~~Le correzioni finivano sempre sul più anziano~~ | Con due gosini, dire a uno che urla correggeva l'altro | **Chiuso**: `?gosino=`, e con più d'uno un 400 invece di un'ipotesi |
| **Impronte biometriche di chi non ha acconsentito** (ADR-057) | Scelta consapevole del proprietario: il debito resta finché esistono impronte, ma le garanzie adesso girano da sole | Cifrate, cancellabili una per una, distrutte dall'oblio, pagina di `/documentation`, e **retention 30 giorni mantenuta dal sogno** (§6-duotricies): il passo `enroll` le espelle ogni notte con riga di audit. La rotta resta per dimostrarla a mano |
| ~~La voce dopo il volto è a metà~~ (ADR-057) | — | **Chiuso** (§6-duotricies): il claim apre desiderio + finestra di 30 minuti, il chiosco registra e manda `voice_sample`, soul accetta solo dentro la finestra e la consuma al primo campione |
| **`used_prop` è un evento che la creatura si procura da sé** (ADR-056) | È l'unico anello chiuso del sistema: il corpo sceglie di andare sul cuscino e genera l'evento che lo ricompensa | Il `ceiling` lo chiude, e i test lo dimostrano (un arrivo, non uno per fotogramma). Da riguardare se un giorno gli arredi diventassero molti: otto per stanza è anche un limite di sicurezza, non solo di estetica |
| **La batteria del corpo 3D peggiora ancora** | Pavimento, fondale, nebbia e fino a otto arredi in più per fotogramma | Portable mode spegne la stanza per prima. Il numero però continua a non esistere: è la stessa riga di sopra, adesso più urgente |
| **Il giro completo del riconoscimento non è provato end-to-end** (ADR-045) | I pezzi sono misurati e testati, il giro con audio vero attraverso il servizio vero no: richiede l'immagine da 2 GB costruita e i pesi montati | **Ha già fatto danno**: il corpo spediva al ritmo del microfono e non a 16 kHz, quindi ogni frase col microfono acceso sforava il tetto del contratto e UGO non rispondeva (§6-duovicies). Nessun test copriva la giunzione, perché ogni pezzo era corretto da solo. Da fare al primo deploy, con due voci di casa arruolate |
| **Il rilevamento del volto non è provato su un volto vero** (ADR-044) | Verificato che la pipeline si apre e gira; su un volto no | Serve un dispositivo vero: qui non ci sono né ffmpeg né un corpus di volti per una camera finta credibile |
| **Rinominare una stanza non si può** (ADR-039) | Con `location_label` denormalizzato costerebbe un aggiornamento in due punti | Non è stato chiesto. È il giorno in cui la chiave esterna `room_id` va riconsiderata, e non prima |
| **Più gosini in una stanza senza copertura e2e** | Il caso a due creature è verificato a mano, non in CI: il setup non gira in questa sandbox | Un `beforeAll` che fa nascere due gosini nella stessa stanza e apre `?stanza=`; da fare quando l'e2e torna eseguibile in locale |
| `came_home` non produce niente di visibile | Un'uscita non lascia un ricordo di dov'è stato | Il sogno legge già quegli eventi: è il posto naturale |
| **Sa cominciare, non sa declinare** | Teso o esausto risponde comunque, sempre, subito: l'unica cosa che lo zittisce è il budget esaurito, che è il rifiuto di un contabile | Il passo gemello di ADR-027: risposta più corta, o dopo, o un grugnito — con interruttore del proprietario |
| **Un solo ciclo di iniziativa** per tutto soul | Con più gosini in casa due creature parlerebbero addosso l'una all'altra | Per esemplare, insieme ad ADR-019 fase 3. `SolitudeMonitor` e `IdleConsolidation` ora almeno appartengono a un esemplare invece di leggere l'intero database |
| Stato faccia di soul **per processo**, non per connessione | Due schede aperte si vedono lo stesso stato; gli e2e devono ordinarsi (`z-body.e2e.spec.ts`) | Diventa reale con più corpi per casa (ADR-019 fase 3): lì lo stato va per esemplare |
| ~~Caccia ai difetti del 2026-08-16: 36 candidati~~ | — | **Chiusa il 2026-08-17** in otto commit tematici (gruppo 19 del BACKLOG): scope multi-tenant su trascrizioni/ricerca/arruolamento, XSS di stanza e di feed, CORS, `/debug/chat`, budget guard TOCTOU e sconto batch, clip vocali non cancellati, paginazione S3, password di `pg_dump`, dettatura locale morta, microfono che non si spegneva, timeout sulla percezione, cinque indici (migrazione 0027), env del compose. **Restano due righe**: il refactor dei file oltre le 200 righe (sotto), e `used_prop.who`, che alla verifica non era un difetto |
| **Il giro completo dei fix non è provato end-to-end** | Le correzioni del 2026-08-17 sono verificate con tipi, lint, build e unit puri; i test di integrazione (Testcontainers) e gli e2e (Playwright) non girano in questa sandbox — nessun runtime container | Da eseguire al primo deploy, in particolare `transcripts.integration.test.ts` (il confine fra due case), la migrazione 0027 contro Postgres vero, e il giro `?stt=locale` su dispositivo. Il bundle del muso va ricostruito: soul lo serve già costruito |
| **File oltre le 200 righe, insert `messages` duplicato quattro volte** | `chatService.ts` (455 righe) e `apps/face/src/main.ts` (829): un campo nuovo su `messages` dimenticato in una delle quattro strade rompe in produzione, e tre su quattro resterebbero verdi | Regola 10. Lasciato fuori dal lotto di fix di proposito: è un refactor, e mescolarlo alle correzioni avrebbe reso illeggibili entrambi |
| **`/v1/volition/enabled` è un interruttore di processo** (visto durante §6-quadragies) | Spegnere «comincia lui» dal pannello spegne l'iniziativa di TUTTE le case e di tutti gli esemplari: `initiative.set()` è stato di processo, senza `gosino_id` né `household_id` | Oggi con una casa è indistinguibile dal giusto; diventa reale col vicinato. Serve un ADR (stato per esemplare, come il resto di ADR-027) prima di toccarlo — non un fix al volo dal pannello |
| ~~L'oblio di un cliente non ha né rotta né bottone~~ | — | **Chiuso** da ADR-093: `DELETE /v1/customers/:id` col nome scritto, bucket svuotato **prima** del database (riprovabile da qualunque punto muoia), 409 con la ragione se l'oblio non può essere completo, verbo d'audit `customer_forgotten`, bottone nel pannello accanto ad «Archivia» |

## 8. Prossimo passo operativo

Il software delle Fasi 0–5 e l'intero backlog di consolidamento sono completi. Le prossime mosse:

1. ~~Decisioni ADR~~ — **accettate e implementate** (ADR-012: `psyche_baselines` + deriva umore
   ±0.02 clampata; ADR-013: voce in stanza via corpo di casa come interim).
2. ~~Runbook Coolify~~ — **generato**: [`OPS_COOLIFY.md`](./OPS_COOLIFY.md); mancano solo i valori
   dei placeholder angolari (elenco chiesto al proprietario).
3. ~~Primo deploy~~ — **fatto** (proprietario, 2026-08-11), con pochi dati veri a bordo: una
   ventina di scambi di conversazione; per come è andato il primo tentativo, §6-decies. Restano da chiudere sul server vivo: cache-hit reale, pull
   dei modelli, cron del sogno, stack Vexa + Meet di prova. **Conseguenza operativa**: le migrazioni
   di schema non girano più su un database vuoto. Costano ancora poco a questo volume, e la finestra
   per i cambi strutturali (fra i quali la caduta dei `DEFAULT` del gruppo 5) non resterà aperta.
4. **Per accendere l'album** (ADR-122): creare il bucket `S3_BUCKET_PHOTOS` accanto a quello
   dell'audio, **ricostruire il bundle del muso**, e poi — dal pannello, non da psql — scegliere
   la durata. Finché la durata resta su «non si tengono», il resto è inerte per costruzione.
   Il nodo GPU (ADR-123) è predisposto ma nessuno l'ha comprato: senza `OLLAMA_GPU_URL` tutto
   gira come prima, e le didascalie sono quelle che una CPU sa dare.
5. **Col telefono**: installare la PWA (runbook §10), STT/TTS reali, MediaPipe/camera, Vosk wake
   word. Il guscio Capacitor (ADR-018 Tempo 2) parte quando serve registrare a schermo spento.
6. **Fase 6 — Gusci**: sessione dedicata; il proprietario ha già dei design da una sessione chat
   precedente, da integrare in `hardware/shell/` con `params.py` e coupon di calibrazione.
7. ~~Backlog gruppi B/C/D~~ — **chiusi** (§6-ter).
7. ~~Fondamenta del branco~~ — **chiuse** (§6-quater): schema, enrollment vocale e prompt.
   Restano da fare, dopo il deploy: popolare il branco reale, fare l'enrollment delle voci di casa,
   e documentare in `/documentation` le funzioni una volta che l'utente potrà usarle davvero.

8. **Gruppo 5 del backlog — il vicinato**: i tre punti strutturali di ADR-019 fase 2 sono
   **chiusi** (§6-vicies-semel), e il primo pezzo della fase 3 con loro. In ordine, quel che
   resta di quel gruppo:
   - ~~**caduta dei `DEFAULT`**~~ — **fatta** (§6-duovicies), migrazione `0014`. Era il punto
     con la scadenza;
   - **`withHousehold` per richiesta, poi `DATABASE_URL_APP`** — il resto del tempo 2, e non è
     un passo di runbook ma una decisione architetturale: oggi `withHousehold` esiste e non lo
     chiama nessuno, quindi il cambio di ruolo renderebbe soul muto invece che isolato. Ordine:
     un ADR sulla transazione per richiesta, il codice, e **solo dopo** sul server creare
     `ugo_app`, dargli una password e spostare le connessioni di soul e dei job. Finché quel
     passo non è fatto, RLS non protegge niente in produzione;
   - ~~**audit log**~~ — **fatto** (§6-quatervicies, ADR-049). Resta aperto un seguito piccolo:
     una vista in sola lettura nel pannello, perché oggi il giornale si legge solo dal database;
   - ~~**selettore di casa nel pannello e `ugo casa nuova`**~~ — **fatto** (§6-sexvicies);
   - ~~**lingua e fuso dalla casa**~~ — **fatto** (§6-septvicies, ADR-050). Resta fuori, e
     dichiarato: il muso usa `it-IT` fisso in `speech.ts`, e le stringhe italiane della psiche
     sono identità e non interfaccia;
   - ~~**il genoma pilota il carattere**~~ — **fatto** (§6-quinvicies): baseline seminate,
     `maxWords` e persona in chat, cursori del corpo già arrivati da `026f1bb`;
   - **backup per famiglia**: `pg_dump` non filtra per riga (§7).

Non è più vero che «non resta software da scrivere»: quella frase valeva prima dell'analisi
competitiva del 2026-08-10, che ha prodotto [`BACKLOG.md`](./BACKLOG.md) e circa venticinque punti
aperti. Resta vero che le **validazioni** delle fasi 2/4/5 richiedono hardware o rete reale — il
telefono, il guscio, lo stack Vexa.

## Prossimi Passi

- **Il lavoro deciso e non ancora fatto: [`BACKLOG.md`](./BACKLOG.md)** — un punto per commit,
  un gruppo per pull request
- Manuale per chi usa UGO: [`documentation/index.md`](../documentation/index.md)
- Architettura e razionale delle scelte: [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- Specifica completa e fonte di verità: [`PROGETTO.md`](./PROGETTO.md)

## 6-sexquadragies. Il journal torna a 60 e ADR-113 si completa — la CI risale

Il merge `0fc7beb` (22/08) aveva risolto il conflitto di `packages/db/drizzle/meta/_journal.json`
tenendo i tag dell'album (`…l-album`, `…l-album-rls`, `…la-cartolina-con-la-foto`) e buttando
quelli del ramo casa (`…i-documenti-di-casa`, `…il-gioco-in-corso`, `…i-luoghi-dell-account`)
**senza rinominare i file**: il journal dichiarava 57 migrazioni mentre la cartella ne aveva 60,
e i tre numeri duplicati significavano che `house_documents`, `places` e `rooms.place_id` **non
venivano mai creati**. `integration` (`expected 57 to be 60`, `column "place_id" does not exist`)
e `e2e` (`relation "places"/"house_documents" does not exist`) erano rossi **anche su main**, e
nell'e2e che guardava il vecchio mondo.

Fix: i tre numeri 0054/0055/0056 tornano ai tre file di casa (con i loro timestamp), l'album
scala a 0057/0058/0059 (timestamp conservati), e lo schema `accounts` perde `lat`/`lon`/`place`
che ADR-113 aveva già spostato su `places` ma che un lato del merge aveva riportato dentro — il
codice (weather, places) leggeva già da `places`. Con Postgres reale: **59/59** integration verdi.

In più, il 2026-08-28 (PR #115):
- `0060_event-source-peer`: la branch aggiungeva `"peer"` a `EVENT_SOURCES` ma mancava la
  migrazione che estende l'enum Postgres, e l'insert `cultural_gene_received` moriva con
  `invalid input value for enum event_source: "peer"` (12 test rossi). Come 0021 per `reception`.
- ADR-112: il gioco dei numeri era cablato solo nei runtime e l'`handle` chiamava sempre
  `searchMemories` prima di ogni mossa — «giochiamo?» moriva sull'embedder (test: 3/4 rossi).
  Ora vive accanto a spinte/lettura, prima del retrieval, zero token, segreto mai vicino
  all'embedding.
- ADR-108 era stato vittima del refactor casa→account: il blocco «Riferisci» era uscito da
  `buildDynamicSystem` senza aggiornare il test che lo cercava in `system[2]`. Ripristinato
  `reporting` e il suo blocco.
- Genoma: i tre geni culturali (Orizzonti 1+4) portano la lettura dei geni da 15 a 18 — il test
  che li contava a mano ora dichiara 18.

La PR #115 è stata **mergiata su main** (`8981e8b`); tutti i 6 job CI verdi, e anche su main
(l'unico rosso residuo era il benchmark `memoryBench` ADR-107, **flaky** — `perse` 3/9 contro
tetto `< 3` — passato al rerun senza toccare nulla).

## 6-septquadragies. Stabilizzazione post cantiere-B: sicurezza, biometria a monte, WS e cache

Il 2026-08-28, dopo il merge del cantiere-B, il giro completo di bug-hunting (backend, frontend,
test) ha prodotto questi interventi, tutti con test verde su istanze reali:

- **`/v1/events` non ammette più le fonti interne**: il contratto condiviso
  (`eventRequestSchema`) accettava `EVENT_SOURCES` intero, quindi anche `peer` e `reception` —
  scritture interne e certificate — potevano essere dichiarate da un frame del corpo senza
  token. Ora `BODY_EVENT_SOURCES` (le 5 sensoriali) è il dominio della rotta; `peer`/`reception`
  restano solo dove i servizi interni le scrivono.
- **Biometria davvero "a monte"**: `voiceAskOpen` ora rifiuta minori e opt-out audio PRIMA del
  deposito (stessa promessa di `storeVoiceSample`/`openVoiceAsk`), chiudendo il percorso del
  chiosco. Test integration dedicato: un minore/opt-out a finestra forzata non finisce MAI nel
  bucket.
- **WebSocket del kiosk**: guard doppio-socket (niente secondo filo se uno è `CONNECTING`/`OPEN`),
  flush periodico della coda (5000 ms) e **watchdog zombie** (60 s senza frame → chiude e
  riconnette): è il sintomo madre dell'ADR-045, il kiosk non resta più «connesso» con UGO muto.
  Coperto da unit test con un WebSocket finto.
- **Sensori**: `devicemotion` e sensore di luce ora si RIMUOVONO davvero a orecchie spente
  (`stopMotion`/`stopLight` dentro `stopMicrophone`), e `awake.release()` libera il wake lock
  quando le orecchie si spengono. «Orecchie spente» vuol dire spente, come prima da solo.
- **PWA/caching**: `index.html` servita `no-cache, no-store` e `/assets/*` `immutable` — il check
  version del muso può finalmente scoprire le build nuove, che finora una cache intermedia poteva
  tenere vecchie per sempre.
- **Test**: chiuso il buco di copertura sul trasferimento orizzontale dei geni culturali
  (evento `peer` + `trait_sets` version+1 con `mutationNote`); il benchmark del giudice
  ADR-107 non è più un semaforo sul modello quantizzato (tetto `perse` a 4 con margine, la
  misura continua a stampare).
- **Migrazioni**: il `when` di `0060_event-source-peer` era anacronistico (più piccolo di 0059):
  corretto per tenere il journal monotono.

## 6-octogies. Fix operativi ed evolutive: tetti, sveglie, dialetto, SW, grafo vivo

Il 2026-08-29, il giro «fix operativi ed evolutive» ha portato, sul ramo
`feat/fase-9-ops-evolutive`:

**Binario A — operatività (fix)**
- **RLS**: la scelta dell'utenza applicativa (`appDatabaseUrl`) è ora una funzione
  testata a tre vie (scelto / owner / stringa vuota); il flip resta come runbook §8-bis.
- **Tetti**: `bodyLimit` espliciti su `/v1/chat` (2MB), `/v1/events` (64KB), `/v1/tts`
  (64KB), `/v1/stt` (1MB); rimossi due byte NUL storici in `tts.ts`.
- **Desideri**: la ruminazione non riempie più la coda — oltre 5 pending da una
  sorgente generativa trattiene la domanda (test integration).
- **Sveglia del sogno**: a fine notte (o in errore) il sogno scrive l'audit
  `dream_completed`/`dream_failed` per casa; un audit fallito non spegne il sogno.
- **Prune di famiglia**: `_prune_family` pagina oltre le 1000 chiavi, e il
  retention di 30 giorni torna a valere davvero (unit test).

**Binario B — evolutive**
- **Service worker del muso**: HTML sempre dal network, asset hashati dalla cache;
  il confronto di versione resta vero anche offline (niente notifiche: attende).
- **Grafo della memoria esplorabile**: un click su un nodo racconta i suoi vicini.
- **Metro per la dettatura locale**: nella guida, i quattro numeri (ritardo,
  batteria, qualità, ripresa) per promuovere `?stt=locale` a default.

**Binario C — idee**
- **ADR-120**: le evolutive senza precedenti (assenza, lettera al futuro, sogno
  che disegna, diplomatico di famiglia, memoria federata) raccolte in Proposta.
- **Banco di prova aperto**: `README.md` d'uso e di contribuzione.
- **Lessico della casa**: nuovo passo del sogno `dialect` che impara (mai
  configura) le parole ricorrenti dei transcript — zero modelli, una memoria
  `preference` per notte al massimo.

Verifiche: build/lint/typecheck 33/33, db 59/59, rumination+peer 21/21, test
Python scheduler/family_backup/dialect 17/17 (locali).

## 6-unoctogies. OpenRouter unico varco e la voce dal corpo (ADR-125, ADR-126)

Direttive del proprietario (2026-11-09): «ElevenLabs tramite OpenRouter, sempre, è la nostra
base»; la chat «deve andare su OpenRouter anche lei, e non deve passare da Anthropic», con
DeepSeek V4; «la voce è un'identità di un gosino»; «mai mock o stub».

**Misurato prima di scrivere** (chiamate vere): DeepSeek V4 Flash col ragionamento acceso
risponde **vuoto** (57 token su 60 spesi a pensare) → si spegne; fra i 14 fornitori del
modello ci sono DeepSeek, Baidu, SiliconFlow, StreamLake → elenco chiuso; il prefisso fisso di
UGO (~1.045 token) va in cache su **DeepInfra e Azure** (seconda chiamata ÷4), non su Parasail e
DigitalOcean → ordine `DeepInfra, Azure, Parasail, DigitalOcean`; il tag `[excited]` passa a
ElevenLabs senza essere pronunciato (ritrascritto); 18 voci accettate per nome, misurate da 215
Hz (`river`) a 119 Hz (`will`).

| Cosa | Dove |
|---|---|
| Forma della richiesta come funzione pura (§5.5, fornitori, ragionamento spento) | `packages/memory/src/chatRequest.ts` + 11 unit test |
| `LlmClient` su OpenRouter, costo dichiarato sul ledger, `timeoutMs` | `packages/memory/src/llmClient.ts` |
| Catena accorciata: OpenRouter → voce di casa come soccorso | `packages/memory/src/chatChain.ts` |
| Voce ElevenLabs via OpenRouter, listino vivo per carattere | `packages/memory/src/ttsClient.ts` |
| Umore → tag audio | `packages/memory/src/voiceTags.ts` + unit test |
| Voce dal corpo (`chonk` ¾, `snout` ¼) su 18 voci misurate | `packages/psyche/src/voice.ts` + 7 unit test |
| Variabili ritirate che fermano il boot | `apps/soul/src/config/env.ts`, `ops/jobs/src/ugo_jobs/config.py` |
| Ripiego del sogno via OpenRouter | `ops/jobs/src/ugo_jobs/batch.py` |
| Stub LLM rimosso; chiave di test obbligatoria | `tests/factories/src/openrouter.helper.ts`; CI col secret `OPENROUTER_API_KEY` |

**Giro regola 12.** **BO**: tutto quanto sopra, più i test Python (`ops/jobs/tests`) e le
fixture del ledger passate a `openrouter`. **`/admin`**: nessuna modifica, e non serviva — il
pannello mostra la spesa dal ledger senza nomi di fornitore, e la voce non ha (né deve avere)
un'impostazione: regola 13. **FE**: nessuna modifica — il muso manda ancora `{text, mood}` a
`/v1/tts` e riceve mp3; il contratto non è cambiato, quindi **nessun bundle da ricostruire**.

**Verifiche** (2026-11-09): `pnpm turbo build typecheck lint test` 45/45 (soul 540, face 156,
psyche 92, face-body 88, memory 71, shared 54, prompts 11, reception 3); integrazione su
Postgres + Ollama + OpenRouter veri: memory 16/16, soul 7 file del gruppo voce/WS/tenancy
105/105, chat+chatGroup+lifeday 21/21, reception+customerKnowledge+meetings 36/36 (due giri di
fila); job Python `test_batch_fallback` 6/6; e2e reception 6/6. **Non eseguiti in questo
ambiente** (MinIO non scaricabile): `audio.integration`, e2e del muso — compilano e passano il
lint, girano in CI. `pnpm audit`: 22 MODERATE, zero HIGH/CRITICAL.

**Da fare fuori dal codice**: secret `OPENROUTER_API_KEY` su GitHub (senza, la CI dei test è
rossa); su Coolify `OPENROUTER_API_KEY` su soul e jobs, e togliere `ANTHROPIC_API_KEY`,
`UGO_CHAT_MODEL`, `OPENAI_API_KEY`, `UGO_TTS_*` (altrimenti il boot si ferma, apposta).

## 6-duooctogies. UGO raggiungibile dal web (ADR-127)

Direttiva del proprietario (2026-11-09): «UGO diventa raggiungibile da web, per pura necessità».
Dominio previsto `https://ugo.omeganodes.ai`; Tailscale resta possibile ma non è più l'unico muro.

| Cosa | Dove |
|---|---|
| Muro su `/v1/*` e sul socket, con la riga d'audit di ogni rifiuto | `routes/guard.ts` (`registerTokenWall`) |
| Elenco unico delle porte aperte, CSP, CORS, cookie, limite tentativi, AASA | `services/webSecurity.ts` + 34 unit test |
| Codice di abbinamento e link via email (solo hash, uso singolo, scadenza) | `services/deviceAccess.ts`, `routes/deviceAccess.ts` |
| Email via Resend | `services/resendMailer.ts` |
| Tabelle `pairing_codes`, `login_links` | `packages/db/src/schema/device-access.ts`, migrazione 0061 |
| Variabili `UGO_PUBLIC_URL`, `UGO_TRUST_PROXY`, `UGO_ALLOWED_ORIGINS`, `UGO_APPLE_APP_IDS`, `UGO_OWNER_EMAIL`, `RESEND_API_KEY`, `EMAIL_FROM` | `config/env.ts` (email: tutte o nessuna) |

**La migrazione 0061.** `drizzle-kit generate` ripeteva tabelle e colonne che esistono già: lo
snapshot era rimasto indietro rispetto alle 0057–0060 scritte a mano. Verificato su un database
migrato da zero quali oggetti c'erano; la 0061 è ridotta alle due tabelle nuove e lo snapshot
generato ora riallinea drizzle (`drizzle-kit generate` successivo: «No schema changes»).

**Giro regola 12.** **BO**: tutto quanto sopra; nessun job Python toccato, e non serviva (i job non
parlano HTTP con soul). **`/admin`**: sezione «Abbina un dispositivo» (`POST /v1/pairing-codes`
via `call()`), i dispositivi compaiono e si revocano fra «Le chiavi di casa» che esistevano già
(ADR-100); `script.test.ts` verde. **FE**: `apps/face/src/deviceKey.ts` (la chiave su ogni
chiamata verso soul, mai su un upload firmato; il 401 apre la schermata), `pairingScreen.ts` e il
markup `#pair-overlay` («Fammi entrare»: codice o email; `?pair=` precompila, `?login=` entra da
solo — sono i link universali dell'app), `VITE_SOUL_URL` per la build dell'app. **Il bundle del
muso va ricostruito al deploy.**

**Verifiche**: `pnpm turbo build typecheck lint test` 45/45 (soul 582, face 165); intera suite d'integrazione di soul: 65/71 file verdi, i 6 rossi spiegati — 4 file che vogliono MinIO (non scaricabile qui: `cgr.dev` vietato, preesistente), `rooms` aggiornato (leggere le stanze ora vuole una chiave) e poi verde, `faceWs` in timeout sotto carico e verde rilanciato da solo (due volte); `publicAccess.integration` 14/14 su Postgres
vero (muro, query solo sul socket, porte aperte, intestazioni, CORS, abbinamento, scadenza,
revoca, solo admin, limite per IP, email a 202 per tutti, cookie, redeem dell'app). Il link via
email è provato fino alla chiamata a Resend: senza `RESEND_API_KEY` in questo ambiente l'invio
vero non è stato eseguito. Gli e2e del muso non girano qui (MinIO non scaricabile).

**Restano**: informativa e termini (`documentation/05-legale/`) hanno i campi del titolare da
compilare; passkey come porta successiva (ADR-127, alternative).

## 6-teroctogies. Il gosino al telefono (ADR-128)

Il lato UGO del contratto C4 con Omega HQ: HQ tiene Twilio, il numero, la regola «soldi e
reclami → una persona» e l'avviso AI Act; per ogni turno chiama `POST /v1/phone/turn` col segreto
dedicato `UGO_PHONE_TOKEN`. Parla l'esemplare più anziano di `UGO_PHONE_ACCOUNT_ID`, con le
regole della reception e mai coi ricordi di casa; il cliente della reception si riconosce
dall'email (`customers.contact_email_hash`, HMAC con chiave derivata da `UGO_DATA_KEY`) e riceve
la stessa risposta che avrebbe per iscritto. Voce del gosino via OpenRouter (ADR-125/126), mp3 in
memoria dieci minuti dietro URL firmato (`GET /v1/phone/audio/:id`). `[PASSA]` o un modello che
non risponde → `handover: true`. Deviazione dichiarata dal contratto: `audioUrl` è `null` quando la
voce non arriva, e HQ dice il testo con la sua.

| Cosa | Dove |
|---|---|
| Canale `phone` (120 token, regole della reception nel prefisso cached) | `packages/memory/src/chatRequest.ts` |
| Tabella `phone_calls` (solo numeri, CallSid come SHA-256, RLS) + `customers.contact_email_hash` | `packages/db/src/schema/phone.ts`, `drizzle/0061` |
| Firma degli URL, impronte, segno di passaggio | `apps/soul/src/services/phone/phoneCrypto.ts` + 12 unit test |
| Memoria breve (audio 10 min, contesto dello sconosciuto 30 min, mai su disco) | `apps/soul/src/services/phone/phoneMemory.ts` |
| Il turno | `apps/soul/src/services/phone/phoneService.ts`, `phoneCalls.ts` |
| Le rotte | `apps/soul/src/routes/phone.ts` |
| Canale e istruzione opzionali, costo restituito | `apps/soul/src/services/reception/customerChatService.ts` |

**Giro regola 12.** **BO**: tutto sopra, migrazione `0061` (lo snapshot di drizzle era rimasto
indietro dopo 0055 e 0057-0060 scritte a mano: il diff è stato potato alle sole modifiche di
questo ADR e lo snapshot nuovo riallinea il resto). **`/admin`**: pagina «Clienti» — sezione «Le
chiamate» (ultime 30, solo numeri) e, nel dettaglio di un cliente, «Al telefono» per dargli
l'email con cui lo si riconosce (si mostra solo SE c'è). **FE**: non riguardato — il muso non
telefona.

**Verifiche**: unit soul (phone 12, env +5), memory `chatRequest` 13; integrazione su Postgres +
OpenRouter veri: `phone.integration` 7/7 per due giri (401, 400, risposta parlata con mp3 vero da
URL firmato e riga di soli numeri, URL alterato/scaduto 403, handover quando il modello non
risponde, cliente riconosciuto coi turni cifrati, pannello senza parole); `schema.integration`
11/11 (migrazione su Postgres pulito, RLS su `phone_calls`); `reception.integration` 23/23 in due
giri — in un terzo giro il test del digest è caduto una volta perché il modello vero non ha citato
il commit: instabilità del test, non della modifica.
## 6-quateroctogies. Il guscio iOS e Mac (ADR-130)

Direttiva del proprietario (2026-11-09): «prima su iOS e macOS, così riesco a testarlo».
`apps/face-ios`: Capacitor 7.6 col template ufficiale **Swift Package Manager**, generato con
`cap add ios --packagemanager SPM` (gira anche su Linux; solo il passo `pod install` del primo
`add` fallisce, ed è irrilevante con SPM). `appId ai.omeganodes.ugo`, team `8UH44UM49Z`,
entitlements push + `applinks:ugo.omeganodes.ai`, `SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD`, `arm64`
(con `armv7` del template i Mac Apple Silicon non l'avrebbero installata), permessi in italiano
per microfono, fotocamera e riconoscimento vocale, nessuna modalità in background.

**Il muso si carica dal soul** (`server.url = https://ugo.omeganodes.ai`): stessa origine del
browser, quindi niente chiave di build per il server, niente CORS, e il muso si aggiorna col deploy.

**Verificato senza Mac**: `cap sync ios` sincronizza davvero il pacchetto SPM;
`check_shell.py` legge identità, firma, permessi, dominio e Mac dai file veri, ed è stato visto
fallire su una configurazione sbagliata. Nuovo job CI `ios shell (config, no Xcode)`. **Da
verificare sul Mac**: compilazione, firma automatica, avvio, permessi a runtime, TestFlight
(passi in `apps/face-ios/README.md`).

Giro regola 12: **BO** non riguardato (il soul pubblico e l'abbinamento sono di un altro passo,
C1); **`/admin`** non riguardato; **FE** nessuna modifica a `apps/face/src` — il muso gira com'è,
e nessun bundle da ricostruire per questo passo.

## 6-quinquoctogies. La dettatura da scrivania: UGO Dettatura per Mac (ADR-129)

Direttiva del proprietario: «una soluzione tipo Wispr Flow, nostra, integrata coi nostri sistemi,
che possa anche rispondere». Fatta come **app satellite** in `apps/dictation-mac` (Tauri v2, Rust),
fuori dal workspace pnpm (nessun `package.json`: turbo non la vede, e non deve).

| Cosa | Dove |
|---|---|
| Audio → mono 16 kHz PCM16, tagli nei silenzi sotto gli 11 s, mai code < 0,8 s | `src-tauri/src/audio.rs` + 7 test |
| Richieste e risposte di soul (`/v1/stt`, `/v1/pair`, `/v1/chat` canale `api`, `/v1/tts`) | `src-tauri/src/protocol.rs` + 7 test |
| Impostazioni (https obbligatorio, scorciatoie ⌃⌥D / ⌃⌥R, modalità) | `src-tauri/src/config.rs` + 4 test |
| Microfono in un thread suo (`cpal::Stream` non è `Send` su macOS) | `src-tauri/src/capture.rs` |
| Incolla con ripristino degli appunti (testo e immagine), ripiego «solo appunti» senza Accessibilità | `src-tauri/src/insert.rs` |
| Token nel Portachiavi; un 401 lo cancella e riapre l'abbinamento | `src-tauri/src/keychain.rs`, `flow.rs` |
| CI su runner macOS: fmt, clippy `-D warnings`, test, build release | `.github/workflows/dictation-mac.yml` |

**Giro regola 12.** **BO**: nessuna rotta nuova — l'app usa `/v1/stt`, `/v1/chat`, `/v1/tts` come
sono, più `/v1/pair` del contratto di UGO pubblico (in costruzione su un altro ramo: finché non
c'è, l'abbinamento risponde «UGO non è raggiungibile» o un codice inatteso). **`/admin`**: la
sezione «Dispositivi» col codice di abbinamento appartiene al lavoro di UGO pubblico, non a questo.
**FE**: il muso non è toccato.

**Verifiche** (2026-11-09, Linux): `cargo build`, `cargo test` 20/20, `cargo clippy --all-targets
-- -D warnings` pulito, `cargo fmt --check`. **Non verificato qui**: il build macOS (lo fa la CI
`dictation-mac.yml`), e a mano sul Mac microfono, Portachiavi, Accessibilità, incolla reale e
notarizzazione. L'icona è provvisoria (`icons/icon.png`): va sostituita e rigenerata con
`cargo tauri icon` prima della prima distribuzione.

## 6-sexoctogies. La CI sui nostri runner (ADR-0167 della PaaS)

- **Fatto**: i job Linux di `ci.yml` girano su `${{ vars.CI_RUNNER || 'ubuntu-latest' }}`.
  Con la variabile d'organizzazione `CI_RUNNER=omega-ci` vanno sui runner nostri
  (macchina Hetzner dedicata, un container effimero con Docker proprio per ogni job,
  installazione in `paas-omega-space/infra/scripts/11-ci-runner.sh`); senza, restano
  su GitHub come prima. Motivo: i minuti gratuiti finiscono prima del mese e la CI
  si ferma.
- **Resta su GitHub**: `dictation-mac.yml` (serve un Mac).
- **Da sapere**: sui runner effimeri la cache dei modelli Ollama in `~/.ugo-ollama`
  riparte da `actions/cache` a ogni job, come sui runner di GitHub.

## 6-septoctogies. «A casa tua» (UGOMKT-10): decisioni prese, codice non ancora scritto (ADR-132)

- **Fatto (MKT-10.0, 2026-11-23)**: [ADR-132](./ADR/132-a-casa-tua.md) — tre decisioni del
  proprietario. (1) l'export per portare a casa è un **trasloco**: la copia ospitata si
  congeda solo dopo la prima conversazione locale riuscita; la «copia di sicurezza» è una
  biforcazione dichiarata, e il suo schema ha un ADR suo in MKT-10.5. (2) installazione =
  **kit Compose + procedura guidata `/setup` nel browser**, con uno **spike a tempo** sul
  pacchetto nativo senza container. (3) **Linux mini-PC, Windows e macOS insieme**.
  Fornitore invariato: OpenRouter (ADR-125/131), chiave dell'utente, mai nell'archivio.
- **Non fatto**: nessuna riga di codice, nessuna migrazione, nessun test nuovo. I task
  10.1–10.10 sono nel BACKLOG (gruppo 21).
- **Aperto, in attesa del proprietario** (default di lavoro in ADR-132): modelli locali,
  formula «niente canone» coi costi OpenRouter, **licenza del runtime (nel repo non c'è
  nessun `LICENSE`)**, controllo aggiornamenti.
- **Da correggere in MKT-10.9**: `il-confidente-inviolabile.md` dice che il trasloco «non è un
  bottone» e parla di una «voce di casa» eliminata da ADR-131.
- **Giro regola 12**: BO, `/admin`, FE — nessuna modifica in questo passo (solo documenti).

- **Fatto (MKT-10.2, 2026-11-23)**: il **formato `.ugosoul` v1**, specifica in
  [`FORMATO_UGOSOUL.md`](./FORMATO_UGOSOUL.md) e implementazione in
  `packages/shared/src/soulArchive/` (scrittore e lettore in streaming, manifesto Zod,
  politica di compatibilità, codice di recupero). Zero dipendenze nuove. **67 test**, cifratura
  vera: andata e ritorno, frase sbagliata, bit invertiti, troncamenti, chunk scambiati, header
  alterato (visibile solo all'AAD — verificato togliendolo), archivi **ostili ma cifrati bene**
  (`../`, percorsi assoluti, nomi fuori whitelist, digest falsi), tetti, costo di produzione del
  KDF. `tsc`, `eslint --max-warnings=0`, build e l'intera suite di `@ugo/shared` (121) verdi.
  **Decisione presa strada facendo**: niente tar — contenitore nostro, senza percorsi né
  compressione (emendamento in ADR-132 §4).
- **Non fatto in 10.2**: quali tabelle e colonne entrano (10.3), l'importatore (10.5), vettori di
  prova per un secondo lettore. `container.test.ts` supera le 200 righe (261): è un file di test,
  da spezzare se cresce ancora.
- **Giro regola 12**: BO — nuovo codice in `packages/shared` (nessuna rotta, nessun consumatore
  ancora); `/admin` e FE — nessuna modifica, e non serviva: niente di visibile cambia finché
  10.3/10.4 non lo collegano. Nessun rilascio del muso.

- **Fatto (MKT-10.3, 2026-11-23)**: lo **scrittore dell'archivio** — `apps/soul/src/services/soulExport/`
  (`exportSoulArchive(db, deps, request, sink)`), più `latestMigrationTag()` in `@ugo/db` (la
  versione dello schema scritta nel manifesto, letta dal journal di drizzle). Tabelle e colonne
  **scoperte dal database**, classificate da una policy esplicita (`policyTables.ts`, una voce per
  tabella, motivo in italiano per ogni esclusione); lettura con cursore in **una transazione
  `REPEATABLE READ` di sola lettura** con la casa dichiarata a RLS; testi decifrati con un
  portachiavi (master, casa, creatura) e **fail-closed**: cifrato che nessuna chiave apre, o
  cifrato in colonna «in chiaro», o tabella/colonna opaca non classificata → l'export si ferma.
  Il manifesto porta `omissions[]` con **conteggi esatti** (colonna opzionale aggiunta allo
  schema in `@ugo/shared`). Documentato in `FORMATO_UGOSOUL.md` §10.
- **Verifiche**: 11 unit (`rowCrypto`) + 8 (`policy`) + **17 d'integrazione** su Postgres vero
  (tre chiavi, due case, due creature, 1.300 righe su più batch del cursore, rifiuti, rete di
  sicurezza, policy contro il catalogo reale). Mutazioni provate: tolto il filtro di casa → 3 test
  rossi; fatta uscire la chiave privata di firma → 2 rossi. `tsc`, `eslint --max-warnings=0` verdi.
  **Trovati dai test, non da me**: `access_tokens` ha 2 righe, non 1 (fondare una casa conia un
  token); `house_documents` ha `s3_key`, non `object_key` (e il piano ora **si ferma** se una
  colonna-media dichiarata non esiste, invece di tacere); `account_ties`/`parcels` si legano alla
  casa con `from_`/`to_account_id` (campo `accountColumns` nella policy).
- **Ambiente**: Docker Hub non rispondeva (nemmeno `mirror.gcr.io`), quindi i test d'integrazione
  sono girati su un **Postgres 18 + pgvector** locale (container usa-e-getta, `UGO_TEST_PG_URL`);
  la CI usa pg16. Da rieseguire su pg16 prima di chiudere il gruppo.
- **Non fatto in 10.3**: la rotta/pulsante (10.4), l'importatore e il rimappaggio di
  `account_id`/`parent_gosino_id` (10.5), i byte dei file. Decisioni nuove in ADR-132: voce 8
  (chiavi d'identità del gosino, fuori per ora) e voce 9 (perimetro di default).
- **Giro regola 12**: BO — nuovo servizio, senza rotte né chiamanti ancora; `/admin` e FE —
  nessuna modifica, e non serviva (niente di visibile cambia finché 10.4 non lo collega).

- **Fatto (MKT-10.4, 2026-11-23)**: la **superficie dell'export** — rotte, pannello e muso — **spenta di
  default** (`UGO_SOUL_EXPORT=off`, come la ruminazione): finché importatore e installazione non esistono
  (10.5–10.7) un bottone per un file che nessuno sa aprire promette più di quanto si mantiene.
  - **BO** — `GET /v1/privacy/soul-export/options` e `POST /v1/privacy/soul-export`
    (`routes/soulExport.ts`), solo per chi amministra. Si **rifiuta prima del primo byte** (creatura
    non della casa o congedata → 404 come una che non c'è; nome non scritto → 422; più di 3
    all'ora per casa o due insieme → 429): da lì in poi un errore **taglia** il file, e un file
    tagliato non si apre mai. Streaming con backpressure. La **frase di recupero** (24 caratteri,
    120 bit) esce una volta sola in `x-ugo-recovery-code`; o una frase scelta (≥12). Verbo d'audit
    nuovo `soul_export` (id della creatura, mai nome, frase o contenuto).
  - **`/admin`** — blocco «Porta la tua anima a casa» in **I dati**: tendina della creatura (nasce
    vuota: «va il default» è l'errore di §6-quadragies), nome da scrivere, trasloco/copia; il
    blocco **non compare** se la funzione è spenta (404). `call()` guadagna `{ raw: true }` per i
    file e resta l'unico varco (`scoped()` intatto: `script.test.ts` lo esegue).
  - **FE (muso)** — blocco dentro «I tuoi dati» (`soulExportPanel.ts`, `names.ts`): compare solo se la
    rotta esiste, token digitato lì per lì, codice di recupero **mostrato una volta e cancellato alla
    chiusura**. Giunzione senza contratto nuovo: il muso deduce lo stato da 404/401·403/200, e un
    test d'integrazione lato soul **fissa** quei tre stati (ADR-045: le due metà restano verdi da sole).
  - **Il muso va ricostruito**: il blocco arriva sul dispositivo solo col nuovo bundle (soul lo serve
    già costruito). Limite dichiarato: nelle shell Capacitor il download di un file può non partire.
- **Verifiche**: 10 unit (guardie) + 14 d'integrazione della rotta + 1 nuovo sul pannello (`script.test.ts`) +
  9 sul muso. Mutazioni provate: nome non controllato → 3 test rossi; creatura non della casa
  accettata → 1 rosso. **Trovato dai test**: l'audit «ok» si scriveva *dopo* la chiusura del flusso
  (la risposta poteva finire prima della sua riga) — ora prima dell'ultimo byte; e un mio test
  dell'audit non controllava lo status e aveva esercitato un 429 senza accorgersene.
- **Non verificato**: gli e2e Playwright (muso e pannello) non sono stati eseguiti qui (servono browser
  e soul costruito); i test d'integrazione sono girati su **pg18** (Docker Hub irraggiungibile), la CI usa pg16.
- **Aperto**: le due decisioni di policy (chiavi d'identità, perimetro) restano ai default di ADR-132;
  tre test unit di soul e `dockerWorkspace.test.ts` falliscono su Windows per i separatori di
  percorso (preesistente, non toccato).

- **Fatto (MKT-10.5, 2026-11-23)**: l'**importatore** — `apps/soul/src/services/soulImport/`
  (`importSoulArchive`, `inspectSoulArchive`). Specifica in `FORMATO_UGOSOUL.md` §11; decisioni in
  ADR-132 §6. **Nessun cambio di schema.**
  - **Una transazione, si conferma a lettura finita**: il record d'integrità sta in fondo, quindi un
    archivio manomesso o tagliato dopo che metà casa è già dentro **non lascia niente** (rollback fino al
    seme). Tabelle in ordine di chiavi esterne (lo scrittore le ordina), lette in streaming, inserite a
    lotti con `jsonb_populate_recordset` (array, bytea, timestamp, vettori convertiti dalle funzioni di
    input di Postgres, senza codice per tipo).
  - **Stessi id**: la creatura che arriva è la stessa. Testi **ricifrati con la chiave locale** (provato
    con due master diverse: con la vecchia non si aprono), ricordi in chiaro (ADR-091), chiavi dati nuove
    per casa e creatura, **nessun diritto di fondare o allevare** (regola 14), chiave di firma pubblica sì,
    privata no.
  - **Riferimenti che l'archivio non porta** → NULL o riga saltata, e **il rapporto lo dice**; un cucciolo
    esportato senza genitore perde il certificato di nascita (`births`) — dichiarato, non nascosto.
  - **Anteprima** prima di scrivere, con una **stima** del costo dei vettori (non un preventivo).
- **Scoperte dei test, non della lettura**: (1) **ogni database migrato non è vuoto** — c'è già
  `casa-prime`, `ugo-prime`, una stanza e un luogo: «vuoto» è ora «solo il seme», che si sostituisce;
  (2) un archivio di prova stava in **un solo chunk**, quindi «manomesso a metà import» non esercitava
  mai la scrittura parziale: ora lo scrittore accetta la dimensione del chunk (solo test) e l'asserzione
  `> 4 chunk` lo impone; (3) una tabella *vuota* con vettore obbligatorio non deve rifiutare.
- **Verifiche**: 22 unit (`prepareRow`, `lines`) + 6 (`order`) + **25 d'integrazione** su database veri
  (export → import in un DB con altra master → re-export identico riga per riga). Mutazioni provate
  (tutte rosse): testi non ricifrati; archivio che concede il diritto di fondare; niente guardia «la casa
  prima»; **commit del parziale su errore** (6 rossi — è la prova che il rollback regge).
- **NON verificato**: i vettori sul **fornitore vero** — `soulImportEmbeddings.integration.test.ts` esiste,
  compila, ed è scritto per **richiedere** `OPENROUTER_API_KEY` (convenzione ADR-125: niente skip) ma qui
  la chiave non c'era, quindi non è mai girato; il giro intero va rieseguito in CI. Anche: pg18 invece di
  pg16 (Docker Hub irraggiungibile).
- **Non fatto**: il **congedo della creatura nella casa ospitante** dopo la conferma (10.5b: l'altra metà
  del «trasloco»), l'importazione da UI (10.6 la collega), `ugo import`. Il chiamante deve usare una
  connessione che veda tutte le case (proprietario del database).
- **Giro regola 12**: BO — nuovo servizio, senza rotte né chiamanti; `/admin` e FE — nessuna modifica, e
  non serviva (l'importazione si fa dal `/setup` di 10.6, che ancora non esiste).
- **Fatto (MKT-10.6, 2026-11-23)**: la **procedura guidata** — `apps/soul/src/home/` (nuovo): `secrets.ts` (chiave
  maestra e segreto interno che NASCONO qui, chiave OpenRouter dell'utente: file 0600, scrittura atomica),
  `guard.ts` (gettone di setup per avvio, solo host locali contro il DNS rebinding, stessa origine, blocco dopo
  10 frasi sbagliate), `setupService.ts` (stati `fresh` / `needs-key` / `ready`; carica → ispeziona → installa;
  una operazione per volta), `setupRoutes.ts` + `setupPage.ts` (pagina in italiano, CSP `default-src 'self'`,
  nessuno script in linea, chiave in un campo a sola scrittura), `main.ts` (ingresso: `pnpm --filter soul
  start:home`). A installazione finita il setup si spegne e parte il runtime di sempre **senza riavviare**,
  con i segreti letti dai file (i file vincono sulle variabili: la chiave maestra è quella con cui l'archivio
  è stato ricifrato). La chiave dell'utente si scrive **dopo** il commit dell'import, mai prima: un archivio
  rifiutato non lascia né casa né chiave.
- **Prove (MKT-10.6)**: `homeSetup.integration.test.ts` (12, Postgres vero, server vero, file veri; verdi su
  Docker/pg16): gettone, host, origine, blocco, flusso completo, chiave pulita ai bordi e mai restituita né
  nei log/audit né negli altri file, carattere invisibile rifiutato, manomissione senza residui, tetto di
  dimensione, `needs-key`, segreti stabili. Mutazioni: gettone non controllato → rosso; chiave scritta prima
  dell'import → rosso. **Fumo reale** (fuori dai test): `main.ts` contro un Postgres 16 vuoto → upload,
  ispezione, installazione via HTTP → `/setup` sparisce (404), `/health` 200, il token proprietario legge la
  creatura importata, senza token 401.
- **Non fatto in 10.6**: i **job senza S3** (→ 10.7, col kit); il percorso con vettori veri dal `/setup`
  (il test `soulImportEmbeddings` richiede `OPENROUTER_API_KEY` e non è stato eseguito); nessuna prova
  della pagina in un browser vero (Playwright): il suo JS è provato solo come testo servito con CSP; il
  controllo della validità della chiave presso OpenRouter prima dell'installazione (si scopre al primo
  vettore, o alla prima parola); `ugo import` da riga di comando. Il gettone di setup va sulla console:
  portarlo nel link è compito del lanciatore (10.7).
- **Giro regola 12 (10.6)**: BO — fatto (sopra). `/admin` — nessuna modifica e non serviva: in modalità locale
  il pannello è quello di sempre e si entra col token proprietario che il setup mostra una volta. FE
  (`apps/face`) — nessuna modifica, non serviva: il muso non conosce il setup; **ma** il token proprietario
  si copia a mano nel muso finché 10.7 non lo passa dal lanciatore.
- **Fatto (MKT-10.7, 2026-11-23)**: il **kit** — `ops/home/`: `compose.yml` (Postgres+pgvector su rete interna
  senza porte sull'host; soul su `127.0.0.1:3000`, `cap_drop ALL`, `no-new-privileges`, comando `dist/home/main.js`,
  volume `ugo-home` per i segreti), lanciatori `start.sh` (Linux/macOS), `Avvia UGO.command` (macOS), `Avvia UGO.bat` +
  `start.ps1` (Windows), `README.md` per chi lo riceve. I lanciatori controllano Docker (assente / spento, con parole
  da non tecnici), generano la password del database la prima volta in `.env` (0600, mai nel repo), costruiscono o
  avviano, aspettano il link **con il gettone di setup** letto dai log di soul e aprono il browser lì; a casa già
  installata aprono la radice. `soul.Dockerfile`: crea `/data` di proprietà di `node` (l'immagine ospitata non cambia
  altrimenti).
- **Job senza S3**: il kit **non include i job Python** (backup, ingestione, documenti): nulla del percorso locale li richiede, e
  l'S3 resta spento (già opzionale). Il backup locale è 10.8.
- **Costruzione dell'immagine (10.7, chiusa in 10.10)**: i primi tentativi fallivano per la rete e poi per un difetto vero: **non c'era nessun `.dockerignore`**, quindi `COPY packages/*` portava nell'immagine i `node_modules` della macchina di chi costruisce (su Windows: giunzioni che coprivano quelli del contenitore → `typescript` introvabile). Aggiunto `ops/docker/soul.Dockerfile.dockerignore` (`**/node_modules`, `**/dist`, `.git`, `.env*`); su una checkout pulita (CI) non cambia nulla. Scoperta: `docker compose --build` fallisce su Docker Desktop recente (Bake non legge fuori dalla cartella) → i lanciatori usano `docker build`.
- **Non fatto in 10.7**: immagine **pubblicata** (dove e con quale licenza resta del proprietario: oggi il kit costruisce dal repo);
  firma/notarizzazione dei lanciatori (Windows SmartScreen e macOS Gatekeeper li segnaleranno); il bit di esecuzione di
  `start.sh`/`.command` va fissato in git (`git update-index --chmod=+x`); prova su macOS e su Linux (provato solo
  Windows + Docker Desktop); spike nativo 10.1.
- **Giro regola 12 (10.7)**: BO — kit e Dockerfile (sopra). `/admin` e FE — nessuna modifica, non serviva.
- **Fatto (MKT-10.8, 2026-11-23)**: `ops/home/ugo.sh` e `ugo.ps1` — `backup` (pg_dump formato custom + chiave maestra letta dal volume,
  in `backups/`, permessi 0600, scartato se vuoto), `restore` (conferma scritta «SI», salvataggio di sicurezza PRIMA, ricrea il
  database, rimette dump e chiave con proprietario 1000 e 0600), `update` (salvataggio, build/pull, `up`; se la build fallisce
  UGO resta com'era), `stop`. Volumi con nome fisso (`ugo-home-postgres`, `ugo-home-secrets`). README del kit aggiornato.
  Scelta dichiarata: il salvataggio completo sono **due file** insieme (dump + chiave): chi li ha entrambi legge tutto; la chiave
  OpenRouter non entra mai. Il formato portabile e cifrato resta il `.ugosoul`.
- **Prove (10.8)**: contro un Postgres 16 vero, con `.sh` e con `.ps1`: salvataggio → modifica di dati e chiave → rifiuto senza «SI»
  (nulla toccato) → ripristino: dati e chiave tornano, chiave con uid 1000 e 0600, salvataggio di sicurezza creato. Scoperte: Git Bash
  su Windows riscrive i percorsi dei volumi (si usa `ugo.ps1` o `MSYS_NO_PATHCONV=1`); PowerShell 5.1 legge gli script senza BOM come
  ANSI e storpia gli accenti → `start.ps1` e `ugo.ps1` hanno il BOM UTF-8 (valeva anche per i messaggi di 10.7).
- **Non fatto in 10.8**: salvataggio pianificato; cifratura del salvataggio (oggi in chiaro: protetto dai permessi del file, non dal
  contenuto); prova di `update` completo (l'immagine non si costruisce su questa rete, vedi 10.7) e di `restore` con soul acceso;
  prova su Linux/macOS (`ugo.sh` provato solo da Git Bash su Windows); il ripristino da `.ugosoul` su una casa viva (l'import non
  fonde mai) resta «reinstalla da zero».
- **Giro regola 12 (10.8)**: BO — script di kit; `/admin` e FE — nessuna modifica, non serviva.
- **Fatto (MKT-10.9, 2026-11-23)**: documentazione utente. Nuova `01-getting-started/a-casa-tua.md` (cosa serve, scarica l'anima,
  avvia il kit, rimetti in piedi la creatura, ogni giorno, salvataggi; etichette copiate dalla UI vera); sezione «A casa tua non parte o non
  installa» in `problemi-comuni.md` (messaggi copiati dal codice); `i-tuoi-dati.md` (non più «in preparazione»); `index.md`.
  **`il-confidente-inviolabile.md` corretto**: diceva che a rispondere era «la voce di casa» e che «non esce niente» — falso dopo ADR-125/131
  (oggi testo, ricordi pertinenti, vettori, foto e voce escono verso OpenRouter); aggiunta la strada del computer di casa e la frase onesta
  «niente canone ≠ niente costi». Trovate e corrette le stesse affermazioni superate in `parlare-con-ugo.md` (riassunto settimanale,
  modello di casa), `quando-comincia-lui.md` e `problemi-comuni.md` (`UGO_CHAT_HOME_VOICE` non esiste più nel codice).
- **Non fatto in 10.9**: `primo-avvio.md` parla ancora di «voce di casa» per la SINTESI vocale — il codice ha ancora `ttsLocal`, quindi non
  l'ho toccata senza verificare; non ho riletto le altre pagine per affermazioni simili (le `rg` per «non esce» e «modello di casa» sono
  pulite); nessuno screenshot (segnaposto non inseriti); le pagine legali (informativa, termini) non rivedute per il caso «a casa tua» —
  **vanno viste da chi ha titolo legale** prima di distribuire; licenza del runtime ancora assente.
- **Giro regola 12 (10.9)**: solo documentazione; BO, `/admin` e FE non toccati e non serviva.
- **MKT-10.10, 2026-11-23 — accettazione: PARTE TECNICA FATTA, PROVA CON UNA PERSONA NON FATTA.** `docs/UAT_A_CASA_TUA.md`: protocollo (regole, preparazione, 5 consegne, 10 misure con criteri, rapporto) e le evidenze raccolte sul kit vero: `start.ps1` da zero → contenitori healthy → `/setup` attraverso la porta pubblicata → runtime con `/health` ok → processo non-root (uid 1000), segreti 0600 → riavvio senza nuovo setup → `ugo.ps1 backup`/`restore` con soul acceso/`update` → ok. **Non provato**: macOS, Linux, Docker assente, ricerca nei ricordi e chat con la chiave OpenRouter vera, memoria/CPU reali (i requisiti di ADR-132 §3 restano ipotesi), e soprattutto **la persona non tecnica**: senza di lei 10.10 non è chiusa e UGOMKT-10 non è completo.
- **Giro regola 12 (10.10)**: BO — `.dockerignore` e prova del kit; `/admin` e FE non toccati.

## 6-octoctogies. I primi cinque minuti (UGOMKT-11): in corso, criterio NON chiuso

Branch `feat/UGOMKT-11-primi-cinque-minuti-telefono-come-casa-d`, PR #125 **in bozza**. Criterio (Product lens): spec dei
primi 5 minuti, provata con 5 persone esterne, e il giorno dopo la creatura cita spontaneamente qualcosa della prima
conversazione. **Non è chiuso**: la spec è **approvata dal proprietario (2026-11-29**: A1–E1, copione, lettura di D1) ma le
**sessioni con persone esterne non sono state fatte** (quindi nessun tempo umano misurato) e le pagine legali non sono riviste.

- **Decisioni chiuse, 2026-11-26** (`PRIMI_CINQUE_MINUTI.md` §2, `COPIONE_PRIMO_INCONTRO.md`): **A1** i cinque minuti cominciano dal
  primo tocco sul telefono con la creatura già consegnata; **B1** il pagamento sta fuori; **C1** deploy ospitato (il kit «a casa
  tua» non ha `jobs`, quindi non può passare il criterio del giorno dopo); **D1** il telefono è il corpo, di default, senza guscio
  — **lettura mia** del titolo del compito, alternativa scartata scritta; **E1** la creatura conduce; copione: formula **V3**,
  saluto **alla connessione** (la mia proposta era ai sensi), **silenzio** se la persona tace.
- **Documenti**: `MISURA_PRIMO_INCONTRO.md` (il percorso di oggi, 10 passaggi di mano, solo la parte macchina misurata: < 1,5 s),
  `SCHEDA_OSSERVAZIONE_PRIMO_INCONTRO.md` v0.5.0 (mai usata), `PRIMI_CINQUE_MINUTI.md` v0.6.0 (approvata 2026-11-29), `COPIONE_PRIMO_INCONTRO.md`
  v0.4.0 (approvato 2026-11-29; resta aperto il congedo). **2026-11-28**: la spec è **completa nel contenuto** (§4 riallineato al saluto alla connessione e a ciò che è
  fatto, §6 con la sonda, §8 con lo stato dei sei lavori, nuovo §10 su cosa separa la bozza dall'approvazione); **resta bozza non
  approvata**. Trovato leggendo `apps/face`: la riga «scrivigli…» manda il testo **senza passare dal cancello del nome**, quindi è
  un'uscita dal rischio dei 60 s; non so se la persona la trova. La spiegazione dei permessi **non esiste** (`micReason.ts` spiega
  solo i permessi falliti).
- **Codice 1 — il sogno** (`ops/jobs/src/ugo_jobs/reflect.py`): i desideri si scrivono come frasi da dire a voce, perché
  `speakDesire` le pronuncia alla lettera (9 su 15 erano istruzioni a sé stesso). Sonda `test_first_conversation_probe.py`: su
  5 sogni, desideri e ricordi citano un fatto 5/5; desideri in forma di domanda 6/15 → 14/14. **Cambia come il sogno scrive i
  desideri in ogni casa.** Gli altri scrittori (`anniversaries`, `feeds`, `recap`, volto sconosciuto) restano imperativi.
- **Codice 2 — il saluto** (`apps/soul/src/services/firstMeeting.ts`, `FaceGateway.greetFirstMeeting`, `routes/faceWs.ts`):
  alla prima connessione di una creatura **senza alcun messaggio**, subito dopo `whoami`, una frase fissa (zero token, senza
  chiave). Una volta sola per creatura: evento `first_meeting` + lock consultivo Postgres, **nessuna migrazione**. **Interruttore
  `UGO_FIRST_MEETING`, default `on`** (`.env.example`).
- **Codice 3 — la regola del primo scambio** (`FIRST_EXCHANGE_RULE`, `isFirstExchange`, `buildDynamicSystem` esportata):
  una riga nel blocco **dinamico** del prompt (regola 2: il primo messaggio di sistema non cambia), solo in casa e a storico
  vuoto «per sempre» (non la finestra di 12 ore).
- **Prove**: 22 unit sul saluto e sulle frasi che non si dicono (`makesAPromise`), 7 sulla forma del prompt; su Postgres vero 9
  (una volta sola, dieci connessioni insieme, chi ha già una storia) e 3 sul socket WebSocket vero; **mutazioni**: senza il lock
  3 saluti invece di 1, senza il cablaggio il saluto non arriva. CI run `45888322888`: 7/7 (il primo tentativo di `integration`
  era caduto per un timeout del fornitore su `memoryBench`, `packages/memory` non toccato; rilanciato il solo job).
- **Sonda sul modello vero** (`firstExchangeProbe.integration.test.ts`, tre esecuzioni, 5 persone, con controllo senza regola):
  **promesse di ricordare: 0** (il «1» del secondo giro era un falso positivo di `makesAPromise` su «non dimenticarti di
  riposare», corretto); nome 15/15 in entrambi i gruppi; dettaglio regola 15/15 contro controllo 12/15 → **nessuna differenza
  affidabile**. Il pavimento è «zero promesse», nome ≥ 3/5 e una domanda al massimo ≥ 4/5; **«entro due frasi» si misura e non si
  asserisce**. A occhio, con la regola la creatura fa una domanda vera in 13 casi su 15; il controllo è visibile solo nell'ultimo
  giro (1 su 5, retorica): **non misurato**.
- **Problemi noti, non risolti**: le risposte superano le due frasi quasi sempre, **anche senza la regola** (difetto esistente);
  il modello inventa percezioni («un profumo di vernice che mi fa starnutire»); congedi vaghi («a presto»); la finestra di 60 s del
  cancello del nome può chiudersi prima che la persona dia i sensi (saluto alla connessione); il saluto è una volta sola: dal
  browser alla Home potrebbe non ripetersi; più creature appena consegnate nello stesso socket parlerebbero insieme (non gestito,
  non provato); `_day_window` in `reflect.py` usa il giorno UTC e non il fuso della casa (letto, non provato).
- **Test instabile noto: `apps/soul/tests/integration/chatGroup.integration.test.ts`** («sull'API lo scoping per persona di ADR-032
  non si è mosso»). Dipende dalla risposta del **modello vero**: cerca la parola «faccenda» in una risposta che deve riprendere un
  messaggio già in storia. Due fallimenti in CI, **nessuno legato al codice**: il primo giro di `integration` su UGOMKT-10
  (PR #123) e il primo tentativo della run `45900015099` (commit `ecc0f27`, solo documentazione), dove il modello ha risposto
  recitando la prima riga del proprio prompt di identità («sei un gosino: un'unità gosiniana operativa…»). Rilanciato il solo
  job, è passato. **Non so quanto spesso succeda** (due casi non fanno una frequenza) **né ho una correzione**: se rosso, si
  rilancia il job; se diventa frequente va guardato il test, non ignorato. Non c'entra con la regola del primo scambio: il
  test inserisce una storia, quindi `isFirstExchange` è falso.
- **Non fatto**: le 5 sessioni con persone esterne; l'emissione di un link di ingresso per chi riceve (il codice di
  abbinamento lo emette un amministratore già dentro); la verifica del percorso web del telefono e l'aggiornamento di
  `primo-avvio.md` (parla ancora di Tailscale, ADR-127 ha messo soul sul web); la spiegazione dei permessi; la spec della vetrina
  per l'acquirente; le pagine legali; come suona il saluto
  detto dal TTS del telefono; la tenuta della finestra di 60 s con una persona vera.
- **2026-11-28, i lavori aperti della spec §8**: **(2) fatto** — `primo-avvio.md` riscritta nella sezione «Collegare il telefono»
  (v0.91.0): `https://` → «Fammi entrare» → codice → **Entra**, Tailscale solo se il server sta nella rete di casa; rimanda a
  `entrare-da-fuori-casa.md`. Ricavata da `routes/deviceAccess.ts`, ADR-127 e `apps/face/index.html`, **non provata su un telefono**; le
  sezioni «Installarlo come app» e quelle sotto **non sono state riverificate** (restano come erano). **(1) progettato, non costruito**
  — `docs/ADR/137-il-link-d-ingresso-monouso.md`, **ACCETTATA 2026-11-29** e **costruita**: link monouso da `member`, consumato con un
  tocco e non con l'apertura (le anteprime brucerebbero un GET), 24 h (default di lavoro, non una misura). **(4) spiegazione dei
  permessi e (5) spec della vetrina: non fatti** (il testo dei permessi è delicato sul piano legale; la vetrina vuole decisioni di
  prodotto).
- **Il link d'ingresso (UGOMKT-11, lavoro 1, ADR-137), costruito 2026-11-29.** **BO**: migrazione `0066_il-link-d-ingresso` (tabella
  `entry_links`, via drizzle-kit, solo hash), `services/entryLink.ts`, `POST /v1/entry-links` (`requireAdmin`, 501 senza
  `UGO_PUBLIC_URL`), `POST /v1/entry-links/redeem` (aperta: `needsToken`, con test), `GET /enter/:secret` (redirect a `/?enter=`, **non
  consuma**), AASA con `/enter/*`, due verbi d'audit (`entry_link_issued`, `entry_link_redeemed`, mai il segreto), tabella fra le
  credenziali esportate-ma-omesse (`policyTables`, `exportCoverage`). **`/admin`**: pulsante «Genera un link per chi riceve» accanto a
  «Genera un codice» (via `call()`, id nel markup; `script.test.ts` verde). **FE**: schermata `#entry-overlay` («Una creatura ti
  aspetta» + «Entra»), `PairingScreen.showEntry/enter`, `deepLinks` con `enter`; il primo 401 non la copre con «Fammi entrare»; se la
  rete manca lo dice invece di restare su «Un attimo…». **Cambia `apps/face`: serve ricostruire il bundle di soul (`pnpm build`), e
  redeploy di soul con la migrazione.** Prove: 9 integrazione su Postgres vero (`entryLink.integration.test.ts`: solo l'amministratore
  emette, hash e non segreto, **aprire non consuma**, il tocco dà `member` e il link si brucia, **dieci tocchi insieme: entra uno**,
  scaduto/sconosciuto/già usato rispondono uguale, revoca, 429 al sesto, giornale senza segreto); **mutazione**: con il `GET` che
  consuma, il test «aprire non consuma» cade. Unit: `webSecurity` (+`/v1/entry-links` chiusa, `/v1/entry-links/redeem` aperta, AASA),
  `deepLinks`. `tsc`/`eslint` puliti su soul e face; `soul` 700+ test unit verdi tranne i 3 già noti di Windows. **E2E**:
  `apps/face/tests/e2e/entry.e2e.spec.ts` (2 test, browser vero contro soul vero) **in locale non è mai passato per intero** (il solo
  test «scaduto» una volta; il resto è caduto per i timeout del Postgres del container, `CONNECT_TIMEOUT`, anche nelle query del
  test); **in CI è passato**: PR #125, commit `deb526b`, 7 controlli su 7 verdi, job e2e «39 passed». Il log non elenca i test per
  nome: che i 2 dell'ingresso ci siano è **dedotto dal conteggio** (36 test nelle spec del muso + altri 3 di un secondo giro), non
  letto riga per riga. **Non provato**: l'app iOS col link universale; come il link arriva a chi
  riceve (oggi lo copia un amministratore dal pannello). **Giro regola 12**: BO, `/admin` e FE toccati, vedi sopra.
- **La spiegazione dei permessi (UGOMKT-11, lavoro 4), costruita 2026-11-29.** Prima di «Attiva sensi», una volta per dispositivo
  (`localStorage`, chiave `ugo-senses-explained`), compare «Prima di accendere i sensi»: microfono (il testo diventa testo, di norma dal
  server di UGO con un servizio esterno, altrimenti dal browser: su Chrome Google), fotocamera (volto guardato sul telefono; un ritaglio
  piccolo può andare al server per riconoscerti, un'impronta cifrata se non ti conosce; un'immagine intera solo quando UGO ti guarda,
  non salvata), come fermarsi. «Ho capito, attiva» è il gesto per i permessi: l'ordine non cambia (microfono prima); «Non adesso» non
  apre niente. **BO**: nessuno. **`/admin`**: non toccato (nessun dato ha cambiato forma). **FE**: `index.html`, `hud.css`, `main.ts`,
  `sensesExplained.ts` — **serve ricostruire il bundle di soul**. Prove: 4 unit sulla memoria (187 test del muso verdi, `tsc` e `eslint`
  puliti); l'e2e `senses.e2e.spec.ts` (2 test) **in CI è verde**: il job e2e di PR #125 (run 46250675645, 2026-11-29) riporta **41 passed**
  (39 + i 2 di senses), 0 falliti; il conteggio è letto dal log, non i nomi dei singoli test. In locale non l'ho mai visto girare (soul non diventava sano in tempo).
  **Il testo è una bozza che nessuno con titolo legale ha riletto**, e dice cosa fanno i sensi, non cosa si conserva (rimanda
  all'informativa, che ha ancora i segnaposto `[ indirizzo ]` e `[ email ]`). **Trovato scrivendola, da vedere con chi ha titolo**:
  (1) `primo-avvio.md` diceva che il default era il riconoscimento di Google e `?stt=locale` un'opzione: **era il contrario** dal
  ADR-109 (default: dettatura sul server → OpenAI via OpenRouter; Google solo come ripiego); corretto il riquadro, la sottosezione
  «Misurare le orecchie» **resta com'era e ormai è vecchia**; (2) per ADR-057 un volto sconosciuto si conserva come impronta cifrata
  *senza* che la persona abbia dato un consenso, mentre l'informativa lo prevede «se li insegni»: **non ho deciso io cosa sia giusto**,
  ho scritto nella schermata ciò che il codice fa.
- **Revisione legale (2026-11-29)**: **non fatta** — serve chi ha titolo. Preparato `docs/REVISIONE_LEGALE_PRIMO_INCONTRO.md` v0.1.0:
  cosa rileggere, sei divergenze pagine↔codice (impronte di sconosciuti senza consenso, «un solo utente» contro il link d'ingresso,
  link assente dalla tabella dei tempi, minore non registrato, dettatura senza «nessuna conservazione», immagini intere), il testo dei
  permessi parola per parola, le domande e una tabella d'esito vuota. Nessuna pagina legale è stata modificata; i segnaposto del
  titolare restano e li deve dare il proprietario.
- **Sblocco delle sessioni (2026-11-29)**: i tre ostacoli restano **aperti** e sono di persone, non di codice (titolare: cinque dati
  mancanti; revisore: nessuno incaricato; conduttore e cinque partecipanti: nessuno). Preparato `docs/SBLOCCO_PRIMO_INCONTRO.md` v0.1.0:
  per ognuno chi decide, il materiale pronto (scheda dati da compilare, messaggio al revisore, profilo del conduttore, criteri e tabella
  dei partecipanti P1–P5, proposta di oblio a fine prova) e quando è chiuso. Nessun nome o dato inventato.
- **Dati del titolare (2026-11-29)**: compilati dal proprietario — OMEGA NODES COMPANY LIMITED, sede a Kampala (Uganda, P.O. Box a
  Luweero), privacy@omeganodes.ai e info@omeganodes.ai — in `informativa-privacy.md` v1.1.1 e `termini-d-uso.md` v1.0.1. **Titolare e
  fornitore sono la stessa società** (confermato dal proprietario: l'assunzione che avevo fatto era giusta). Foro: **Kampala**, indicato dal proprietario (termini v1.0.2): nessun segnaposto resta nelle due pagine. Aggiunte al fascicolo tre domande per il
  revisore che nascono da questi dati (rappresentante UE art. 27, «Legge italiana» per una società ugandese, P.O. Box come sede).
- **Parere preliminare (2026-11-29)**: la revisione legale **resta non fatta** (serve chi ha titolo). Scritto
  `docs/PARERE_PRELIMINARE_PRIMO_INCONTRO.md` v0.1.0 da chi non è avvocato: giudizio «le sessioni non dovrebbero partire con le
  pagine di oggi», tre blocchi (impronta di sconosciuti senza consenso; titolare in Uganda: rappresentante UE e trasferimenti;
  la schermata dei permessi non è un consenso e informa poco), nove correzioni, condizioni per le sessioni e una scheda di
  consenso del partecipante in bozza. Riferimenti normativi a memoria, tutti `[NON VERIFICATO]`. Nessuna pagina modificata.
- **Criterio 2, la scheda (2026-11-29)**: `SCHEDA_OSSERVAZIONE_PRIMO_INCONTRO.md` v0.6.0 allineata al costruito (link d'ingresso, copione
  che esiste, spiegazione dei permessi come passo 3c, riga *camera*) e con i **cancelli** davanti a tutto (§0): revisione firmata,
  consenso, maggiorenne, conduttore, prova a secco del buttare la creatura. **Correzione a me stesso**: avevo scritto che «dimentica»
  bastasse a fine prova; `ForgetService` cancella un *essere* e le impronte ignote, **non** i messaggi di chi ha solo parlato con la
  creatura, quindi la regola è una creatura di prova per persona e la prova a secco va fatta **prima** di promettere «cancelliamo tutto».
- **Nota di decisione su base giuridica, titolare per l'UE, legge e foro (2026-11-30)** — `docs/NOTA_DECISIONE_BASE_GIURIDICA.md` v0.4.0. Tre decisioni
  del proprietario per ridurre le domande al revisore: (1) chi risponde verso l'UE: titolare resta la società ugandese; **DECISIONE DEL PROPRIETARIO 2026-11-30: rappresentante art. 27 = il titolare della ditta
  Omega Nodes Italia (la stessa persona), contro la mia raccomandazione di un servizio esterno**, da confermare dal revisore (conflitto: è anche
  amministratore del titolare). Mancano: mandato scritto, dati della ditta, indicazione nell'informativa (non scritta);
  Italia come titolare sposterebbe il rischio biometrico su una persona fisica e non toglierebbe il trasferimento verso l'Uganda; (2) impronta del volto solo
  dopo un «sì» esplicito (cambia ADR-057, non costruito); (3) legge e foro per sede dell'utente (UE: italiana; Uganda: ugandese/Kampala). Fatti dal
  proprietario: Omega Nodes Italia è una **ditta individuale** «sorella» della società ugandese (il suo titolare è anche amministratore della società ugandese ed è **la stessa persona del «proprietario»** del progetto; se sia anche socio della società ugandese: non so; nessuna società italiana con patrimonio proprio a cui spostare il rischio); i cinque partecipanti
  sono **3 in Italia e 2 in Uganda**. **Non un parere legale**, articoli a memoria. Nessuna pagina legale e nessun codice modificati.
- **Fase 1 del piano di chiusura UGOMKT-11 (2026-11-30), bozze scritte, NIENTE provato** — `docs/PACCHETTO_REVISORE.md` (indice in ordine di lettura e UNA lista
  numerata di domande A1–G3, con cosa blocca le sessioni e cosa la distribuzione); `docs/DPIA_BOZZA_PRIMO_INCONTRO.md` (DPIA art. 35 in bozza, nove rischi R1–R9
  qualitativi, e registro art. 30 in appendice: il mandato obbliga a darne copia al rappresentante e non esisteva); `docs/PROCEDURA_SCARTO_CASA_DI_PROVA.md` (due
  strade, raccomandata: buttare l'istanza di prova intera; prova a secco da fare su un server di prova, **non eseguita**: mi mancano un server e i permessi).
  **Verifica del deploy ospitato NON fatta**: nell'elenco della PaaS di HQ non c'è un progetto UGO, quindi non so dove sia né a quale versione. Mancano i dati della
  ditta e della società ugandese per completare il mandato (v0.2). Ripreso il piano approvato; commit non ancora fatto.
- **Bozza di mandato del rappresentante UE (2026-11-30)** — `docs/BOZZA_MANDATO_RAPPRESENTANTE_UE.md` **v0.2.0-bozza (2026-12-01)**, segnaposto codificati D1–D16 in una scheda da compilare, nuovo art. 3.4 (sessioni di prova, domanda G3), 5.2(a) che rimanda alla bozza di registro, nuovo art. 13 (lingua): dalla società ugandese alla ditta Omega
  Italia (art. 27), come da decisione del proprietario. **Non firmabile**: restano segnaposto (ragione sociale, indirizzo, partita IVA, dati di registrazione
  dell'Ltd, compenso, termini), e due domande al revisore PRIMA della firma: il **conflitto** (la stessa persona firma per titolare e rappresentante) e il
  **rischio personale** (ditta senza personalità separata). Le clausole su manleva (6) e indipendenza (7) sono marcate fragili. Non regola i trasferimenti
  verso l'Uganda (capo V). **Informativa NON modificata**: il testo sul rappresentante è in appendice, non inserito.
- **Spec della vetrina per l'acquirente: BOZZA (2026-11-30)** — `docs/SPEC_VETRINA_ACQUIRENTE.md` v0.1.0-bozza (lavoro 5 di PRIMI_CINQUE_MINUTI §8). Letto il
  codice: le rotte pubbliche ci sono (ADR-083/084), **per chi compra non c'è nessuna schermata**; `prenota` chiede solo nome e slug della casa, quindi
  **l'acquirente non ha un recapito** e l'allevamento non può dirgli come pagare; il token torna una volta sola, un recupero **non l'ho trovato**.
  Cinque scelte V1–V5 con raccomandazione, **nessuna chiusa, nessuna schermata costruita**; V4 (chi vende, recesso, IVA, accettazione dei termini)
  dipende da NOTA_DECISIONE_BASE_GIURIDICA e dal revisore. **Tempo obiettivo (§7.2): NON fissato**, per spec dipende dalle prime due sessioni; scritta
  solo la **regola** (una misura, numero dopo la sessione 2 e prima della 3, poi immutabile; raccomandato valutarlo sulle sessioni 3–5 «su 3 persone»).
- **Misura del sogno, ESEGUITA: 20/20 (2026-11-30)** — run 46365744891 (etichetta `measure-dream` su PR #125): 20 giri su 20 con ≥1 ricordo e ≥1 desiderio,
  0 JSON non validi, 0 tipi rifiutati. Tasso di perdita **sotto ~15%** (95%, regola del tre), non zero. Ipotesi «tipi in italiano» **non sostenuta**;
  causa dei due fallimenti in CI **ignota**. **Nessun cambio al comportamento del sogno**. Costo della misura non letto dal registro. Per una stima
  più stretta servono più giri (tetto 40) o i contatori al prossimo fallimento reale. Il testo qui sotto è la preparazione, prima dell'esecuzione.
- **Misura del sogno, preparazione (2026-11-30)** — `ops/jobs/tests/measure_reflect.py` + `.github/workflows/measure-dream.yml`. Gira
  `run_reflect` N volte (1–40, tetto duro nel test) col modello vero sullo stesso giorno sintetico e classifica ogni giro: ok / zero ricordi
  (non proposti vs scartati da noi) / zero desideri / JSON non valido / altro errore. Non è raccolto da `pytest` (il nome non comincia per `test_`)
  e il workflow parte solo a richiesta (`workflow_dispatch`, o etichetta `measure-dream` sulla PR): **costa denaro su OpenRouter**, mai su push.
  Logica di classificazione provata in locale (6 test unit); il giro col modello vero **non è mai stato eseguito**. Limiti: un solo giorno
  sintetico, solo il passo `reflect` (non il sogno intero): dice se il problema esiste, non quanto pesa in una casa vera. `workflow_dispatch`
  da interfaccia richiede il file sul ramo di default; l'etichetta funziona dal ramo della PR.
- **Il sogno dice perché scrive zero (2026-11-29)** — `ops/jobs`. Due fallimenti intermittenti nel job `jobs` con il modello vero (JSON non valido per
  `ReflectionOutput`; poi `memories: 0` con il diario scritto). Leggendo `reflect.py`: i ricordi con un `kind` fuori da
  `fact|preference|episode|insight` **si scartavano in silenzio**, e il prompt è in italiano: **ipotesi** (non provata) che un `episodio` o un
  `fatto` li faccia sparire tutti; i desideri vuoti, per UGOMKT-11, sono più gravi (senza desideri la creatura il giorno dopo non cita niente).
  **Fatto, solo visibilità:** `split_memories` (funzione pura) e il report del sogno ora portano `memories_offered`, `memories_wrong_kind`,
  `memories_over_cap`, `rejected_kinds` (solo etichette di forma `[a-z_]{1,20}`, mai testi; altrimenti «altro») e `desires_offered`; il test del sogno
  stampa il report intero se fallisce. 7 test unit nuovi (verdi in locale, mutazione provata); `test_dream` col modello vero **solo in CI**.
  **Non cambiato il comportamento**: niente alias italiani, nessuna soglia sui desideri. Prima misurare, poi decidere. **Non misurato** quante
  volte il sogno produce zero: serve la chiave OpenRouter, che in locale non c'è.
- **Correzioni di testo alle pagine legali (2026-11-29)**: informativa v1.2.0 e termini v1.0.3 allineati al comportamento: proprietario della
  casa al posto di «titolare della casa»; non più «un solo utente» (link d'ingresso e dispositivi abbinati); sezione «Chi passa da casa»
  (impronte di volti sconosciuti: 30 giorni, senza nome, **senza consenso**; minori non indicati; avviso su ciò che si dice a voce); righe
  nelle tabelle dati e tempi per link d'ingresso e impronte; i termini dicono che UGO è un'IA anche quando saluta per primo; la schermata
  dice «UGO non la salva» per le immagini intere (non parla più per il fornitore). **Non risolte, spettano al revisore:** base giuridica
  delle impronte di sconosciuti (dichiararla non la dà), rappresentante UE e trasferimento verso l'Uganda, P.O. Box, legge/foro, DPIA.
  **Cambiare il comportamento di ADR-057 resta una decisione del proprietario.** Bundle del muso da ricostruire (testo dell'`index.html`).
- **Prova a secco del buttare la creatura di prova (2026-11-29)**: `apps/soul/tests/integration/discardTestCreature.integration.test.ts`, Postgres vero,
  3 test verdi in locale (**in CI da vedere**; eslint pulito; mutazione provata: spazzare solo per `gosino_id` lo rompe). **Trovato:**
  `unknown_prints` è per **casa** (`account_id`), non per creatura: il volto di chi è passato sopravvive a un «butto la creatura»; l'unità
  è la **casa di prova**, e si spazza ogni tabella con `gosino_id` o `account_id`, scoperte da `information_schema`, con i tentativi
  che le chiavi esterne richiedono. **Nessun codice di produzione** (regola 14: nessuna rotta, nessun comando): la procedura sta solo
  nel test. **Non coperti:** bucket (audio 90 giorni, foto), backup (30 giorni), log, fornitori, tabelle senza le due colonne. Cancello 6
  della scheda: provato sul database, **non chiuso**.
- **La schermata dei permessi, la scelta (2026-11-29)** — parere B3. «Ho capito» non era un consenso sul volto: ora tre pulsanti, **«Sì, voce
  e fotocamera»**, **«Solo la voce»** e **«Non adesso»**. Con «solo la voce» `activateSenses` **non apre la fotocamera né carica il
  rilevatore** (nessun permesso della camera, nessun ritaglio verso soul; `data-camera="off"`). Si ricorda **solo il sì** (chiave
  `ugo-senses-choice`, valore `voice-and-camera`); «solo la voce» no, così chi ha detto no può ancora dire sì; il vecchio
  `ugo-senses-explained` **non vale più** (quel testo non bastava). Il testo ora nomina il titolare, privacy@omeganodes.ai, i 30 giorni
  dell'impronta e la dettatura senza «nessuna conservazione». **Giro (regola 12):** **BO** nessuno; **`/admin`** non toccato (nessun dato
  ha cambiato forma); **FE** `index.html`, `hud.css`, `main.ts`, `sensesExplained.ts` (+ test unit 189 verdi, e2e `senses.e2e.spec.ts`
  riscritto a 4 test, **in CI da vedere**; tsc ed eslint puliti). **Serve ricostruire il bundle di soul.** **Non fatto:** il link
  all'informativa (soul non serve la pagina e non ho un indirizzo pubblico), e la schermata resta una bozza per il revisore. **Limite:**
  non esiste un punto da cui cambiare idea dopo «sì»: «Metti in privacy» spegne tutto, ma la scelta salvata resta.
- **Documentazione utente (regola 11)**: nuova `documentation/02-core-features/il-primo-incontro.md` (v0.91.0), con rimando da
  `primo-avvio.md` e dall'indice. Ricavata dal codice, non provata da una persona. `primo-avvio.md`: aggiornato solo `last_updated`,
  `version` resta 0.38.0 perché la pagina non è stata riverificata (Tailscale, «voce di casa»).
- **Giro regola 12 (UGOMKT-11)**: **BO** — `apps/soul` (gateway, socket, prompt di chat, env), `ops/jobs` (prompt del sogno),
  `.env.example`; fixture di test: `helpers/chat.ts` e `helpers/faceSocket.ts` condivisi, `faceWs.integration` riusa il secondo;
  **`/admin`** — **toccato 2026-11-28**. Letto il codice e provato su un soul vero con Postgres vero (prova a perdere): nessuna
  rotta né script del pannello elenca gli eventi per tipo e ogni lettore di `events` filtra per i propri tipi, quindi `first_meeting`
  non compariva; entrava solo nel contatore «eventi» di `routes/stats.ts` e nella redazione PII di `forgetService` (payload `{}`,
  intatto). **Lacuna chiusa**: `/v1/stats` ora porta `firstMeeting: { greeted, of, at }` (conteggi e una data, mai contenuti; ristretto
  a un esemplare con `?gosino=`, altrimenti la casa) e `script/status.ts` mostra un tassello «primo incontro»: «non ancora» / «fatto»
  per una creatura, «1 su N» per la casa (mai «salutato» di una casa dove ne è stata salutata una sola). Nota: `N` conta anche la
  creatura seminata dalle migrazioni. Prova: `adminSurface.integration` (Postgres vero), 13/13; `script.test.ts` verde. **Non**
  guardato nel browser. **FE** — `apps/face`
  non toccato (il muso riceve `speak` sul contratto di sempre) → **nessun bundle da ricostruire**; l'e2e col browser vero è passato.
- **Note di rilascio**: con `UGO_FIRST_MEETING=on` (default) ogni creatura senza storia parla per prima alla prima connessione;
  `off` per spegnerlo. Cambia anche la forma dei desideri del sogno in ogni casa.

## UGOMKT-7. Il costo reale per gosino, dal `budget_ledger` (2026-12-01)

**Stato: STRUMENTI FATTI E PROVATI, MISURA VERA NON FATTA.** PROGETTO §6 diceva che la stima «~1–3 €/mese con Haiku» non vale più e «va rimisurata dal `budget_ledger`»: ora ci sono il pannello, la riga di comando e il CFO per farlo, ma **nessun numero reale è ancora stato letto da un'istanza vera**, e `docs/finance/numbers.json` **non esiste**: lo scrive solo `ugo cost-report --reale`, e non lo invento.

- **Funzioni pure** (`packages/memory/src/costReport.ts`, 22 test unit): `categoryOf` (chat/voce/embedding/dettatura/visione/altro, dal **modello** configurato; un modello ignoto va in «altro» e il totale non perde un centesimo), `summariseMonths` (media, mediana, p90, massimo per gosino-mese), `capReports` (giorni a tetto), `windowStart`. **Limiti dichiarati**: il sogno usa il modello della chat e nel registro si confonde con essa; un «gosino del mese» è uno con almeno una riga nel mese (chi dorme non entra nella media). Nessuna colonna `purpose`, nessuna migrazione.
- **Istanza di casa letta il 2026-12-01 (con il tuo via libera, sola lettura, nessun contenuto)**: `budget_ledger` **vuoto** (0 righe), 1 casa con tetto proprio, 1 gosino, **0 messaggi, 0 ricordi, nessun sogno**, `OPENROUTER_API_KEY` **non impostata** nel contenitore di `soul`: mai usata con un modello vero. **Da lì non esce nessun numero reale**, e non ho scritto `numbers.json`. **Il proprietario ha poi confermato (2026-12-01) che nemmeno il database di produzione contiene dati reali**: non esiste nessuna spesa vera da misurare in nessuna istanza, e la mia ipotesi precedente («i dati veri sono nel deploy ospitato») era sbagliata. La misura è **bloccata dall'assenza di uso reale**, non da un accesso che manca.
- **Strada senza ridistribuire** (`docs/finance/aggregati.sql` + `ugo cost-report --aggregati <file>`): una query di **sola lettura** da eseguire sull'istanza vera con la connessione dell'owner, che produce un JSON con **id anonimi** (`g1`, `a1`…); la CLI lo trasforma in `numbers.json` **senza toccare nessun database**. Provata su Postgres vero: la query e il codice che legge il database danno **gli stessi numeri**; non fa uscire nessun id vero (mutazione: con l'id vero in uscita il test cade); sotto `ugo_app` dichiara `connectionIsOwner: false`. Servono le stesse variabili d'ambiente dell'istanza che ha prodotto gli aggregati (modelli, tetto), altrimenti un modello diverso finisce in «altro».
- **BO**: `GET /v1/costs?months=N` (1–24, solo amministratore, nella transazione della casa: RLS) in `apps/soul/src/routes/costs.ts` + `services/costReportService.ts`. Numeri e id, mai contenuti. Cablaggio: opzione `stats.costs` di `server.ts`/`index.ts`, variabile `UGO_CAP_ALERT_DAYS` (default **3, una PROPOSTA, non una misura**).
- **`/admin`**: riquadro «Quanto costa davvero un gosino» nella pagina **I conti** (`script/costs.ts`): media/mediana/p90/massimo/totale per mese, ripartizione per categoria, chi ha speso quanto, e l'avviso in rosso quando la casa tocca il tetto giornaliero per almeno `UGO_CAP_ALERT_DAYS` giorni in un mese. `renderCosts` è una funzione pura **eseguita** nei test con la vera `escape` del pannello (un nome di creatura con markup non entra come markup). Il pannello è **della casa**: con una creatura sola media = mediana, e lo dice.
- **Avviso «paganti»** *(superato dalla sezione «Abbonamento, budget del mese e avvisi» qui sotto)*: la prima versione non aveva un abbonamento, né un prezzo, né un tetto mensile, e l'avviso valeva per ogni casa sui giorni a tetto. Ora l'abbonamento esiste come **configurazione** e l'ambito dell'avviso si sceglie; non c'è invio di email o notifiche (si vede aprendo il pannello).
- **CLI** (`apps/soul/src/cli/`, nuovo file per non gonfiare `cli.ts`): `ugo cost-report --reale [--mesi 6] > docs/finance/numbers.json` e `ugo cfo --numeri docs/finance/numbers.json > docs/finance/CFO.md`. Il file **non contiene id** di case né di creature. **`measured` è vero solo se** chi lancia attesta `--reale`, la connessione è quella dell'**owner** del database e c'è almeno una riga; altrimenti il CFO **si rifiuta** di leggerlo. Misurato sul Postgres vero: sotto `ugo_app` la query riesce ma vede **zero righe** di spesa (l'RLS le nasconde) — senza il controllo sul ruolo il file avrebbe dichiarato «nessuna spesa» come verità.
- **CFO** (`cli/cfo.ts`): costo per gosino-mese (media, mediana, p90, max), quota per categoria, quanto del tetto di processo × 30 usa una casa, proiezione lineare per 1/10/100 gosini, avviso «campione insufficiente» sotto 3 gosino-mesi. **Il margine non si calcola**: servono `pricing.monthlyPriceEur` e `pricing.eurPerUsd`, che oggi non esistono nel progetto. Valuta: **dollari** (`cost_usd`); la stima originale era in euro.
- **Prove**: unit (memory 22, soul `cli` 22, di cui 7 su file veri per `ugo cfo` e `--aggregati` (compreso l'avviso su `--mesi`) con `INIT_CWD`, + `admin/costs` 6), **integrazione su Postgres vero** (`costs.integration.test.ts` 6, `costReportCli.integration.test.ts` 7, di cui 3 sulla query `aggregati.sql`), **due mutazioni**: tolto il filtro per casa dal servizio → 4 test su 6 cadono e nel nostro conto compaiono i 99 dollari della casa accanto; tolto `escape` dal nome della creatura → cade il test del markup. `tsc` e `eslint` puliti sui file toccati; `pnpm audit --audit-level high` esce 0 (serve l'override `cross-spawn` che questo ramo porta in `package.json`).
- **Difetto noto, NON corretto qui (rilevato dalla revisione della PR #126)**: `scoped()` del pannello aggiunge `?casa=<id>` ma `resolveAccount` (`routes/scope.ts`) legge solo `?account=`. **Provato** per `/v1/costs` con un test usa-e-getta: con due o più case e il token da operatore risponde **400 «Which house?»**; con un token di casa no. Il difetto è su `main` e, dal codice, riguarda ogni rotta del pannello che passa da `resolveAccount` (inferenza, non provata sulle altre). Il test d'integrazione di `/v1/costs` usa `?account=`, quindi non lo vede; il riquadro **non è stato guardato in un browser**. Da correggere a parte (confine tra case) con un test che usi la chiamata vera del pannello.
- **Non provato / limiti**: (1) **nessuna misura su un database vero**: la tua istanza di casa gira (Docker) ma **non l'ho letta senza un tuo via libera**; (2) i giorni a tetto si calcolano sul **totale della casa**, non per creatura; (3) la CI completa non è stata lanciata in locale (eslint sul pacchetto intero va in out of memory su questa macchina: lint e test per file); (4) tre test di `soul` (`albumGate`, `parcelGate`, `dockerWorkspace`) **falliscono su Windows anche senza queste modifiche** (percorsi con `\` e directory di partenza): sono già così, e in CI (Linux) passano.
- **Giro regola 12**: **BO** sì (servizio, rotta, CLI; `ops/jobs/tests` non toccati); **`/admin`** sì (riquadro nuovo, id presenti nel markup, `call()` e `scoped()` come da `script.test.ts`); **FE** (`apps/face`) **non toccato**, nessun bundle da ricostruire. **Soul va ridistribuito.**
- **Per chiudere la card**: serve prima che UGO venga **usato con un modello vero** (oggi non è successo da nessuna parte). Le 5 sessioni di UGOMKT-11 sarebbero la prima occasione, **ma la casa di prova si butta a fine prova** (`docs/PROCEDURA_SCARTO_CASA_DI_PROVA.md`, nel ramo della PR #125): `aggregati.sql` va eseguita **prima** di buttarla, perché esce con id anonimi e non contiene contenuti. Poi eseguire `ugo cost-report --reale` su un database vero con la connessione dell'owner, committare `docs/finance/numbers.json` e `docs/finance/CFO.md`, e solo allora aggiornare PROGETTO §6 con le cifre vere. Lavoro futuro nominato, non fatto: una colonna `purpose` per separare il sogno dalla chat; un concetto di abbonamento per restringere l'avviso ai paganti.

### Abbonamento, budget del mese e avvisi (UGOMKT-7, decisioni del proprietario)

**Decisioni registrate** (ADR-133): (1) lo **stato dell'abbonamento è configurazione amministrativa, non la prova di un pagamento**: `none | trial | active | suspended | cancelled`, `none` per default, non si deduce mai da uso o costo, ed è indipendente dal budget; **nessun pagamento, fattura o addebito è implementato**. (2) Lo cambia **solo l'operatore** dell'installazione (`PUT /v1/account/subscription`, token `operator` senza casa): il proprietario di una casa lo vede ma non lo cambia, perché un cliente potrebbe mettersi `active` da solo. (3) Gli **avvisi valgono per tutte le installazioni per default** (`all_installations`); un amministratore può restringerli agli abbonamenti attivi (`active_subscriptions`) o spegnerli. (4) **Soglia di default 3 giorni**, configurabile per casa (`warning_days`, 1–31) o per il server (`UGO_CAP_ALERT_DAYS`). (5) **Prezzo, cambio e margine restano non configurati**: nessun margine, ricavo o redditività è calcolato o mostrato; il costo operativo reale resta disponibile. (6) Il **budget mensile** (`monthly_budget_usd`, null = nessuno) **avvisa soltanto e non ferma niente**: l'unico tetto che ferma le chiamate resta quello giornaliero.

- **Perché un budget mensile esplicito**: derivarlo dal tetto giornaliero (× giorni del mese) lo renderebbe inesauribile, perché il tetto giornaliero blocca le chiamate prima: la stima «giorni alla fine» sarebbe sempre almeno i giorni che restano nel mese e l'avviso non scatterebbe mai.
- **Schema** (migrazione `0063_l-abbonamento-e-il-budget-del-mese`, additiva): su `accounts`, `subscription_status` (default `none`, check), `subscription_plan` (testo libero, null), `monthly_budget_usd`, `warning_enabled`, `warning_scope` (check), `warning_days` (check 1–31); tutte null = «non deciso qui», vale il default. Una casa esistente non cambia di significato. `ugo_post` continua a non vedere queste colonne (i suoi grant sono per colonna).
- **Logica pura** (`packages/memory/src/budgetWarning.ts`, 17 test unit): `resolveWarning`, `warningApplies`, `budgetStatus` → `none | healthy | projected | exhausted`. Il residuo **può essere negativo**; spesa zero o storia mancante = sano, **nessuna stima inventata** (mai una divisione per zero); la media conta dal primo giorno con spesa del mese, e `basedOnDays` dice su quanti giorni. **Una stima lineare, non una garanzia.**
- **BO**: `GET /v1/costs` aggiunge `subscription`, `budget`, `warning`, `pricing` (i campi di prima sono identici); `PATCH /v1/account` accetta `monthlyBudgetUsd`, `warningEnabled`, `warningScope`, `warningDays` (amministratore di casa) ed è ora `.strict()`: mandare lo stato abbonamento è un **400**, non un campo ignorato; `GET /v1/accounts` restituisce i campi nuovi; verbo di audit `account_subscription_set` (id, mai testo). I **giorni a tetto** già in PR passano dallo stesso `warningApplies` e dalla stessa soglia, senza un secondo calcolo; spento o fuori ambito **non genera avvisi** (i giorni restano visibili).
- **`/admin`**: il riquadro dei costi mostra abbonamento («non la prova di un pagamento»), budget, speso, residuo, giorni stimati, stato dell'avviso, ambito e soglia, e una riga fissa «Margine: in attesa di configurazione commerciale» **senza cifra**. I controlli (budget, avvisi, ambito, soglia) sono dell'amministratore di casa; il selettore dello stato abbonamento compare **solo all'operatore** (`canEdit`). Le chiamate nuove, e anche il caricamento dei costi (prima mandava solo `casa=`), passano da `forWho()` (`?account=`). **Il difetto `casa=` contro `account=` di `scoped()` NON è corretto in questa PR** (sta nella #128), ma le chiamate nuove non ne dipendono, e un test lo prova eseguendo la `forWho` vera (con `casa=` l'operatore con due case riceve 400).
- **CFO / `numbers.json`**: campi **opzionali** (`subscriptions`, `budgets`, `warning`: solo conteggi, nessun id, nessuna etichetta di piano): un file di prima si legge ancora e il formato non cambia per chi lo legge oggi. Nuova sezione «Budget mensili, abbonamenti e avvisi» (conteggio per stato, esaurimento come **stima**) e «Margine: non calcolato, in attesa di configurazione commerciale». `aggregati.sql` esce con `houseConfigs` anonimi (stato, budget, scelte: **mai l'etichetta del piano**, che è testo libero).
- **Prove**: unit `memory` 17 nuovi (39 con `costReport`), `admin/costs` 16 (10 nuovi), `cli` 29 (7 nuovi); **integrazione su Postgres vero** (lanciata in locale su Docker): `subscription` 14, `budgetWarning` 13, `costReportCli` 8 (1 nuovo), `costs` 6 invariati. Mutazione: con l'ambito sempre vero cadono 2 test su 13. Le asserzioni esistenti non sono state toccate (la frase «**Non calcolato**» del CFO è rimasta).
- **Limiti**: (1) per **casa**, non per «installazione»: ambito, soglia e interruttore sono colonne di `accounts`, con il default d'ambiente; (2) salvare dal pannello scrive soglia e ambito **esplicitamente** (una soglia vuota torna al default del server); (3) il budget mensile **non ferma** nessuna chiamata; (4) valuta dollari; (5) nessun ricavo né margine finché non ci sono prezzo e cambio; (6) il lint dell'intero pacchetto, l'e2e e `jobs` restano alla CI dopo un push.
- **Giro regola 12**: **BO** sì (schema, migrazione, servizio, rotte, CLI; `ops/jobs/tests` letto: la fixture inserisce `accounts(slug, name)` e le colonne nuove hanno default, nessuna modifica); **`/admin`** sì; **FE** (`apps/face`) non toccato, nessun bundle da ricostruire. Soul va **ridistribuito** e la migrazione 0063 applicata.

### Prezzo, cambio e margine: il meccanismo c'è, i valori no (UGOMKT-7, ADR-134) — **SUPERATO da ADR-135, vedi la sezione in fondo: `pricing.json` e `--prezzi` non esistono più**

**Decisioni del proprietario**: (1) la configurazione commerciale vive in un **file versionato**, `docs/finance/pricing.json`, letto da `ugo cost-report` (`--prezzi <file>`, o il file di default se esiste); (2) il cambio è un **tasso fisso con la sua data** (il CFO mostra la data e i giorni trascorsi, e dice che il margine dipende da quel tasso); (3) **un prezzo unico al mese, IVA esclusa**; (4) il margine è sul **costo variabile dei modelli**: prezzo netto − costo medio per gosino-mese, senza server, backup, banda, persone né commissioni di pagamento (quindi sovrastima la redditività).

- **I VALORI NON CI SONO.** Il proprietario ha scelto «un prezzo unico» ma **non ha indicato il prezzo, il cambio né la data**, e nel progetto non esiste nessun prezzo (solo la vecchia stima di costo «1–3 €/mese»). `docs/finance/pricing.json` è quindi committato con tutti i valori `null`: **nessuna cifra è inventata**, il CFO scrive «Non calcolato, in attesa di configurazione commerciale». Per attivare il margine basta scrivere i tre valori nel file (prezzo > 0, cambio > 0, data `AAAA-MM-GG` non futura).
- **Anche con i valori il margine non uscirà oggi**: il CFO rifiuta un `numbers.json` non misurato, e UGO non è mai stato usato con un modello vero. Configurare il prezzo non produce da solo una cifra.
- **Codice**: `apps/soul/src/cli/pricing.ts` (schema Zod `.strict()`, `parsePricing`, `readPricing`); `buildNumbers` accetta il prezzo e lo porta in `numbers.json` (campi opzionali `eurPerUsdDate`, `vatBasis`: un file di prima si legge ancora); `renderCfo` mostra prezzo IVA esclusa, cambio con data ed età, margine su costo medio e sul 90° percentile, margine negativo (o negativo sul 90°), campione insufficiente, e le esclusioni. Con uno solo dei due valori non calcola e dice quale manca.
- **Fail-closed**: un file presente ma invalido (prezzo o cambio ≤ 0, cambio senza data o data senza cambio, data nel futuro o inesistente come il 31 febbraio, `vatBasis` ≠ `excluded`, chiavi sconosciute) fa uscire `ugo cost-report` con errore **senza scrivere `numbers.json`**. Un `--prezzi` indicato e assente è un errore; il file di default assente vale «nessuna configurazione».
- **Pannello**: **non calcola il margine** (il server di soul non legge il repo). `GET /v1/costs` e il riquadro dicono ora «non si calcola in questo pannello, ma con `ugo cfo` da `docs/finance/pricing.json`», senza una cifra. Ho cambiato la frase che dicevo prima («in attesa di configurazione commerciale»), che con un file valorizzato sarebbe stata falsa, e ho aggiornato l'unica asserzione mia che la citava; le asserzioni esistenti sul margine del CFO non sono state toccate.
- **Prove**: unit `pricing.test.ts` (12 casi di rifiuto, margine a mano — costo medio 0,1167 €, margine 9,88 € con prezzo 10 € e cambio 0,5, **numeri di prova, non il prezzo del progetto** —, negativo, campione insufficiente, solo uno dei due, `numbers.json` vecchio, file veri con `INIT_CWD` e percorso relativo, file invalido = exit 1 senza output); unit `cli` + `admin` 83; integrazione `subscription` + `costReportCli` 22 verdi. **Mutazione**: con il cambio ignorato cadono 3 test, compreso uno esistente.
- **Non fatto**: prezzi per piano, margine per casa, colonne nel database, fonti di cambio esterne, ricavi e redditività.
- **Giro regola 12**: **BO** sì (CLI `--prezzi`, nota della rotta); **`/admin`** sì (una frase, nessun id nuovo); **FE** non toccato; nessun cambio di schema.

### Listino per piano, cambio da fonte esterna, margine per casa, ricavo atteso e redditività (UGOMKT-7, ADR-135)

**Decisioni del proprietario** (ADR-135, che **supera ADR-134**): (1) i prezzi vivono in una tabella **`subscription_plans`** (codice, nome, prezzo mensile **per casa, IVA esclusa**, attivo), non in un file: il server deve leggerli a runtime per il margine di una casa. L'operatore sceglie il piano da una lista e il database lo impone (chiave esterna). (2) Il cambio vive in **`exchange_rates`** (euro per 1 dollaro, giorno, fonte `ecb` o `manual`), **BCE su richiesta dell'operatore** (nessun job in background) più inserimento a mano. (3) **Ricavo = ATTESO, non incassato**: il prezzo del piano delle case con abbonamento `active`; prova, sospeso, annullato e nessuno valgono 0. (4) Il **margine lo vede solo l'operatore**. (5) **Nessun piano e nessun cambio precreati**: le tabelle partono vuote, nessuna cifra nel repo. (6) **Redditività = ricavo atteso − costo variabile dei modelli**: non include server, backup, banda, persone né commissioni di pagamento, quindi **sovrastima**. (7) `pricing.json` e `--prezzi` **sono stati tolti** (una sola verità). (8) Prezzo **per casa**. (9) Margine sull'**ultimo mese completo** e sul **mese in corso come provvisorio**.

- **Schema** (migrazione `0064_il-listino-e-il-cambio`): le due tabelle e `accounts.subscription_plan` diventa **chiave esterna** su `subscription_plans(code)` (`on update cascade on delete restrict`: un piano in uso non si cancella; 0063 non è in produzione, quindi non c'erano etichette libere da perdere — se ce ne fossero, la migrazione fallirebbe forte). Check nel database: codice minuscolo 1–40, nome 1–80, prezzo > 0, tasso > 0, fonte `ecb|manual`.
- **Il muro**: sono tabelle **di installazione** (nessun `account_id`) e `ugo_app` eredita il DML di tutte le tabelle (0013): senza un muro una transazione di UNA casa leggerebbe i prezzi di tutti. **RLS abilitata con una politica che lascia passare solo `app.operator = 'on'`**, dichiarato da `withOperator()` (`packages/db/src/client.ts`, locale alla transazione come `withAccount`), usato solo dopo `isInstallationOperator(tenant)`. `UPDATE` e `DELETE` su `exchange_rates` sono **revocati** a `ugo_app`: la storia dei tassi non si riscrive (correggere un tasso è inserirne un altro). **Provato su Postgres vero con il server che gira come `ugo_app`**: una transazione di casa non legge né scrive il listino, nemmeno senza contesto. Mutazione: senza la RLS cadono 3 test.
- **Logica pura** (`packages/memory/src/margin.ts`, 13 test): `houseMargin` (stati `ok | no_plan | no_rate | not_active`; senza piano o senza cambio non calcola e dice cosa manca; ricavo 0 → nessuna percentuale), `installationMargin` (minimo/mediana/massimo solo sulle case paganti, mai un id), `previousMonth`. Mutazione: con `trial` come ricavo cadono 2 test.
- **BCE** (`services/exchangeRate.ts`): una GET al file dei tassi di riferimento, **senza chiave e senza dati di casa**, solo quando l'operatore la chiede; timeout 8 s, `redirect: "error"`, limite di dimensione, **nessuna libreria XML nuova** (supply chain: due letture mirate). Dà dollari per 1 euro, noi salviamo euro per 1 dollaro (1,0907 → 0,916842). Fallimento o formato strano = **503 e nessuna riga scritta**. Il parser è provato su una **risposta vera salvata** (`tests/fixtures/ecb-eurofxref-daily.xml`, GET reale del 2026-12-02); la CI non dipende dalla rete della BCE (il fetcher è iniettabile come `findPlace`). Chiedere due volte lo stesso tasso non duplica la riga. È un tasso di **riferimento**, non un prezzo di mercato.
- **Rotte (tutte solo operatore: 403 al proprietario, 401 senza token)**: `GET /v1/plans`, `PUT /v1/plans/:code` (crea/aggiorna/disattiva; audit `plan_set`), `GET/PUT /v1/exchange-rate`, `POST /v1/exchange-rate/refresh` (audit `exchange_rate_set`), e `PUT /v1/account/subscription` ora accetta solo un piano **esistente e attivo** (400 altrimenti). `GET /v1/costs` aggiunge `commercial` **solo per l'operatore**: per il proprietario il campo **non esiste** (provato: nessun prezzo trapela nel corpo). Refactor minimo: `isInstallationOperator` in `tenantAuth.ts` al posto delle copie.
- **`/admin`**: nuovo modulo `script/commercial.ts` + `page/commercial.ts` (blocco nascosto, mostrato solo se `canEdit`): **listino** (crea/modifica/disattiva), **cambio** (a mano, «Aggiorna dalla BCE», ultimo valore con data, fonte, età) e **«Margine di questa casa»** (piano, cambio, ultimo mese completo e mese in corso «provvisorio», con «ricavo atteso, non incassato» e «solo costo variabile»); il piano dell'abbonamento è una **tendina** dei piani attivi. Ogni chiamata passa da `call()`/`forWho()` (`?account=`), nessun `casa=`.
- **CFO / `numbers.json` / `aggregati.sql`**: sezione opzionale `commercial` (ricavo atteso, costo variabile dell'ultimo mese completo, redditività, case in perdita, margine per casa come min/mediana/max, cambio), «Ricavo atteso e redditività» nel CFO con le avvertenze fisse; `aggregati.sql` esce con il **prezzo** del piano e l'ultimo cambio, **mai il codice né il nome del piano** (provato con un'etichetta identificabile) e **dà gli stessi numeri del codice** che legge il database. Il vecchio margine «per gosino» non si scrive più (il prezzo è per casa); il CFO sa ancora leggere un `numbers.json` vecchio e i test esistenti sul margine non sono stati toccati.
- **Prove**: unit memory 13 nuovi, `exchangeRate` 11, `cli` 38, pannello 39 (11 nuovi); **integrazione su Postgres vero**: `commercial` 38 nuovi (il listino parte vuoto; matrice di autorizzazione 403/401 su ogni rotta; CRUD e 8 rifiuti; muro RLS sotto `ugo_app`; cambio a mano, BCE con la risposta vera, 503 senza scrivere, «l'ultimo» per data; piano inesistente/disattivato/in uso; margine con numeri di prova, isolamento tra case), `subscription` 14, `budgetWarning` 13, `costs` 6, `costReportCli` 9 (con la query). I numeri nei test (piano 30 €, cambio 0,5) sono **di prova**.
- **Cosa ho rimosso e perché**: `docs/finance/pricing.json`, `--prezzi`, `cli/pricing.ts` e i test di quella funzione, appena aggiunti e **mai in produzione**: è una rimozione dichiarata, non l'indebolimento di un'asserzione. Ho dovuto anche adattare un test **mio** di questa sessione (`costReportCli`, abbonamenti): non assegna più un'etichetta libera come piano, perché ora il piano è una chiave del listino.
- **I VALORI NON CI SONO**: nessun piano e nessun cambio sono precreati. Finché l'operatore non li inserisce il margine è «non calcolato» e dice cosa manca. **E anche con i valori il CFO non produrrà una cifra finché `numbers.json` non è misurato** (UGO non è mai stato usato con un modello vero).
- **Limiti**: ricavo **atteso ≠ incassato** (`active` senza un pagamento a verificarlo può sovrastimare); il mese in corso è provvisorio (prezzo intero contro spesa parziale); il tasso BCE è di riferimento e arriva con un giorno lavorativo di ritardo; la redditività è sul solo costo variabile; la RLS su tabelle **di installazione** è una novità del progetto (di solito si usa `account_id`).
- **Non fatto**: pagamenti, fatture o incassi; prezzo per gosino; costi fissi; aggiornamento automatico del cambio; piani precreati; margine al proprietario della casa.
- **Giro regola 12**: **BO** sì (schema, migrazione, servizi, rotte, CLI; `ops/jobs/tests` letto: la fixture inserisce `accounts(slug, name)` e la chiave esterna è nullable, nessuna modifica); **`/admin`** sì; **FE** (`apps/face`) non toccato. Soul va **ridistribuito** e la migrazione 0064 applicata.

### La configurazione commerciale non lascia l'installazione: l'export e l'import (UGOMKT-7, trovato in revisione)

**La lacuna.** Le sei colonne commerciali di `accounts` (`subscription_status`, `subscription_plan`, `monthly_budget_usd`, `warning_enabled`, `warning_scope`, `warning_days`), introdotte da questa PR, **uscivano nell'archivio `.ugosoul`**: l'esportatore scrive ogni colonna che `drop` non elenca, e nessuno le aveva elencate. La CI era verde perché i test di copertura controllavano le **tabelle**, mai le **colonne**. E c'era una seconda falla, speculare: l'**importatore** scriveva ogni colonna presente in una riga e nota alla tabella, e forzava soltanto `is_foundry`/`can_breed` a falso. Un archivio costruito a mano poteva quindi portare `subscription_status: "active"` (saltando la regola «lo cambia solo l'operatore», ADR-133), un budget mensile, `daily_budget_usd` o `metabolism: true` (questi ultimi due erano già così, prima di questa PR).

- **Corretto**: le sei colonne sono in `accounts.drop` con la categoria `installation-commercial` (riga in `docs/FORMATO_UGOSOUL.md`); **l'importatore ignora ogni colonna elencata in `drop` della tabella** (`prepareRow.ts`: ciò che l'esportatore non scrive mai, l'importatore non lo legge mai; le colonne ignorate finiscono nel rapporto). Per un archivio onesto non cambia niente.
- **Perché ora la CI le prende**: (1) `soulExport.integration`: si mettono sulla casa valori che nessun default produce, si esporta davvero e si cerca ogni nome di colonna e ogni valore nei byte dell'archivio; il rapporto deve elencarle come omesse. (2) `soulImport.integration`: un archivio vero, manomesso (accounts con abbonamento `active`, budget, `metabolism`, `is_foundry`), importato: la casa risultante ha i default e il rapporto dice cosa è stato ignorato. (3) `policyColumns.test.ts`: per le sei tabelle che hanno regole per colonna (`accounts`, `beings`, `gosini`, `house_chunks`, `memories`, `transcript_segments`) le colonne vere dello schema devono essere **esattamente `keeps` ∪ `drop`** (nuovo campo `keeps` di `TablePolicy`): una colonna nuova fa cadere il test finché qualcuno non decide da che parte sta. Non c'è uno snapshot di tutte le tabelle (scelta del proprietario).
- **Mutazioni**: tolta `warning_days` da `drop` cadono il test d'inventario, quello «la configurazione commerciale non viaggia» e quello comportamentale sull'export; tolto il filtro dall'importatore cade il test dell'archivio manomesso.
- **Limiti**: l'inventario copre le tabelle che hanno già regole per colonna, non ogni tabella; una colonna aggiunta a una tabella senza `drop` continua a viaggiare per costruzione (è il comportamento voluto per le tabelle «di casa»). Il test di import dei vettori (`soulImport`, «righe che non possono esistere senza un vettore») usa un embedder e qui non gira senza la chiave OpenRouter: lo prova la CI.

### Incassato registrato, mese in corso proporzionato, cambio di ogni giorno (UGOMKT-7, ADR-136)

**I tre limiti dell'ADR-135 e cosa ne è stato** (decisioni del proprietario): (1) il ricavo era solo *atteso*; (2) il mese in corso confrontava un prezzo intero con una spesa parziale; (3) un solo tasso di cambio per tutto il report.

- **Ricevute registrate dall'operatore** (`subscription_receipts`, migrazione `0065`): importo in euro **IVA esclusa**, mese coperto, data, tipo `receipt|reversal`, numero di documento facoltativo. **«Incassato» = REGISTRATO dall'operatore: nessuna banca o fornitore lo verifica**, e UGO non incassa niente. Incassato di un mese = ricevute − storni. **Solo inserimenti** (`UPDATE`/`DELETE` revocati a `ugo_app`): un errore si corregge con uno **storno**. **Solo l'operatore** (RLS con `app.operator`, come il listino, anche se la tabella ha `account_id`): il proprietario di una casa non le vede, e la tabella è omessa dall'export dell'anima (provato con un export vero).
- **Nessun testo libero**: il riferimento è un *numero di documento* (`[A-Za-z0-9/_-]`, ≤ 40) imposto dalla rotta **e** dal database; niente nomi, IBAN o dati di carta (minimizzazione GDPR). **Conservazione**: nessun codice cancella una casa (l'oblio è la distruzione della chiave dati); `account_id` è `on delete set null`, così importo, mese e data restano come scrittura anonima. **Il termine di conservazione lo decide il commercialista del proprietario: non l'ho affermato.**
- **Rotte (solo operatore)**: `POST/GET /v1/receipts?account=…` (Zod `.strict()`; data e mese non nel futuro; casa inesistente = 404); audit `receipt_recorded` con l'id della ricevuta, mai l'importo né il riferimento.
- **Margine** (`houseMargin`): ricavo atteso, **incassato**, divario (anche negativo), redditività sull'atteso e sull'incassato, e il segnale «**attivo senza nessun incasso registrato**» (solo per mesi completi, mai per quello in corso). Il pannello ha il modulo per registrare ricevute e storni, l'elenco, e dice ovunque che l'incassato non è verificato.
- **Mese in corso proporzionato, senza estrapolare**: il ricavo atteso è `prezzo × giorni trascorsi ÷ giorni del mese` (oggi compreso) contro la spesa fin qui. L'ultimo mese completo resta il numero da guardare. L'incassato non si proporziona.
- **Cambio in vigore ogni giorno** (`convertDaily`): la spesa di ogni giorno si converte con l'ultimo tasso con data ≤ quel giorno, dalla storia salvata. I giorni prima del primo tasso usano il primo e **si contano e dichiarano**; si riporta quanto era vecchio il tasso più vecchio usato. Resta il tasso di **riferimento** (non quello applicato da una banca) e la precisione dipende da quanto spesso l'operatore lo aggiorna.
- **CFO / `numbers.json` / `aggregati.sql`**: `commercial` ha `collectedEur`, `collectedMarginEur`, `housesActiveUnpaid`, `conversion`; `rate` è diventato `rates` (la storia); `aggregati.sql` esce con la storia dei tassi e le ricevute **per casa anonima, mese e tipo** (solo il totale: **mai il riferimento del documento, mai il giorno**; provato con riferimenti identificabili).
- **Trovato strada facendo (un buco di audit già nella #126)**: sotto `ugo_app` una riga di giornale attribuita a una casa **fuori dalla transazione di quella casa viene scartata in silenzio** dal `WITH CHECK` (l'errore si inghiotte fuori da una transazione). `PUT /v1/account/subscription` passava `accountId` e quindi **non lasciava nessuna riga**; ora non lo passa (la casa è `resourceId`). Provato con un token operatore vero (quello del segreto condiviso non ha un id di token e il suo audit non viene scritto, com'era già); mutazione: rimesso `accountId`, il test cade.
- **Prove**: unit `margin` 29 (a mano: proporzione, storno, divario, tassi giorno per giorno, giorni prima del primo tasso), `cli` 41, pannello 47; **integrazione su Postgres vero con il server che gira come `ugo_app`**: `receipts` 32 (403/401; 12 rifiuti, compresi un nome e un IBAN nel riferimento; casa inesistente = 404; muro RLS; UPDATE/DELETE negati; `on delete set null`; storno; «attivo senza incasso»; proprietario senza campo `commercial`; audit; mese in corso proporzionato; tassi giorno per giorno), `commercial` 38, `subscription` 14, `costReportCli` 9, `soulExport` 20. **Mutazioni**: senza proporzione cadono 2 test, con un solo tasso per tutti i giorni 4, con lo storno contato come ricevuta 1. Importi e tassi nei test sono **di prova**.
- **Limiti**: l'incassato è digitato dall'operatore (uno sbaglio dà un margine sbagliato: storno e giornale lo rendono tracciabile, non corretto); il mese in corso presume la spesa distribuita sul mese (a inizio mese un giorno intenso pesa); il tasso è di riferimento e la sua precisione dipende da quanto spesso lo si aggiorna; il CFO continua a non produrre cifre senza un `numbers.json` misurato.
- **Non fatto**: integrazione con un fornitore di pagamenti, costo reale in euro dalle fatture OpenRouter, estrapolazione della spesa, testo libero nelle ricevute.
- **Giro regola 12**: **BO** sì (schema, migrazione, servizi, rotte, CLI, policy dell'export; `ops/jobs/tests` letto: la fixture inserisce `accounts(slug, name)`, nessuna modifica); **`/admin`** sì; **FE** non toccato. Soul va **ridistribuito** e le migrazioni 0063–0065 applicate.

### Un buco nel giornale di sicurezza: `account_subscription_set` non lasciava nessuna riga (UGOMKT-7, trovato in revisione)

Sotto `ugo_app`, una riga del giornale **attribuita a una casa** (`accountId`) scritta **fuori dalla transazione di quella casa** viene scartata dal `WITH CHECK` del giornale, e l'errore si inghiotte (fuori da una transazione l'audit è fire-and-forget): nessuna riga, nessun errore. `PUT /v1/account/subscription` passava `accountId` e quindi **non lasciava traccia** di chi aveva cambiato l'abbonamento di una casa. Con la connessione dell'owner (come in quasi tutti i test) il difetto non si vede. **Corretto**: la riga non porta `accountId`, la casa è `resourceId`. **Provato** con un server che gira come `ugo_app` (`subscriptionAudit.integration.test.ts`) e con un token operatore vero; mutazione: rimesso `accountId`, il test cade. Nota: il token del **segreto condiviso** (ADR-019, `legacyToken`) non ha un id di token, e il suo audit non viene scritto: era già così per ogni verbo e **non l'ho cambiato**.

## Il pannello manda `account=`, non `casa=` (2026-12-01)

**Difetto trovato rivedendo la PR #126 (UGOMKT-7), corretto qui.** `scoped()` del pannello (`script/core.ts`) aggiungeva `?casa=<id>` a ogni chiamata, ma `resolveAccount` (`routes/scope.ts`) legge solo `?account=`: ADR-092 (2026-08-18) ha rinominato «casa» in «account» **solo lato server**, e il pannello — che mandava `casa=` dal 2026-08-17 — è rimasto indietro. Con **due o più case e il token da operatore** ogni chiamata del pannello rispondeva **400 «Which house?»**; con il token di una casa no (la casa viene dal token), ed è per questo che nessuno se n'era accorto. **Provato** (400 con `casa=`, 200 con `account=`) su Postgres vero.

- **Perché i test erano verdi**: `script.test.ts` provava la forma dell'indirizzo che il pannello costruisce (`?casa=`), e `adminSurface` provava il server con `account=` scritto a mano nel test (e, per gli indirizzi con una query, ancora `&casa=`, ignorato). I due lati restavano verdi separatamente e la giunzione era rotta — lo stesso schema di ADR-045.
- **Correzione**: `scoped()` manda `account=`; i test che avevano `casa=` sono allineati; commenti aggiornati. **Non cambia nessun potere**: `accountOf` controlla comunque che il token abbia diritto alla casa chiesta, e nessuna altra rotta usa `account` per altro (verificato).
- **Il test che mancava** (`adminSurface`, «la chiamata vera del pannello»): estrae `scoped()` dallo script servito, costruisce le chiamate con quella, le manda al server con due case e il token da operatore, e verifica 200 e la casa giusta; fissa anche che `?casa=` oggi dà 400. **Mutazione**: rimesso `casa=` nel pannello, il test cade con 400 invece di 200.
- **Non provato**: le altre sezioni del pannello una per una (la correzione è nel telaio comune, `call()`); il pannello **non è stato aperto in un browser** con due case.
- **Giro regola 12**: BO sì (test); **`/admin` sì** (`script/core.ts`: è un cambiamento del pannello servito); FE (`apps/face`) non toccato. **Soul va ridistribuito**: il pannello è servito da soul.

## Il sogno dice perché scrive zero ricordi (2026-12-01)

**Solo visibilità, comportamento del sogno INVARIATO.** `test_dream_writes_diary_desires_memories` (`ops/jobs`, col modello vero) è caduto in CI con `assert 0 >= 1`: il sogno scrive il diario ma **0 ricordi**, e il messaggio non diceva se il modello non ne avesse proposti o se li avessimo scartati noi. Osservato in CI **due volte** su una dozzina circa di esecuzioni del job (una misura di 20 giri su 20 sullo stesso passo non l'ha riprodotto): **la causa è ancora ignota**.

- `split_memories` (`reflect.py`, funzione pura, 8 test unit): divide i ricordi proposti dal modello in tenuti / scartati per tipo fuori da `fact|preference|episode|insight` / oltre il tetto di 20, e riporta le etichette rifiutate **solo se sono in una lista chiusa** (`NEAR_MISSES`: gli sbagli che ci aspettiamo, italiano e plurali) o una delle due etichette fisse («maiuscole_o_spazi» per il tipo giusto scritto male, «altro» per tutto il resto): **nessun testo scritto dal modello arriva mai nel rapporto**. Una prima versione controllava solo la *forma* (`[a-z_]{1,20}`), e non bastava: «giulia_a_milano» la rispetta, e `$` combacia anche prima di un a-capo finale; trovato in revisione e corretto. `split_memories` e i tipi del passo stanno in `memory_split.py` e `reflect_types.py` (`reflect.py` superava le 200 righe, regola 10).
- Il report del passo `reflect` porta ora `memories_offered`, `memories_wrong_kind`, `memories_over_cap`, `rejected_kinds`, `desires_offered`, `desires_over_cap`; lo scheduler lo stampa su stdout (**non** va in `/admin`). Il test del sogno stampa il report intero se le asserzioni su ricordi o desideri cadono.
- **Non fatto, di proposito**: nessun alias italiano per i tipi, nessuna soglia sui desideri vuoti. La misura non ha mostrato tipi rifiutati, quindi non c'è evidenza che servano. Prima si guarda un fallimento con questi numeri, poi si decide.
- **Giro regola 12**: BO sì (`ops/jobs` e le sue fixture); `/admin` e FE non toccati e non serviva.

### UGOMKT-11: il ramo allineato a `main` dopo i merge di UGOMKT-7 (2026-12-03)

Merge di `main` nel ramo (nessun rebase, nessun force push). Cosa è cambiato **solo per tenere insieme i due lavori**, senza toccare il comportamento di UGOMKT-11:
- **Migrazione rinumerata `0063` → `0066`** (`0066_il-link-d-ingresso`): `main` ha ora `0063` (abbonamento), `0064` (listino) e `0065` (ricevute). Rigenerata con drizzle-kit sopra lo schema di `main`: il SQL è **identico** a quello vecchio (nessuna parte scritta a mano da recuperare) e la catena degli snapshot riparte da `0065`. Provata: i test di schema del database (11) e `entryLink.integration` (9) passano.
- **ADR rinumerato `133` → `137`** (`137-il-link-d-ingresso-monouso`): l'ADR-133 di `main` è quello dell'abbonamento. Aggiornate le citazioni che parlano del link d'ingresso (codice, test, documenti di UGOMKT-11 e questa sezione); quelle sull'abbonamento restano ADR-133.
- **Il sogno**: i due commit portati dalla #125 (`10627e5`, `ad720bd`) erano il contenuto della #127, ora su `main` in forma rivista (etichette di una lista chiusa, `memory_split.py`, `reflect_types.py`). `reflect.py` è quello di `main` **più l'unica modifica specifica di UGOMKT-11**: il prompt che chiede i desideri come frasi da dire a voce (`d802fde`). I commit duplicati restano nella storia; i loro effetti no.
- **Override di pnpm**: tenuti in `package.json` come su `main` (con `tar` e `ws`); lo spostamento in `pnpm-workspace.yaml` della #125 (`e04f1d7`) **non è stato applicato**, per non cambiare il meccanismo degli override dentro una PR di UGOMKT-11: da fare a parte. `pnpm-lock.yaml` è quello di `main` (nessun manifest cambia): `--frozen-lockfile` e `pnpm audit --audit-level high` passano.
- **Contratti ricontrollati**: `entry_links` è già omessa dall'export dell'anima (credenziali) e l'inventario delle colonne non è toccato (la #125 non aggiunge colonne alle sei tabelle con regole per colonna); le righe di audit del link d'ingresso non portano `accountId` (nessun buco sotto `ugo_app`); `journal.ts` non usa `fetch` diretto.
- **Non provato in locale**: i test del sogno col modello vero (CI), la misura `measure_reflect.py` (il suo test di logica non si carica senza `boto3`, che non ho potuto installare: la compilazione e gli import dei nomi usati sono verificati), e la CI intera.


## Il pagamento automatico dell'adozione, fase 1 (UGOMKT-8, ADR-138)

- **Fatto (nel codice, non ancora provato in CI)**: `POST /v1/adozioni/:id/pagamento` accetta anche l'**incassatore** col segreto dedicato `UGO_COLLECTOR_TOKEN` (≥ 32 caratteri, opzionale): corpo `{providerRef, amountCents, currency}` `.strict()`, importo e valuta uguali al prezzo congelato (409 altrimenti), «da concordare» → 422 (si segna a mano), lo stesso incasso è idempotente sulla stessa pratica e rifiutato su un'altra (indice unico parziale), pratica `annullata` → 409 `daRimborsare`. Il pagamento **non consegna**. A mano resta com'era, con `paid_via='manual'`.
- Il muro del web lascia passare quel segreto **solo** su `POST /v1/adozioni/<uuid>/pagamento` (`collectorAuth.ts`, confronto a tempo costante); su ogni altra rotta o verbo è 401. Senza il segreto in configurazione l'incassatore non esiste.
- Migrazione `0067` (`adoptions.payment_provider_ref` unico parziale, `amount_cents`, `paid_via`), verbo di giornale `adoption_paid` (id della pratica, mai importo né riferimento). `adoptions.ts` perde la rotta del pagamento (ora `routes/adoptionPayment.ts`); `adoptionService.ts` cede l'elenco a `adoptionList.ts` (regola 10).
- **Test**: `tests/integration/adoptionPayment.integration.test.ts` (Postgres vero, server vero, 15 casi: a mano invariato, incassatore felice, replay, riuso, importo/valuta, senza prezzo, annullata, corpi sbagliati, segreto sbagliato/assente/altre rotte/altro verbo, giornale). **Non l'ho potuto eseguire in locale**: la macchina ha ~0,8 GB liberi e anche i test unit vanno fuori memoria; `tsc` e `eslint` sui file toccati sono puliti. La prova è la CI.
- **Giro regola 12**: BO sì (sopra; `ops/jobs/tests` non scrivono su `adoptions`: da riconfermare in CI). `/admin`: «Le adozioni» mostra «a mano» / «incassatore» (nessun test del pannello aggiunto: **da fare**). FE (`apps/face`): non toccato e non serviva per la fase 1.
- **Non fatto (resta della scheda)**: adattatore Stripe + webhook con firma (servono chiavi di prova che non ci sono), limite di richieste sulla rotta, e tutta la fase 2 (prova di 30 giorni senza carta, rinnovo, recesso di 14 giorni; dietro un flag, spenta finché il revisore non risponde su V4/E1). Rimborso di un incasso su pratica annullata: il sistema lo **segnala**, non lo fa.
- **Numerazione**: la PR #125 è unita (2026-12-03): `main` ha ADR-137 e la migrazione `0066`; ADR-138/139 e `0067`/`0068` stanno dopo, e la catena di istantanee di drizzle è stata **rigenerata** con drizzle-kit sopra la `0066` (SQL identico a prima, quattro file: i due snapshot e il giornale), con la coda RLS della `0068` rimessa a mano.

## Il ciclo dell'abbonamento, fase 2 (UGOMKT-8, ADR-139) — SPENTO di default

- **Fatto nel codice, non ancora provato**: interruttore `UGO_PAYMENTS=on|off` (default `off`; `on` richiede `UGO_COLLECTOR_TOKEN`, `UGO_TRIAL_DAYS`=30, `UGO_WITHDRAWAL_DAYS`=14). Spento, le rotte nuove non esistono (404) e lo stato resta la configurazione dell'operatore (ADR-133).
- **Rotte della casa** (titolare o operatore con `?account=`): `GET /v1/account/subscription` (lettura, scade la prova se è finita), `POST …/trial` (una volta, solo da `none`, piano del listino), `POST …/cancel` (resta attivo fino a `paid_through`), `POST …/withdraw` (entro N giorni dal primo pagamento, estremo incluso; `refundDue: true`, il rimborso lo fa chi incassa).
- **Eventi dell'incassatore** `POST /v1/subscription-events` (`paid` | `payment_failed` | `canceled` | `refunded`), solo col segreto dell'incassatore (nemmeno un token di operatore): **l'unico modo di diventare `active`**. Idempotenti (`payment_events`, insert-only, solo operatore, niente corpo); `paid` scrive una ricevuta (ADR-136), `refunded` lo storno.
- **Dati**: sei colonne nuove su `accounts` (non viaggiano nell'export: `installation-commercial`), tabella `payment_events`. Migrazione `0068` generata da drizzle-kit (dopo diversi tentativi: su questa macchina, con ~0,7 GB liberi, si ferma per memoria) con in coda la RLS scritta a mano (solo operatore, insert-only, come la `0065`).
- **Test**: `tests/integration/subscriptionLifecycle.integration.test.ts` (Postgres vero, server vero; prova, eventi, idempotenza, recesso a 13g23h e 14g1h, disdetta, giornale senza importi, spento = 404). Eseguito in locale su Postgres vero: 23 su 23 (un primo giro ne ha mostrato uno rosso, un difetto del mio test: `undefined` faceva scattare il segreto di default). Il rinnovo si dice prima che avvenga: la lettura porta `renewsOn`, `endsOn` e `renewalSoon` (entro 7 giorni), tre casi in più (26 su 26).
- **Sotto `ugo_app`** (`subscriptionLifecycleRls.integration.test.ts`, 7 su 7): la transazione a due contesti (casa + operatore) funziona con i ruoli di produzione, il giornale non perde la riga, la casa non legge né scrive `payment_events`, l'operatore non lo riscrive né lo cancella.
- **Giro regola 12**: BO sì. `/admin`: il riquadro dei costi mostra il ciclo in parole (prova e giorni che restano, rinnovo automatico col giorno e «tra poco», disdetta, recesso e chi rimborsa) quando le rotte esistono, e sparisce con 404 se spento (5 test eseguiti con la vera `escape`). FE (`apps/face`): «Il tuo abbonamento» dentro «I tuoi dati» (`subscriptionPanel.ts`, montato da `myData.ts`): legge col token del chiosco (date, non contenuti), mostra prova, rinnovo col giorno e «tra poco», disdetta, recesso; **disdire e recedere vogliono il token dell'account digitato lì per lì e la parola «disdici» / «recedo»** (stesso patto di ADR-090); i bottoni compaiono solo se il gesto ha senso; spenta la rotta (404) il blocco non c'è. **Il muso va ricostruito** perché il dispositivo lo veda (soul serve il muso già costruito).
- **Non fatto**: adattatore Stripe + webhook con firma (chiavi di prova assenti), (la prova si apre dal muso e dal pannello), testo di recesso e rinnovo nei termini d'uso (revisore non incaricato: V4/E1).
- **La giunzione soul ↔ muso** (ADR-045): la forma della risposta sta in `packages/shared/src/subscriptionContract.ts` (schema Zod). Il muso la legge con quello schema e **non disegna** una risposta che non lo rispetta; un test d'integrazione di soul fa passare la risposta VERA (stato `none`, `trial`, `active`, `cancelled`) dallo stesso schema e confronta la lista degli stati con quella di `@ugo/memory`. Test unit del muso: 11 (eseguiti); e2e nel browser vero contro soul vero con il ciclo acceso (`subscription.e2e.spec.ts`): **non eseguito in locale** (serve la chiave OpenRouter) e il test d'integrazione di soul con il contratto **non ho potuto rilanciarlo** (memoria esaurita): la prova di entrambi è la CI.
- **Trovato in CI e corretto** (b707ed3 → fix): il primo push del muso importava il contratto dalla RADICE di `@ugo/shared`, che esporta moduli con `node:crypto`: nel browser il muso non parte (la pagina si vede, non si connette mai) e **21 test e2e su 38 sono caduti senza un solo errore di tipo o di lint**. Ora il contratto è un sottopercorso browser-safe (`@ugo/shared/subscription`, come `/face` e `/props`) e un test del muso (`sharedImports.test.ts`) vieta a ogni sorgente del muso di importare la radice. Il difetto lo vedeva solo l'e2e: la prova locale (tsc, eslint, unit) era verde.
- **Decisioni del proprietario (2026-12-03): «per quello che manca, i valori raccomandati, modificabili in seguito»** (scritte in ADR-138 e ADR-139): i membri leggono il ciclo, solo il titolare agisce; la prova si apre scegliendo un piano di cui si vede **solo codice e nome** (`GET /v1/account/subscription/plans`, nessun prezzo) dal gesto «Apri la prova» sul muso (piano + parola «prova»); Stripe come fornitore **raccomandato ma non costruito** (mancano le chiavi di prova); una prenotazione oltre i 7 giorni non ancora rilasciata si accetta; recesso e rinnovo come da codice, con il testo in **bozza per il revisore** (`docs/BOZZA_TERMINI_ABBONAMENTO.md`, non pubblicata).
- **Provato** (locale, Postgres vero): 30 test di `subscriptionLifecycle` (compresi quelli della scelta del piano: spento 404, 401 senza token, solo i piani attivi, nessun prezzo nella risposta); 53 test unit del muso. **E2e** nuovo nel browser vero (`subscription.e2e.spec.ts`, apertura della prova): solo in CI.
- **Resta fuori, e perché**: l'adattatore Stripe e il webhook con firma (nessuna chiave di prova; scriverli a memoria senza poterli provare contro il fornitore violerebbe la regola 1); il testo pubblicato di recesso e rinnovo (aspetta il revisore); la rigenerazione delle istantanee di drizzle all'unione della #125; le domande della bozza sono state aggiunte a `PACCHETTO_REVISORE.md` (H1–H5) dopo l'unione della #125.
- **Il gesto per aprire la prova in `/admin`** (UGOMKT-8): nella pagina «I conti», sotto il riquadro del ciclo, compare un riquadro «Puoi aprire una prova di N giorni, senza carta» **solo se si può** (stato «nessuno» e prova mai aperta) **e c'è almeno un piano attivo**: tendina dei piani (codice e nome, mai il prezzo), conferma con `confirm()`, `POST /v1/account/subscription/trial`; con la funzione spenta (404) il riquadro non compare. Il codice del ciclo è uscito da `script/costs.ts` (superava le 200 righe) in `script/lifecycle.ts`. Provato: 22 test del pannello (con la vera `escape`: `canOpenTrial`, `renderLifecycle`), `script.test.ts` (ogni id esiste nel markup, `call()` eseguita) 10/10, tutti eseguiti in locale; **e2e nel browser vero** (`admin.e2e.spec.ts`, la prova dal pannello: senza piano non parte, conferma rifiutata non apre, accettata apre; stato letto a database) **solo in CI**.
- **Il pannello non ha una schermata per recedere o disdire**: restano del muso (token dell'account + parola scritta). Scelta, non dimenticanza: dal pannello l'operatore ha già il gesto amministrativo (`PUT /v1/account/subscription`, ADR-133).
- **Il promemoria di rinnovo** (UGOMKT-8, ADR-139): scritto **al collegamento di un muso** (pigro, nessun orologio), una volta per periodo pagato, come un **desiderio** che l'iniziativa dice quando è il momento (tace a iniziativa spenta); testo: il giorno nel fuso della casa e che si può disdire, **mai una cifra**. `accounts.renewal_reminded_for` (migrazione **`0069`**, non viaggia nell'export) tiene il `paid_through` già detto; rivendicazione atomica (dieci connessioni insieme = un desiderio). Ritirato (`expired`) quando il rinnovo è pagato, il pagamento fallisce, l'incassatore annulla, la disdetta è chiesta o il recesso è esercitato. Solo con `UGO_PAYMENTS=on`. **Provato in locale su Postgres vero: 15 test** (testo e fuso; finestra, disdetta, stati, periodo passato; atomicità; riapertura al rinnovo; ritiro su `paid`, `canceled`, `payment_failed`, disdetta e recesso; un rimborso non lo tocca; **WebSocket vero**: il collegamento lo scrive, spento il gateway tace). Per i test del socket serve `OPENROUTER_API_KEY` (come `firstMeetingSocket`); in CI c'è. **Limite dichiarato**: lo dice la creatura ad alta voce nella stanza (date, non importi); e se nessun muso si collega nei 7 giorni, nessuno lo sente.

## Il webhook di Stripe (UGOMKT-8, ADR-140) e le posizioni provvisorie sul testo legale
- **Detto dal proprietario (2026-12-03): «per Stripe e per la risposta del revisore, i valori raccomandati, cambiabili in seguito».** Stripe: costruita **la parte che si prova senza il fornitore**. Revisore: scritte **posizioni di lavoro provvisorie** in fondo a `docs/BOZZA_TERMINI_ABBONAMENTO.md` (H1-H5), **dichiarate non pareri**; il pacchetto per il revisore lo dice.
- **`POST /v1/webhooks/stripe`** (`STRIPE_WEBHOOK_SECRET`, opzionale; senza la rotta non esiste): firma `Stripe-Signature` provata con l'algoritmo vero (tolleranza 5 minuti, confronto a tempo costante, più firme `v1`), corpo grezzo, **una cosa sola**: il pagamento di un'adozione (`checkout.session.completed`, modo `payment`, `client_reference_id = adoption:<uuid>`) passa da `AdoptionPaymentService.settle` (ADR-138). Fallisce chiuso (forma inattesa = 400); rifiuti di affari = 200 con l'esito e una riga nel giornale senza importo né riferimento; il rimborso non lo fa UGO.
- **Provato in locale** (Postgres vero per l'integrazione): 8 test unit (firma e mappa degli eventi), 10 test d'integrazione (pagata, replay, nessun token richiesto ma le altre rotte restano chiuse, firma assente/sbagliata/di altro segreto/corpo cambiato/vecchia, 404 senza segreto, ignorati, forma inattesa, mismatch/annullata/inesistente/senza prezzo, giornale senza importo né riferimento), muro 37, env 33; `tsc` e `eslint` puliti.
- **NON provato, e va detto chiaro**: **la forma degli eventi di Stripe non è mai stata confrontata con il sandbox** (le fixture sono scritte a mano dalla documentazione) e **nessuna chiamata verso Stripe è stata fatta**. Prima di accendere il webhook in produzione: una sessione di prova, una carta di prova, l'evento vero, la pratica «pagata». **Gli abbonamenti** (`invoice.paid`…) **non sono costruiti**: servono la forma esatta degli eventi e un legame abbonamento↔casa che oggi non c'è.
- **Non cambiato, di proposito**: i termini d'uso pubblicati non sono toccati e `UGO_PAYMENTS` resta spento. Un valore raccomandato sul testo non sostituisce la lettura di una persona con titolo.

- **Webhook di Stripe: limite sui tentativi sbagliati** (ADR-140 §5): 20 firme sbagliate per indirizzo in un minuto, poi 429 senza righe nuove nel giornale; 3 test unit del limitatore + 2 d'integrazione (12/12 nel file, Postgres vero). Il limite sulla rotta dell'incassatore resta fuori (ADR-138 aggiornato non serve: il segreto è lungo).

## Il carattere al cambio di modello (UGOMKT-9, ADR-141) — costruito, NON calibrato
- **Fatto:** `APPROVED_CHAT_MODEL` nel repository (+ test che lo tiene uguale al default); fermo al boot per un modello non approvato (`UGO_ALLOW_UNAPPROVED_MODEL=on` per sceglierlo lo stesso); misure pure in `packages/memory` (`characterMetrics`, `characterVerdict`: marcatori di stile, distinzione fra i gosini, deriva semantica contro il rumore; 18 test unit); il test sul modello vero in `apps/soul/tests/character/` (`pnpm --filter soul test:character`, modalità `calibrate` e `compare`, tetto di 2 USD e di 6 campioni, nessun testo delle risposte nei log); la riga del provider in `/admin` dice se il modello è approvato; workflow `character-regression.yml` (il «prima» è il modello del ramo BASE).
- **NON fatto:** la calibrazione sul modello vero. Il tentativo ha dato **401** da OpenRouter con la chiave del `.env` locale (e un timeout di connessione in un altro): niente numeri, niente soglie (`thresholds.json` è `uncalibrated`, e il test rifiuta di dare un verdetto). Il controllo non va reso obbligatorio, e la promessa «nessun aggiornamento cambierà il suo carattere» non va scritta in nessuna pagina, finché non c'è.
- **Per riprendere:** chiave valida → `UGO_CHARACTER_MODE=calibrate pnpm --filter soul test:character` → soglie in `thresholds.json` (stato `calibrated`) → giro `compare` con un modello diverso (deve essere bloccato) e con sé stesso (deve passare) → `BASELINE.md` → regola del ramo su GitHub.
- **Giro regola 12:** BO fatto (sopra); `/admin` toccato (riga del provider, con test); `apps/face` **non toccato**: non c'è nessuna superficie del muso in questa scheda.
- **Dopo la revisione della PR #133 (4 dicembre):** il primo giro in CI era caduto nel passo del «prima» (il ramo base non aveva ancora `approvedModel.ts`), non per «soglie non calibrate» come avevo scritto: corretto, con ripiego sul `DEFAULT_CHAT_MODEL` del ramo base, eseguito in locale nei due casi. Le soglie ora si leggono dal ramo BASE e `parseThresholdsFile` rifiuta soglie che spengono il controllo (21 test unit in `characterMetrics`). Aggiunti: un test che tiene il modello del sogno (`ops/jobs`) uguale all'approvato, il test del corpus senza modello (5), il task turbo `test:character`. Resta tutto ciò che chiede il modello vero (chiave valida).
- **Uovo e gallina del controllo (4 dicembre):** con le soglie lette dal ramo BASE, la PR che calibra sarebbe stata giudicata dal file «non calibrato» del ramo base e non avrebbe mai passato. Ora, finché il ramo base non ha soglie calibrate, valgono quelle della PR; dopo, quelle del ramo base. Eseguito in locale nei tre casi.

## L'offerta imprese (UGOMKT-23, ADR-143) — nucleo costruito, WhatsApp e DPA NO, bloccata da UGOMKT-2

- **Fatto**: [ADR-143](./ADR/143-l-offerta-imprese-risposte-da-documenti-approvati.md) (**proposta**, non accettata finché UGOMKT-2 non decide se il mercato B resta). Migrazione `0070` (documenti approvati, modalità per cliente, registro degli esiti e resoconti, RLS di casa). Funzioni pure in `packages/memory`: `verifyCitations`, `detectHealthSignals`, `monthlyReport`. Recupero ristretto ai documenti approvati (`searchCustomerChunksByVector`); percorso «modalità impresa» in `customerChatService` + `approvedAnswer.ts` (guardia sanitaria → recupero → modello → verifica della fonte; senza fonte valida passa a una persona); approvazione/revoca (alza `knowledge_epoch`), modalità per cliente e lettura dei resoconti (`routes/customerApproval.ts`, due verbi d'audit nuovi); job del resoconto (`monthlyReports.ts`, tick ogni 6 ore, idempotente); `GET /v1/reception/reports` e pagina «Il resoconto» in `apps/reception`; /admin: approva/revoca, modalità, resoconti; export GDPR dei nuovi dati; pagina utente `risposte-solo-da-documenti-approvati.md`; bozza `docs/DPA_IMPRESE_BOZZA.md`; parti pure del webhook WhatsApp (`apps/reception/lib/whatsapp.ts`).
- **Prove**: unit memory 19 (citazione, guardia, resoconto), reception 13 (firma HMAC, sfida, parsing); integrazione su Postgres vero `approvedOnly.integration.test.ts` (11): recupero ristretto, isolamento fra clienti, approva/revoca con epoch, guardia sanitaria senza testo salvato (né da ticket esplicito), passaggio a una persona senza chiamare il modello, resoconto con regola «chiusa da sola» e idempotenza, isolamento dei resoconti dalla reception. **Mutazione**: tolto il filtro `onlyApproved` (con `dist` ricostruita) 3 test cadono. `exportCoverage`, pannello (53) e privacy unit verdi. In locale la chiave OpenRouter era un segnaposto.
- **NON fatto**: il ramo «risposta con fonte» col modello vero (serve una chiave valida); la calibrazione di `APPROVED_MIN_SIMILARITY` (0,45, proposta) e della finestra di 3 giorni; PDF e invio del resoconto; **rotta del webhook WhatsApp, associazione numero → cliente (policy di risoluzione fra case sotto RLS, da progettare con un ADR), invio delle risposte, idempotenza per id messaggio**; DPA «pronto» (bozza per un revisore); campo del numero di telefono nel pannello; e2e della pagina del resoconto.
- **Criteri della card**: 1 (WhatsApp su un pilota) **aperto**; 2 (citazione) **costruito, ramo col modello vero non provato**; 3 (resoconto) **costruito, senza invio**; 4 (DPA) **bozza**; 5 (nessun dato sanitario) **ridotto, non garantito**.
- **Giro regola 12**: **BO** `packages/db` (0070), `packages/memory`, `apps/soul` (chat, rotte, job, export); `ops/jobs` e `ops/jobs/tests` **non toccati** (le colonne nuove hanno un default e nessuna fixture le scrive). **/admin** `page/customers.ts`, `script/enterprise.ts` (+ `script/customers.ts`): ogni chiamata da `call()`, ogni id nel markup, `script.test.ts` verde; l'approvazione porta l'id del **suo** documento. **FE**: `apps/face` non toccato; **`apps/reception` toccata** (pagina «Il resoconto», voce nel menu, `lib/whatsapp.ts`): **va ricostruita e ridistribuita**. Al rilascio: applicare `0070` prima di avviare soul.
