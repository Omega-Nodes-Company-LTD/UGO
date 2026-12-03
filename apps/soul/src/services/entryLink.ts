import { randomBytes } from "node:crypto";
import { entryLinks, type DbClient } from "@ugo/db";
import { and, eq, gt, isNull } from "drizzle-orm";
import { hashToken, issueToken, type IssuedToken } from "./tenantAuth.js";

/**
 * Il link d'ingresso per chi riceve la creatura (ADR-137).
 *
 * Un amministratore lo emette dal pannello; chi lo riceve lo apre e tocca un
 * pulsante, e il dispositivo diventa una chiave `member` della casa — la stessa
 * autorità di un codice di abbinamento, mai quella del titolare. Il segreto sta
 * in chiaro solo nell'URL: nel database c'è il suo SHA-256, come per i codici.
 *
 * Aprire l'URL non lo consuma (lo fa il solo `redeemEntryLink`, chiamato da un
 * POST): le anteprime dei messaggi e gli antivirus aprono i link da soli.
 */

/** il link viaggia fra due persone, non nei dieci minuti di un codice letto in presenza */
export const ENTRY_LINK_TTL_MS = 24 * 60 * 60_000;

/** la forma di un segreto vero: fuori da qui non si tocca nemmeno il database */
const SECRET_SHAPE = /^[A-Za-z0-9_-]{20,100}$/u;

export async function createEntryLink(
  db: DbClient,
  input: { accountId: string; createdByTokenId: string },
  now: Date = new Date(),
): Promise<{ secret: string; expiresAt: Date }> {
  const secret = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + ENTRY_LINK_TTL_MS);
  await db.insert(entryLinks).values({
    accountId: input.accountId,
    tokenHash: hashToken(secret),
    createdByTokenId: input.createdByTokenId,
    expiresAt,
  });
  return { secret, expiresAt };
}

/**
 * Il tocco: il link si brucia nella stessa istruzione che lo verifica, così
 * due dispositivi con lo stesso link non entrano entrambi. `undefined` per
 * «non esiste», «scaduto» e «già usato» — la stessa risposta, perché una
 * diversa insegnerebbe a indovinare.
 */
export async function redeemEntryLink(
  db: DbClient,
  secret: string,
  label: string,
  now: Date = new Date(),
): Promise<IssuedToken | undefined> {
  if (!SECRET_SHAPE.test(secret)) return undefined;
  const [claimed] = await db
    .update(entryLinks)
    .set({ usedAt: now })
    .where(
      and(
        eq(entryLinks.tokenHash, hashToken(secret)),
        isNull(entryLinks.usedAt),
        gt(entryLinks.expiresAt, now),
      ),
    )
    .returning({ id: entryLinks.id, accountId: entryLinks.accountId });
  if (claimed === undefined) return undefined;
  const issued = await issueToken(db, { accountId: claimed.accountId, role: "member", label });
  await db.update(entryLinks).set({ tokenId: issued.id }).where(eq(entryLinks.id, claimed.id));
  return issued;
}
