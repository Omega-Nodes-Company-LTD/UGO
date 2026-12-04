import { accounts, desires, gosini, type DbClient } from "@ugo/db";
import { and, eq, inArray, isNotNull, isNull, like, lte, gte, ne, or, sql } from "drizzle-orm";

/**
 * Il promemoria di rinnovo (ADR-139): la creatura dice, **prima**, che l'abbonamento si rinnova da solo.
 *
 * Sul muso e nel pannello il rinnovo si legge già («tra poco»); ma una persona che non apre «I tuoi dati» non lo
 * vede. Qui lo dice la creatura, con la sua voce, **una volta per periodo pagato**.
 *
 * Come si è scelto (valori raccomandati, modificabili):
 *  - **pigro, niente orologio nuovo** (ADR-084 §2): si scrive quando un muso si collega, cioè quando c'è qualcuno
 *    che può sentirlo. Se nessuno si collega nei giorni della finestra, nessuno lo sente, e va bene così;
 *  - è un **desiderio** e non un promemoria «a orario»: lo dice l'iniziativa quando è il momento buono e **tace a
 *    iniziativa spenta** (farsi vivi è quello che l'interruttore spegne). Un promemoria a orario scavalcherebbe le
 *    regole di quiete, ed è fatto per ciò che la persona ha chiesto: questo non l'ha chiesto nessuno;
 *  - **dice il giorno e che si può disdire, mai una cifra** (come la pagina del pannello: il prezzo lo dice chi incassa);
 *  - **non resta in giro vecchio**: quando il rinnovo avviene, la disdetta è chiesta o il recesso è esercitato, i
 *    promemoria ancora in attesa vengono ritirati (`expired`), perché «si rinnova il 10» detto il 12 è una bugia.
 */

/** L'inizio del testo: è anche come si riconoscono i promemoria da ritirare. */
export const RENEWAL_REMINDER_PREFIX = "Ti ricordo che l'abbonamento si rinnova da solo";

const DAY_MS = 86_400_000;

/** Il testo, in italiano, parlato: niente markdown, niente emoji, niente cifre. Funzione pura. */
export function renewalReminderText(paidThrough: Date, timezone: string): string {
  let day: string;
  try {
    day = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", timeZone: timezone }).format(paidThrough);
  } catch {
    // un fuso scritto male in database non deve far tacere il promemoria
    day = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", timeZone: "UTC" }).format(paidThrough);
  }
  return `${RENEWAL_REMINDER_PREFIX} il ${day}. Se non vuoi, puoi disdire da «I tuoi dati»: resta attivo fino a quel giorno.`;
}

/** Ritira i promemoria ancora in attesa di tutta la casa: il rinnovo è avvenuto, o non avverrà più. */
export async function retireRenewalReminders(db: DbClient, accountId: string): Promise<void> {
  await db
    .update(desires)
    .set({ status: "expired" })
    .where(
      and(
        eq(desires.status, "pending"),
        like(desires.text, `${RENEWAL_REMINDER_PREFIX}%`),
        inArray(desires.gosinoId, db.select({ id: gosini.id }).from(gosini).where(eq(gosini.accountId, accountId))),
      ),
    );
}

/**
 * Scrive il promemoria per l'esemplare che si è collegato, **se e solo se** è il momento: abbonamento attivo, con un
 * rinnovo davanti (non una disdetta chiesta), entro `noticeDays` giorni, e non già detto per questo periodo.
 * Torna `true` se l'ha scritto. La rivendicazione e il desiderio stanno nella stessa transazione: se scrivere il
 * desiderio fallisce, il periodo non risulta «già detto».
 */
export async function fileRenewalReminder(
  db: DbClient,
  gosinoId: string,
  noticeDays: number,
  now = new Date(),
): Promise<boolean> {
  const [exemplar] = await db.select({ accountId: gosini.accountId }).from(gosini).where(eq(gosini.id, gosinoId));
  if (exemplar === undefined) return false;
  return db.transaction(async (tx) => {
    const claimed = await tx
      .update(accounts)
      .set({ renewalRemindedFor: sql`${accounts.paidThrough}` })
      .where(
        and(
          eq(accounts.id, exemplar.accountId),
          eq(accounts.subscriptionStatus, "active"),
          eq(accounts.cancelAtPeriodEnd, false),
          isNotNull(accounts.paidThrough),
          gte(accounts.paidThrough, now),
          lte(accounts.paidThrough, new Date(now.getTime() + noticeDays * DAY_MS)),
          or(isNull(accounts.renewalRemindedFor), ne(accounts.renewalRemindedFor, accounts.paidThrough)),
        ),
      )
      .returning({ paidThrough: accounts.paidThrough, timezone: accounts.timezone });
    const row = claimed[0];
    if (row?.paidThrough == null) return false;
    // un promemoria di un periodo che è già passato non serve più: via i vecchi, poi quello nuovo
    await retireRenewalReminders(tx as unknown as DbClient, exemplar.accountId);
    await tx.insert(desires).values({
      gosinoId,
      text: renewalReminderText(row.paidThrough, row.timezone),
      kind: "desiderio",
    });
    return true;
  });
}
