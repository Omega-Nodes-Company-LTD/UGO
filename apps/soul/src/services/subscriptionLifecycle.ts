import { accounts, subscriptionPlans, withAccount, type DbClient } from "@ugo/db";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { retireRenewalReminders } from "./renewalReminder.js";

/**
 * Il ciclo dell'abbonamento di una casa (ADR-139): prova, disdetta, recesso.
 *
 * Girano **dentro la transazione della casa** (`withAccount`) con anche il contesto
 * dell'operatore dichiarato (il listino dei piani è dell'installazione, ADR-135): il chiamante apre
 * la porta, questo codice non controlla chi è.
 *
 * Tre fatti che qui restano separati di proposito:
 *  - la **prova** non vuole una carta e non scade da sola: scaduta, `trial` diventa `suspended`
 *    la prima volta che qualcuno guarda (come le prenotazioni, ADR-084 §2) — niente battito;
 *  - la **disdetta** non ferma niente subito: la casa resta `active` fino a `paid_through`;
 *  - il **recesso** non rimborsa niente: segna `cancelled` e `withdrawn_at`, e il rimborso lo fa chi
 *    incassa, che poi manda l'evento `refunded` (da cui nasce lo storno). Il sistema lo segnala, non lo esegue.
 */

export interface LifecycleConfig {
  trialDays: number;
  withdrawalDays: number;
}

const DAY_MS = 86_400_000;

/** Da quanti giorni prima del rinnovo la lettura dice «tra poco» (il promemoria è una lettura, non un messaggio). */
export const RENEWAL_NOTICE_DAYS = 7;

export interface Lifecycle {
  status: string;
  plan: string | null;
  trialStartedAt: Date | null;
  trialEndsAt: Date | null;
  /** giorni rimasti alla prova (arrotondati per eccesso); `null` se non è in prova */
  trialDaysLeft: number | null;
  firstPaidAt: Date | null;
  /** il giorno del prossimo rinnovo (o dell'ultimo giorno pagato, se è stata chiesta la disdetta) */
  paidThrough: Date | null;
  cancelAtPeriodEnd: boolean;
  withdrawnAt: Date | null;
  /** fino a quando si può recedere; `null` se non c'è un primo pagamento attivo da cui contare */
  withdrawalEndsAt: Date | null;
  /** il giorno in cui si rinnova da solo (e si addebita): `null` se non è attivo o se è stata chiesta la disdetta */
  renewsOn: Date | null;
  /** il giorno in cui finisce, se la disdetta è stata chiesta; altrimenti `null` */
  endsOn: Date | null;
  /** il rinnovo è entro `RENEWAL_NOTICE_DAYS` giorni: la casa deve poterlo vedere prima, non dopo */
  renewalSoon: boolean;
}

/** La prova scaduta diventa sospesa. Si chiama prima di ogni lettura o gesto sul ciclo. */
async function expireTrial(tx: DbClient, accountId: string, now: Date): Promise<void> {
  await tx
    .update(accounts)
    .set({ subscriptionStatus: "suspended" })
    .where(and(eq(accounts.id, accountId), eq(accounts.subscriptionStatus, "trial"), lt(accounts.trialEndsAt, now)));
}

export async function readLifecycle(
  tx: DbClient,
  accountId: string,
  config: LifecycleConfig,
  now = new Date(),
): Promise<Lifecycle | undefined> {
  await expireTrial(tx, accountId, now);
  const [row] = await tx
    .select({
      status: accounts.subscriptionStatus,
      plan: accounts.subscriptionPlan,
      trialStartedAt: accounts.trialStartedAt,
      trialEndsAt: accounts.trialEndsAt,
      firstPaidAt: accounts.firstPaidAt,
      paidThrough: accounts.paidThrough,
      cancelAtPeriodEnd: accounts.cancelAtPeriodEnd,
      withdrawnAt: accounts.withdrawnAt,
    })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  if (row === undefined) return undefined;
  const inTrial = row.status === "trial" && row.trialEndsAt !== null;
  const canWithdraw = row.status === "active" && row.firstPaidAt !== null && row.withdrawnAt === null;
  const live = row.status === "active" && row.paidThrough !== null;
  const renewsOn = live && !row.cancelAtPeriodEnd ? row.paidThrough : null;
  return {
    ...row,
    renewsOn,
    endsOn: live && row.cancelAtPeriodEnd ? row.paidThrough : null,
    renewalSoon: renewsOn !== null && renewsOn.getTime() - now.getTime() <= RENEWAL_NOTICE_DAYS * DAY_MS,
    trialDaysLeft:
      inTrial && row.trialEndsAt !== null ? Math.max(0, Math.ceil((row.trialEndsAt.getTime() - now.getTime()) / DAY_MS)) : null,
    withdrawalEndsAt:
      canWithdraw && row.firstPaidAt !== null ? new Date(row.firstPaidAt.getTime() + config.withdrawalDays * DAY_MS) : null,
  };
}

export type StartTrialOutcome =
  | { kind: "started"; trialEndsAt: Date }
  | { kind: "unknown-plan" }
  /** la prova si apre una volta sola per casa, e solo da `none` */
  | { kind: "not-available"; status: string; usedBefore: boolean };

export async function startTrial(
  tx: DbClient,
  accountId: string,
  planCode: string,
  config: LifecycleConfig,
  now = new Date(),
): Promise<StartTrialOutcome> {
  await expireTrial(tx, accountId, now);
  const [plan] = await tx
    .select({ active: subscriptionPlans.active })
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.code, planCode));
  if (plan?.active !== true) return { kind: "unknown-plan" };

  const trialEndsAt = new Date(now.getTime() + config.trialDays * DAY_MS);
  const started = await tx
    .update(accounts)
    .set({ subscriptionStatus: "trial", subscriptionPlan: planCode, trialStartedAt: now, trialEndsAt })
    .where(and(eq(accounts.id, accountId), eq(accounts.subscriptionStatus, "none"), isNull(accounts.trialStartedAt)))
    .returning({ id: accounts.id });
  if (started.length > 0) return { kind: "started", trialEndsAt };
  // perché no: lo stato di adesso e se la prova è già stata usata, si leggono a parte
  const [current] = await tx
    .select({ status: accounts.subscriptionStatus, used: accounts.trialStartedAt })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  return { kind: "not-available", status: current?.status ?? "none", usedBefore: current?.used != null };
}

export type WithdrawOutcome =
  | { kind: "withdrawn" }
  | { kind: "not-active"; status: string }
  | { kind: "window-closed"; endedAt: Date };

/** Il recesso: dentro i giorni dal primo pagamento, e solo se l'abbonamento è attivo. */
export async function withdraw(
  tx: DbClient,
  accountId: string,
  config: LifecycleConfig,
  now = new Date(),
): Promise<WithdrawOutcome> {
  const [row] = await tx
    .select({ status: accounts.subscriptionStatus, firstPaidAt: accounts.firstPaidAt, withdrawnAt: accounts.withdrawnAt })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  if (row?.status !== "active" || row.firstPaidAt === null || row.withdrawnAt !== null) {
    return { kind: "not-active", status: row?.status ?? "none" };
  }
  const endedAt = new Date(row.firstPaidAt.getTime() + config.withdrawalDays * DAY_MS);
  // il giorno dell'ultimo giorno conta: il termine è «entro N giorni», non «prima di N»
  if (now.getTime() > endedAt.getTime()) return { kind: "window-closed", endedAt };
  const done = await tx
    .update(accounts)
    .set({ subscriptionStatus: "cancelled", withdrawnAt: now, cancelAtPeriodEnd: false })
    .where(and(eq(accounts.id, accountId), eq(accounts.subscriptionStatus, "active")))
    .returning({ id: accounts.id });
  if (done.length === 0) return { kind: "not-active", status: "cambiato nel frattempo" };
  await retireRenewalReminders(tx, accountId);
  return { kind: "withdrawn" };
}

export type CancelOutcome = { kind: "requested" } | { kind: "already" } | { kind: "not-active"; status: string };

/** La disdetta: resta attivo fino alla fine del periodo pagato, poi non rinnova. */
export async function requestCancel(tx: DbClient, accountId: string): Promise<CancelOutcome> {
  const [row] = await tx
    .select({ status: accounts.subscriptionStatus, pending: accounts.cancelAtPeriodEnd })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  if (row?.status !== "active") return { kind: "not-active", status: row?.status ?? "none" };
  if (row.pending) return { kind: "already" };
  await tx.update(accounts).set({ cancelAtPeriodEnd: true }).where(eq(accounts.id, accountId));
  await retireRenewalReminders(tx, accountId); // non si rinnova più: il promemoria in attesa sarebbe falso
  return { kind: "requested" };
}

/**
 * La transazione di una casa **con anche il contesto dell'operatore**: il piano si legge dal listino
 * (dell'installazione, ADR-135) e le ricevute e gli eventi sono dell'operatore (ADR-136, ADR-139), mentre lo
 * stato della casa si scrive dentro la casa. Due `set_config` locali alla transazione: niente sopravvive al commit.
 * Chi chiama ha già verificato chi è (token di casa con ruolo, o segreto dell'incassatore).
 */
export function inHouseAsOperator<T>(db: DbClient, accountId: string, work: (tx: DbClient) => Promise<T>): Promise<T> {
  return withAccount(db, accountId, async (tx) => {
    await tx.execute(sql`select set_config('app.operator', 'on', true)`);
    return work(tx);
  });
}
