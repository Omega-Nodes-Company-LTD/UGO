import { subscriptionPlans, withOperator, type DbClient } from "@ugo/db";
import { asc, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { ageInDays } from "../services/commercialView.js";
import type { AuditLogger } from "../services/auditLog.js";
import {
  ExchangeRateError,
  fetchEcbRate,
  latestRate,
  recentRates,
  saveRate,
  type StoredRate,
} from "../services/exchangeRate.js";
import { isInstallationOperator } from "../services/tenantAuth.js";
import type { PreHandler } from "./guard.js";

/**
 * Il listino e il cambio (UGOMKT-7, ADR-135): **tutto dell'operatore dell'installazione**, mai di una casa.
 *
 * Un token di casa — anche `owner` — riceve 403: i prezzi dei piani e il tasso sono un dato commerciale
 * dell'installazione. Le tabelle non hanno `account_id` e la loro RLS lascia passare solo `withOperator`, quindi
 * anche una rotta dimenticata non le aprirebbe a una casa.
 *
 * Nessun piano e nessun tasso sono precreati: le tabelle partono vuote e li inserisce l'operatore.
 */

const CODE = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const cents = (value: number): boolean => Math.round(value * 100) / 100 === value;

const planBody = z
  .object({
    label: z.string().trim().min(1).max(80),
    /** euro al mese, IVA esclusa, per casa */
    monthlyPriceEur: z.number().positive().max(100_000).refine(cents, "al massimo due decimali"),
    active: z.boolean().default(true),
  })
  .strict();

const rateBody = z
  .object({
    eurPerUsd: z.number().positive().max(1_000),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

function forbidden(reply: FastifyReply): FastifyReply {
  return reply.code(403).type("application/problem+json").send({ type: "about:blank", title: "Forbidden", status: 403 });
}

function invalid(reply: FastifyReply, title: string, detail: string): FastifyReply {
  return reply.code(400).type("application/problem+json").send({ type: "about:blank", title, status: 400, detail });
}

export interface CommercialDeps {
  db: DbClient;
  guard: PreHandler;
  /** il fuso dell'installazione: «oggi» e l'età di un tasso si contano lì */
  timezone: string;
  audit?: AuditLogger;
  /** assente = la rete vera; i test passano il loro, come `findPlace` per il meteo */
  fetcher?: typeof fetch;
}

const rateView = (rate: StoredRate, today: string) => ({
  eurPerUsd: rate.eurPerUsd,
  rateDate: rate.rateDate,
  source: rate.source,
  fetchedAt: rate.fetchedAt.toISOString(),
  ageDays: ageInDays(rate.rateDate, today),
});

export function registerCommercialRoutes(app: FastifyInstance, deps: CommercialDeps): void {
  const today = (): string => new Intl.DateTimeFormat("en-CA", { timeZone: deps.timezone }).format(new Date());

  app.get("/v1/plans", { preHandler: deps.guard }, async (request, reply) => {
    if (!isInstallationOperator(request.tenant)) return forbidden(reply);
    const rows = await withOperator(deps.db, (tx) =>
      tx.select().from(subscriptionPlans).orderBy(asc(subscriptionPlans.code)),
    );
    return reply.send({
      plans: rows.map((row) => ({
        code: row.code,
        label: row.label,
        monthlyPriceEur: Number(row.monthlyPriceEur),
        active: row.active,
      })),
      note: "prezzo mensile per casa, IVA esclusa",
    });
  });

  /** Crea o aggiorna un piano. Non si cancella: si disattiva (le case lo referenziano). */
  app.put("/v1/plans/:code", { preHandler: deps.guard }, async (request, reply) => {
    const tenant = request.tenant;
    if (!isInstallationOperator(tenant)) return forbidden(reply);
    const code = z.string().regex(CODE).safeParse((request.params as { code?: string }).code);
    if (!code.success) return invalid(reply, "Invalid plan code", "il codice è minuscolo, 1-40 caratteri: lettere, cifre, - e _");
    const body = planBody.safeParse(request.body);
    if (!body.success) return invalid(reply, "Invalid plan", z.prettifyError(body.error));
    const values = {
      label: body.data.label,
      monthlyPriceEur: body.data.monthlyPriceEur.toFixed(2),
      active: body.data.active,
    };
    await withOperator(deps.db, (tx) =>
      tx
        .insert(subscriptionPlans)
        .values({ code: code.data, ...values })
        .onConflictDoUpdate({ target: subscriptionPlans.code, set: { ...values, updatedAt: sql`now()` } }),
    );
    await deps.audit?.record({ verb: "plan_set", outcome: "ok", actor: tenant, resourceType: "plan", resourceId: code.data });
    return reply.send({ ok: true, code: code.data, ...body.data });
  });

  app.get("/v1/exchange-rate", { preHandler: deps.guard }, async (request, reply) => {
    if (!isInstallationOperator(request.tenant)) return forbidden(reply);
    const now = today();
    const { latest, recent } = await withOperator(deps.db, async (tx) => ({
      latest: await latestRate(tx),
      recent: await recentRates(tx, 10),
    }));
    return reply.send({
      latest: latest === undefined ? null : rateView(latest, now),
      recent: recent.map((rate) => rateView(rate, now)),
      note: "euro per 1 dollaro; il tasso di riferimento della BCE non è un prezzo di mercato",
    });
  });

  /** A mano. Solo inserimenti: correggere un tasso è inserirne un altro, e la storia resta. */
  app.put("/v1/exchange-rate", { preHandler: deps.guard }, async (request, reply) => {
    const tenant = request.tenant;
    if (!isInstallationOperator(tenant)) return forbidden(reply);
    const body = rateBody.safeParse(request.body);
    if (!body.success) return invalid(reply, "Invalid exchange rate", z.prettifyError(body.error));
    const parsedDate = new Date(`${body.data.date}T00:00:00Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== body.data.date) {
      return invalid(reply, "Invalid exchange rate", "la data non esiste");
    }
    const now = today();
    if (body.data.date > now) return invalid(reply, "Invalid exchange rate", "un tasso non si fissa nel futuro");
    const saved = await withOperator(deps.db, (tx) =>
      saveRate(tx, { eurPerUsd: body.data.eurPerUsd, rateDate: body.data.date }, "manual"),
    );
    await deps.audit?.record({ verb: "exchange_rate_set", outcome: "ok", actor: tenant, resourceType: "exchange_rate", resourceId: body.data.date });
    return reply.send({ ok: true, rate: rateView(saved, now) });
  });

  /** Dalla BCE, solo se l'operatore lo chiede. Se non risponde non si scrive niente: 503. */
  app.post("/v1/exchange-rate/refresh", { preHandler: deps.guard }, async (request, reply) => {
    const tenant = request.tenant;
    if (!isInstallationOperator(tenant)) return forbidden(reply);
    let fetched;
    try {
      fetched = await fetchEcbRate(deps.fetcher);
    } catch (error) {
      if (error instanceof ExchangeRateError) {
        return reply.code(503).type("application/problem+json").send({
          type: "about:blank",
          title: "Exchange rate unavailable",
          status: 503,
          detail: error.message,
        });
      }
      throw error;
    }
    const saved = await withOperator(deps.db, (tx) => saveRate(tx, fetched, "ecb"));
    await deps.audit?.record({ verb: "exchange_rate_set", outcome: "ok", actor: tenant, resourceType: "exchange_rate", resourceId: saved.rateDate });
    return reply.send({ ok: true, rate: rateView(saved, today()) });
  });
}
