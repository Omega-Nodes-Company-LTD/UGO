/**
 * La citazione della fonte (UGOMKT-23, ADR-143): funzioni **pure**, niente database né rete.
 *
 * Il modello non scrive mai la citazione. Dice soltanto «ho usato il blocco N» con un marcatore `[[fonte:N]]`;
 * il server sa quali blocchi ha messo nel prompt e **ricostruisce** da lì la riga «Fonte: titolo, sezione». Un
 * marcatore che non corrisponde a un blocco letto (un numero inventato, un blocco fuori elenco) si scarta. Una
 * risposta **senza nemmeno una fonte valida non esce**: chi chiama ripiega sul passaggio a una persona. È così che
 * «risposte solo da documenti approvati, con citazione» smette di essere una richiesta fatta al modello e diventa
 * una proprietà verificata dal server.
 */

export interface SourceBlock {
  /** il numero con cui il blocco è stato mostrato al modello (1, 2, …) */
  n: number;
  /** il titolo del documento approvato, come lo vede il titolare */
  title: string;
  /** la sezione o la pagina, se nota */
  section?: string;
}

export type CitationResult =
  | { ok: true; text: string; sources: SourceBlock[] }
  | { ok: false; reason: "no-valid-source" };

const MARKER = /\[\[\s*fonte\s*:\s*(\d+)\s*\]\]/giu;

/** I numeri citati, nell'ordine in cui compaiono, senza doppioni (anche quelli che non esistono). */
export function citedNumbers(text: string): number[] {
  const seen: number[] = [];
  for (const match of text.matchAll(MARKER)) {
    const n = Number(match[1]);
    if (!seen.includes(n)) seen.push(n);
  }
  return seen;
}

const label = (block: SourceBlock): string =>
  block.section === undefined || block.section.trim() === "" ? block.title : `${block.title}, ${block.section}`;

export function verifyCitations(text: string, blocks: readonly SourceBlock[]): CitationResult {
  const valid: SourceBlock[] = [];
  for (const n of citedNumbers(text)) {
    const block = blocks.find((candidate) => candidate.n === n);
    if (block !== undefined) valid.push(block);
  }
  if (valid.length === 0) return { ok: false, reason: "no-valid-source" };
  // i marcatori (validi o no) escono dal testo: la fonte la dice la riga finale, costruita dal server
  const clean = text
    .replace(MARKER, "")
    .replace(/[ \t]+([.,;:!?])/gu, "$1")
    .replace(/[ \t]{2,}/gu, " ")
    .trim();
  return { ok: true, text: `${clean}\n\nFonte: ${valid.map(label).join("; ")}`, sources: valid };
}
