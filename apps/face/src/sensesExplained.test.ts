import { describe, expect, it } from "vitest";
import {
  rememberedCameraChoice,
  rememberSensesChoice,
  SENSES_CHOICE_KEY,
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

describe("la scelta prima dei permessi", () => {
  it("il sì alla fotocamera si ricorda: la spiegazione non torna sullo stesso dispositivo", () => {
    const memory = memoryOf();
    expect(rememberedCameraChoice(memory)).toBeUndefined();
    rememberSensesChoice(memory, "voice-and-camera");
    expect(memory.stored.get(SENSES_CHOICE_KEY)).toBe("voice-and-camera");
    expect(rememberedCameraChoice(memory)).toBe("voice-and-camera");
  });

  it("«solo la voce» non lascia traccia: chi ha detto no può ancora dire sì", () => {
    const memory = memoryOf();
    rememberSensesChoice(memory, "voice-only");
    expect(memory.stored.size).toBe(0);
    expect(rememberedCameraChoice(memory)).toBeUndefined();
  });

  it("senza memoria la scelta si rifà sempre: è la scelta prudente", () => {
    expect(rememberedCameraChoice(undefined)).toBeUndefined();
    expect(() => {
      rememberSensesChoice(undefined, "voice-and-camera");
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
    expect(rememberedCameraChoice(broken)).toBeUndefined();
    expect(() => {
      rememberSensesChoice(broken, "voice-and-camera");
    }).not.toThrow();
  });

  it("il vecchio segno «letta» (bastava «Ho capito») non vale più come consenso", () => {
    const memory = memoryOf();
    memory.setItem("ugo-senses-explained", "1");
    expect(rememberedCameraChoice(memory)).toBeUndefined();
  });

  it("un valore che non è quello scritto da noi non vale", () => {
    const memory = memoryOf();
    memory.setItem(SENSES_CHOICE_KEY, "forse");
    expect(rememberedCameraChoice(memory)).toBeUndefined();
  });
});
