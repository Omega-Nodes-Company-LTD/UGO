import { adoptions, gosini, type DbClient } from "@ugo/db";
import { desc, eq, or } from "drizzle-orm";

/** Una pratica come la vede il pannello (ADR-084); ADR-138 aggiunge come è stata pagata. */
export interface AdoptionRow {
  id: string;
  gosinoId: string;
  gosinoName: string;
  status: string;
  priceCents: number | null;
  currency: string;
  paymentRef: string | null;
  /** `manual`, `collector`, o `null` per i pagamenti di prima di ADR-138 */
  paidVia: string | null;
  /** quanto ha incassato l'incassatore; `null` a mano */
  amountCents: number | null;
  chainSeq: number | null;
  reservedAt: Date;
  deliveredAt: Date | null;
}

/** Le pratiche di una casa: quelle che cede e quelle che riceve. */
export async function listAdoptions(db: DbClient, accountId: string): Promise<AdoptionRow[]> {
  return db
    .select({
      id: adoptions.id,
      gosinoId: adoptions.gosinoId,
      gosinoName: gosini.name,
      status: adoptions.status,
      priceCents: adoptions.priceCents,
      currency: adoptions.currency,
      paymentRef: adoptions.paymentRef,
      paidVia: adoptions.paidVia,
      amountCents: adoptions.amountCents,
      chainSeq: adoptions.chainSeq,
      reservedAt: adoptions.reservedAt,
      deliveredAt: adoptions.deliveredAt,
    })
    .from(adoptions)
    .innerJoin(gosini, eq(adoptions.gosinoId, gosini.id))
    .where(or(eq(adoptions.kennelAccountId, accountId), eq(adoptions.buyerAccountId, accountId)))
    .orderBy(desc(adoptions.reservedAt));
}
