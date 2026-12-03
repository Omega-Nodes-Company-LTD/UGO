import { adoptions, type DbClient } from "@ugo/db";
import { and, eq, ne } from "drizzle-orm";

/**
 * Il pagamento di un'adozione che arriva dall'incassatore (ADR-138).
 *
 * L'allevamento che segna «pagata» a mano dice di aver visto i soldi (ADR-084).
 * L'incassatore li ha visti davvero, e dice **quanto** e **con quale
 * riferimento**: per questo qui si controlla ciò che a mano non c'è da
 * controllare. Tre regole, e nessuna è una cortesia:
 *
 *  - **l'importo è quello congelato alla prenotazione**: un incasso di un'altra
 *    cifra non è il pagamento di questa pratica, e non la sblocca;
 *  - **lo stesso incasso non paga due volte**: ripresentarlo è una risposta
 *    uguale (idempotente), usarlo su un'altra pratica è un rifiuto;
 *  - **una pratica chiusa non si riapre**: se il denaro arriva su una pratica
 *    `annullata`, qualcuno deve rimborsarlo, e la risposta lo dice.
 *
 * Non consegna mai: la consegna è irreversibile e resta dell'allevamento
 * (ADR-084, alternativa 3).
 */

export interface CollectedPayment {
  /** l'id dell'incasso presso chi incassa: opaco, mai un nome né un IBAN */
  providerRef: string;
  amountCents: number;
  currency: string;
}

export type SettleOutcome =
  | { kind: "paid" }
  /** lo stesso incasso già registrato su questa pratica: la stessa risposta di prima */
  | { kind: "replayed"; status: string }
  | { kind: "missing" }
  | { kind: "wrong-state"; status: string }
  /** senza prezzo («da concordare») non c'è una cifra da confrontare: si segna a mano */
  | { kind: "no-price" }
  | { kind: "mismatch" }
  | { kind: "ref-used" };

export class AdoptionPaymentService {
  public constructor(private readonly db: DbClient) {}

  public async settle(
    id: string,
    payment: CollectedPayment,
    at = new Date(),
  ): Promise<SettleOutcome> {
    const [row] = await this.db
      .select({
        status: adoptions.status,
        priceCents: adoptions.priceCents,
        currency: adoptions.currency,
        providerRef: adoptions.paymentProviderRef,
        collected: adoptions.amountCents,
      })
      .from(adoptions)
      .where(eq(adoptions.id, id));
    if (row === undefined) return { kind: "missing" };

    // lo stesso incasso con la stessa cifra è la stessa risposta; con un'altra cifra non è lo stesso incasso
    if (row.providerRef === payment.providerRef && (row.status === "pagata" || row.status === "consegnata")) {
      return row.collected === payment.amountCents ? { kind: "replayed", status: row.status } : { kind: "mismatch" };
    }
    if (row.status !== "prenotata") return { kind: "wrong-state", status: row.status };
    if (row.priceCents === null) return { kind: "no-price" };
    if (payment.amountCents !== row.priceCents || payment.currency !== row.currency) {
      return { kind: "mismatch" };
    }

    // lo stesso incasso su un'altra pratica: l'indice unico lo impedirebbe, ma
    // un errore di Postgres avvelena la transazione. Meglio dirlo prima
    const [used] = await this.db
      .select({ id: adoptions.id })
      .from(adoptions)
      .where(and(eq(adoptions.paymentProviderRef, payment.providerRef), ne(adoptions.id, id)));
    if (used !== undefined) return { kind: "ref-used" };

    const done = await this.db
      .update(adoptions)
      .set({
        status: "pagata",
        paidAt: at,
        paymentRef: payment.providerRef,
        paymentProviderRef: payment.providerRef,
        amountCents: payment.amountCents,
        paidVia: "collector",
      })
      .where(and(eq(adoptions.id, id), eq(adoptions.status, "prenotata")))
      .returning({ id: adoptions.id });
    // qualcuno l'ha chiusa nel frattempo: lo stato di adesso, non quello di prima
    if (done.length === 0) return { kind: "wrong-state", status: "cambiata nel frattempo" };
    return { kind: "paid" };
  }
}
