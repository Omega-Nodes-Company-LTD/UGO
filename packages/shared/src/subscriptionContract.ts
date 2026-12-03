import { z } from "zod";

/**
 * Il ciclo dell'abbonamento, come lo manda soul e lo legge il muso (ADR-139).
 *
 * Sta qui, e non in due copie, per la stessa ragione di `faceContracts.ts` (ADR-045): soul e muso
 * possono restare verdi separatamente mentre la giunzione è rotta, e UGO smette di parlare — qui,
 * smette di dire quando si rinnova — senza un solo test rosso. Il test d'integrazione di soul
 * legge la risposta VERA con questo schema; il muso lo usa per leggere la stessa risposta.
 *
 * Le date arrivano come testo ISO (è JSON). `null` = non è mai successo, o non si applica adesso.
 */
const iso = z.string().nullable();

export const SUBSCRIPTION_STATUSES = ["none", "trial", "active", "suspended", "cancelled"] as const;

export const subscriptionLifecycleSchema = z.object({
  status: z.enum(SUBSCRIPTION_STATUSES),
  plan: z.string().nullable(),
  trialStartedAt: iso,
  trialEndsAt: iso,
  /** giorni rimasti alla prova; `null` se non è in prova */
  trialDaysLeft: z.number().int().nullable(),
  firstPaidAt: iso,
  paidThrough: iso,
  cancelAtPeriodEnd: z.boolean(),
  withdrawnAt: iso,
  /** fino a quando si può recedere; `null` se non c'è un primo pagamento attivo */
  withdrawalEndsAt: iso,
  /** il giorno in cui si rinnova da solo; `null` se non è attivo o se è stata chiesta la disdetta */
  renewsOn: iso,
  /** il giorno in cui finisce, se la disdetta è stata chiesta */
  endsOn: iso,
  renewalSoon: z.boolean(),
  trialDays: z.number().int(),
  withdrawalDays: z.number().int(),
});
export type SubscriptionLifecycle = z.infer<typeof subscriptionLifecycleSchema>;

/**
 * I piani che una casa può scegliere per la sua prova: solo il codice e il nome, **mai il prezzo**.
 * Il prezzo è dell'operatore (ADR-135) e prima del primo addebito lo dice la pagina di chi incassa.
 */
export const subscriptionPlansSchema = z.object({
  plans: z.array(z.object({ code: z.string(), label: z.string() })),
});
export type SubscriptionPlans = z.infer<typeof subscriptionPlansSchema>;
