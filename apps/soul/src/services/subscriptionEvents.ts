import { accounts, paymentEvents, subscriptionReceipts, type DbClient } from "@ugo/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { retireRenewalReminders } from "./renewalReminder.js";
import { inHouseAsOperator } from "./subscriptionLifecycle.js";

/**
 * Gli eventi di pagamento che arrivano dall'incassatore (ADR-139): è **l'unico modo** in cui
 * un abbonamento diventa `active`, `suspended` per un pagamento fallito, o `cancelled` per una
 * disdetta di chi incassa. Né il titolare né l'operatore dichiarano «pagato» a parole: l'operatore
 * conserva il suo gesto amministrativo (ADR-133), ma l'incasso lo dice chi ha visto i soldi.
 *
 * **Idempotenti**: chi incassa ripete gli eventi. L'id dell'evento entra nel registro prima di
 * ogni altra cosa; se c'è già, l'evento è stato applicato e non si applica due volte (una ricevuta
 * doppia falserebbe l'incassato del mese, ADR-136). Il corpo dell'evento non si conserva mai.
 *
 * Gli importi sono **in euro, IVA esclusa** come le ricevute; il riferimento è il numero di un
 * documento (lettere, cifre, `/`, `_`, `-`), mai un nome né un IBAN.
 */

const eventId = z.string().regex(/^[A-Za-z0-9_.:/-]{1,120}$/u);
const providerRef = z.string().regex(/^[A-Za-z0-9/_-]{1,40}$/u);
const periodMonth = z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/u);
const amountEur = z
  .string()
  .regex(/^[0-9]{1,8}(\.[0-9]{1,2})?$/u)
  .refine((value) => Number(value) > 0, "l'importo è sempre positivo: il segno lo dà il tipo");
const common = { eventId, accountId: z.uuid() };

export const subscriptionEventSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("paid"),
      ...common,
      providerRef,
      periodMonth,
      amountEur,
      /** la fine del periodo pagato: il giorno del prossimo rinnovo */
      paidThrough: z.iso.datetime(),
    })
    .strict(),
  z.object({ type: z.literal("payment_failed"), ...common }).strict(),
  z.object({ type: z.literal("canceled"), ...common }).strict(),
  z.object({ type: z.literal("refunded"), ...common, providerRef, periodMonth, amountEur }).strict(),
]);
export type SubscriptionEvent = z.infer<typeof subscriptionEventSchema>;

export type EventOutcome = { kind: "applied" } | { kind: "replayed" } | { kind: "unknown-account" };

const dayOf = (at: Date): string => at.toISOString().slice(0, 10);

export async function applyEvent(db: DbClient, event: SubscriptionEvent, now = new Date()): Promise<EventOutcome> {
  return inHouseAsOperator(db, event.accountId, async (tx) => {
    const [account] = await tx
      .select({ status: accounts.subscriptionStatus, firstPaidAt: accounts.firstPaidAt, withdrawnAt: accounts.withdrawnAt })
      .from(accounts)
      .where(eq(accounts.id, event.accountId));
    // senza la casa non si consuma nemmeno l'id dell'evento: chi incassa può correggere e rimandare
    if (account === undefined) return { kind: "unknown-account" } as const;

    const seen = await tx
      .insert(paymentEvents)
      .values({ providerEventId: event.eventId, type: event.type, accountId: event.accountId })
      .onConflictDoNothing()
      .returning({ id: paymentEvents.id });
    if (seen.length === 0) return { kind: "replayed" } as const;

    switch (event.type) {
      case "paid": {
        await tx
          .update(accounts)
          .set({
            subscriptionStatus: "active",
            paidThrough: new Date(event.paidThrough),
            // riabbonarsi dopo un recesso apre una finestra nuova: è un contratto nuovo
            firstPaidAt: account.firstPaidAt === null || account.withdrawnAt !== null ? now : account.firstPaidAt,
            withdrawnAt: null,
          })
          .where(eq(accounts.id, event.accountId));
        await tx.insert(subscriptionReceipts).values({
          accountId: event.accountId,
          periodMonth: event.periodMonth,
          kind: "receipt",
          amountEur: event.amountEur,
          receivedOn: dayOf(now),
          documentRef: event.providerRef,
        });
        break;
      }
      case "payment_failed":
        // solo un abbonamento attivo si sospende: una disdetta già avvenuta non torna indietro
        if (account.status === "active") {
          await tx.update(accounts).set({ subscriptionStatus: "suspended" }).where(eq(accounts.id, event.accountId));
        }
        break;
      case "canceled":
        await tx
          .update(accounts)
          .set({ subscriptionStatus: "cancelled", cancelAtPeriodEnd: false })
          .where(eq(accounts.id, event.accountId));
        break;
      case "refunded":
        // il rimborso è avvenuto: da qui lo storno, e l'incassato del mese scende (ADR-136)
        await tx.insert(subscriptionReceipts).values({
          accountId: event.accountId,
          periodMonth: event.periodMonth,
          kind: "reversal",
          amountEur: event.amountEur,
          receivedOn: dayOf(now),
          documentRef: event.providerRef,
        });
        break;
    }
    // il periodo pagato o lo stato è cambiato: un «si rinnova il …» ancora in attesa non è più vero
    if (event.type !== "refunded") await retireRenewalReminders(tx, event.accountId);
    return { kind: "applied" } as const;
  });
}
