import { subscriptionLifecycleSchema, subscriptionPlansSchema, type SubscriptionLifecycle } from "@ugo/shared/subscription";
import { describe, expect, it } from "vitest";
import { availableActs, lifecycleLines, subscriptionRefusal, subscriptionVerdict, trialInvite } from "./subscriptionPanel.js";

/** Date di PROVA: nessuna è una scadenza vera. */
const base: SubscriptionLifecycle = {
  status: "none",
  plan: null,
  trialStartedAt: null,
  trialEndsAt: null,
  trialDaysLeft: null,
  firstPaidAt: null,
  paidThrough: null,
  cancelAtPeriodEnd: false,
  withdrawnAt: null,
  withdrawalEndsAt: null,
  renewsOn: null,
  endsOn: null,
  renewalSoon: false,
  trialDays: 30,
  withdrawalDays: 14,
};

describe("quando il blocco compare", () => {
  it("solo con 200: spenta la rotta non esiste (404), e un rifiuto o un guasto non la fanno comparire", () => {
    expect(subscriptionVerdict(200)).toBe("ready");
    for (const status of [401, 403, 404, 500, 503]) expect(subscriptionVerdict(status)).toBe("hidden");
  });
});

describe("le parole del rifiuto", () => {
  it("sono diverse per cose diverse, e nessuna promette un rimborso", () => {
    const all = [401, 403, 404, 409, 500].map(subscriptionRefusal);
    expect(subscriptionRefusal(401)).toBe(subscriptionRefusal(403));
    expect(new Set([401, 404, 409, 500].map(subscriptionRefusal)).size).toBe(4);
    for (const text of all) expect(text.toLowerCase()).not.toContain("rimbors");
  });
});

describe("cosa dice l'abbonamento", () => {
  it("senza niente da dire non scrive niente (il blocco resta nascosto)", () => {
    expect(lifecycleLines(base)).toEqual([]);
  });

  it("la prova dice quanti giorni restano", () => {
    const lines = lifecycleLines({ ...base, status: "trial", trialDaysLeft: 12, trialEndsAt: "2026-12-20T10:00:00.000Z" });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("restano 12 giorni");
  });

  it("il rinnovo automatico si dice PRIMA, col giorno e con la possibilità di disdire; «tra poco» solo se è vicino", () => {
    const far = lifecycleLines({ ...base, status: "active", renewsOn: "2027-01-10T10:00:00.000Z" });
    expect(far.join(" ")).toContain("Si rinnova da solo il");
    expect(far.join(" ")).toContain("Puoi disdire prima");
    expect(far.join(" ")).not.toContain("tra poco");
    const soon = lifecycleLines({ ...base, status: "active", renewsOn: "2027-01-10T10:00:00.000Z", renewalSoon: true });
    expect(soon.join(" ")).toContain("(tra poco)");
  });

  it("una disdetta chiesta dice che finisce, e non parla più di rinnovo", () => {
    const text = lifecycleLines({ ...base, status: "active", cancelAtPeriodEnd: true, endsOn: "2027-01-10T10:00:00.000Z" }).join(" ");
    expect(text).toContain("non si rinnova");
    expect(text).not.toContain("Si rinnova da solo");
  });

  it("il recesso: fino a quando si può, e dopo averlo fatto NON dice che il rimborso è avvenuto", () => {
    expect(lifecycleLines({ ...base, status: "active", withdrawalEndsAt: "2026-12-20T10:00:00.000Z" }).join(" ")).toContain("Puoi recedere fino al");
    const after = lifecycleLines({ ...base, status: "cancelled", withdrawnAt: "2026-12-05T10:00:00.000Z" }).join(" ");
    expect(after).toContain("Il rimborso lo fa chi incassa");
    expect(after).toContain("non è detto che sia già avvenuto");
  });

  it("sospeso senza altro da dire lo dice", () => {
    expect(lifecycleLines({ ...base, status: "suspended" })).toEqual(["L'abbonamento è sospeso."]);
  });
});

describe("quali gesti si offrono", () => {
  const none = { ...base, status: "suspended" as const };
  it("disdire solo se c'è un rinnovo; recedere solo dentro la finestra; mai un bottone che risponderebbe sempre 409", () => {
    expect(availableActs(none)).toEqual({ cancel: false, withdraw: false, trial: false });
    expect(availableActs({ ...none, renewsOn: "2027-01-10T10:00:00.000Z" })).toMatchObject({ cancel: true, withdraw: false });
    expect(availableActs({ ...none, withdrawalEndsAt: "2026-12-20T10:00:00.000Z" })).toMatchObject({ cancel: false, withdraw: true });
    // già disdetto: non c'è più un rinnovo da disdire
    expect(availableActs({ ...none, endsOn: "2027-01-10T10:00:00.000Z" }).cancel).toBe(false);
  });

  it("la prova si offre solo a chi non ha mai avuto niente: da `none` e mai aperta", () => {
    expect(availableActs(base).trial).toBe(true);
    expect(availableActs({ ...base, trialStartedAt: "2026-11-01T10:00:00.000Z" }).trial).toBe(false);
    for (const status of ["trial", "active", "suspended", "cancelled"] as const) {
      expect(availableActs({ ...base, status }).trial, status).toBe(false);
    }
  });
});

describe("l'invito alla prova", () => {
  it("dice i giorni, che non vuole una carta, e che finita non addebita niente", () => {
    const text = trialInvite(base);
    expect(text).toContain("30 giorni");
    expect(text).toContain("senza carta");
    expect(text).toContain("non addebita niente");
    expect(text).toContain("«prova»");
  });
});

describe("il contratto con soul (la giunzione)", () => {
  it("accetta la forma che soul manda", () => {
    expect(subscriptionLifecycleSchema.safeParse(base).success).toBe(true);
  });

  it("rifiuta una risposta a cui manca un campo che il muso legge: meglio niente che una data inventata", () => {
    const broken: Record<string, unknown> = { ...base };
    delete broken.renewsOn;
    expect(subscriptionLifecycleSchema.safeParse(broken).success).toBe(false);
    expect(subscriptionLifecycleSchema.safeParse({ ...base, status: "pagato" }).success).toBe(false);
  });

  it("i piani: solo codice e nome (un prezzo in più non passa per sbaglio nel contratto)", () => {
    expect(subscriptionPlansSchema.safeParse({ plans: [{ code: "base", label: "Base" }] }).success).toBe(true);
    expect(subscriptionPlansSchema.safeParse({ plans: [{ code: "base" }] }).success).toBe(false);
    const parsed = subscriptionPlansSchema.parse({ plans: [{ code: "base", label: "Base", monthlyPriceEur: "10.00" }] });
    expect(parsed.plans[0]).toEqual({ code: "base", label: "Base" });
  });
});
