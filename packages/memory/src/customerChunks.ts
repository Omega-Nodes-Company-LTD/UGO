import { customerChunks, customerDocuments, type DbClient } from "@ugo/db";
import { and, cosineDistance, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { EmbeddingsClient } from "./embeddings.js";

/**
 * Retrieval over the customer's knowledge index (ADR-054): vector-only over
 * ciphertext — the `searchTranscripts` precedent — and the scope is in the
 * SIGNATURE, not in an option: there is no way to call this without saying
 * whose chunks, of which house. A cross-customer test holds it to that.
 */

export interface RetrievedCustomerChunk {
  id: string;
  /** la riga della fonte (per un documento: `customer_documents.id`), per risalire al titolo */
  sourceId: string;
  sourceType: "repo" | "document" | "email";
  /** path@sha / message-id — identifier, not content */
  ref: string;
  /** AES-256-GCM ciphertext — the caller decrypts (key never enters this package) */
  text: string;
  similarity: number;
}

/** Below this cosine similarity a chunk is noise, not an answer. */
// ADR-131: same floor as memories, measured on text-embedding-3-small
const MIN_SIMILARITY = 0.35;

/**
 * UGOMKT-23, ADR-143. `onlyApproved`: solo i chunk di documenti che il titolare ha approvato (`approved_at` non nullo);
 * repo ed email non rispondono mai. `minSimilarity`: una soglia propria, più stretta di quella di base, per chi preferisce
 * passare la domanda a una persona piuttosto che rispondere con un frammento debole. **Nessun valore calibrato**: il
 * chiamante dichiara il suo e lo rimisura (serve la misura vera sul modello di embedding).
 */
export interface ChunkSearchOptions {
  onlyApproved?: boolean;
  minSimilarity?: number;
}

export async function searchCustomerChunks(
  db: DbClient,
  embedder: EmbeddingsClient,
  query: string,
  k: number,
  customerId: string,
  accountId: string,
  options: ChunkSearchOptions = {},
): Promise<RetrievedCustomerChunk[]> {
  const [queryEmbedding] = await embedder.embed([query]);
  if (queryEmbedding === undefined) throw new Error("query embedding returned nothing");
  return searchCustomerChunksByVector(db, queryEmbedding, k, customerId, accountId, options);
}

/** La ricerca vera e propria, dato il vettore della domanda: separata perché si prova senza un fornitore di embedding. */
export async function searchCustomerChunksByVector(
  db: DbClient,
  queryEmbedding: number[],
  k: number,
  customerId: string,
  accountId: string,
  options: ChunkSearchOptions = {},
): Promise<RetrievedCustomerChunk[]> {
  const distance = cosineDistance(customerChunks.embedding, queryEmbedding);
  const approvedDocuments = db
    .select({ id: customerDocuments.id })
    .from(customerDocuments)
    .where(
      and(
        eq(customerDocuments.customerId, customerId),
        eq(customerDocuments.accountId, accountId),
        isNotNull(customerDocuments.approvedAt),
      ),
    );
  const rows = await db
    .select({
      id: customerChunks.id,
      sourceId: customerChunks.sourceId,
      sourceType: customerChunks.sourceType,
      ref: customerChunks.ref,
      text: customerChunks.text,
      similarity: sql<number>`1 - (${distance})`,
    })
    .from(customerChunks)
    .where(
      and(
        eq(customerChunks.customerId, customerId),
        eq(customerChunks.accountId, accountId),
        ...(options.onlyApproved === true
          ? [eq(customerChunks.sourceType, "document"), inArray(customerChunks.sourceId, approvedDocuments)]
          : []),
      ),
    )
    .orderBy(distance)
    .limit(k);
  const floor = Math.max(MIN_SIMILARITY, options.minSimilarity ?? 0);
  return rows.filter((row) => row.similarity >= floor);
}
