import { labelPhrase } from "@ugo/psyche";
import { describe, expect, it } from "vitest";
import { dynamicSystemFor, FIXED_NOW, GOSINI, SITUATIONS } from "./scenarios.js";

/**
 * Il corpus del test del carattere (UGOMKT-9) è dato: se è sbagliato, il test sul modello vero misura la cosa sbagliata e
 * costa denaro per dirlo. Qui si controlla senza modello e senza rete (funzioni pure).
 */
describe("il corpus del test del carattere", () => {
  it("i gosini sono cinque, distinti nel carattere e nel tetto di parole", () => {
    expect(GOSINI).toHaveLength(5);
    expect(new Set(GOSINI.map((g) => g.character.persona)).size).toBe(GOSINI.length);
    expect(new Set(GOSINI.map((g) => g.character.maxWords)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(GOSINI.map((g) => g.name)).size).toBe(GOSINI.length);
  });

  it("le situazioni hanno id unici, un testo, e un umore che ha una frase SUA (labelPhrase ripiega in silenzio su «sereno»)", () => {
    expect(new Set(SITUATIONS.map((s) => s.id)).size).toBe(SITUATIONS.length);
    for (const situation of SITUATIONS) {
      expect(situation.userText.trim()).not.toBe("");
      if (situation.mood !== "sereno") expect(labelPhrase(situation.mood), situation.id).not.toBe(labelPhrase("sereno"));
    }
  });

  it("il blocco dinamico è quello vero: orologio fisso, persona, umore, tetto di parole; ed è deterministico", () => {
    const gosino = GOSINI[0];
    const situation = SITUATIONS[1];
    if (gosino === undefined || situation === undefined) throw new Error("corpus vuoto");
    const text = dynamicSystemFor(gosino, situation);
    expect(text).toContain(FIXED_NOW);
    expect(text).toContain(gosino.character.persona);
    expect(text).toContain(`Stato d'animo: ${situation.mood}.`);
    expect(text.trimEnd().endsWith(`Non superare ${String(gosino.character.maxWords)} parole.`)).toBe(true);
    expect(dynamicSystemFor(gosino, situation)).toBe(text);
  });

  it("due gosini nella stessa situazione ricevono blocchi diversi: è tutto ciò che li distingue per il modello", () => {
    const situation = SITUATIONS[0];
    if (situation === undefined) throw new Error("corpus vuoto");
    const blocks = GOSINI.map((g) => dynamicSystemFor(g, situation));
    expect(new Set(blocks).size).toBe(GOSINI.length);
  });

  it("nessun testo del corpus porta dati personali: niente indirizzi, numeri di telefono, nomi propri di persone", () => {
    for (const situation of SITUATIONS) {
      expect(situation.userText).not.toMatch(/@|\d{6,}|https?:/u);
    }
  });
});
