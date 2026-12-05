import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Le parti **pure** del canale WhatsApp Business (UGOMKT-23, ADR-143 §7): verificare che un messaggio venga davvero da Meta,
 * rispondere alla verifica del webhook, e leggere i messaggi di testo dal corpo. Niente rete, niente database.
 *
 * NON c'è ancora il resto del canale: il webhook come rotta, l'associazione numero → cliente (che sotto RLS chiede una policy di
 * risoluzione fra case, come per i token del cliente: da progettare con un ADR, non da improvvisare), e l'invio della risposta.
 * Questo file è ciò che si può provare senza un account Meta e senza un pilota.
 */

/** `X-Hub-Signature-256: sha256=<hex>` sul corpo **grezzo** (non su un JSON riscritto). Confronto a tempo costante. */
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  const hex = header?.startsWith("sha256=") === true ? header.slice("sha256=".length) : null;
  if (appSecret === "" || hex === null) return false;
  const given = Buffer.from(hex, "hex");
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  // lunghezze diverse = firma sbagliata: timingSafeEqual lancerebbe, e un errore non deve essere un'altra risposta
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * La verifica iniziale del webhook (`GET ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…`): si restituisce la sfida
 * solo se il token è il nostro. `null` = rifiuta (403).
 */
export function verifyChallenge(params: URLSearchParams, verifyToken: string): string | null {
  if (verifyToken === "") return null;
  if (params.get("hub.mode") !== "subscribe") return null;
  const given = params.get("hub.verify_token") ?? "";
  const a = Buffer.from(given, "utf8");
  const b = Buffer.from(verifyToken, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return params.get("hub.challenge");
}

export interface InboundText {
  /** l'id del messaggio di Meta (`wamid…`): la chiave dell'idempotenza, Meta ritrasmette */
  id: string;
  /** il numero del mittente: dato personale, non va in nessun log */
  from: string;
  text: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** I soli messaggi **di testo** di un corpo del webhook; immagini, audio, stati di consegna e il resto si ignorano. */
export function parseInbound(payload: unknown): InboundText[] {
  if (!isRecord(payload) || !Array.isArray(payload.entry)) return [];
  const found: InboundText[] = [];
  for (const entry of payload.entry as unknown[]) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes as unknown[]) {
      if (!isRecord(change) || !isRecord(change.value) || !Array.isArray(change.value.messages)) continue;
      for (const message of change.value.messages as unknown[]) {
        if (!isRecord(message) || message.type !== "text" || !isRecord(message.text)) continue;
        const { id, from } = message;
        const body = message.text.body;
        if (typeof id === "string" && typeof from === "string" && typeof body === "string" && body.trim() !== "") {
          found.push({ id, from, text: body });
        }
      }
    }
  }
  return found;
}
