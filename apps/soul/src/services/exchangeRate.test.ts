import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ECB_DAILY_URL, ExchangeRateError, fetchEcbRate, parseEcbDaily } from "./exchangeRate.js";

/**
 * Il cambio dalla BCE (UGOMKT-7, ADR-135). `tests/fixtures/ecb-eurofxref-daily.xml` è una risposta VERA della BCE
 * (salvata il 2026-12-02 con una GET reale): 1,0907 dollari per 1 euro, riferito al 2026-12-01. Il parser lo
 * legge, non lo si finge. La CI non dipende dalla rete della BCE: la rete si prova una volta a mano.
 */
const real = () => readFile(new URL("../../tests/fixtures/ecb-eurofxref-daily.xml", import.meta.url), "utf8");
const respond = (body: string, init: ResponseInit = {}): typeof fetch =>
  () => Promise.resolve(new Response(body, init));

describe("parseEcbDaily", () => {
  it("legge la risposta vera: dollari per euro → euro per dollaro, con la data del tasso", async () => {
    const rate = parseEcbDaily(await real());
    expect(rate.rateDate).toBe("2026-12-01");
    // 1 / 1,0907 = 0,916842… (a sei decimali; 1,0907 × 0,916842 ≈ 1)
    expect(rate.eurPerUsd).toBe(0.916842);
  });

  it("non confonde la valuta: usa USD e non la prima riga del file", async () => {
    const xml = (await real()).replace("rate='1.0907'", "rate='2.0000'");
    expect(parseEcbDaily(xml).eurPerUsd).toBe(0.5);
  });

  it.each([
    ["vuota", ""],
    ["senza il dollaro", "<Cube time='2026-12-01'><Cube currency='JPY' rate='174.37'/></Cube>"],
    ["senza la data", "<Cube><Cube currency='USD' rate='1.09'/></Cube>"],
    ["tasso zero", "<Cube time='2026-12-01'><Cube currency='USD' rate='0'/></Cube>"],
    ["data inesistente", "<Cube time='2026-02-31'><Cube currency='USD' rate='1.09'/></Cube>"],
    ["non è XML", "<html>429 troppe richieste</html>"],
  ])("rifiuta: %s", (_name, xml) => {
    expect(() => parseEcbDaily(xml)).toThrow(ExchangeRateError);
  });

  it("rifiuta una risposta enorme: non è il file che aspettiamo", () => {
    expect(() => parseEcbDaily("x".repeat(70_000))).toThrow(/troppo grande/);
  });
});

describe("fetchEcbRate", () => {
  it("chiede l'indirizzo della BCE, senza dati di casa, e restituisce il tasso", async () => {
    let seen: { url: string; init: RequestInit | undefined } | undefined;
    const fetcher = ((url: string, init?: RequestInit) => {
      seen = { url, init };
      return Promise.resolve(new Response("<Cube time='2026-12-01'><Cube currency='USD' rate='1.25'/></Cube>"));
    }) as typeof fetch;
    expect(await fetchEcbRate(fetcher)).toEqual({ eurPerUsd: 0.8, rateDate: "2026-12-01" });
    expect(seen?.url).toBe(ECB_DAILY_URL);
    // niente corpo, niente intestazioni con dati: una GET e basta; e un redirect non è accettato
    expect(seen?.init?.body).toBeUndefined();
    expect(seen?.init?.headers).toBeUndefined();
    expect(seen?.init?.redirect).toBe("error");
  });

  it("un errore HTTP, una rete che non risponde e un formato strano sono tutti ExchangeRateError", async () => {
    await expect(fetchEcbRate(respond("no", { status: 503 }))).rejects.toThrow(/503/);
    await expect(fetchEcbRate(() => Promise.reject(new Error("ECONNRESET")))).rejects.toThrow(/raggiungibile/);
    await expect(fetchEcbRate(respond("<html/>"))).rejects.toThrow(/forma attesa/);
  });
});
