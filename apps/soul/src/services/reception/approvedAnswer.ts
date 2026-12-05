import { customerDocuments, customerQuestionEvents, customers, type DbClient } from "@ugo/db";
import {
  detectHealthSignals,
  searchCustomerChunks,
  verifyCitations,
  type ChatLlm,
  type EmbeddingsClient,
  type LlmHistoryTurn,
  type SourceBlock,
} from "@ugo/memory";
import { decryptText } from "@ugo/shared";
import { and, eq, inArray } from "drizzle-orm";

/**
 * «Modalità impresa» (UGOMKT-23, ADR-143): risposte **solo da documenti approvati**, con la fonte in ogni risposta.
 *
 * L'ordine è la garanzia, e non si cambia:
 *   1. la guardia sanitaria, **prima di tutto**: se scatta non si chiama il modello, non si salva il testo, si conta;
 *   2. il recupero ristretto ai documenti approvati, con una soglia propria: sotto soglia **nessuna chiamata**;
 *   3. il modello vede solo blocchi numerati e deve segnare `[[fonte:N]]`;
 *   4. il server verifica le citazioni e ricostruisce la riga «Fonte»: senza una fonte valida la risposta del modello si
 *      butta e si passa a una persona.
 * Il testo che il modello ha scritto, se non regge, non arriva mai al cliente.
 */

/** Più stretta della soglia di base (0,35). **Non calibrata**: va rimisurata sul modello di embedding vero. */
export const APPROVED_MIN_SIMILARITY = 0.45;
export const APPROVED_CHUNKS_K = 6;

export const HANDOFF_REPLY =
  "Su questo non ho un documento approvato che risponda, quindi non rispondo io: passo la domanda a una persona dello studio. " +
  "Se vuoi, scrivimi «apri un ticket:» e la tua richiesta.";
export const SENSITIVE_REPLY =
  "Per questo tipo di domanda non posso aiutarti qui: la passo a una persona dello studio. " +
  "Ti chiedo di non scrivere dati sulla salute in questa conversazione.";

/** Nel blocco DINAMICO (regola 2): il prefisso cached non cambia di un byte. */
export const APPROVED_INSTRUCTION =
  "Rispondi SOLO con ciò che dicono i blocchi numerati qui sopra, con tono sobrio e professionale, da reception. " +
  "Dopo ogni affermazione scrivi il blocco da cui viene, così: [[fonte:1]]. Non aggiungere nulla che i blocchi non dicano. " +
  "Se i blocchi non bastano per rispondere, non inventare: scrivi soltanto che non hai un documento che risponda.";

export type ApprovedOutcome = "answered" | "handed-to-person" | "blocked-sensitive";

export interface ApprovedSpend {
  costUsd?: number;
  tokensIn?: number;
  tokensOut?: number;
}

export type ApprovedAnswer =
  | { kind: "blocked"; reply: string }
  | { kind: "handoff"; reply: string; spend: ApprovedSpend }
  | { kind: "answer"; reply: string; spend: ApprovedSpend }
  | { kind: "degraded"; reply: string; spend: ApprovedSpend };

/** `YYYY-MM` nel fuso della casa; un fuso scritto male non deve far perdere la domanda dal conto. */
export function monthInZone(timezone: string, at: Date): string {
  let day: string;
  try {
    day = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(at);
  } catch {
    day = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(at);
  }
  return day.slice(0, 7);
}

export async function isApprovedOnly(db: DbClient, customerId: string): Promise<boolean> {
  const [row] = await db.select({ mode: customers.answerMode }).from(customers).where(eq(customers.id, customerId));
  return row?.mode === "approved_only";
}

export async function recordQuestionEvent(
  db: DbClient,
  event: { accountId: string; customerId: string; timezone: string; at: Date; outcome: ApprovedOutcome },
): Promise<void> {
  await db.insert(customerQuestionEvents).values({
    accountId: event.accountId,
    customerId: event.customerId,
    month: monthInZone(event.timezone, event.at),
    outcome: event.outcome,
    at: event.at,
  });
}

export interface ApprovedDeps {
  db: DbClient;
  dataKey: Buffer;
  embedder: EmbeddingsClient | undefined;
  llm: ChatLlm;
}

export interface ApprovedRequest {
  accountId: string;
  customerId: string;
  customerName: string;
  text: string;
  timezone: string;
  at: Date;
  history: LlmHistoryTurn[];
}

/** I blocchi numerati con il titolo del documento, decifrato qui e solo qui. */
async function blocksFor(
  deps: ApprovedDeps,
  request: ApprovedRequest,
): Promise<{ blocks: SourceBlock[]; prompt: string[] }> {
  const chunks =
    deps.embedder === undefined
      ? []
      : await searchCustomerChunks(
          deps.db,
          deps.embedder,
          request.text,
          APPROVED_CHUNKS_K,
          request.customerId,
          request.accountId,
          { onlyApproved: true, minSimilarity: APPROVED_MIN_SIMILARITY },
        );
  if (chunks.length === 0) return { blocks: [], prompt: [] };
  const documents = await deps.db
    .select({ id: customerDocuments.id, filename: customerDocuments.filename })
    .from(customerDocuments)
    .where(
      and(
        eq(customerDocuments.accountId, request.accountId),
        inArray(customerDocuments.id, [...new Set(chunks.map((chunk) => chunk.sourceId))]),
      ),
    );
  const titles = new Map<string, string>();
  for (const document of documents) {
    try {
      titles.set(document.id, decryptText(document.filename, deps.dataKey));
    } catch {
      // un titolo illeggibile (chiave ruotata) toglie il documento: meglio nessuna fonte che una fonte senza nome
    }
  }
  const blocks: SourceBlock[] = [];
  const prompt: string[] = [];
  for (const chunk of chunks) {
    const title = titles.get(chunk.sourceId);
    if (title === undefined) continue;
    let text: string;
    try {
      text = decryptText(chunk.text, deps.dataKey);
    } catch {
      continue;
    }
    const n = blocks.length + 1;
    blocks.push({ n, title });
    prompt.push(`[${String(n)}] ${title}\n${text}`);
  }
  return { blocks, prompt };
}

export async function answerFromApproved(deps: ApprovedDeps, request: ApprovedRequest): Promise<ApprovedAnswer> {
  // 1. la salute, prima di ogni altra cosa: nessun fornitore, nessun salvataggio del testo
  if (detectHealthSignals(request.text).flagged) return { kind: "blocked", reply: SENSITIVE_REPLY };

  // 2. il recupero ristretto: senza blocchi non si chiama il modello (zero token)
  const { blocks, prompt } = await blocksFor(deps, request);
  if (blocks.length === 0) return { kind: "handoff", reply: HANDOFF_REPLY, spend: {} };

  // 3. il modello vede soltanto i blocchi approvati
  const result = await deps.llm.chat(
    {
      channel: "ticket",
      dynamicSystem: [
        `Sei alla reception con il cliente «${request.customerName}». Ora: ${request.at.toISOString()}.`,
        "Blocchi numerati dai documenti approvati:",
        ...prompt,
        APPROVED_INSTRUCTION,
      ].join("\n\n"),
      history: request.history,
      userText: request.text,
    },
    request.at,
  );
  const spend: ApprovedSpend = {
    ...(result.costUsd !== undefined && { costUsd: result.costUsd }),
    ...(result.usage !== undefined && { tokensIn: result.usage.inputTokens, tokensOut: result.usage.outputTokens }),
  };
  if (result.degraded) return { kind: "degraded", reply: result.text, spend };

  // 4. il server verifica: senza una fonte valida il testo del modello non esce
  const verified = verifyCitations(result.text, blocks);
  if (!verified.ok) return { kind: "handoff", reply: HANDOFF_REPLY, spend };
  return { kind: "answer", reply: verified.text, spend };
}
