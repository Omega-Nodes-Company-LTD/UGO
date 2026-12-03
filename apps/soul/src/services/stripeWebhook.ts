import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { CollectedPayment } from "./adoptionPayment.js";

/**
 * Il webhook di Stripe, la parte che si può provare senza il fornitore (ADR-140): **funzioni pure**.
 *
 *  - `verifyStripeSignature`: lo schema documentato da Stripe — l'intestazione `Stripe-Signature: t=<unix>,v1=<hex>`, dove
 *    `v1` è l'HMAC-SHA256 di `<t>.<corpo grezzo>` con il segreto del webhook; confronto a tempo costante e una
 *    tolleranza sull'orologio (di default 5 minuti), perché una firma vecchia ripresentata è un replay;
 *  - `mapStripeEvent`: da un evento di Stripe a ciò che UGO sa fare. **Per ora una cosa sola**: il pagamento di un'adozione
 *    (`checkout.session.completed`, modo `payment`, `client_reference_id` = `adoption:<uuid>`). Di un evento che non è
 *    questo non si fa niente; di uno che dice di essere questo e non ha la forma giusta si dice di no, **fallendo
 *    chiuso**: meglio un rifiuto rumoroso di un importo letto male.
 *
 * **Cosa NON è provato**: la forma dei campi di Stripe è quella della sua documentazione, letta qui con uno schema stretto, e
 * **non è mai stata confrontata con il sandbox** (mancano le chiavi di prova). La firma sì: è un algoritmo, e i test la
 * calcolano davvero. Prima di accendere il webhook in produzione va fatto un giro sul sandbox (ADR-140).
 */

export const SIGNATURE_TOLERANCE_SECONDS = 300;

export function verifyStripeSignature(
  rawBody: string,
  header: string | undefined,
  secret: string,
  nowSeconds: number,
  toleranceSeconds = SIGNATURE_TOLERANCE_SECONDS,
): boolean {
  if (header === undefined) return false;
  const parts = header.split(",").map((part) => part.trim());
  const timestamp = parts.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (timestamp === undefined || !/^[0-9]{1,12}$/u.test(timestamp) || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  return signatures.some((signature) => /^[0-9a-f]{64}$/iu.test(signature) && timingSafeEqual(Buffer.from(signature, "hex"), expected));
}

const envelope = z.object({
  id: z.string().min(1).max(255),
  type: z.string().min(1).max(255),
  data: z.object({ object: z.unknown() }),
});

const ADOPTION_REF = /^adoption:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/iu;

const adoptionSession = z.object({
  mode: z.literal("payment"),
  payment_status: z.literal("paid"),
  client_reference_id: z.string().regex(ADOPTION_REF),
  /** l'id dell'incasso presso Stripe: opaco, è il riferimento che UGO conserva (mai un nome, mai una carta) */
  payment_intent: z.string().regex(/^[A-Za-z0-9_.:/-]{1,120}$/u),
  amount_total: z.number().int().positive(),
  currency: z.string().regex(/^[a-zA-Z]{3}$/u),
});

export type StripeAction =
  | { kind: "adoption"; adoptionId: string; payment: CollectedPayment }
  | { kind: "ignored"; reason: string }
  | { kind: "invalid"; reason: string };

export function mapStripeEvent(raw: unknown): StripeAction {
  const parsed = envelope.safeParse(raw);
  if (!parsed.success) return { kind: "invalid", reason: "non è un evento" };
  if (parsed.data.type !== "checkout.session.completed") return { kind: "ignored", reason: "tipo non gestito" };
  const object = parsed.data.data.object;
  const ref =
    typeof object === "object" && object !== null && "client_reference_id" in object
      ? object.client_reference_id
      : undefined;
  // una sessione che non parla di un'adozione (un abbonamento, altro) non è affare di questo percorso
  if (typeof ref !== "string" || !ref.startsWith("adoption:")) return { kind: "ignored", reason: "non è un'adozione" };
  const session = adoptionSession.safeParse(object);
  if (!session.success) return { kind: "invalid", reason: "sessione di un'adozione con una forma inattesa" };
  const adoptionId = ADOPTION_REF.exec(session.data.client_reference_id)?.[1];
  if (adoptionId === undefined) return { kind: "invalid", reason: "riferimento dell'adozione illeggibile" };
  return {
    kind: "adoption",
    adoptionId: adoptionId.toLowerCase(),
    payment: {
      providerRef: session.data.payment_intent,
      amountCents: session.data.amount_total,
      currency: session.data.currency.toUpperCase(),
    },
  };
}
