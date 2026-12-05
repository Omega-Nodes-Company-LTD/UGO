import { describe, expect, it } from "vitest";
import { monthlyReport, type QuestionEvent } from "./closedQuestions.js";

const ev = (over: Partial<QuestionEvent> = {}): QuestionEvent => ({
  month: "2026-12",
  outcome: "answered",
  followedByTicket: false,
  ...over,
});

describe("monthlyReport", () => {
  it("conta solo le risposte con fonte e senza ticket come «chiuse da sole»", () => {
    const report = monthlyReport(
      [ev(), ev(), ev({ followedByTicket: true }), ev({ outcome: "handed-to-person" }), ev({ outcome: "blocked-sensitive" })],
      "2026-12",
    );
    expect(report).toEqual({
      month: "2026-12",
      received: 5,
      closedAlone: 2,
      answeredThenTicket: 1,
      handedToPerson: 1,
      blockedSensitive: 1,
      closedAloneRate: 0.4,
    });
  });

  it("gli altri mesi non entrano nel conto", () => {
    const report = monthlyReport([ev(), ev({ month: "2026-11" }), ev({ month: "2027-01" })], "2026-12");
    expect(report.received).toBe(1);
  });

  it("senza domande il tasso è null, non 0: non c'è niente da dire", () => {
    expect(monthlyReport([], "2026-12")).toMatchObject({ received: 0, closedAlone: 0, closedAloneRate: null });
  });

  it("un tasso che non si chiude (1/3) è arrotondato a tre decimali", () => {
    expect(monthlyReport([ev(), ev({ outcome: "handed-to-person" }), ev({ outcome: "handed-to-person" })], "2026-12").closedAloneRate).toBe(0.333);
  });

  it("le quattro voci tornano sempre al totale delle domande", () => {
    const events = [ev(), ev({ followedByTicket: true }), ev({ outcome: "handed-to-person" }), ev({ outcome: "blocked-sensitive" }), ev()];
    const r = monthlyReport(events, "2026-12");
    expect(r.closedAlone + r.answeredThenTicket + r.handedToPerson + r.blockedSensitive).toBe(r.received);
  });
});
