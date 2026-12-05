import {
  asSubscriptionStatus,
  convertDaily,
  houseMargin,
  installationMargin,
  monthOf,
  previousMonth,
  type DaySpend,
} from "@ugo/memory";
import { z } from "zod";
import type { HouseConfig } from "./budgetSection.js";

/**
 * Ricavo atteso, incassato e redditività, nel file dei numeri (UGOMKT-7, ADR-135/136). Parte pura, niente database.
 *
 * **Aggiunta, non cambio**: un campo OPZIONALE di `numbers.json` (schema 1). Solo aggregati: conteggi, somme e
 * minimo/mediana/massimo del margine per casa, **mai un id**, né l'etichetta di un piano, né un riferimento di
 * documento.
 *
 * Il ricavo è **ATTESO** (il prezzo del piano delle case `active`) e l'**INCASSATO** è ciò che l'operatore ha
 * REGISTRATO (ricevute − storni), non verificato da una banca. Il costo è il **solo costo variabile dei modelli**
 * dell'ultimo mese completo, convertito **giorno per giorno** con il tasso di riferimento in vigore quel giorno.
 * Senza piano o senza cambio non si calcola niente e si dice cosa manca.
 */

export const rateSchema = z.object({ eurPerUsd: z.number().positive(), rateDate: z.string(), source: z.string() });
export type RateInput = z.infer<typeof rateSchema>;

/** Una riga di ricevuta già anonimizzata: la casa è `a1`, `a2`…, mai il riferimento del documento. */
export const receiptRowSchema = z.object({
  accountId: z.string().min(1),
  periodMonth: z.string().regex(/^\d{4}-\d{2}$/),
  kind: z.enum(["receipt", "reversal"]),
  amountEur: z.number().nonnegative(),
});
export type ReceiptRow = z.infer<typeof receiptRowSchema>;

export const commercialFields = {
  commercial: z
    .object({
      computed: z.boolean(),
      /** perché non si è calcolato (una finestra troppo corta, nessun cambio, nessun piano assegnato) */
      reasons: z.array(z.string()),
      /** l'ultimo mese completo su cui è calcolato */
      month: z.string().nullable(),
      /** l'ultimo tasso salvato; i tassi usati giorno per giorno sono riassunti in `conversion` */
      rate: rateSchema.nullable(),
      conversion: z.object({ maxStaleDays: z.number().int(), daysBeforeFirstRate: z.number().int() }),
      houses: z.number().int(),
      housesWithPlan: z.number().int(),
      housesActive: z.number().int(),
      /** `active` con un prezzo e niente di registrato per il mese */
      housesActiveUnpaid: z.number().int(),
      expectedRevenueEur: z.number(),
      /** ricevute − storni REGISTRATI dall'operatore: non verificati */
      collectedEur: z.number(),
      costEur: z.number(),
      marginEur: z.number(),
      collectedMarginEur: z.number(),
      housesInLoss: z.number().int(),
      perHouse: z.object({ min: z.number(), median: z.number(), max: z.number() }).nullable(),
      /**
       * UGOMKT-19: il piano **base** = il prezzo più basso fra i piani assegnati alle case (IVA esclusa), `null` se
       * nessuna casa ha un piano. È una convenzione dichiarata (il listino non marca un piano come «base»), e serve
       * solo al CFO per dire se un domestico tipico ci sta dentro. Un solo numero: mai l'etichetta del piano.
       */
      basePlanPriceEur: z.number().positive().nullable().optional(),
    })
    .optional(),
};

export type CommercialSection = NonNullable<z.infer<typeof commercialFields.commercial>>;

const latestOf = (rates: readonly RateInput[]): RateInput | null =>
  [...rates].sort((a, b) => (a.rateDate < b.rateDate ? 1 : a.rateDate > b.rateDate ? -1 : 0))[0] ?? null;

const basePlanPriceOf = (configs: readonly HouseConfig[]): number | null => {
  const prices = configs.map((house) => house.planPriceEur ?? null).filter((price): price is number => price !== null && price > 0);
  return prices.length === 0 ? null : Math.min(...prices);
};

export function buildCommercialSection(
  configs: readonly HouseConfig[],
  days: readonly (DaySpend & { accountId: string })[],
  today: string,
  months: number,
  rates: readonly RateInput[],
  receipts: readonly ReceiptRow[],
): CommercialSection {
  const last = previousMonth(monthOf(today));
  const reasons: string[] = [];
  const housesWithPlan = configs.filter((house) => (house.planPriceEur ?? null) !== null).length;
  const housesActive = configs.filter((house) => asSubscriptionStatus(house.subscriptionStatus) === "active").length;
  if (months < 2) reasons.push("la finestra è di un solo mese: serve almeno 2 per avere un ultimo mese completo");
  if (rates.length === 0) reasons.push("nessun tasso di cambio impostato");
  if (housesWithPlan === 0) reasons.push("nessuna casa ha un piano assegnato");

  const computed = reasons.length === 0;
  let maxStaleDays = 0;
  let daysBeforeFirstRate = 0;
  const margins = computed
    ? configs.map((house) => {
        const mine = days.filter((day) => day.accountId === house.accountId && monthOf(day.date) === last);
        const { costEur, ...conversion } = convertDaily(mine, rates);
        maxStaleDays = Math.max(maxStaleDays, conversion.maxStaleDays);
        daysBeforeFirstRate += conversion.daysBeforeFirstRate;
        const collectedEur = receipts
          .filter((row) => row.accountId === house.accountId && row.periodMonth === last)
          .reduce((sum, row) => sum + (row.kind === "reversal" ? -row.amountEur : row.amountEur), 0);
        return houseMargin({
          planPriceEur: house.planPriceEur ?? null,
          subscriptionStatus: asSubscriptionStatus(house.subscriptionStatus),
          costEur,
          collectedEur,
        });
      })
    : [];
  const total = installationMargin(margins);
  return {
    computed,
    reasons,
    month: computed ? last : null,
    rate: latestOf(rates),
    conversion: { maxStaleDays, daysBeforeFirstRate },
    houses: configs.length,
    housesWithPlan,
    housesActive,
    housesActiveUnpaid: total.housesActiveUnpaid,
    expectedRevenueEur: total.expectedRevenueEur,
    collectedEur: total.collectedEur,
    costEur: total.costEur,
    marginEur: total.marginEur,
    collectedMarginEur: total.collectedMarginEur,
    housesInLoss: total.housesInLoss,
    perHouse: total.perHouse,
    basePlanPriceEur: basePlanPriceOf(configs),
  };
}
