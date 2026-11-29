import { expect, test, type Page } from "@playwright/test";

// UGOMKT-11: la spiegazione prima dei permessi, nel browser vero. «Attiva sensi» non apre
// niente finché la persona non ha letto dove vanno le cose che dice e che mostra; leggerla
// (una volta per dispositivo) è il gesto che poi apre i permessi.

const KEY = "ugo-senses-explained";
const SENSES_ON_TIMEOUT_MS = 30_000;

const faceUrl = (): string => {
  const ws = process.env.UGO_E2E_SOUL_WS;
  if (ws === undefined) throw new Error("global setup did not export UGO_E2E_SOUL_WS");
  return `/?soul=${encodeURIComponent(ws)}&token=${encodeURIComponent(process.env.UGO_E2E_TOKEN ?? "")}`;
};

const openFace = async (page: Page): Promise<void> => {
  await page.goto(faceUrl());
  await expect(page.getByTestId("app")).toHaveAttribute("data-connected", "true");
};

const stored = (page: Page): Promise<string | null> => page.evaluate((key) => localStorage.getItem(key), KEY);

test("«Attiva sensi» spiega prima; «Non adesso» non apre niente e non segna come letta", async ({ page }) => {
  await openFace(page);
  await expect(page.getByTestId("senses-overlay")).toBeHidden();

  await page.getByTestId("btn-mic").click();
  await expect(page.getByTestId("senses-overlay")).toBeVisible();
  await expect(page.getByTestId("senses-overlay")).toContainText("Microfono");
  await expect(page.getByTestId("senses-overlay")).toContainText("Fotocamera");

  await page.getByTestId("senses-cancel").click();
  await expect(page.getByTestId("senses-overlay")).toBeHidden();
  // i sensi non si sono accesi: il pulsante c'è ancora, e la spiegazione non è «letta»
  await expect(page.getByTestId("btn-mic")).toBeVisible();
  expect(await stored(page)).toBeNull();

  // al tocco dopo torna
  await page.getByTestId("btn-mic").click();
  await expect(page.getByTestId("senses-overlay")).toBeVisible();
});

test("«Ho capito» accende i sensi e la spiegazione non torna sullo stesso dispositivo", async ({ page }) => {
  await openFace(page);
  await page.getByTestId("btn-mic").click();
  await page.getByTestId("senses-go").click();
  await expect(page.getByTestId("senses-overlay")).toBeHidden();
  // il microfono finto di Chrome concede il permesso: il pulsante lascia il posto alle orecchie.
  // Ma si nasconde SOLO dopo che il rilevatore di volti (WASM + modello MediaPipe) ha finito di
  // caricarsi: su un runner CI supera i 5 s di default, e in CI è già fallito per questo.
  await expect(page.getByTestId("btn-mic")).toBeHidden({ timeout: SENSES_ON_TIMEOUT_MS });
  expect(await stored(page)).toBe("1");

  // un'altra visita sullo stesso dispositivo: il tocco accende subito, senza rileggere
  await openFace(page);
  await page.getByTestId("btn-mic").click();
  await expect(page.getByTestId("btn-mic")).toBeHidden({ timeout: SENSES_ON_TIMEOUT_MS });
  await expect(page.getByTestId("senses-overlay")).toBeHidden();
});
