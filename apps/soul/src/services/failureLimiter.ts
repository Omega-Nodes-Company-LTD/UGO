/**
 * Un limite sui **fallimenti**, per chiave (di solito l'indirizzo che bussa), in una finestra fissa — in memoria, senza
 * orologio proprio: il tempo glielo passa chi chiama (ADR-140).
 *
 * Serve alle rotte pubbliche che si difendono con un segreto (il webhook di Stripe): chi indovina o sbaglia la firma
 * non deve poter riempire il giornale di righe `denied` né martellare la rotta. Si contano **solo i fallimenti**: chi
 * bussa giusto non consuma niente, e Stripe (che riprova con calma) non viene mai fermato da altri.
 *
 * Limite noto: è per processo. Con più copie di soul ogni copia ha il suo contatore; basta per frenare, non per
 * garantire un tetto assoluto.
 */
export class FailureLimiter {
  private readonly windows = new Map<string, { startedAt: number; failures: number }>();

  constructor(
    private readonly maxFailures: number,
    private readonly windowMs: number,
  ) {}

  /** Quanti secondi aspettare, se la chiave ha esaurito i tentativi sbagliati; altrimenti `null`. */
  blockedFor(key: string, now: number): number | null {
    const entry = this.windows.get(key);
    if (entry === undefined) return null;
    if (now - entry.startedAt >= this.windowMs) {
      this.windows.delete(key);
      return null;
    }
    if (entry.failures < this.maxFailures) return null;
    return Math.max(1, Math.ceil((entry.startedAt + this.windowMs - now) / 1000));
  }

  recordFailure(key: string, now: number): void {
    const entry = this.windows.get(key);
    if (entry === undefined || now - entry.startedAt >= this.windowMs) {
      this.sweep(now);
      this.windows.set(key, { startedAt: now, failures: 1 });
      return;
    }
    entry.failures += 1;
  }

  /** Toglie le finestre scadute: la mappa non cresce con chi non torna più. */
  private sweep(now: number): void {
    if (this.windows.size < 1000) return;
    for (const [key, entry] of this.windows) {
      if (now - entry.startedAt >= this.windowMs) this.windows.delete(key);
    }
  }
}
