# ADR-133 — Il link d'ingresso monouso per chi riceve la creatura

**Stato: ACCETTATA** (proprietario, 2026-11-29: «accept ADR-133 and build the entry link»). La
scelta fra le alternative era una raccomandazione dell'assistente (link monouso da `member`, via
rotta) e il proprietario l'ha accettata con la richiesta di costruirla; **le 24 ore restano un
default di lavoro, non una misura**. Costruita nella stessa fase (UGOMKT-11, lavoro 1 di
`PRIMI_CINQUE_MINUTI.md` §8): migrazione `0063_il-link-d-ingresso`, `services/entryLink.ts`, rotte in
`routes/deviceAccess.ts`, pulsante in `/admin`, schermata in `apps/face`.

## Contesto

La spec dei primi cinque minuti (A1) comincia da «un solo tocco su un link» con la creatura già
consegnata. Chi riceve oggi non ha quel link. Cosa c'è, letto nel codice (`routes/deviceAccess.ts`,
`services/deviceAccess.ts`):

- **Codice di abbinamento** (`/v1/pairing-codes`, solo `requireAdmin`): 8 caratteri, 10 minuti, una
  volta sola, dà una chiave **`member`**. Il link `/pair/:code` **non lo consuma**: lo
  *precompila* nel muso (ADR-130), e la persona deve confermare e tocca ancora **Entra**.
- **Link via email** (`/v1/login/email`, `/login/:secret`): entra da solo, ma dà una chiave
  **`owner`** (30 giorni) e parte **solo** verso `UGO_OWNER_EMAIL`: chi la possiede è, per
  costruzione, il titolare (ADR-127, punto 3).

Quindi: o due gesti con un codice scritto o letto a voce, oppure un solo gesto ma con l'autorità
del titolare. Per chi **riceve** servono un solo gesto **e** l'autorità minima.

## Decisione proposta

1. **Un link d'ingresso monouso, emesso da un amministratore.** Nuova rotta
   `POST /v1/entry-links` (guardata, `requireAdmin`, come `/v1/pairing-codes`): restituisce
   un URL `https://<casa>/enter/<segreto>`. Il segreto è `randomBytes(32)` in base64url, **in chiaro
   solo nell'URL**; nel database sta il suo SHA-256 (come `login_links` e `pairing_codes`).
2. **Dà una chiave `member`, mai `owner`.** Stessa autorità di un dispositivo abbinato; compare
   nel pannello fra «Le chiavi di casa» come «dispositivo: link d'ingresso» e si revoca da lì.
3. **Si consuma con un tocco, non con l'apertura.** Aprire l'URL (GET) **non** brucia il link: il
   muso mostra una schermata con un solo pulsante e il consumo avviene con `POST`
   (`/v1/entry-links/redeem`). Motivo: anteprime di messaggistica, antivirus e prefetch aprono i
   link da soli e brucerebbero un link «che entra con un GET» prima che la persona lo tocchi
   (è il difetto per cui si scarta l'alternativa B qui sotto).
4. **Scade presto.** Default di lavoro: **24 ore**, una volta sola (il link viaggia fra due persone,
   non nei dieci minuti del codice letto in presenza). La durata è una proposta, non una misura.
5. **Stessa difesa delle altre porte senza chiave**: `AttemptLimiter` per IP (5/min), risposta
   uniforme su link inesistente, scaduto o già usato (redirect `/?accesso=scaduto`, 401 sul POST),
   una riga nel giornale (`entry_link_issued`, `entry_link_redeemed`) **senza il segreto e senza
   nessun dato di chi riceve**.
6. **Un link, una creatura consegnata.** Emettere il link **non crea** niente (regola 14): la
   creatura esiste già e il link porta soltanto dentro la casa che la ha. Nessuna scelta di tratti
   (regola 13).

## Alternative scartate

- **A — Riusare il link dell'email del titolare per chi riceve.** Dà `owner` (e 30 giorni) a un
  acquirente: scartata, è precisamente l'autorità che non deve avere.
- **B — Consumare il codice di abbinamento all'apertura di `/pair/:code`.** Più piccola, stessa
  autorità `member`, ma un `GET` che consuma viene bruciato dalle anteprime e dai controlli
  automatici. Scartata per questo, non per il costo.
- **C — Mandare il link per email al ricevente.** Richiede di custodire l'indirizzo di un terzo
  (PII, retention, base giuridica) e oggi la porta email vale solo per il titolare. Rimandata: non
  serve al primo incontro e si decide con chi ha titolo legale (spec §9.1).

## Conseguenze

- **BO:** una tabella (`entry_links`: `account_id`, `token_hash`, `expires_at`, `used_at`,
  `token_id`, `created_by_token_id`) **via drizzle-kit**, senza RLS come `login_links` (si legge prima
  di sapere chi bussa); servizio e rotte accanto a `deviceAccess`; `needsToken` (ADR-127, punto 1)
  aggiunge `/v1/entry-links/redeem` e `/enter/*` all'elenco unico delle eccezioni, **con il test**.
- **`/admin` (regola 12):** un pulsante accanto a «Genera un codice» in «Abbina un dispositivo»,
  che passa da `call()`; gli id nel markup (`script.test.ts`).
- **FE (regola 12):** `apps/face` gestisce `/enter/…` come oggi `?pair=`: schermata con un pulsante.
  **Cambia `apps/face`: serve ricostruire il bundle** e dichiararlo nelle note di rilascio. Anche
  `deepLinks` e l'`apple-app-site-association` (`/pair/*`, `/login/*`) vanno estesi a `/enter/*`
  perché l'app iOS apra il link.
- **Test:** Postgres vero (monouso con due `POST` insieme, scaduto, ruolo `member`, un `GET` non lo
  consuma), e e2e col browser vero sul percorso «link → un tocco → connesso».
- **Documentazione utente (regola 11):** `entrare-da-fuori-casa.md` e `primo-avvio.md`.
- **Misura:** nessun tempo umano. Che il link tolga davvero attrito lo dicono le cinque sessioni
  (scheda, riga 1), non questo ADR.

## Ancora aperto

1. Conferma del proprietario della raccomandazione e della durata (24 ore).
2. **Come arriva il link a chi riceve** (chi lo manda, con che canale): fuori da questo ADR; oggi
   lo copia un amministratore dal pannello. Lo specifica la spec della consegna/vetrina.
3. Se il link debba portare anche il nome del ricevente (no, per ora: nessun dato personale nel link).
