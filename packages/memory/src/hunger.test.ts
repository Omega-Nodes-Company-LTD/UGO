import { describe, expect, it } from "vitest";
import { hungerExemption } from "./hunger.js";

/**
 * Chi non ha mai fame (UGOMKT-19, ADR-142): funzione pura. Il database e il giro completo
 * stanno nell'integrazione; qui solo la tabella delle regole, estremi compresi.
 */
describe("hungerExemption", () => {
  it("un abbonamento attivo o in prova esenta, qualunque cosa faccia il gosino", () => {
    expect(hungerExemption({ subscriptionStatus: "active", hasCustomers: false })).toBe("subscription");
    expect(hungerExemption({ subscriptionStatus: "trial", hasCustomers: false })).toBe("subscription");
  });

  it("senza abbonamento, sospeso o cancellato la fame resta com'era (ADR-072)", () => {
    for (const subscriptionStatus of ["none", "suspended", "cancelled"]) {
      expect(hungerExemption({ subscriptionStatus, hasCustomers: false }), subscriptionStatus).toBeNull();
    }
  });

  it("un gosino con clienti assegnati lavora e non ha fame, anche senza abbonamento", () => {
    expect(hungerExemption({ subscriptionStatus: "none", hasCustomers: true })).toBe("work");
    expect(hungerExemption({ subscriptionStatus: "cancelled", hasCustomers: true })).toBe("work");
  });

  it("se valgono entrambe, il motivo dichiarato è l'abbonamento (la ragione di chi paga viene prima)", () => {
    expect(hungerExemption({ subscriptionStatus: "active", hasCustomers: true })).toBe("subscription");
  });

  it("uno stato sconosciuto non esenta: nel dubbio la regola di prima, non un permesso in più", () => {
    expect(hungerExemption({ subscriptionStatus: "ACTIVE", hasCustomers: false })).toBeNull();
    expect(hungerExemption({ subscriptionStatus: "", hasCustomers: false })).toBeNull();
  });
});
