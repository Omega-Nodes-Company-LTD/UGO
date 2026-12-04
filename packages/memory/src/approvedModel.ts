/**
 * Il modello di chat **approvato** (UGOMKT-9, ADR-141): quello su cui il test di regressione del carattere ha detto sì.
 *
 * `OPENROUTER_CHAT_MODEL` è una variabile d'ambiente e si cambia in Coolify, dove il repository non la vede: senza una
 * fonte di verità nel repo, nessun controllo può accorgersi di un cambio. Questa è quella fonte. Per cambiare modello:
 * far girare il test (`pnpm --filter soul test:character`) col candidato, e solo se passa aggiornare questa costante e le
 * prove in `apps/soul/tests/character/BASELINE.md`. Un modello non approvato fa fermare l'avvio di soul (`env.ts`).
 */
/** Scritto in chiaro e non derivato da `DEFAULT_CHAT_MODEL`: cambiare il default non deve approvare niente da solo. */
export const APPROVED_CHAT_MODEL = "deepseek/deepseek-v4-flash";

/** Vero se il modello è quello approvato. Funzione pura: il confronto è esatto, non per prefisso né per famiglia. */
export function isApprovedChatModel(model: string): boolean {
  return model === APPROVED_CHAT_MODEL;
}
