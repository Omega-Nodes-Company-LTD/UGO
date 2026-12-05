import { describe, expect, it } from "vitest";
import { citedNumbers, verifyCitations, type SourceBlock } from "./citation.js";

const BLOCKS: SourceBlock[] = [
  { n: 1, title: "Condizioni di reso", section: "art. 3" },
  { n: 2, title: "Orari" },
];

describe("citedNumbers", () => {
  it("trova i marcatori nell'ordine, senza doppioni, tolleranti agli spazi e alle maiuscole", () => {
    expect(citedNumbers("Si può [[fonte:2]] e anche [[ FONTE : 1 ]] e ancora [[fonte:2]].")).toEqual([2, 1]);
  });
  it("niente marcatori, niente numeri", () => {
    expect(citedNumbers("Nessuna fonte qui")).toEqual([]);
  });
});

describe("verifyCitations", () => {
  it("ricostruisce la riga «Fonte» dal server e toglie i marcatori dal testo", () => {
    const result = verifyCitations("Il reso è gratuito entro 14 giorni [[fonte:1]].", BLOCKS);
    expect(result).toEqual({
      ok: true,
      text: "Il reso è gratuito entro 14 giorni.\n\nFonte: Condizioni di reso, art. 3",
      sources: [BLOCKS[0]],
    });
  });

  it("un marcatore inventato si scarta; se resta una fonte valida la risposta esce solo con quella", () => {
    const result = verifyCitations("Aperti dalle 9 [[fonte:2]] e chiusi la domenica [[fonte:9]].", BLOCKS);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.sources).toEqual([BLOCKS[1]]);
    expect(result.text).not.toContain("[[");
    expect(result.text.endsWith("Fonte: Orari")).toBe(true);
  });

  it("senza nessuna fonte valida NON esce: il testo del modello non basta a dire «da dove»", () => {
    expect(verifyCitations("Il reso è gratuito.", BLOCKS)).toEqual({ ok: false, reason: "no-valid-source" });
    expect(verifyCitations("Il reso è gratuito [[fonte:7]].", BLOCKS)).toEqual({ ok: false, reason: "no-valid-source" });
  });

  it("senza blocchi nel prompt non c'è fonte possibile, anche se il modello ne cita una", () => {
    expect(verifyCitations("Sì [[fonte:1]].", [])).toEqual({ ok: false, reason: "no-valid-source" });
  });

  it("più fonti valide si elencano in ordine di citazione, separate da punto e virgola", () => {
    const result = verifyCitations("Prima [[fonte:2]] poi [[fonte:1]].", BLOCKS);
    expect(result.ok && result.text.endsWith("Fonte: Orari; Condizioni di reso, art. 3")).toBe(true);
  });

  it("una sezione vuota non lascia una virgola penzolante", () => {
    const result = verifyCitations("Ok [[fonte:1]]", [{ n: 1, title: "Listino", section: "  " }]);
    expect(result.ok && result.text.endsWith("Fonte: Listino")).toBe(true);
  });
});
