/**
 * La spiegazione e la scelta prima dei permessi (UGOMKT-11, spec «I primi cinque minuti» §4,
 * e il parere preliminare B3: «Ho capito» non è un consenso sul volto).
 *
 * «Attiva sensi» apre il microfono e la fotocamera, e il sistema chiede il permesso con le sue
 * due righe generiche. Prima di quel momento la persona deve poter sapere DOVE vanno le cose
 * che dice e che mostra, e **scegliere** se mostrare anche il volto: «voce e fotocamera» o
 * «solo la voce». Il tocco sul pulsante scelto è il gesto che `getUserMedia` richiede, quindi
 * l'ordine dei permessi non cambia.
 *
 * Si ricorda **solo il sì alla fotocamera**: è una scelta che la persona ha fatto
 * esplicitamente, e vale per questo dispositivo. Un «solo la voce» **non** si ricorda: alla
 * visita dopo la scelta si rifà, così chi ha detto no può ancora dire sì (e non esiste un
 * altro punto da cui cambiare idea). Il vecchio segno «letta» (`ugo-senses-explained`, scritto
 * quando bastava «Ho capito») **non vale più**: quel testo non diceva abbastanza.
 *
 * Pura di proposito (come `EarsChoice`): la memoria è iniettata, in produzione è
 * `localStorage`, così si prova senza un browser.
 */

export interface ExplainedMemory {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export type SensesChoice = "voice-and-camera" | "voice-only";

export const SENSES_CHOICE_KEY = "ugo-senses-choice";

/**
 * Il sì alla fotocamera già dato su questo dispositivo, o `undefined` se la spiegazione va
 * mostrata. Una memoria che non risponde (navigazione privata) vale «mai scelto».
 */
export function rememberedCameraChoice(memory: ExplainedMemory | undefined): SensesChoice | undefined {
  if (memory === undefined) return undefined;
  try {
    return memory.getItem(SENSES_CHOICE_KEY) === "voice-and-camera" ? "voice-and-camera" : undefined;
  } catch {
    return undefined;
  }
}

/** Scrive solo il sì alla fotocamera; «solo la voce» non lascia traccia (vedi sopra). */
export function rememberSensesChoice(memory: ExplainedMemory | undefined, choice: SensesChoice): void {
  if (choice !== "voice-and-camera") return;
  try {
    memory?.setItem(SENSES_CHOICE_KEY, choice);
  } catch {
    // niente memoria: la scelta tornerà alla prossima visita, ed è la scelta prudente
  }
}
