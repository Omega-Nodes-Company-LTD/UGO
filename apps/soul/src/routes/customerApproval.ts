import { customerDocuments, customers, monthlyReports, type DbClient } from "@ugo/db";
import { and, desc, eq, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AuditLogger } from "../services/auditLog.js";
import type { PreHandler } from "./guard.js";
import { inAccount } from "./scope.js";

/**
 * «Modalità impresa» dal pannello (UGOMKT-23, ADR-143): il titolare approva un documento come fonte di risposte, sceglie
 * se un cliente risponde «solo da documenti approvati», e legge i resoconti mensili.
 *
 * Approvare o revocare **cambia ciò che il gosino può dire**, quindi alza `knowledge_epoch`: la cache delle risposte
 * (ADR-055) non serve più nulla che sia nato sotto l'approvazione di prima.
 */

const approvalSchema = z.object({ approved: z.boolean() });
const modeSchema = z.object({ mode: z.enum(["open", "approved_only"]) });

export interface CustomerApprovalDeps {
  db: DbClient;
  guard: PreHandler;
  audit?: AuditLogger;
}

export function registerCustomerApprovalRoutes(app: FastifyInstance, deps: CustomerApprovalDeps): void {
  const { db, guard, audit } = deps;

  const problem = (reply: FastifyReply, status: number, title: string): FastifyReply =>
    reply.code(status).type("application/problem+json").send({ type: "about:blank", title, status });

  const inCustomer = async <T>(
    request: FastifyRequest,
    reply: FastifyReply,
    work: (tx: DbClient, scope: { accountId: string; customerId: string }) => Promise<T>,
  ): Promise<T | undefined> => {
    const out = await inAccount(db, request, reply, { requireAdmin: true }, async (tx, accountId) => {
      const { id } = request.params as { id: string };
      const [customer] = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.id, id), eq(customers.accountId, accountId)));
      if (customer === undefined) return "missing" as const;
      return { value: await work(tx, { accountId, customerId: customer.id }) };
    });
    if (out === undefined) return undefined;
    if (out === "missing") {
      await problem(reply, 404, "Not Found");
      return undefined;
    }
    return out.value;
  };

  const bumpEpoch = (tx: DbClient, customerId: string) =>
    tx
      .update(customers)
      .set({ knowledgeEpoch: sql`${customers.knowledgeEpoch} + 1` })
      .where(eq(customers.id, customerId));

  app.put("/v1/customers/:id/documents/:documentId/approval", { preHandler: guard }, async (request, reply) => {
    const parsed = approvalSchema.safeParse(request.body);
    if (!parsed.success) return problem(reply, 400, "Bad Request");
    const { documentId } = request.params as { documentId: string };
    const done = await inCustomer(request, reply, async (tx, scope) => {
      const updated = await tx
        .update(customerDocuments)
        .set({ approvedAt: parsed.data.approved ? new Date() : null })
        .where(and(eq(customerDocuments.id, documentId), eq(customerDocuments.customerId, scope.customerId)))
        .returning({ id: customerDocuments.id });
      if (updated.length === 0) return false;
      await bumpEpoch(tx, scope.customerId);
      await audit?.record({
        verb: "customer_document_approval_set",
        outcome: "ok",
        accountId: scope.accountId,
        actor: request.tenant,
        resourceType: "customer_document",
        resourceId: documentId,
      });
      return true;
    });
    if (done === undefined) return reply;
    if (!done) return problem(reply, 404, "Not Found");
    return reply.send({ documentId, approved: parsed.data.approved });
  });

  app.put("/v1/customers/:id/answer-mode", { preHandler: guard }, async (request, reply) => {
    const parsed = modeSchema.safeParse(request.body);
    if (!parsed.success) return problem(reply, 400, "Bad Request");
    const done = await inCustomer(request, reply, async (tx, scope) => {
      await tx.update(customers).set({ answerMode: parsed.data.mode }).where(eq(customers.id, scope.customerId));
      await bumpEpoch(tx, scope.customerId);
      await audit?.record({
        verb: "customer_answer_mode_set",
        outcome: "ok",
        accountId: scope.accountId,
        actor: request.tenant,
        resourceType: "customer",
        resourceId: scope.customerId,
      });
      return true;
    });
    if (done === undefined) return reply;
    return reply.send({ mode: parsed.data.mode });
  });

  /** I resoconti di un cliente, dal più recente: solo numeri. */
  app.get("/v1/customers/:id/reports", { preHandler: guard }, async (request, reply) => {
    const reports = await inCustomer(request, reply, (tx, scope) =>
      tx
        .select({
          month: monthlyReports.month,
          received: monthlyReports.received,
          closedAlone: monthlyReports.closedAlone,
          answeredThenTicket: monthlyReports.answeredThenTicket,
          handedToPerson: monthlyReports.handedToPerson,
          blockedSensitive: monthlyReports.blockedSensitive,
        })
        .from(monthlyReports)
        .where(and(eq(monthlyReports.customerId, scope.customerId), eq(monthlyReports.accountId, scope.accountId)))
        .orderBy(desc(monthlyReports.month))
        .limit(24),
    );
    if (reports === undefined) return reply;
    return reply.send({ reports });
  });
}
