import { timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";

/**
 * L'incassatore automatico (ADR-138): chi bussa con il segreto di macchina.
 *
 * Il segreto è dedicato e vale per **una sola rotta**: il pagamento di
 * un'adozione. Non è un token di casa e non diventa mai un `TenantContext`: non
 * dice *quale* casa parla perché non parla per nessuna — dice «sono l'incasso».
 * Per questo il muro del web (ADR-127) lo lascia passare solo su quella rotta e
 * solo con il segreto giusto; ovunque altrove resta un token che non vale.
 */

const PAYMENT_PATH = /^\/v1\/adozioni\/[0-9a-fA-F-]{36}\/pagamento$/u;

function equals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

/** Vero se è una POST sul pagamento di un'adozione con il segreto dell'incassatore. */
export function isCollectorCall(request: FastifyRequest, token: string | undefined): boolean {
  if (token === undefined || request.method !== "POST") return false;
  const bare = request.url.split("?")[0] ?? request.url;
  if (!PAYMENT_PATH.test(bare)) return false;
  const header = request.headers.authorization ?? "";
  if (!header.startsWith("Bearer ")) return false;
  return equals(header.slice("Bearer ".length), token);
}
