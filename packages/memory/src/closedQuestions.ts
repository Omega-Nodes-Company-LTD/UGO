/**
 * Il resoconto mensile (UGOMKT-23, ADR-143): il conto delle domande, come funzione **pura**. Solo conteggi: mai il
 * testo di una domanda, mai l'id di una persona.
 *
 * **«Chiusa da sola»** è il numero che l'impresa paga, quindi ha una definizione scritta e una sola: una domanda a cui
 * UGO ha risposto **con almeno una fonte valida** (`answered`) e che **non è stata seguita da un ticket** dello stesso
 * cliente entro la finestra che decide chi chiama (`followedByTicket`). Una risposta seguita da un ticket NON è chiusa
 * da sola: il cliente non si è fidato o non gli bastava. Il mese è quello della casa (`month`, `YYYY-MM`), deciso da chi
 * porta gli eventi: qui non si fanno conti di fuso orario.
 */

export type QuestionOutcome = "answered" | "handed-to-person" | "blocked-sensitive";

export interface QuestionEvent {
  /** `YYYY-MM`, nel fuso della casa */
  month: string;
  outcome: QuestionOutcome;
  /** vero se, dopo la risposta, lo stesso cliente ha aperto un ticket entro la finestra */
  followedByTicket: boolean;
}

export interface MonthlyReport {
  month: string;
  received: number;
  closedAlone: number;
  answeredThenTicket: number;
  handedToPerson: number;
  blockedSensitive: number;
  /** `closedAlone / received`, tre decimali; `null` senza domande (non 0: non c'è niente da dire) */
  closedAloneRate: number | null;
}

export function monthlyReport(events: readonly QuestionEvent[], month: string): MonthlyReport {
  const mine = events.filter((event) => event.month === month);
  const answered = mine.filter((event) => event.outcome === "answered");
  const closedAlone = answered.filter((event) => !event.followedByTicket).length;
  return {
    month,
    received: mine.length,
    closedAlone,
    answeredThenTicket: answered.length - closedAlone,
    handedToPerson: mine.filter((event) => event.outcome === "handed-to-person").length,
    blockedSensitive: mine.filter((event) => event.outcome === "blocked-sensitive").length,
    closedAloneRate: mine.length === 0 ? null : Math.round((closedAlone / mine.length) * 1000) / 1000,
  };
}
