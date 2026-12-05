import cors from "@fastify/cors";
import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { registerAudioRoutes, type AudioStorageConfig } from "./routes/audio.js";
import { createAuditLog } from "./services/auditLog.js";
import { createAuthGuard, registerTenantResolution, registerTokenWall } from "./routes/guard.js";
import { registerDeviceAccessRoutes } from "./routes/deviceAccess.js";
import type { Mailer } from "./services/resendMailer.js";
import { allowedOrigins, redactToken, securityHeaders } from "./services/webSecurity.js";

import { registerCapabilitiesRoute, type Capability } from "./routes/capabilities.js";
import { registerAccountRoutes } from "./routes/accounts.js";
import { registerCommercialRoutes } from "./routes/commercial.js";
import { registerReceiptRoutes } from "./routes/receipts.js";
import { registerSubscriptionRoute } from "./routes/subscription.js";
import { registerSubscriptionEventRoute } from "./routes/subscriptionEvents.js";
import { registerSubscriptionLifecycleRoutes } from "./routes/subscriptionLifecycle.js";
import type { LifecycleConfig } from "./services/subscriptionLifecycle.js";
import { registerJobsRoutes } from "./routes/jobs.js";
import { registerAdminRoutes } from "./routes/admin/index.js";
import { registerArchiveRoutes } from "./routes/archive.js";
import { registerMemoryGraphRoutes } from "./routes/memoryGraph.js";
import { registerJournalRoutes } from "./routes/journal.js";
import { registerKeysRoutes } from "./routes/keys.js";
import { registerPackRoutes } from "./routes/pack/index.js";
import { registerDataSummaryRoute, registerPrivacyRoutes } from "./routes/privacy.js";
import { registerSoulExportRoutes, type SoulExportRun } from "./routes/soulExport.js";
import { registerCostRoutes } from "./routes/costs.js";
import { registerStatsRoute } from "./routes/stats.js";
import { registerDebugChatRoute } from "./routes/debugChat.js";
import { registerFaceStatic } from "./routes/faceStatic.js";
import { registerFaceWs } from "./routes/faceWs.js";
import { registerCouncilRoutes } from "./routes/council.js";
import { registerDeskRoutes } from "./routes/desk.js";
import { registerGenomeRoutes } from "./routes/genome.js";
import { registerGosiniRoutes } from "./routes/gosini.js";
import { DEFAULT_LITTER_COST_USD } from "./services/litterCost.js";
import { registerLitterRoutes } from "./routes/litters.js";
import { registerPiggyBankRoutes } from "./routes/piggybank.js";
import { registerDowryRoutes } from "./routes/dowry.js";
import { registerFarewellRoutes } from "./routes/farewell.js";
import { registerCheckinRoutes } from "./routes/checkins.js";
import { registerMemoryBookRoutes } from "./routes/memoryBook.js";
import { registerPackMoodRoutes } from "./routes/packMood.js";
import { registerDiaryRoutes } from "./routes/diary.js";
import { registerAlbumRoutes } from "./routes/album.js";
import { registerTieRoutes } from "./routes/ties.js";
import { registerTransferRoutes } from "./routes/transfer.js";
import { registerVetrinaRoutes } from "./routes/vetrina.js";
import { registerAdoptionPaymentRoute } from "./routes/adoptionPayment.js";
import { registerStripeWebhookRoute } from "./routes/stripeWebhook.js";
import { registerAdoptionRoutes } from "./routes/adoptions.js";
import { isCollectorCall } from "./services/collectorAuth.js";
import { registerListRoutes } from "./routes/lists.js";
import { registerHouseDocRoutes, type HouseDocsStorage } from "./routes/houseDocs.js";
import { registerPlaceRoutes } from "./routes/places.js";
import { PeerService } from "./services/peerService.js";
import { RegistryClient } from "./services/registryClient.js";
import type { CouncilService } from "./services/council/councilService.js";
import type { GosinoRegistry } from "./services/pack/runtimes.js";
import { registerHealthRoute, type HealthDeps } from "./routes/health.js";
import { registerDiagnosticsRoute } from "./routes/diagnostics.js";
import type { DiagnosticsDeps } from "./services/diagnostics/deps.js";
import { registerMeetingArchiveRoutes } from "./routes/meetingArchive.js";
import { registerMeetingsRoutes } from "./routes/meetings.js";
import { registerCustomersRoutes } from "./routes/customers.js";
import { registerCustomerApprovalRoutes } from "./routes/customerApproval.js";
import { registerCustomerSourcesRoutes } from "./routes/customerSources.js";
import { registerPrintRoutes } from "./routes/prints.js";
import { registerFeedRoutes } from "./routes/feeds.js";
import { registerMcpRoute, type McpRouteDeps } from "./routes/mcp.js";
import { registerSttRoute, type SttRouteDeps } from "./routes/stt.js";
import { registerTtsRoute, type TtsRouteDeps } from "./routes/tts.js";
import { registerWeatherRoute, type WeatherDeps } from "./routes/weather.js";
import { registerPropRoutes } from "./routes/props.js";
import { registerReceptionRoutes } from "./routes/reception.js";
import { registerPhoneRoutes } from "./routes/phone.js";
import { CallMemory, PhoneAudioStore } from "./services/phone/phoneMemory.js";
import { PhoneService } from "./services/phone/phoneService.js";
import { AlbumService } from "./services/albumService.js";
import { AnswerCache } from "./services/reception/answerCache.js";
import { CustomerChatService, type HouseClock } from "./services/reception/customerChatService.js";
import type { CustomerQuota } from "./services/reception/customerQuota.js";
import { CustomerRewardService } from "./services/reception/customerReward.js";
import type { GithubLiveService } from "./services/reception/githubLiveService.js";
import type { ChatLlm, ConfiguredModels, EmbeddingsClient, LocalTtsClient } from "@ugo/memory";
import { registerV1Routes, type V1Deps } from "./routes/v1.js";
import { PropService } from "./services/propService.js";
import { SceneHub } from "./services/sceneHub.js";
import { registerVolitionRoutes } from "./routes/volition.js";
import type { InitiativeSwitch } from "./services/volition/initiativeSwitch.js";
import type { FaceGateway } from "./services/faceGateway.js";
import type { MeetingsService } from "./services/meetingsService.js";
import type { ExportService } from "./services/privacy/exportService.js";
import type { ForgetService } from "./services/privacy/forgetService.js";
import type { SpeciesMap } from "@ugo/shared";
import type { DbClient } from "@ugo/db";

/** ADR-127: la casa raggiungibile dal web. */
export interface WebOptions {
  /** `https://ugo.omeganodes.ai`: l'origine pubblica, per CORS, HSTS e i link */
  publicUrl?: string;
  /** origini in più ammesse a leggere le risposte (oltre a pubblica e Capacitor) */
  extraOrigins?: string[];
  /** quanti proxy fidati davanti (Coolify: 1) */
  trustProxy?: number;
  /** `TEAMID.bundle` per apple-app-site-association */
  appleAppIds: string[];
  /** il link via email: assente = la porta risponde 501 */
  magicLink?: { mailer: Mailer; ownerEmail: string };
}

export interface ServerOptions extends HealthDeps {
  logger?: boolean;
  /** absolute path of the built face bundle; absent in dev, where Vite serves it */
  faceRoot?: string;
  /**
   * Quali funzioni facoltative sono accese, e perché le altre no.
   *
   * Valutata a ogni richiesta e non alla costruzione: una variabile aggiunta
   * stanotte si vede stamattina senza riavviare per guardare.
   */
  capabilities?: () => Capability[];
  /**
   * La diagnostica di tutti i container (`/v1/diagnostics`).
   *
   * Il database non si passa: è già `options.db`, ed è lo stesso. Assente =
   * la rotta non esiste e il pannello mostra la sezione vuota dicendo perché,
   * che è il comportamento di ogni altra funzione facoltativa qui dentro.
   */
  diagnostics?: Omit<DiagnosticsDeps, "db">;
  /**
   * ADR-127: la casa sul web. Assente = come prima (rete di casa o tailnet),
   * con le stesse intestazioni di sicurezza e le stesse porte di abbinamento.
   */
  web?: WebOptions;
  /**
   * ADR-061: far nascere una casa dal pannello.
   *
   * Iniettata perché serve la chiave madre, che il server non possiede: è la
   * stessa `createAccount` che usa `ugo casa nuova`, e senza di lei la
   * rotta risponde 501 invece di fingere.
   */
  /**
   * ADR-135: la rete verso la BCE per il cambio, iniettabile come il geocoding del meteo. Assente = la rete
   * vera: i test passano il loro fetcher e la CI non dipende dalla BCE.
   */
  exchangeRateFetcher?: typeof fetch;
  createHouse?: (
    db: DbClient,
    input: {
      slug: string;
      name: string;
      kind?: "famiglia" | "azienda" | undefined;
      timezone?: string | undefined;
      gosinoName?: string | undefined;
    },
  ) => Promise<{ accountId: string; slug: string; persona: string; ownerToken: string; tokenId: string }>;
  /**
   * v1 feature surface; omitted only by infra-focused tests.
   *
   * `guard` è escluso perché nasce qui dentro (`createAuthGuard(audit)`, con
   * l'audit di questo server): chi costruisce il server non lo porta, lo riceve.
   */
  features?: Omit<V1Deps, "db" | "guard"> & {
    face?: FaceGateway;
    audio?: AudioStorageConfig;
    /**
     * ADR-122: il bucket delle foto — un secchio diverso da quello dell'audio,
     * perché una foto e una registrazione hanno durate e diritti diversi.
     * Assente = l'album non ha dove tenerle, e le rotte lo dicono invece di
     * far credere che una foto si stia conservando.
     */
    photos?: AudioStorageConfig;
    meetings?: MeetingsService;
    privacy?: {
      forget: (db: DbClient) => ForgetService;
      exporter: (db: DbClient) => ExportService;
    };
    /** ADR-132: l'anima in un archivio .ugosoul. Assente = le rotte non esistono. */
    soulExport?: SoulExportRun;
    stats?: {
      dailyBudgetUsd: number;
      timezone: string;
      /** UGOMKT-7: i modelli che dividono la spesa per categoria e la soglia dell'avviso. Assente = niente `/v1/costs` */
      costs?: { models: ConfiguredModels; capAlertDays: number };
    };
    /** the pack surface (ADR-014); the Umwelt map comes from configuration */
    speciesMap?: SpeciesMap;
    /** ADR-031: a way to ask all of them at once. Local models only. */
    council?: { council: CouncilService };
    /**
     * ADR-036: the population — born, listed, moved between rooms. Independent
     * of the council: a house can have several creatures and never convene one.
     * ADR-019 phase 2 removed its `accountId` dependency: which house a birth
     * belongs to is a property of the request, not of the process.
     */
    gosini?: {
      /**
       * ADR-070: the house's data key, so a birth can be signed by both
       * parents (their private keys are ciphertext at rest). Absent = births
       * still happen, with an `unsigned` lineage.
       */
      dataKey?: Buffer;
      /**
       * ADR-073: il libro genealogico, in un container suo. Assente = si
       * nasce lo stesso, senza atto in catena.
       */
      chain?: { baseUrl: string; token: string };
      /** ADR-074: senza, il sapere adottato si ripesca solo per parole */
      embedder?: { embed: (texts: string[]) => Promise<number[][]> };
      /**
       * ADR-103: quanto costa un cucciolo, dalla terza generazione in poi.
       * Assente = `DEFAULT_LITTER_COST_USD`.
       */
      litterCostUsd?: number;
      /**
       * ADR-111: il bucket privato dei documenti di casa. Assente = il
       * caricamento risponde 503 e lo dice, invece di accettare un file che
       * non ha dove andare.
       */
      houseDocsStorage?: HouseDocsStorage;
    };
    /** ADR-032: the per-exemplar runtimes a socket can ask to be */
    registry?: GosinoRegistry;
    /** ADR-034: the runtime override on UGO_INITIATIVE, for /admin */
    initiative?: InitiativeSwitch;
    /** bearer token protecting destructive/expensive routes */
    internalToken?: string;
    /** ADR-138: il segreto dell'incassatore; assente = si paga solo a mano */
    collectorToken?: string;
    /** ADR-140: il segreto del webhook di Stripe; assente = la rotta non esiste */
    stripeWebhookSecret?: string;
    /** ADR-139: il ciclo dell'abbonamento (prova, disdetta, recesso); assente = spento e le sue rotte non esistono */
    payments?: LifecycleConfig;
    dreamTriggerUrl?: string;
    /**
     * ADR-051: the reception's door. Registered only when the dedicated
     * service secret is configured — no secret, no public-facing surface.
     * The chat service is built HERE so it shares the one audit logger.
     */
    reception?: {
      token: string;
      dataKey: Buffer;
      /** ADR-098: la connessione della casa del cliente, per i servizi della reception */
      dbFor?: (accountId: string) => DbClient;
      quota: CustomerQuota;
      llmFor: (accountId: string, gosinoId: string, clock?: HouseClock) => ChatLlm;
      /** ADR-054: retrieval over the knowledge index */
      embedder?: EmbeddingsClient;
      /** ADR-054: live PRs/commits on live-state questions */
      github?: GithubLiveService;
      /** ADR-058: UGO_CUSTOMER_WEEKLY_REWARDS — il muro della mela */
      weeklyRewards: number;
    };
    /**
     * ADR-128: il gosino al telefono. Registrato solo col segreto dedicato e
     * la casa che risponde: senza, la porta non esiste.
     */
    phone?: {
      token: string;
      accountId: string;
      dataKey: Buffer;
      dbFor?: (accountId: string) => DbClient;
      quota: CustomerQuota;
      llmFor: (accountId: string, gosinoId: string, clock?: HouseClock) => ChatLlm;
      tts: LocalTtsClient & { usdPerChar(): Promise<number> };
      embedder?: EmbeddingsClient;
      github?: GithubLiveService;
    };
    /** ADR-052: the house side — customers CRUD, assignment, tokens, triage */
    customers?: {
      dataKey: Buffer;
      /** ADR-054: the private docs bucket; absent = uploads answer 503 */
      docsStorage?: AudioStorageConfig;
      /** optional HTTP trigger of the jobs runner for an out-of-band sync */
      syncTriggerUrl?: string;
    };
    /**
     * ADR-057: chi rivendica un'impronta ignota, per casa.
     *
     * Una funzione della casa e non un'istanza sola, per la stessa ragione di
     * `recognition` in `RuntimeDeps`: i profili biometrici sono per casa, e un
     * riconoscitore costruito una volta confronterebbe il volto di una famiglia
     * coi centroidi di un'altra.
     */
    prints?: (accountId: string) => {
      claimPrint: (input: {
        printId: string;
        beingId: string;
        gosinoId: string;
      }) => Promise<"learned" | "refused" | "unreachable">;
    };
    /** gruppo 12: il meteo vero per il cielo del recinto; assente = rotta muta */
    /** `db` lo mette il server: chi lo costruisce porta solo il ripiego d'ambiente */
    weather?: Omit<WeatherDeps, "db">;
    /** backlog gruppo 3: il server MCP di sola lettura — assente = la rotta non esiste */
    mcp?: { embedder: McpRouteDeps["embedder"]; dataKey?: Buffer };
    /** gruppo 13: la voce interim — assente = 204 e voce di sistema */
    tts?: TtsRouteDeps["tts"];
    /** decisione 2026-08-16: la voce di casa (Piper), gradino di mezzo */
    ttsLocal?: TtsRouteDeps["local"];
    /** gruppo 13: la dettatura locale, per casa — assente = 501 e browser */
    stt?: SttRouteDeps["transcriber"];
  };
}

/**
 * Composition root for the HTTP/WS surface. Dependencies are injected so
 * tests wire real ephemeral infrastructure (Testcontainers) instead of mocks.
 */
export function buildServer(options: ServerOptions): FastifyInstance {
  // No PII and no payload contents in logs (CLAUDE.md rule 6): IDs only.
  const web = options.web;
  const serverOptions: FastifyServerOptions = {
    logger:
      options.logger === false
        ? false
        : {
            redact: ["req.headers.authorization", "req.headers.cookie"],
            // il token del socket viaggia in query: l'url si scrive senza
            serializers: {
              req: (request: { method: string; url: string }) => ({
                method: request.method,
                url: redactToken(request.url),
              }),
            },
          },
    // ADR-127: dietro il proxy di Coolify l'IP vero è nell'header, e il limite
    // sui tentativi conta per IP
    // un numero di salti, non «tutti»: fidarsi di tutti farebbe leggere l'IP che
    // il client stesso scrive nell'header, e il limite si aggirerebbe
    ...(web?.trustProxy !== undefined && {
      trustProxy: (_address: string, hop: number) => hop < (web.trustProxy ?? 0),
    }),
  };
  const app = Fastify(serverOptions);
  // In produzione il muso lo serve soul (`faceRoot`, cioè `UGO_FACE_DIR`):
  // stessa origin, quindi CORS non serve a niente e riflettere qualunque
  // `Origin` regala soltanto a una pagina qualsiasi il diritto di LEGGERE le
  // risposte di soul. La giustificazione storica — «no cookies or
  // credentials» — copre i cookie e non copre il resto: il pannello tiene il
  // bearer in `localStorage` sulla stessa origin, e le rotte aperte per
  // ADR-007 rispondono comunque a chi le chiama.
  //
  // In dev il muso gira su Vite, su una porta diversa: lì la posizione
  // permissiva resta quella giusta, ed è l'unico posto in cui serviva.
  //
  // ADR-127: con la casa sul web le origini ammesse sono un elenco chiuso —
  // l'indirizzo pubblico e la shell dell'app (Capacitor) — e nient'altro.
  app.register(cors, {
    origin:
      options.faceRoot === undefined && web === undefined
        ? true
        : allowedOrigins(web?.publicUrl, web?.extraOrigins ?? []),
  });
  const headers = securityHeaders(web?.publicUrl);
  app.addHook("onSend", async (_request, reply) => {
    for (const [name, value] of Object.entries(headers)) reply.header(name, value);
  });
  // audio arrives as bytes, not JSON: without this Fastify refuses the body
  // with a 415 before any route sees it
  app.addContentTypeParser(
    ["audio/webm", "audio/ogg", "audio/wav", "application/octet-stream"],
    { parseAs: "buffer" },
    (_request, payload, done) => {
      done(null, payload);
    },
  );
  // health answers before anyone asks who is calling: it must not depend on
  // authentication to say the database is gone
  registerHealthRoute(app, options);
  if (options.features !== undefined) {
    const {
      face,
      audio,
      photos,
      meetings,
      privacy,
      soulExport,
      stats,
      speciesMap,
      council,
      gosini,
      registry,
      initiative,
      internalToken,
      collectorToken,
      stripeWebhookSecret,
      payments,
      dreamTriggerUrl,
      reception,
      customers,
      prints,
      weather,
      mcp,
      tts,
      ttsLocal,
      stt,
      ...v1
    } = options.features;
    // first, and before every route below it: Fastify binds onRequest hooks to
    // the routes declared after them
    registerTenantResolution(app, {
      db: options.db,
      ...(internalToken !== undefined && { legacyToken: internalToken }),
    });
    // ADR-049: uno solo, per la stessa ragione per cui `llmClient` e' uno solo
    const audit = createAuditLog(options.db, app.log);
    // ADR-127: subito dopo la risoluzione, prima di ogni rotta
    // ADR-138: l'incassatore passa il muro solo sul pagamento di un'adozione
    registerTokenWall(app, audit, (request) => isCollectorCall(request, collectorToken));
    // ADR-056: chi guarda quale stanza, adesso. Uno per processo, come l'audit
    const scenes = new SceneHub();
    const props = new PropService(options.db);
    const guard = createAuthGuard(audit);
    // ADR-100: le chiavi di casa, le correzioni, il nome della stanza
    registerKeysRoutes(app, { db: options.db, guard, audit });
    // ADR-127: abbinare un dispositivo, entrare con l'email, i link dell'app
    registerDeviceAccessRoutes(app, {
      db: options.db,
      guard,
      audit,
      appleAppIds: web?.appleAppIds ?? [],
      ...(web?.publicUrl !== undefined && { publicUrl: web.publicUrl }),
      ...(web?.magicLink !== undefined && { magicLink: web.magicLink }),
    });
    registerV1Routes(app, {
      db: options.db,
      ...v1,
      guard,
      ...(registry !== undefined && { registry }),
    });
    if (initiative !== undefined) {
      registerVolitionRoutes(app, {
        db: options.db,
        guard,
        initiative,
        ...(registry !== undefined && { registry }),
      });
    }
    // Guardata: è una pagina di chat pronta all'uso che scrive nella biografia
    // della casa e spende il salvadanaio, e l'immagine di produzione la serve
    // esattamente come in sviluppo. «Debug» è il nome, non un confine.
    registerDebugChatRoute(app, guard);
    // il selettore del pannello: aperta al solo token, che e' gia' abbastanza
    // — dice quali case *quel* token puo' vedere, e per quasi tutti e' una
    registerAccountRoutes(app, {
      db: options.db,
      guard,
      audit,
      ...(options.createHouse !== undefined && { createHouse: options.createHouse }),
    });
    // UGOMKT-7: lo stato dell'abbonamento, solo dall'operatore
    registerSubscriptionRoute(app, { db: options.db, guard, audit });
    // ADR-139: solo con UGO_PAYMENTS=on. Gli eventi di pagamento arrivano dall'incassatore, mai da un token di casa
    if (payments !== undefined) {
      registerSubscriptionLifecycleRoutes(app, { db: options.db, guard, audit, config: payments });
      registerSubscriptionEventRoute(app, { db: options.db, audit, collectorToken });
    }
    // ADR-136: le ricevute registrate dall'operatore, per casa
    registerReceiptRoutes(app, { db: options.db, guard, audit, timezone: stats?.timezone ?? "Europe/Rome" });
    // ADR-135: il listino dei piani e il cambio, solo dall'operatore
    registerCommercialRoutes(app, {
      db: options.db,
      guard,
      audit,
      timezone: stats?.timezone ?? "Europe/Rome",
      ...(options.exchangeRateFetcher !== undefined && { fetcher: options.exchangeRateFetcher }),
    });
    // cosa è acceso e cosa no: il pannello lo mostra invece di far cercare
    // un guasto dove c'è solo una variabile non impostata
    if (options.capabilities !== undefined) {
      registerCapabilitiesRoute(app, { guard, snapshot: options.capabilities });
    }
    // e come stanno i container che quelle funzioni le fanno girare: una riga
    // per servizio, coi millisecondi accanto. `/health` resta un battito per
    // docker; questa è la pagina che apre una persona
    if (options.diagnostics !== undefined) {
      registerDiagnosticsRoute(app, { ...options.diagnostics, db: options.db, guard });
    }
    // gruppo 12: il tempo che fa, per il cielo del recinto. Aperta come
    // /v1/rooms — il corpo non porta un token — e muta senza coordinate
    registerWeatherRoute(app, { db: options.db, ...(weather ?? {}) });
    // gruppo 13: la voce interim — il salvadanaio sta nel client (regola 3)
    // backlog gruppo 3: la memoria interrogabile da altri agenti, sola lettura
    if (mcp !== undefined) {
      registerMcpRoute(app, {
        db: options.db,
        embedder: mcp.embedder,
        // ADR-079: il diario esce da qui in chiaro comunque sia scritto
        ...(mcp.dataKey !== undefined && { dataKey: mcp.dataKey }),
      });
    }
    registerTtsRoute(app, {
      db: options.db,
      ...(tts !== undefined && { tts }),
      ...(ttsLocal !== undefined && { local: ttsLocal }),
    });
    registerSttRoute(app, { db: options.db, ...(stt !== undefined && { transcriber: stt }) });
    registerJobsRoutes(app, {
      db: options.db,
      guard,
      audit,
      ...(dreamTriggerUrl !== undefined && { dreamTriggerUrl }),
    });
    if (audio !== undefined) {
      registerAudioRoutes(app, audio, guard);
    }
    if (meetings !== undefined) {
      registerMeetingsRoutes(app, { db: options.db, service: meetings, guard });
    }
    if (privacy !== undefined) {
      registerPrivacyRoutes(app, { db: options.db, ...privacy, guard, audit });
    }
    if (soulExport !== undefined) {
      registerSoulExportRoutes(app, { db: options.db, run: soulExport, guard, audit });
    }
    // ADR-090: e i conti sempre, anche senza i due servizi — dire cosa si
    // tiene è il gradino prima di ogni diritto
    registerDataSummaryRoute(app, { db: options.db, guard });
    /**
     * ADR-104 — la scrivania: i gesti che si facevano solo in psql. Sta qui e
     * non dentro `if (gosini)` perché ritirare un esemplare e scrivergli un
     * ricordo sono azioni del titolare, non del sottosistema genetico.
     */
    registerDeskRoutes(app, {
      db: options.db,
      guard,
      audit,
      ...(registry !== undefined && { registry }),
    });
    // the archive is about memories and meetings, and had no business being
    // gated on the species map: it was registered there only because both
    // arrived in the same afternoon
    registerArchiveRoutes(app, {
      db: options.db,
      chat: v1.chat,
      guard,
      audit,
      // ADR-104: senza embedder il ricordo scritto a mano nasce senza vettore
      ...(gosini?.embedder !== undefined && { embedder: gosini.embedder }),
      // ADR-086: senza la chiave il pannello mostrava il lascito in base64
      ...(gosini?.dataKey !== undefined && { dataKey: gosini.dataKey }),
      ...(registry !== undefined && { registry }),
    });
    registerMemoryGraphRoutes(app, { db: options.db, guard });
    /**
     * ADR-104: le riunioni hanno il loro archivio — elencarle, rileggerle,
     * buttarle. Registrato qui accanto ai ricordi perché è la stessa pagina
     * del pannello, ma in un modulo suo: una trascrizione non è un ricordo di
     * UGO, sono le parole di qualcun altro.
     */
    registerMeetingArchiveRoutes(app, {
      db: options.db,
      guard,
      audit,
      ...(gosini?.dataKey !== undefined && { dataKey: gosini.dataKey }),
    });
    // ADR-056: gli arredi. L'hub e' condiviso fra le rotte che li spostano e i
    // socket che li mostrano — e' l'unica cosa che i due hanno in comune, ed e'
    // il motivo per cui il pannello si vede sul chiosco senza ricaricare.
    registerPropRoutes(app, { db: options.db, guard, hub: scenes });
    // ADR-060: i feed della casa — la lista; il download è dei job
    registerFeedRoutes(app, { db: options.db, guard, audit });
    // ADR-057: le facce che non sappiamo di chi siano. Guardata tutta: qui
    // dentro ci sono impronte di persone che non hanno acconsentito.
    registerPrintRoutes(app, {
      db: options.db,
      guard,
      audit,
      ...(prints !== undefined && { recognition: prints }),
      // ADR-057, la seconda metà: il claim del volto manda l'invito «fatti
      // sentire la voce» sui corpi della casa — tutti, perché la persona sta
      // davanti a uno di loro e soul non sa quale
      ...(registry !== undefined && {
        faces: (accountId: string) => ({
          askVoice: (beingId: string, name: string): void => {
            for (const runtime of registry.all(accountId)) {
              runtime.gateway.broadcastAskVoice(beingId, name);
            }
          },
        }),
      }),
    });
    if (speciesMap !== undefined) {
      registerPackRoutes(app, {
        db: options.db,
        speciesMap,
        guard,
        ...(audio !== undefined && { audio }),
        // ADR-058: una correzione è per **una** creatura, e senza il registro
        // non c'è modo di sapere quale
        ...(registry !== undefined && { registry }),
      });
      registerAdminRoutes(app);
    }
    if (gosini !== undefined) {
      registerGosiniRoutes(app, {
        db: options.db,
        guard,
        ...gosini,
        ...(registry !== undefined && { registry }),
      });
      // ADR-105: il genoma si rilegge — in sola lettura, e per sempre
      registerGenomeRoutes(app, { db: options.db, guard });
      // ADR-069: the litter lives and dies with the population routes
      // (const per il narrowing: dentro la closure TS non vede più l'if)
      const peerKey = gosini.dataKey;
      registerLitterRoutes(app, {
        db: options.db,
        guard,
        ...(registry !== undefined && { registry }),
        // ADR-070: whoever holds the data key can mint the parents' signatures
        ...(peerKey !== undefined && {
          peers: (db: DbClient) => new PeerService(db, peerKey),
        }),
        // ADR-073: gli atti vanno nel libro genealogico, se ce n'è uno
        ...(gosini.chain !== undefined && {
          chain: new RegistryClient(gosini.chain),
        }),
        litterCostUsd: gosini.litterCostUsd ?? DEFAULT_LITTER_COST_USD,
      });
      // ADR-072: il salvadanaio vive con la popolazione, come la cucciolata
      registerPiggyBankRoutes(app, { db: options.db, guard });
      // ADR-074/075: la dote e il congedo — servono la chiave della casa,
      // che è ciò che avvolge la chiave dell'interiorità di ogni esemplare
      if (gosini.dataKey !== undefined) {
        registerDowryRoutes(app, {
          db: options.db,
          guard,
          dataKey: gosini.dataKey,
          ...(gosini.embedder !== undefined && { embedder: gosini.embedder }),
          ...(registry !== undefined && { registry }),
        });
        // ADR-076: le liste si vedono e si spuntano anche dal pannello
        registerListRoutes(app, { db: options.db, guard, dataKey: gosini.dataKey });
        // ADR-111: i documenti di casa — «UGO conosce solo ciò che ha sentito»
        registerHouseDocRoutes(app, {
          db: options.db,
          guard,
          dataKey: gosini.dataKey,
          ...(gosini.houseDocsStorage !== undefined && { storage: gosini.houseDocsStorage }),
        });
        // ADR-102: il giornale, le conversazioni di casa, chi è stato visto
        registerJournalRoutes(app, {
          db: options.db,
          guard,
          dataKey: gosini.dataKey,
          // ADR-101: chi è collegato adesso, dal registro dei socket
          kiosks: (accountId: string) => scenes.connected(accountId),
        });
        // ADR-079: il libro della vita, che nessuno aveva mai potuto leggere
        registerDiaryRoutes(app, {
          db: options.db,
          guard,
          dataKey: gosini.dataKey,
          ...(registry !== undefined && { registry }),
        });
        // ADR-087: come sta il branco nel tempo, una serie per creatura
        registerPackMoodRoutes(app, { db: options.db, guard });
        // ADR-086: il libro dei ricordi — scorrere, non solo cercare
        registerMemoryBookRoutes(app, {
          db: options.db,
          guard,
          dataKey: gosini.dataKey,
          ...(registry !== undefined && { registry }),
        });
        // ADR-085: le domande che tornano, viste e fermabili dal pannello
        registerCheckinRoutes(app, { db: options.db, guard });
        // ADR-138: il pagamento, una sola porta per l'allevamento e per l'incassatore
        registerAdoptionPaymentRoute(app, { db: options.db, guard, audit, collectorToken });
        // ADR-140: Stripe dice che un'adozione è pagata (firmato, e solo col segreto in configurazione)
        if (stripeWebhookSecret !== undefined) {
          registerStripeWebhookRoute(app, { db: options.db, audit, secret: stripeWebhookSecret });
        }
        // ADR-084: l'adozione — prenotare è pubblico, il resto è dell'allevamento
        registerAdoptionRoutes(app, {
          db: options.db,
          guard,
          ...(options.createHouse !== undefined && {
            createHouse: async (db: DbClient, input: { slug: string; name: string; timezone?: string | undefined }) => {
              const born = await options.createHouse?.(db, {
                slug: input.slug,
                name: input.name,
                ...(input.timezone !== undefined && { timezone: input.timezone }),
              });
              if (born === undefined) throw new Error("le case non si creano qui");
              return { accountId: born.accountId, ownerToken: born.ownerToken };
            },
          }),
          ...(registry !== undefined && { registry }),
          ...(gosini.chain !== undefined && { chain: new RegistryClient(gosini.chain) }),
        });
        // ADR-083: la vetrina — guardare è pubblico, mettere in vetrina no
        registerVetrinaRoutes(app, {
          db: options.db,
          guard,
          ...(gosini.chain !== undefined && { chain: new RegistryClient(gosini.chain) }),
        });
        // ADR-082: la cessione di un nato, e l'atto in catena
        registerTransferRoutes(app, {
          db: options.db,
          guard,
          ...(registry !== undefined && { registry }),
          ...(gosini.chain !== undefined && { chain: new RegistryClient(gosini.chain) }),
        });
        registerFarewellRoutes(app, {
          db: options.db,
          guard,
          dataKey: gosini.dataKey,
          ...(registry !== undefined && { registry }),
          ...(gosini.chain !== undefined && { chain: new RegistryClient(gosini.chain) }),
        });
        // ADR-122: l'album. Serve la KEK (i pixel sono cifrati con la DEK
        // della casa) e il bucket; senza bucket le rotte esistono e lo dicono,
        // invece di far credere che una foto si stia conservando
        const album = new AlbumService({
          db: options.db,
          masterKey: gosini.dataKey,
          ...(photos !== undefined && { storage: photos }),
        });
        // ADR-099: le parentele fra le case e le cartoline — serve la KEK,
        // perché il testo viaggia ri-cifrato con la DEK della destinataria.
        // E l'album, perché una cartolina può portare una foto (ADR-122)
        registerTieRoutes(app, {
          db: options.db,
          guard,
          dataKey: gosini.dataKey,
          audit,
          album,
        });
        registerAlbumRoutes(app, { db: options.db, guard, audit, album });
      }
    }
    if (council !== undefined) {
      registerCouncilRoutes(app, { db: options.db, guard, ...council });
    }
    if (stats !== undefined) {
      const { costs, ...statsDeps } = stats;
      registerStatsRoute(app, {
        db: options.db,
        ...statsDeps,
        guard,
        ...(registry !== undefined && { registry }),
      });
      if (costs !== undefined) {
        registerCostRoutes(app, {
          db: options.db,
          guard,
          models: costs.models,
          capAlertDays: costs.capAlertDays,
          dailyBudgetUsd: stats.dailyBudgetUsd,
          timezone: stats.timezone,
        });
      }
    }
    if (customers !== undefined) {
      registerCustomersRoutes(app, {
        db: options.db,
        guard,
        dataKey: customers.dataKey,
        audit,
        // ADR-093: l'oblio cancella anche i documenti dal bucket
        ...(customers.docsStorage !== undefined && { docsStorage: customers.docsStorage }),
      });
      registerCustomerApprovalRoutes(app, { db: options.db, guard, audit });
      registerCustomerSourcesRoutes(app, {
        db: options.db,
        guard,
        dataKey: customers.dataKey,
        audit,
        ...(customers.docsStorage !== undefined && { docsStorage: customers.docsStorage }),
        ...(customers.syncTriggerUrl !== undefined && {
          syncTriggerUrl: customers.syncTriggerUrl,
        }),
      });
    }
    if (reception !== undefined) {
      registerReceptionRoutes(app, {
        db: options.db,
        receptionToken: reception.token,
        // ADR-058: la psiche viva arriva dal registro — la mela di un cliente
        // scalda l'esemplare che sta girando, non una copia
        reward: new CustomerRewardService({
          db: options.db,
          ...(reception.dbFor !== undefined && { dbFor: reception.dbFor }),
          weeklyDefault: reception.weeklyRewards,
          ...(registry !== undefined && {
            psycheFor: (accountId: string, gosinoId: string) =>
              registry.all(accountId).find((runtime) => runtime.id === gosinoId)?.psyche,
          }),
        }),
        chat: new CustomerChatService({
          db: options.db,
          ...(reception.dbFor !== undefined && { dbFor: reception.dbFor }),
          dataKey: reception.dataKey,
          quota: reception.quota,
          llmFor: reception.llmFor,
          audit,
          ...(reception.embedder !== undefined && { embedder: reception.embedder }),
          ...(reception.github !== undefined && { github: reception.github }),
          // ADR-055 wall 3, built here so it shares db and key with the rest
          cache: new AnswerCache(options.db, reception.dataKey, reception.embedder, reception.dbFor),
          /**
           * ADR-115: la reception LEGGE l'umore, non lo muove — e lo legge
           * solo quando risponde. Senza registro (una casa senza runtime
           * accesi) il corpo si disegna fermo, che è ciò che faceva prima.
           */
          ...(registry !== undefined && {
            moodOf: (gosinoId: string) =>
              registry
                .everywhere()
                .find((runtime) => runtime.id === gosinoId)
                ?.psyche.current(new Date()),
          }),
        }),
        dataKey: reception.dataKey,
        audit,
        ...(reception.github !== undefined && { github: reception.github }),
      });
    }
    /**
     * ADR-113: i luoghi sono **dell'account**, non delle creature.
     *
     * Erano finiti dentro il blocco `gosini`, che è dove vivono nascite e
     * genoma: una casa senza creature accese rispondeva 404 al proprio
     * indirizzo. Le hanno trovate i test, ed è la stessa lezione della parola
     * che faceva tre lavori — una rotta registrata sotto la condizione
     * sbagliata è una rotta che a volte non c'è.
     */
    registerPlaceRoutes(app, { db: options.db, guard });

    const phone = options.features.phone;
    if (phone !== undefined) {
      registerPhoneRoutes(app, {
        db: options.db,
        token: phone.token,
        guard,
        audio: new PhoneAudioStore(),
        service: new PhoneService({
          db: options.db,
          ...(phone.dbFor !== undefined && { dbFor: phone.dbFor }),
          dataKey: phone.dataKey,
          accountId: phone.accountId,
          llmFor: phone.llmFor,
          tts: phone.tts,
          memory: new CallMemory(),
          // il cliente riconosciuto risponde come alla reception: stessi muri,
          // stessa conoscenza, stessi turni cifrati (ADR-128)
          customerChat: new CustomerChatService({
            db: options.db,
            ...(phone.dbFor !== undefined && { dbFor: phone.dbFor }),
            dataKey: phone.dataKey,
            quota: phone.quota,
            llmFor: phone.llmFor,
            audit,
            ...(phone.embedder !== undefined && { embedder: phone.embedder }),
            ...(phone.github !== undefined && { github: phone.github }),
          }),
        }),
      });
    }

    if (face !== undefined) {
      app.register(async (instance) => {
        await registerFaceWs(
          instance,
          face,
          options.db,
          registry,
          { hub: scenes, props: (accountId, room) => props.inRoom(accountId, room) },
          // i contatori: quante frasi entrano, quante escono. È il punto in cui
          // si distingue «non mi sente» da «non mi risponde»
          options.diagnostics?.turnLog,
        );
      });
    }
  }
  // last: the static bundle must never shadow an API route
  if (options.faceRoot !== undefined) {
    registerFaceStatic(app, options.faceRoot);
  }
  return app;
}
