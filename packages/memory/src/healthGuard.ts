/**
 * La guardia sui dati sanitari (UGOMKT-23, ADR-143): funzione **pura**, da chiamare PRIMA di ogni chiamata al modello
 * e di ogni salvataggio del testo. Se scatta, chi chiama non manda niente al provider, non salva il testo (solo il
 * conteggio) e passa la domanda a una persona.
 *
 * **Non è una garanzia.** Nessun elenco di parole trova ogni dato sanitario scritto in italiano libero: un falso
 * negativo (una frase che dice una diagnosi senza nessuna parola della lista) passa, e un falso positivo (un
 * negozio che riceve una domanda sugli allergeni) viene fermato inutilmente. La scelta è dichiarata: nel dubbio
 * si ferma e si passa a una persona, perché il costo di una domanda in più a un umano è minore del costo di un dato
 * di salute mandato a un fornitore terzo. La guardia riduce il rischio; non lo elimina, e il DPA non deve dirlo.
 *
 * Regola 6: la funzione restituisce **categorie**, mai il testo trovato.
 */

export type HealthSignal = "diagnosi" | "cure" | "referti" | "condizioni" | "salute-mentale" | "gravidanza" | "salute";

const PATTERNS: readonly (readonly [HealthSignal, RegExp])[] = [
  ["diagnosi", /\b(diagnosi|diagnostic\w*|sintom\w*|malattia|patologi\w*|tumor\w*|cancro|diabet\w*|ipertensione|asma|hiv|epatite)\b/u],
  ["cure", /\b(terapia|terapie|farmac\w*|medicin\w*|ricetta medica|insulina|chemioterapia|antibiotic\w*|dosaggio|posologia)\b/u],
  ["referti", /\b(referto|referti|cartella clinica|esami del sangue|analisi del sangue|risonanza|tac|ecografia|ricover\w*|intervento chirurgico)\b/u],
  ["condizioni", /\b(allergi\w*|intolleranz\w*|celiachia|disabilit\w*|invalidita)\b/u],
  ["salute-mentale", /\b(depressione|ansia|psicolog\w*|psichiatr\w*|attacchi di panico)\b/u],
  ["gravidanza", /\b(gravidanza|incinta|allattamento)\b/u],
  ["salute", /\b(stato di salute|problemi di salute|dati sanitari|visita medica|visita specialistica)\b/u],
];

/** minuscolo e senza accenti: «invalidità» e «invalidita» sono la stessa parola per chi scrive in fretta */
const fold = (text: string): string => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function detectHealthSignals(text: string): { flagged: boolean; signals: HealthSignal[] } {
  const folded = fold(text);
  const signals = PATTERNS.filter(([, pattern]) => pattern.test(folded)).map(([signal]) => signal);
  return { flagged: signals.length > 0, signals };
}
