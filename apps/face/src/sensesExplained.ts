/**
 * La spiegazione prima dei permessi (UGOMKT-11, spec «I primi cinque minuti» §4).
 *
 * «Attiva sensi» apre il microfono e la fotocamera, e il sistema chiede il
 * permesso con le sue due righe generiche. Prima di quel momento la persona
 * deve poter sapere DOVE vanno le cose che dice e che mostra. La spiegazione
 * compare una volta per dispositivo; il tocco su «Ho capito» è il gesto che
 * `getUserMedia` richiede, quindi l'ordine dei permessi non cambia.
 *
 * Pura di proposito (come `EarsChoice`): la memoria è iniettata, in produzione
 * è `localStorage`, così si prova senza un browser.
 */

export interface ExplainedMemory {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const SENSES_EXPLAINED_KEY = "ugo-senses-explained";

/** Una memoria che non risponde (navigazione privata) vale «non l'ha ancora letta». */
export function needsSensesExplanation(memory: ExplainedMemory | undefined): boolean {
  if (memory === undefined) return true;
  try {
    return memory.getItem(SENSES_EXPLAINED_KEY) !== "1";
  } catch {
    return true;
  }
}

export function markSensesExplained(memory: ExplainedMemory | undefined): void {
  try {
    memory?.setItem(SENSES_EXPLAINED_KEY, "1");
  } catch {
    // niente memoria: la spiegazione tornerà alla prossima visita, ed è la scelta prudente
  }
}
