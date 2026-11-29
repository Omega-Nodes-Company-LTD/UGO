import { describe, expect, it } from "vitest";
import {
  markSensesExplained,
  needsSensesExplanation,
  SENSES_EXPLAINED_KEY,
  type ExplainedMemory,
} from "./sensesExplained.js";

function memoryOf(): ExplainedMemory & { stored: Map<string, string> } {
  const stored = new Map<string, string>();
  return {
    stored,
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => void stored.set(key, value),
  };
}

describe("la spiegazione prima dei permessi", () => {
  it("compare finché la persona non l'ha letta, poi non più", () => {
    const memory = memoryOf();
    expect(needsSensesExplanation(memory)).toBe(true);
    markSensesExplained(memory);
    expect(memory.stored.get(SENSES_EXPLAINED_KEY)).toBe("1");
    expect(needsSensesExplanation(memory)).toBe(false);
  });

  it("senza memoria compare sempre: è la scelta prudente", () => {
    expect(needsSensesExplanation(undefined)).toBe(true);
    expect(() => {
      markSensesExplained(undefined);
    }).not.toThrow();
  });

  it("una memoria che lancia (navigazione privata) non rompe il tocco", () => {
    const broken: ExplainedMemory = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(needsSensesExplanation(broken)).toBe(true);
    expect(() => {
      markSensesExplained(broken);
    }).not.toThrow();
  });

  it("un valore che non è quello scritto da noi non vale come «letta»", () => {
    const memory = memoryOf();
    memory.setItem(SENSES_EXPLAINED_KEY, "forse");
    expect(needsSensesExplanation(memory)).toBe(true);
  });
});
