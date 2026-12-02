import { subscriptionReceipts, type DbClient } from "@ugo/db";
import { and, desc, eq, inArray } from "drizzle-orm";

/**
 * Le ricevute registrate dall'operatore (UGOMKT-7, ADR-136). Va chiamato dentro `withOperator`: la tabella è
 * dell'operatore e la sua RLS non passa con il contesto di una casa.
 *
 * **Incassato = registrato dall'operatore**, non verificato da una banca. Un errore si corregge con uno **storno**
 * (`kind = "reversal"`): la tabella è di soli inserimenti. L'incassato di un mese è ricevute − storni.
 */

export interface ReceiptInput {
  accountId: string;
  /** il mese che i soldi coprono (`AAAA-MM`) */
  periodMonth: string;
  kind: "receipt" | "reversal";
  /** euro, IVA esclusa, sempre positivo */
  amountEur: number;
  receivedOn: string;
  documentRef: string | null;
}

export interface ReceiptView {
  id: string;
  periodMonth: string;
  kind: "receipt" | "reversal";
  amountEur: number;
  receivedOn: string;
  documentRef: string | null;
  recordedAt: string;
}

const toView = (row: typeof subscriptionReceipts.$inferSelect): ReceiptView => ({
  id: row.id,
  periodMonth: row.periodMonth,
  kind: row.kind === "reversal" ? "reversal" : "receipt",
  amountEur: Number(row.amountEur),
  receivedOn: row.receivedOn,
  documentRef: row.documentRef,
  recordedAt: row.recordedAt.toISOString(),
});

export async function recordReceipt(db: DbClient, input: ReceiptInput): Promise<ReceiptView> {
  const [row] = await db
    .insert(subscriptionReceipts)
    .values({
      accountId: input.accountId,
      periodMonth: input.periodMonth,
      kind: input.kind,
      amountEur: input.amountEur.toFixed(2),
      receivedOn: input.receivedOn,
      documentRef: input.documentRef,
    })
    .returning();
  if (row === undefined) throw new Error("la ricevuta non è stata salvata");
  return toView(row);
}

/** Le più recenti di una casa, per il pannello. */
export async function recentReceipts(db: DbClient, accountId: string, limit = 12): Promise<ReceiptView[]> {
  const rows = await db
    .select()
    .from(subscriptionReceipts)
    .where(eq(subscriptionReceipts.accountId, accountId))
    .orderBy(desc(subscriptionReceipts.periodMonth), desc(subscriptionReceipts.recordedAt))
    .limit(limit);
  return rows.map(toView);
}

/** L'incassato per mese (ricevute − storni), solo per i mesi chiesti; un mese senza righe vale 0. */
export async function collectedByMonth(
  db: DbClient,
  accountId: string,
  months: readonly string[],
): Promise<Map<string, number>> {
  const rows = await db
    .select({ month: subscriptionReceipts.periodMonth, kind: subscriptionReceipts.kind, amount: subscriptionReceipts.amountEur })
    .from(subscriptionReceipts)
    .where(and(eq(subscriptionReceipts.accountId, accountId), inArray(subscriptionReceipts.periodMonth, [...months])));
  const totals = new Map<string, number>(months.map((month) => [month, 0]));
  for (const row of rows) {
    const sign = row.kind === "reversal" ? -1 : 1;
    totals.set(row.month, Math.round(((totals.get(row.month) ?? 0) + sign * Number(row.amount)) * 100) / 100);
  }
  return totals;
}
