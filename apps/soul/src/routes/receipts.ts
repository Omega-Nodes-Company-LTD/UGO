import { withOperator, type DbClient } from "@ugo/db";
import { monthOf } from "@ugo/memory";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import type { AuditLogger } from "../services/auditLog.js";
import { recentReceipts, recordReceipt } from "../services/receipts.js";
import { isInstallationOperator } from "../services/tenantAuth.js";
import type { PreHandler } from "./guard.js";
import { inAccount } from "./scope.js";

/**
 * Le ricevute di una casa (UGOMKT-7, ADR-136): **solo l'operatore**.
 *
 * Quello che si registra è ciò che l'operatore ha **ricevuto**, non qualcosa che UGO abbia verificato: nessun
 * pagamento è collegato, nessun dato di carta, IBAN o persona entra qui (`documentRef` è un numero di documento, non
 * una descrizione). Un errore si corregge con uno **storno**: la tabella è di soli inserimenti.
 */

const cents = (value: number): boolean => Math.round(value * 100) / 100 === value;

const receiptBody = z
  .object({
    /** il mese che i soldi coprono */
    periodMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    kind: z.enum(["receipt", "reversal"]).default("receipt"),
    /** euro, IVA esclusa, positivo: il segno lo dà `kind` */
    amountEur: z.number().positive().max(100_000).refine(cents, "al massimo due decimali"),
    receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    documentRef: z
      .string()
      .regex(/^[A-Za-z0-9/_-]{1,40}$/, "un numero di documento: lettere, cifre, / _ -")
      .nullable()
      .optional(),
  })
  .strict();

const forbidden = (reply: FastifyReply): FastifyReply =>
  reply.code(403).type("application/problem+json").send({ type: "about:blank", title: "Forbidden", status: 403 });
const invalid = (reply: FastifyReply, detail: string): FastifyReply =>
  reply.code(400).type("application/problem+json").send({ type: "about:blank", title: "Invalid receipt", status: 400, detail });

export function registerReceiptRoutes(
  app: FastifyInstance,
  deps: { db: DbClient; guard: PreHandler; timezone: string; audit?: AuditLogger },
): void {
  const today = (): string => new Intl.DateTimeFormat("en-CA", { timeZone: deps.timezone }).format(new Date());

  app.get("/v1/receipts", { preHandler: deps.guard }, async (request, reply) => {
    if (!isInstallationOperator(request.tenant)) return forbidden(reply);
    // la casa si indica con `?account=` come ovunque; `inAccount` la verifica (404 se non esiste)
    const accountId = await inAccount(deps.db, request, reply, { requireAdmin: true }, (_tx, id) => Promise.resolve(id));
    if (accountId === undefined) return reply;
    const receipts = await withOperator(deps.db, (tx) => recentReceipts(tx, accountId));
    return reply.send({ receipts, note: "registrate dall'operatore, IVA esclusa: non sono verificate da una banca" });
  });

  app.post("/v1/receipts", { preHandler: deps.guard }, async (request, reply) => {
    const tenant = request.tenant;
    if (!isInstallationOperator(tenant)) return forbidden(reply);
    const body = receiptBody.safeParse(request.body);
    if (!body.success) return invalid(reply, z.prettifyError(body.error));
    const now = today();
    const parsed = new Date(`${body.data.receivedOn}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== body.data.receivedOn) {
      return invalid(reply, "la data non esiste");
    }
    if (body.data.receivedOn > now) return invalid(reply, "una ricevuta non è nel futuro");
    if (body.data.periodMonth > monthOf(now)) return invalid(reply, "il mese coperto non è ancora cominciato");
    const accountId = await inAccount(deps.db, request, reply, { requireAdmin: true }, (_tx, id) => Promise.resolve(id));
    if (accountId === undefined) return reply;
    const saved = await withOperator(deps.db, (tx) =>
      recordReceipt(tx, {
        accountId,
        periodMonth: body.data.periodMonth,
        kind: body.data.kind,
        amountEur: body.data.amountEur,
        receivedOn: body.data.receivedOn,
        documentRef: body.data.documentRef ?? null,
      }),
    );
    // nel giornale l'id della ricevuta: mai l'importo, mai il riferimento. Senza `accountId`: sotto `ugo_app` una riga
    // attribuita a una casa passa il WITH CHECK solo dentro la transazione di QUELLA casa, e fuori viene scartata in
    // silenzio (un buco nel giornale). L'id della ricevuta dice di quale casa si tratta.
    await deps.audit?.record({ verb: "receipt_recorded", outcome: "ok", actor: tenant, resourceType: "receipt", resourceId: saved.id });
    return reply.code(201).send({ ok: true, receipt: saved });
  });
}
