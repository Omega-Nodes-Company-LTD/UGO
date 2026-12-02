import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { accessTokens, accounts, type DbClient } from "@ugo/db";
import type { AccessRole } from "@ugo/shared";
import { and, eq, gt, isNull, or } from "drizzle-orm";

/**
 * Who is asking (ADR-019).
 *
 * A shared secret answers "do you know the password"; with more than one house
 * we need "which house, and with what authority". Tokens are stored as SHA-256
 * only: a dump of `access_tokens` grants nobody anything, and the clear value
 * exists for exactly as long as it takes to hand it over.
 */

export interface TenantContext {
  /** null only for `operator`, whose authority spans the neighbourhood */
  accountId: string | null;
  role: AccessRole;
  tokenId: string;
}

const TOKEN_BYTES = 32;
/** `last_used_at` is a liveness hint, not an audit log: one write a minute is plenty. */
const TOUCH_INTERVAL_MS = 60_000;

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export interface IssuedToken {
  /** shown once, at creation, and never again — it is not stored */
  token: string;
  id: string;
}

export async function issueToken(
  db: DbClient,
  input: { accountId: string | null; role: AccessRole; label: string; expiresAt?: Date },
): Promise<IssuedToken> {
  if (input.role !== "operator" && input.accountId === null) {
    throw new Error("only an operator token may exist without a account");
  }
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  const [row] = await db
    .insert(accessTokens)
    .values({
      accountId: input.accountId,
      tokenHash: hashToken(token),
      role: input.role,
      label: input.label,
      ...(input.expiresAt !== undefined && { expiresAt: input.expiresAt }),
    })
    .returning({ id: accessTokens.id });
  if (row === undefined) throw new Error("token was not persisted");
  return { token, id: row.id };
}

export async function revokeToken(db: DbClient, tokenId: string): Promise<boolean> {
  const revoked = await db
    .update(accessTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(accessTokens.id, tokenId), isNull(accessTokens.revokedAt)))
    .returning({ id: accessTokens.id });
  return revoked.length > 0;
}

function equals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

export interface TenantResolverOptions {
  db: DbClient;
  /**
   * The pre-ADR-019 shared secret. Still accepted, and it means `operator`, so
   * no existing deployment breaks the day this lands.
   */
  legacyToken?: string | undefined;
  /** the house a legacy token speaks for when a single-house install asks */
  legacyAccountId?: string | undefined;
}

export class TenantResolver {
  private readonly touched = new Map<string, number>();

  public constructor(private readonly options: TenantResolverOptions) {}

  /** Resolves a bearer token to its context, or undefined if it grants nothing. */
  public async resolve(token: string, now: Date = new Date()): Promise<TenantContext | undefined> {
    if (token === "") return undefined;

    const legacy = this.options.legacyToken;
    if (legacy !== undefined && legacy !== "" && equals(token, legacy)) {
      return {
        accountId: this.options.legacyAccountId ?? null,
        role: "operator",
        tokenId: "legacy",
      };
    }

    const [row] = await this.options.db
      .select({
        id: accessTokens.id,
        accountId: accessTokens.accountId,
        role: accessTokens.role,
        lastUsedAt: accessTokens.lastUsedAt,
      })
      .from(accessTokens)
      .where(
        and(
          eq(accessTokens.tokenHash, hashToken(token)),
          isNull(accessTokens.revokedAt),
          or(isNull(accessTokens.expiresAt), gt(accessTokens.expiresAt, now)),
        ),
      );
    if (row === undefined) return undefined;

    await this.touch(row.id, row.lastUsedAt, now);
    return { accountId: row.accountId, role: row.role, tokenId: row.id };
  }

  private async touch(id: string, lastUsedAt: Date | null, now: Date): Promise<void> {
    const seen = this.touched.get(id) ?? lastUsedAt?.getTime() ?? 0;
    if (now.getTime() - seen < TOUCH_INTERVAL_MS) return;
    this.touched.set(id, now.getTime());
    await this.options.db
      .update(accessTokens)
      .set({ lastUsedAt: now })
      .where(eq(accessTokens.id, id));
  }
}

/** Does this context speak for that house? An operator speaks for all of them. */
export function actsFor(context: TenantContext, accountId: string): boolean {
  return context.role === "operator" || context.accountId === accountId;
}

/** Roles allowed to destroy, export, or change who belongs to the house. */
export function canAdminister(context: TenantContext): boolean {
  return context.role === "owner" || context.role === "operator";
}

/**
 * L'operatore dell'INSTALLAZIONE (UGOMKT-7, ADR-133/135): un token `operator` **senza casa**. È chi amministra il
 * server, non un membro di una famiglia: solo lui cambia lo stato dell'abbonamento, il listino e il cambio, e
 * solo lui vede il margine. Un token di casa — anche `owner` — non lo è.
 */
export function isInstallationOperator(context: TenantContext | null | undefined): context is TenantContext {
  return context?.role === "operator" && context.accountId === null;
}

/**
 * The only house there is, when there is only one.
 *
 * ADR-019 §107 promises that no existing deployment breaks: those run on the
 * legacy shared secret, which resolves to an `operator` with no house of its
 * own, and they have exactly one house. Rather than guessing with the
 * `limit 1` this codebase used to guess with, the rule is explicit and it
 * stops applying the moment a second family exists — from then on an operator
 * must say which house it means, and gets a 400 until it does.
 */
export async function soleAccount(db: DbClient): Promise<string | undefined> {
  const rows = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(isNull(accounts.closedAt))
    .limit(2);
  return rows.length === 1 ? rows[0]?.id : undefined;
}

/** The house a request works on, or undefined when an operator has not said. */
export async function accountOf(
  db: DbClient,
  context: TenantContext,
  requested?: string,
): Promise<string | undefined> {
  if (requested === undefined) return context.accountId ?? undefined;
  if (!actsFor(context, requested)) return undefined;
  const [row] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, requested), isNull(accounts.closedAt)));
  return row?.id;
}
