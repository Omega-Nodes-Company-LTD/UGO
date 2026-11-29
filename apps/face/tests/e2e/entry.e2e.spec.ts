import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { accessTokens, createDbClient, entryLinks, PRIME_ACCOUNT_ID } from "@ugo/db";
import { eq } from "drizzle-orm";

// ADR-133: il link d'ingresso per chi riceve la creatura, nel browser vero contro il
// soul vero. La prova che conta: APRIRE il link non lo consuma (le anteprime dei
// messaggi lo aprono da sole); il tocco sul pulsante sì, e dà una chiave `member`.

const env = (name: string): string => {
  const value = process.env[name];
  if (value === undefined) throw new Error(`global setup did not export ${name}`);
  return value;
};

const hashOf = (secret: string): string => createHash("sha256").update(secret, "utf8").digest("hex");

async function newLink(expiresInMs: number): Promise<{ secret: string; hash: string }> {
  const db = createDbClient(env("UGO_E2E_DATABASE_URL"));
  try {
    const secret = randomBytes(32).toString("base64url");
    await db.insert(entryLinks).values({
      accountId: PRIME_ACCOUNT_ID,
      tokenHash: hashOf(secret),
      expiresAt: new Date(Date.now() + expiresInMs),
    });
    return { secret, hash: hashOf(secret) };
  } finally {
    await db.$client.end();
  }
}

test("aprire il link non lo consuma; il tocco entra con una chiave member", async ({ page }) => {
  const { secret, hash } = await newLink(60 * 60_000);
  const soul = encodeURIComponent(env("UGO_E2E_SOUL_WS"));

  await page.goto(`/?soul=${soul}&enter=${secret}`);
  await expect(page.getByTestId("entry-overlay")).toBeVisible();
  // il primo 401 non copre la schermata con «Fammi entrare»: chi riceve non ha un codice
  await expect(page.getByTestId("pair-overlay")).toBeHidden();

  const db = createDbClient(env("UGO_E2E_DATABASE_URL"));
  try {
    const [opened] = await db.select().from(entryLinks).where(eq(entryLinks.tokenHash, hash));
    expect(opened?.usedAt, "aprire la pagina non deve bruciare il link").toBeNull();

    await page.getByTestId("entry-submit").click();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("ugo.deviceKey")))
      .not.toBeNull();
    // l'indirizzo ripulito: il segreto non resta nella barra
    await expect(page).not.toHaveURL(/enter=/u);

    const [used] = await db.select().from(entryLinks).where(eq(entryLinks.tokenHash, hash));
    expect(used?.usedAt).not.toBeNull();
    const [key] = await db.select().from(accessTokens).where(eq(accessTokens.id, used?.tokenId ?? ""));
    expect(key?.role).toBe("member");
  } finally {
    await db.$client.end();
  }
});

test("un link scaduto lo dice, e non lascia nessuna chiave", async ({ page }) => {
  const { secret } = await newLink(-1_000);
  const soul = encodeURIComponent(env("UGO_E2E_SOUL_WS"));

  await page.goto(`/?soul=${soul}&enter=${secret}`);
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("entry-status")).toContainText("scaduto o già usato");
  expect(await page.evaluate(() => localStorage.getItem("ugo.deviceKey"))).toBeNull();
});
