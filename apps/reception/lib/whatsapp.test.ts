import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseInbound, verifyChallenge, verifySignature } from "./whatsapp.js";

const SECRET = "segreto-di-prova";
const sign = (body: string, secret = SECRET): string => `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;

describe("verifySignature", () => {
  const body = JSON.stringify({ entry: [] });

  it("una firma vera passa", () => {
    expect(verifySignature(body, sign(body), SECRET)).toBe(true);
  });

  it("una firma fatta con un altro segreto, o su un corpo diverso, no", () => {
    expect(verifySignature(body, sign(body, "altro"), SECRET)).toBe(false);
    expect(verifySignature(`${body} `, sign(body), SECRET)).toBe(false);
  });

  it("senza intestazione, senza prefisso, esadecimale spezzato o di lunghezza sbagliata: rifiuta, non lancia", () => {
    expect(verifySignature(body, null, SECRET)).toBe(false);
    expect(verifySignature(body, sign(body).slice("sha256=".length), SECRET)).toBe(false);
    expect(verifySignature(body, "sha256=zz", SECRET)).toBe(false);
    expect(verifySignature(body, "sha256=abcd", SECRET)).toBe(false);
  });

  it("senza segreto configurato nessuna firma passa, nemmeno quella calcolata con un segreto vuoto", () => {
    expect(verifySignature(body, sign(body, ""), "")).toBe(false);
  });
});

describe("verifyChallenge", () => {
  const params = (over: Record<string, string> = {}): URLSearchParams =>
    new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "nostro", "hub.challenge": "12345", ...over });

  it("restituisce la sfida solo col token giusto", () => {
    expect(verifyChallenge(params(), "nostro")).toBe("12345");
    expect(verifyChallenge(params({ "hub.verify_token": "altro" }), "nostro")).toBeNull();
    expect(verifyChallenge(params({ "hub.mode": "unsubscribe" }), "nostro")).toBeNull();
  });

  it("senza token configurato rifiuta sempre, anche con un token vuoto nella richiesta", () => {
    expect(verifyChallenge(params({ "hub.verify_token": "" }), "")).toBeNull();
  });
});

describe("parseInbound", () => {
  const wrap = (messages: unknown[]) => ({ entry: [{ changes: [{ value: { messages } }] }] });

  it("legge i messaggi di testo con id, mittente e corpo", () => {
    expect(parseInbound(wrap([{ id: "wamid.1", from: "393331234567", type: "text", text: { body: "Orari?" } }]))).toEqual([
      { id: "wamid.1", from: "393331234567", text: "Orari?" },
    ]);
  });

  it("ignora immagini, audio, testi vuoti e righe malformate senza lanciare", () => {
    const result = parseInbound(
      wrap([
        { id: "a", from: "1", type: "image", image: {} },
        { id: "b", from: "1", type: "text", text: { body: "   " } },
        { id: 3, from: "1", type: "text", text: { body: "x" } },
        "non un oggetto",
        { id: "ok", from: "2", type: "text", text: { body: "Ciao" } },
      ]),
    );
    expect(result).toEqual([{ id: "ok", from: "2", text: "Ciao" }]);
  });

  it("un corpo che non ha la forma attesa non dà messaggi", () => {
    for (const payload of [null, 42, "x", {}, { entry: "no" }, { entry: [{ changes: "no" }] }, { entry: [{ changes: [{ value: {} }] }] }]) {
      expect(parseInbound(payload)).toEqual([]);
    }
  });

  it("più messaggi in più cambi si leggono tutti, nell'ordine", () => {
    const payload = {
      entry: [
        { changes: [{ value: { messages: [{ id: "1", from: "a", type: "text", text: { body: "uno" } }] } }] },
        { changes: [{ value: { messages: [{ id: "2", from: "b", type: "text", text: { body: "due" } }] } }] },
      ],
    };
    expect(parseInbound(payload).map((m) => m.id)).toEqual(["1", "2"]);
  });
});
