import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Il muso gira nel browser: può importare da `@ugo/shared` solo i sottopercorsi pensati per il browser
 * (`/face`, `/props`, `/subscription`). **Mai la radice**: la radice esporta moduli che importano
 * `node:crypto`, e un solo import dalla radice fa cadere l'intero muso al caricamento — la pagina si
 * vede, e non si connette mai. È cosa è successo con «Il tuo abbonamento» (CI e2e: 21 test su 38 rossi
 * senza un solo errore di tipo o di lint): tsc e eslint non lo vedono, perché dal punto di vista dei tipi l'import è valido.
 */
describe("il muso non importa la radice di @ugo/shared", () => {
  const sources = readdirSync(new URL(".", import.meta.url))
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"));

  it("trova i sorgenti (se la lettura si rompe, il test non deve passare a vuoto)", () => {
    expect(sources.length).toBeGreaterThan(20);
  });

  for (const name of sources) {
    it(`${name}`, () => {
      const text = readFileSync(new URL(name, import.meta.url), "utf8");
      expect(text).not.toMatch(/from\s+["']@ugo\/shared["']/u);
    });
  }
});
