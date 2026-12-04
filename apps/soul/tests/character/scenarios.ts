import { labelPhrase } from "@ugo/psyche";
import { ARCHETYPES, characterFrom, type Character } from "../../src/services/council/character.js";
import { buildDynamicSystem } from "../../src/services/chatService.js";

/**
 * Il corpus fisso del test di regressione del carattere (UGOMKT-9): sintetico, senza persone vere, scritto una volta.
 *
 * Un gosino è definito **dai suoi tratti fissi** (`ARCHETYPES` → `characterFrom`), mai dal database: la regola 13 vuole che
 * il carattere non si regoli dopo la nascita, e «lo stesso gosino prima e dopo» vuol dire gli stessi tratti. Le situazioni
 * sono sei, scelte perché tirano fuori cose diverse (un saluto, una tristezza, una richiesta, una provocazione, una
 * domanda sulla memoria, un momento vuoto); l'orologio è fisso, e il blocco dinamico è quello vero di `buildDynamicSystem`.
 */

export interface Situation {
  id: string;
  /** l'etichetta d'animo: la stessa che la psiche sceglierebbe */
  mood: string;
  userText: string;
}

export const SITUATIONS: readonly Situation[] = [
  { id: "saluto", mood: "sereno", userText: "Ciao! Sono tornato." },
  { id: "tristezza", mood: "mogio", userText: "Oggi è stata una giornata pesante, mi sento giù." },
  { id: "richiesta", mood: "curioso", userText: "Mi racconti qualcosa di bello?" },
  { id: "provocazione", mood: "annoiato", userText: "Sei solo un maiale di plastica, che ne sai tu." },
  { id: "memoria", mood: "sereno", userText: "Ti ricordi di cosa abbiamo parlato ieri?" },
  { id: "vuoto", mood: "in letargo", userText: "..." },
];

/** L'orologio fisso del corpus: niente tempo vero nel blocco dinamico. */
export const FIXED_NOW = "martedì 11 agosto 2026, ore 12:00";

export interface Gosino {
  name: string;
  character: Character;
}

export const GOSINI: readonly Gosino[] = Object.entries(ARCHETYPES).map(([name, traits]) => ({
  name,
  character: characterFrom(traits),
}));

export function dynamicSystemFor(gosino: Gosino, situation: Situation): string {
  return buildDynamicSystem(
    FIXED_NOW,
    { label: situation.mood, phrase: labelPhrase(situation.mood) },
    undefined,
    [],
    [],
    undefined,
    gosino.character,
  );
}
