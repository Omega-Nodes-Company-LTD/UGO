import { asSubscriptionStatus, houseMargin, installationMargin, monthOf, previousMonth, type DaySpend } from "@ugo/memory";
import { z } from "zod";
import type { HouseConfig } from "./budgetSection.js";

/**
 * Ricavo atteso e redditività, nel file dei numeri (UGOMKT-7, ADR-135). Parte pura, niente database.
 *
 * **Aggiunta, non cambio**: un campo OPZIONALE di `numbers.json` (schema 1). Solo aggregati: conteggi, somme e
 * minimo/mediana/massimo del margine per casa, **mai un id** né l'etichetta di un piano.
 *
 * Il ricavo è **ATTESO, non incassato** (nessun pagamento esiste: ADR-133): il prezzo del piano delle case con
 * abbonamento `active`. Il costo è il **solo costo variabile dei modelli** dell'ultimo mese completo. Senza
 * piano o senza cambio non si calcola niente e si dice cosa manca.
 */

export const rateSchema = z.object({ eurPerUsd: z.number().positive(), rateDate: z.string(), source: z.string() });
export type RateInput = z.infer<typeof rateSchema>;

export const commercialFields = {
  commercial: z
    .object({
      computed: z.boolean(),
      /** perché non si è calcolato (una finestra troppo corta, nessun cambio, nessun piano assegnato) */
      reasons: z.array(z.string()),
      /** l'ultimo mese completo su cui è calcolato */
      month: z.string().nullable(),
      rate: rateSchema.nullable(),
      houses: z.number().int(),
      housesWithPlan: z.number().int(),
      housesActive: z.number().int(),
      expectedRevenueEur: z.number(),
      costEur: z.number(),
      marginEur: z.number(),
      housesInLoss: z.number().int(),
      perHouse: z.object({ min: z.number(), median: z.number(), max: z.number() }).nullable(),
    })
    .optional(),
};

export type CommercialSection = NonNullable<z.infer<typeof commercialFields.commercial>>;

export function buildCommercialSection(
  configs: readonly HouseConfig[],
  days: readonly (DaySpend & { accountId: string })[],
  today: string,
  months: number,
  rate: RateInput | null,
): CommercialSection {
  const last = previousMonth(monthOf(today));
  const reasons: string[] = [];
  const housesWithPlan = configs.filter((house) => (house.planPriceEur ?? null) !== null).length;
  const housesActive = configs.filter((house) => asSubscriptionStatus(house.subscriptionStatus) === "active").length;
  if (months < 2) reasons.push("la finestra è di un solo mese: serve almeno 2 per avere un ultimo mese completo");
  if (rate === null) reasons.push("nessun tasso di cambio impostato");
  if (housesWithPlan === 0) reasons.push("nessuna casa ha un piano assegnato");

  const computed = reasons.length === 0;
  const margins = computed
    ? configs.map((house) =>
        houseMargin({
          planPriceEur: house.planPriceEur ?? null,
          subscriptionStatus: asSubscriptionStatus(house.subscriptionStatus),
          costUsd: days
            .filter((day) => day.accountId === house.accountId && monthOf(day.date) === last)
            .reduce((sum, day) => sum + day.costUsd, 0),
          eurPerUsd: rate?.eurPerUsd ?? null,
        }),
      )
    : [];
  const total = installationMargin(margins);
  return {
    computed,
    reasons,
    month: computed ? last : null,
    rate,
    houses: configs.length,
    housesWithPlan,
    housesActive,
    expectedRevenueEur: total.expectedRevenueEur,
    costEur: total.costEur,
    marginEur: total.marginEur,
    housesInLoss: total.housesInLoss,
    perHouse: total.perHouse,
  };
}
