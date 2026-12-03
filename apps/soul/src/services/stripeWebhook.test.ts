import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mapStripeEvent, verifyStripeSignature } from "./stripeWebhook.js";

/**
 * La firma è un ALGORITMO e qui si calcola davvero (HMAC-SHA256 di `<t>.<corpo>`, come documenta Stripe). La forma degli
 * eventi, invece, è quella della documentazione di Stripe e **non è verificata contro il sandbox**: le fixture qui sotto sono
 * scritte a mano, e lo dicono.
 */

const SECRET = "whsec_prova_non_un_segreto_vero";
const sign = (body: string, secret: string, t: number): string =>
  `t=${String(t)},v1=${createHmac("sha256", secret).update(`${String(t)}.${body}`).digest("hex")}`;
const NOW = 1_800_000_000;

describe("verifyStripeSignature", () => {
  const body = JSON.stringify({ id: "evt_1", type: "x" });

  it("una firma giusta passa", () => {
    expect(verifyStripeSignature(body, sign(body, SECRET, NOW), SECRET, NOW)).toBe(true);
  });

  it("segreto sbagliato, corpo cambiato di un byte, intestazione assente o rotta: no", () => {
    expect(verifyStripeSignature(body, sign(body, "whsec_altro", NOW), SECRET, NOW)).toBe(false);
    expect(verifyStripeSignature(`${body} `, sign(body, SECRET, NOW), SECRET, NOW)).toBe(false);
    expect(verifyStripeSignature(body, undefined, SECRET, NOW)).toBe(false);
    for (const header of ["", "boh", "t=abc,v1=00", `t=${String(NOW)}`, `v1=${"0".repeat(64)}`, `t=${String(NOW)},v1=zz`]) {
      expect(verifyStripeSignature(body, header, SECRET, NOW), header).toBe(false);
    }
  });

  it("una firma vecchia è un replay: oltre 5 minuti no, a 5 minuti esatti sì, anche dal futuro", () => {
    expect(verifyStripeSignature(body, sign(body, SECRET, NOW - 300), SECRET, NOW)).toBe(true);
    expect(verifyStripeSignature(body, sign(body, SECRET, NOW - 301), SECRET, NOW)).toBe(false);
    expect(verifyStripeSignature(body, sign(body, SECRET, NOW + 301), SECRET, NOW)).toBe(false);
  });

  it("Stripe può mandare più firme `v1` (rotazione del segreto): basta che una sia giusta", () => {
    const good = sign(body, SECRET, NOW);
    expect(verifyStripeSignature(body, `${good},v1=${"a".repeat(64)}`, SECRET, NOW)).toBe(true);
    expect(verifyStripeSignature(body, `t=${String(NOW)},v1=${"a".repeat(64)},v1=${"b".repeat(64)}`, SECRET, NOW)).toBe(false);
  });
});

const ADOPTION = "4c6f1d7e-2b3a-4f5c-8d9e-0a1b2c3d4e5f";
/** FIXTURE scritta a mano dalla documentazione di Stripe: NON un evento vero */
const session = (over: Record<string, unknown> = {}) => ({
  id: "evt_prova_1",
  type: "checkout.session.completed",
  data: {
    object: {
      mode: "payment",
      payment_status: "paid",
      client_reference_id: `adoption:${ADOPTION}`,
      payment_intent: "pi_prova_123",
      amount_total: 15000,
      currency: "eur",
      ...over,
    },
  },
});

describe("mapStripeEvent", () => {
  it("il pagamento di un'adozione: id in minuscolo, valuta in maiuscolo, importo in centesimi, riferimento opaco", () => {
    expect(mapStripeEvent(session({ client_reference_id: `adoption:${ADOPTION.toUpperCase()}` }))).toEqual({
      kind: "adoption",
      adoptionId: ADOPTION,
      payment: { providerRef: "pi_prova_123", amountCents: 15000, currency: "EUR" },
    });
  });

  it("ciò che non è un'adozione si ignora: un altro tipo, un abbonamento, nessun riferimento", () => {
    expect(mapStripeEvent({ ...session(), type: "invoice.paid" }).kind).toBe("ignored");
    expect(mapStripeEvent(session({ client_reference_id: `account:${ADOPTION}` })).kind).toBe("ignored");
    expect(mapStripeEvent(session({ client_reference_id: null })).kind).toBe("ignored");
    expect(mapStripeEvent(session({ client_reference_id: undefined })).kind).toBe("ignored");
  });

  it("che dice di essere un'adozione ma ha una forma inattesa: invalido (fallisce chiuso)", () => {
    for (const over of [
      { mode: "subscription" },
      { payment_status: "unpaid" },
      { amount_total: 150.5 },
      { amount_total: 0 },
      { amount_total: -5 },
      { currency: "euro" },
      { payment_intent: "con spazi" },
      { payment_intent: null },
      { client_reference_id: "adoption:non-un-uuid" },
    ]) {
      expect(mapStripeEvent(session(over)).kind, JSON.stringify(over)).toBe("invalid");
    }
  });

  it("non è nemmeno un evento: invalido", () => {
    for (const raw of [null, "x", 5, {}, { id: "e", type: "t" }, { id: "", type: "t", data: { object: {} } }]) {
      expect(mapStripeEvent(raw).kind).toBe("invalid");
    }
  });
});
