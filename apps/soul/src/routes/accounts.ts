import { accounts, withMarket, type DbClient } from "@ugo/db";
import { WARNING_SCOPES } from "@ugo/memory";
import { asc, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { PreHandler } from "./guard.js";
import type { AuditLogger } from "../services/auditLog.js";
import { inAccount } from "./scope.js";
import { canAdminister } from "../services/tenantAuth.js";

/**
 * Cercare un posto per nome, con l'API di geocoding di open-meteo: gratis,
 * senza chiave, senza registrazione — la stessa postura del meteo, e lo
 * stesso unico punto che parla con l'esterno (mai il browser di casa).
 *
 * Serve perché le coordinate NON si chiedono a una persona. «41.9, 12.5» non
 * lo sa nessuno; «Torino» sì. Si cerca, si sceglie da una lista, e ciò che
 * finisce nel database sono i numeri più l'etichetta scelta, così il pannello
 * può rimostrare il posto e non due decimali senza significato.
 */
const GEOCODE_TIMEOUT_MS = 8_000;

export interface FoundPlace {
  label: string;
  lat: number;
  lon: number;
}

export async function searchPlace(query: string): Promise<FoundPlace[]> {
  const url =
    "https://geocoding-api.open-meteo.com/v1/search" +
    `?name=${encodeURIComponent(query)}&count=5&language=it&format=json`;
  const response = await fetch(url, { signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`geocoding status ${String(response.status)}`);
  const body = (await response.json()) as {
    results?: { name?: string; admin1?: string; country?: string; latitude?: number; longitude?: number }[];
  };
  return (body.results ?? [])
    .filter(
      (row): row is { name: string; admin1?: string; country?: string; latitude: number; longitude: number } =>
        typeof row.name === "string" &&
        typeof row.latitude === "number" &&
        typeof row.longitude === "number",
    )
    .map((row) => ({
      // «Torino, Piemonte, Italia»: senza il contorno, sei Torini diverse
      // sono sei righe identiche e la scelta è un tiro di dadi
      label: [row.name, row.admin1, row.country].filter((part) => part !== undefined && part !== "").join(", "),
      lat: row.latitude,
      lon: row.longitude,
    }));
}

const newHouseSchema = z.object({
  slug: z.string().min(1).max(60),
  name: z.string().min(1).max(120),
  // ADR-061: in italiano dove lo leggono le persone, home/business nel database
  kind: z.enum(["famiglia", "azienda"]).optional(),
  timezone: z.string().min(1).max(60).optional(),
  /**
   * ADR-082: **niente più `gosinoName` da qui.** Coniare un capostipite è un
   * atto d'allevamento, e il pannello crea case di famiglia: nascono vuote e
   * ricevono un nato. Chi conia lo fa dalla riga di comando, che è dove stanno
   * le decisioni dell'allevamento.
   */
});

const houseSettingsSchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    kind: z.enum(["home", "business"]).optional(),
    timezone: z.string().min(1).max(60).optional(),
    locale: z.string().min(2).max(20).optional(),
    dailyBudgetUsd: z.number().min(0).max(1000).optional(),
    // UGOMKT-7: il budget del mese e gli avvisi. `null` = «non deciso qui», torna il default.
    // Lo stato dell'abbonamento NON è qui, e `.strict()` fa sì che mandarlo sia un 400: è
    // dell'operatore (`PUT /v1/account/subscription`), non di chi amministra la casa.
    monthlyBudgetUsd: z.number().min(0).max(100_000).nullable().optional(),
    warningEnabled: z.boolean().nullable().optional(),
    warningScope: z.enum(WARNING_SCOPES).nullable().optional(),
    warningDays: z.number().int().min(1).max(31).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "niente da cambiare");


/**
 * `GET /v1/accounts` — quali case posso vedere (ADR-019 fase 3).
 *
 * Serve al selettore del pannello, e la regola è la stessa del resto del
 * vicinato: **un token vede la propria casa e basta**. Solo un `operator` — che
 * è chi amministra l'installazione, non un membro di una famiglia — le vede
 * tutte, perché è l'unico per cui «quale casa?» è una domanda aperta.
 *
 * Restituisce sempre una lista, anche di uno solo: il pannello decide di
 * mostrare il selettore quando ce n'è più d'una, e il proprietario che ha una
 * casa sola non vede alcun cambiamento (promessa di ADR-019 §107).
 *
 * Le case chiuse non compaiono. `closedAt` è la chiusura logica di una
 * famiglia, e continuare a offrirla in un menu sarebbe invitare a scriverci.
 */
export function registerAccountRoutes(
  app: FastifyInstance,
  deps: {
    db: DbClient;
    guard: PreHandler;
    findPlace?: (query: string) => Promise<FoundPlace[]>;
    /** ADR-061: far nascere una casa dal pannello; assente = solo da CLI */
    createHouse?: (
      db: DbClient,
      input: {
        slug: string;
        name: string;
        kind?: "famiglia" | "azienda" | undefined;
        timezone?: string | undefined;
      },
    ) => Promise<{ accountId: string; slug: string; persona: string; ownerToken: string; tokenId: string }>;
    audit?: AuditLogger;
  },
): void {
  /**
   * `GET /v1/places/search?q=…` — cerca un posto **nel mondo**, per trovarne le
   * coordinate. Guardata: è una chiamata verso l'esterno, e si fa fare solo a
   * chi amministra.
   *
   * Si chiamava `/v1/places`, e ADR-113 gliel'ha dovuto togliere: quel
   * cammino adesso è la lista dei luoghi **dell'account**. Un dizionario e un
   * elenco di proprietà non sono la stessa risorsa, e tenerli sullo stesso
   * indirizzo era già ambiguo prima che diventasse un conflitto.
   */
  app.get("/v1/places/search", { preHandler: deps.guard }, async (request, reply) => {
    const parsed = z.object({ q: z.string().min(2).max(120) }).safeParse(request.query);
    if (!parsed.success) {
      return reply
        .code(400)
        .type("application/problem+json")
        .send({ type: "about:blank", title: "Invalid query", status: 400 });
    }
    try {
      const found = await (deps.findPlace ?? searchPlace)(parsed.data.q);
      return await reply.send({ places: found });
    } catch {
      // la classe basta: l'operatore deve sapere che la ricerca non ha
      // funzionato, non perché — e riprovare è gratis
      return reply
        .code(503)
        .type("application/problem+json")
        .send({ type: "about:blank", title: "Geocoding unavailable", status: 503 });
    }
  });

  /**
   * `POST /v1/accounts` — nasce una casa.
   *
   * Esisteva solo come `ugo casa nuova` sulla riga di comando, cioè non
   * esisteva per chi il pannello lo usa: ADR-061 dice che una persona può
   * avere più case e più negozi, e finché crearne una voleva dire entrare nel
   * container quella promessa era scritta e basta.
   *
   * Il token del proprietario torna UNA VOLTA SOLA, come dal CLI: in database
   * esiste solo come SHA-256, e se si perde si riemette — non si recupera.
   */
  // ADR-062: QUESTA resta fuori da inAccount per costruzione — crea una casa
  // che ancora non esiste, quindi non c'è una casa da dichiarare. Sotto RLS
  // vera passa dal lotto della fondazione (stesso giro del mercato)
  app.post("/v1/accounts", { preHandler: deps.guard }, async (request, reply) => {
    const tenant = request.tenant ?? null;
    // solo un operatore: creare una casa non è amministrare la propria
    if (tenant === null || !canAdminister(tenant) || tenant.accountId !== null) {
      return reply
        .code(403)
        .type("application/problem+json")
        .send({ type: "about:blank", title: "Forbidden", status: 403 });
    }
    const parsed = newHouseSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).type("application/problem+json").send({
        type: "about:blank",
        title: "Invalid account",
        status: 400,
        detail: z.prettifyError(parsed.error),
      });
    }
    if (deps.createHouse === undefined) {
      return reply
        .code(501)
        .type("application/problem+json")
        .send({ type: "about:blank", title: "Account creation not configured", status: 501 });
    }
    try {
      // ADR-097: fondare scrive una casa che un momento prima non esisteva —
      // l'atto passa dal ruolo del mercato
      const createHouse = deps.createHouse;
      const born = await withMarket(deps.db, (db) => createHouse(db, parsed.data));
      await deps.audit?.record({
        verb: "account_created",
        outcome: "ok",
        accountId: born.accountId,
        resourceType: "account",
        resourceId: born.accountId,
      });
      await deps.audit?.record({
        verb: "token_issued",
        outcome: "ok",
        accountId: born.accountId,
        resourceType: "token",
        resourceId: born.tokenId,
      });
      return await reply.code(201).send(born);
    } catch (error) {
      return reply.code(409).type("application/problem+json").send({
        type: "about:blank",
        title: "Account not created",
        status: 409,
        detail: error instanceof Error ? error.message : "slug già in uso",
      });
    }
  });

  /** `PATCH /v1/account` — nome, natura, fuso, lingua, tetto di spesa, budget del mese e avvisi. */
  app.patch("/v1/account", { preHandler: deps.guard }, async (request, reply) => {
    const parsed = houseSettingsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).type("application/problem+json").send({
        type: "about:blank",
        title: "Invalid settings",
        status: 400,
        detail: z.prettifyError(parsed.error),
      });
    }
    const { dailyBudgetUsd, monthlyBudgetUsd, ...rest } = parsed.data;
    const done = await inAccount(
      deps.db,
      request,
      reply,
      { requireAdmin: true },
      (db, accountId) =>
        db
          .update(accounts)
          .set({
            ...rest,
            ...(dailyBudgetUsd !== undefined && { dailyBudgetUsd: dailyBudgetUsd.toFixed(4) }),
            ...(monthlyBudgetUsd !== undefined && {
              monthlyBudgetUsd: monthlyBudgetUsd === null ? null : monthlyBudgetUsd.toFixed(4),
            }),
          })
          .where(eq(accounts.id, accountId)),
    );
    if (done === undefined) return reply;
    return reply.send({ ok: true });
  });

  /**
   * `GET/PUT /v1/account/place` **non esistono più** (ADR-113).
   *
   * Davano per scontato che un titolare abitasse in un posto solo, e con la
   * casa in città più quella al mare il cielo era per forza sbagliato in una
   * delle due. Adesso i luoghi sono una lista: `/v1/places`. La vecchia rotta
   * è stata tolta e non lasciata accanto — due verità sulla stessa cosa sono
   * il difetto che ADR-092 è servita a togliere.
   */

  app.get("/v1/accounts", async (request, reply) => {
    const tenant = request.tenant ?? null;
    if (tenant === null) {
      return reply
        .code(401)
        .type("application/problem+json")
        .send({ type: "about:blank", title: "Unauthorized", status: 401 });
    }

    const all = deps.db
      .select({
        id: accounts.id,
        slug: accounts.slug,
        name: accounts.name,
        // ADR-061: casa o azienda — il selettore lo mostra, perché chi
        // possiede entrambe deve vedere in quale mondo sta scrivendo
        kind: accounts.kind,
        timezone: accounts.timezone,
        locale: accounts.locale,
        dailyBudgetUsd: accounts.dailyBudgetUsd,
        // UGOMKT-7: lo stato dell'abbonamento è configurazione, non prova di pagamento
        subscriptionStatus: accounts.subscriptionStatus,
        subscriptionPlan: accounts.subscriptionPlan,
        monthlyBudgetUsd: accounts.monthlyBudgetUsd,
        warningEnabled: accounts.warningEnabled,
        warningScope: accounts.warningScope,
        warningDays: accounts.warningDays,
        // ADR-081: cosa può fare questa casa. Il pannello deve **non offrire**
        // le porte che risponderebbero 403: un pulsante che rifiuta sempre è
        // peggio di un pulsante che non c'è
        isFoundry: accounts.isFoundry,
        canBreed: accounts.canBreed,
      })
      .from(accounts)
      .where(isNull(accounts.closedAt))
      .orderBy(asc(accounts.createdAt));

    // niente `?casa=` qui, ed è voluto: questa è la rotta che *risponde* a
    // «quali case», quindi non può chiederne una in ingresso
    if (canAdminister(tenant) && tenant.accountId === null) {
      return reply.send({ accounts: await all });
    }
    const mine = tenant.accountId;
    if (mine === null) return reply.send({ accounts: [] });
    return reply.send({
      accounts: (await all).filter((house) => house.id === mine),
    });
  });
}
