import { expect, test } from "@playwright/test";
import { accounts, createDbClient, PRIME_ACCOUNT_ID, subscriptionPlans } from "@ugo/db";
import { eq } from "drizzle-orm";

/**
 * «Il tuo abbonamento» sul chiosco (ADR-139), nel browser vero contro soul vero (ciclo acceso, Postgres
 * vero). Lo stato si semina a database: senza fornitore non c'è chi mandi gli eventi di pagamento, e la
 * giunzione che si prova qui è un'altra — **la risposta di soul letta col contratto condiviso e disegnata**.
 */

const DAY = 86_400_000;
const url = (): string => {
  const ws = process.env.UGO_E2E_SOUL_WS ?? "";
  return `/?soul=${encodeURIComponent(ws)}&token=${encodeURIComponent(process.env.UGO_E2E_TOKEN ?? "")}`;
};
const database = () => {
  const dbUrl = process.env.UGO_E2E_DATABASE_URL;
  if (dbUrl === undefined) throw new Error("global setup did not export UGO_E2E_DATABASE_URL");
  return createDbClient(dbUrl);
};

test("si vede quando si rinnova, e disdire e recedere vogliono la parola giusta", async ({ page }) => {
  const db = database();
  try {
    // attivo da 2 giorni, si rinnova tra 3: «tra poco», e il recesso è ancora aperto
    await db
      .update(accounts)
      .set({
        subscriptionStatus: "active",
        firstPaidAt: new Date(Date.now() - 2 * DAY),
        paidThrough: new Date(Date.now() + 3 * DAY),
        cancelAtPeriodEnd: false,
        withdrawnAt: null,
      })
      .where(eq(accounts.id, PRIME_ACCOUNT_ID));

    await page.goto(url());
    await expect(page.getByTestId("app")).toHaveAttribute("data-connected", "true");
    await page.getByTestId("btn-mydata").click();

    const lines = page.getByTestId("mydata-sub-lines");
    await expect(page.getByTestId("mydata-sub")).toBeVisible();
    await expect(lines).toContainText("Si rinnova da solo il");
    await expect(lines).toContainText("(tra poco)");
    await expect(lines).toContainText("Puoi recedere fino al");
    await expect(page.getByTestId("mydata-sub-cancel")).toBeVisible();
    await expect(page.getByTestId("mydata-sub-withdraw")).toBeVisible();

    // un click solo non basta: serve la parola, e lo stato non si muove
    await page.getByTestId("mydata-sub-cancel").click();
    await expect(page.getByTestId("mydata-msg")).toHaveText(/Scrivi «disdici»/u);
    await page.getByTestId("mydata-sub-confirm").fill("recedo");
    await page.getByTestId("mydata-sub-cancel").click();
    await expect(page.getByTestId("mydata-msg")).toHaveText(/Scrivi «disdici»/u);
    const [untouched] = await db.select().from(accounts).where(eq(accounts.id, PRIME_ACCOUNT_ID));
    expect(untouched).toMatchObject({ subscriptionStatus: "active", cancelAtPeriodEnd: false });

    // la parola giusta: la disdetta parte, e il rinnovo sparisce dal discorso
    await page.getByTestId("mydata-sub-confirm").fill("disdici");
    await page.getByTestId("mydata-sub-cancel").click();
    await expect(page.getByTestId("mydata-msg")).toHaveText(/non si rinnova/u);
    await expect(lines).toContainText("Disdetta chiesta");
    await expect(lines).not.toContainText("Si rinnova da solo");
    await expect(page.getByTestId("mydata-sub-cancel")).toBeHidden();
    const [cancelled] = await db.select().from(accounts).where(eq(accounts.id, PRIME_ACCOUNT_ID));
    expect(cancelled).toMatchObject({ subscriptionStatus: "active", cancelAtPeriodEnd: true });

    // il recesso: la parola giusta lo fa, e il testo NON dice che il rimborso è già avvenuto
    await page.getByTestId("mydata-sub-confirm").fill("disdici");
    await page.getByTestId("mydata-sub-withdraw").click();
    await expect(page.getByTestId("mydata-msg")).toHaveText(/Scrivi «recedo»/u);
    await page.getByTestId("mydata-sub-confirm").fill("recedo");
    await page.getByTestId("mydata-sub-withdraw").click();
    await expect(page.getByTestId("mydata-msg")).toHaveText(/non è ancora avvenuto/u);
    await expect(lines).toContainText("Recesso fatto");
    await expect(lines).toContainText("non è detto che sia già avvenuto");
    const [withdrawn] = await db.select().from(accounts).where(eq(accounts.id, PRIME_ACCOUNT_ID));
    expect(withdrawn?.subscriptionStatus).toBe("cancelled");
    expect(withdrawn?.withdrawnAt).not.toBeNull();

    // chiudere il pannello non lascia la parola scritta
    await page.getByTestId("mydata-close").click();
    await page.getByTestId("btn-mydata").click();
    await expect(page.getByTestId("mydata-sub-confirm")).toHaveValue("");
  } finally {
    // lo stato di una casa non deve filtrare negli altri test: si rimette com'era
    await db
      .update(accounts)
      .set({
        subscriptionStatus: "none",
        firstPaidAt: null,
        paidThrough: null,
        cancelAtPeriodEnd: false,
        withdrawnAt: null,
      })
      .where(eq(accounts.id, PRIME_ACCOUNT_ID));
    await db.$client.end();
  }
});

test("si apre la prova dal muso: si sceglie il piano (senza prezzo), si scrive la parola, non serve una carta", async ({ page }) => {
  const db = database();
  const reset = async (): Promise<void> => {
    await db
      .update(accounts)
      .set({
        subscriptionStatus: "none",
        subscriptionPlan: null,
        trialStartedAt: null,
        trialEndsAt: null,
        firstPaidAt: null,
        paidThrough: null,
        cancelAtPeriodEnd: false,
        withdrawnAt: null,
      })
      .where(eq(accounts.id, PRIME_ACCOUNT_ID));
  };
  try {
    await db.insert(subscriptionPlans).values({ code: "e2e-base", label: "Base di prova", monthlyPriceEur: "10.00" });
    await reset();

    await page.goto(url());
    await expect(page.getByTestId("app")).toHaveAttribute("data-connected", "true");
    await page.getByTestId("btn-mydata").click();

    // l'invito dice cosa succede PRIMA: i giorni, e che non vuole una carta
    const lines = page.getByTestId("mydata-sub-lines");
    await expect(page.getByTestId("mydata-sub")).toBeVisible();
    await expect(lines).toContainText("prova di 30 giorni, senza carta");
    await expect(lines).toContainText("non addebita niente");
    const plan = page.getByTestId("mydata-sub-plan");
    await expect(plan.locator("option")).toHaveText(["— quale piano? —", "Base di prova"]);
    // il prezzo non compare: è dell'operatore, e lo dice la pagina di chi incassa
    await expect(page.getByTestId("mydata-sub")).not.toContainText("10.00");

    // senza piano, e poi senza la parola: niente parte
    await page.getByTestId("mydata-sub-trial").click();
    await expect(page.getByTestId("mydata-msg")).toHaveText(/Prima scegli il piano/u);
    await plan.selectOption("e2e-base");
    await page.getByTestId("mydata-sub-trial").click();
    await expect(page.getByTestId("mydata-msg")).toHaveText(/Scrivi «prova»/u);
    const [untouched] = await db.select().from(accounts).where(eq(accounts.id, PRIME_ACCOUNT_ID));
    expect(untouched?.subscriptionStatus).toBe("none");

    // la parola giusta: la prova si apre, senza carta e senza un solo evento di pagamento
    await page.getByTestId("mydata-sub-confirm").fill("prova");
    await page.getByTestId("mydata-sub-trial").click();
    await expect(page.getByTestId("mydata-msg")).toHaveText(/Prova aperta, senza carta/u);
    await expect(lines).toContainText("Prova senza carta: restano 30 giorni");
    await expect(page.getByTestId("mydata-sub-trial")).toBeHidden();
    const [opened] = await db.select().from(accounts).where(eq(accounts.id, PRIME_ACCOUNT_ID));
    expect(opened).toMatchObject({ subscriptionStatus: "trial", subscriptionPlan: "e2e-base" });
    expect(opened?.firstPaidAt).toBeNull();
  } finally {
    await reset();
    await db.delete(subscriptionPlans).where(eq(subscriptionPlans.code, "e2e-base"));
    await db.$client.end();
  }
});
