import { describe, expect, it } from "vitest";
import { detectHealthSignals } from "./healthGuard.js";

describe("detectHealthSignals", () => {
  it("una domanda commerciale normale non scatta", () => {
    for (const text of ["Quanto costa la spedizione?", "A che ora aprite domani?", "Posso cambiare la taglia?", ""]) {
      expect(detectHealthSignals(text), text).toEqual({ flagged: false, signals: [] });
    }
  });

  it("scatta sui segnali ovvi e dice di che tipo, mai il testo trovato", () => {
    const result = detectHealthSignals("Mi hanno dato una terapia dopo la diagnosi, ho paura");
    expect(result.flagged).toBe(true);
    expect(result.signals).toEqual(expect.arrayContaining(["diagnosi", "cure"]));
    expect(JSON.stringify(result)).not.toContain("paura");
  });

  it("non si fa ingannare da accenti e maiuscole", () => {
    expect(detectHealthSignals("Ho un'INVALIDITÀ riconosciuta").signals).toContain("condizioni");
    expect(detectHealthSignals("Sono INCINTA").signals).toContain("gravidanza");
  });

  it("un falso positivo dichiarato: la domanda sugli allergeni di un negozio viene fermata", () => {
    // è la scelta del progetto (ADR-143): nel dubbio si passa a una persona
    expect(detectHealthSignals("Il prodotto contiene glutine? Ho una celiachia").flagged).toBe(true);
  });

  it("un falso negativo dichiarato: una frase di salute senza parole della lista passa", () => {
    // la guardia riduce il rischio, non lo elimina: lo dice l'ADR e il DPA non deve prometterlo
    expect(detectHealthSignals("Il medico mi ha detto che non posso più alzare pesi").flagged).toBe(false);
  });

  it("una parola che ne contiene un'altra non scatta (tac dentro «contattaci», asma dentro «fantasma»)", () => {
    expect(detectHealthSignals("Contattaci per un fantasma di preventivo").flagged).toBe(false);
  });
});
