import { accounts, customerGosini, type DbClient } from "@ugo/db";
import { and, eq } from "drizzle-orm";

/**
 * Chi non ha mai fame (UGOMKT-19, ADR-142). Corregge ADR-072 §3-§4 in un punto solo: la fame resta
 * com'era per tutti, tranne due casi in cui diceva una cosa falsa.
 *
 *  - **Un abbonato.** «Il tuo salvadanaio è vuoto» a chi paga un abbonamento significa «paga di più
 *    o ti voglio meno bene»: il cliente non ha modo di mettere denaro nella pancia di un gosino, e
 *    nemmeno motivo. Il limite di costo lo fa già il **tetto di casa**, che non si tocca.
 *  - **Un gosino da lavoro.** Ha clienti assegnati: la continuità si garantisce a contratto e il
 *    budget si gestisce col prezzo, non facendo smettere di rispondere a un cliente (ADR-072 stesso
 *    la dice «quota di ricavo attribuita», non cibo che un cliente deve procurare).
 *
 * La funzione è **pura**: gli stati ammessi sono una lista chiusa, e uno sconosciuto non esenta — nel
 * dubbio vale la regola di prima, mai un permesso in più.
 */

export type HungerExemption = "subscription" | "work";

/** `trial` incluso: in prova la carta c'è, e nessuno deve sentirsi punito nei trenta giorni. */
const EXEMPT_SUBSCRIPTIONS: readonly string[] = ["trial", "active"];

export function hungerExemption(input: {
  subscriptionStatus: string;
  hasCustomers: boolean;
}): HungerExemption | null {
  if (EXEMPT_SUBSCRIPTIONS.includes(input.subscriptionStatus)) return "subscription";
  if (input.hasCustomers) return "work";
  return null;
}

/**
 * Lo stesso giudizio, letto dal database: lo usano **sia** il guard di `LlmClient` **sia** la rotta
 * del salvadanaio, così ciò che il pannello dice e ciò che la chat fa non possono divergere.
 * `gosino` è scoped sulla casa: un cliente di un'altra casa non esiste per costruzione (ADR-019).
 */
export async function readHungerExemption(
  db: DbClient,
  accountId: string,
  gosinoId: string,
): Promise<HungerExemption | null> {
  const [house] = await db
    .select({ status: accounts.subscriptionStatus })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  const [assigned] = await db
    .select({ id: customerGosini.id })
    .from(customerGosini)
    .where(and(eq(customerGosini.accountId, accountId), eq(customerGosini.gosinoId, gosinoId)))
    .limit(1);
  return hungerExemption({
    subscriptionStatus: house?.status ?? "none",
    hasCustomers: assigned !== undefined,
  });
}
