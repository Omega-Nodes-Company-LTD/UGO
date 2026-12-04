import { describe, expect, it } from "vitest";
import { FailureLimiter } from "./failureLimiter.js";

describe("FailureLimiter (funzione pura: il tempo lo passa il chiamante)", () => {
  it("non blocca finché i fallimenti sono sotto il tetto, poi blocca con i secondi che restano", () => {
    const limiter = new FailureLimiter(3, 60_000);
    for (let i = 0; i < 2; i += 1) limiter.recordFailure("a", 1_000);
    expect(limiter.blockedFor("a", 1_000)).toBeNull();
    limiter.recordFailure("a", 1_000);
    expect(limiter.blockedFor("a", 1_000)).toBe(60);
    expect(limiter.blockedFor("a", 31_000)).toBe(30);
  });

  it("le chiavi sono indipendenti", () => {
    const limiter = new FailureLimiter(1, 60_000);
    limiter.recordFailure("a", 0);
    expect(limiter.blockedFor("a", 1)).not.toBeNull();
    expect(limiter.blockedFor("b", 1)).toBeNull();
  });

  it("a finestra scaduta si riparte da zero (estremo: scaduta esattamente a windowMs)", () => {
    const limiter = new FailureLimiter(1, 60_000);
    limiter.recordFailure("a", 0);
    expect(limiter.blockedFor("a", 59_999)).toBe(1);
    expect(limiter.blockedFor("a", 60_000)).toBeNull();
    limiter.recordFailure("a", 60_000);
    expect(limiter.blockedFor("a", 60_001)).not.toBeNull();
  });
});
