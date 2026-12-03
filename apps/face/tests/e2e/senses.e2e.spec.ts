import { expect, test, type Page } from "@playwright/test";

// UGOMKT-11: la spiegazione e la SCELTA prima dei permessi, nel browser vero. «Attiva sensi» non
// apre niente finché la persona non ha letto dove vanno le cose che dice e che mostra e non ha
// scelto: voce e fotocamera, o solo la voce. Il sì alla fotocamera si ricorda per dispositivo;
// «solo la voce» no, e la fotocamera non si apre.

const KEY = "ugo-senses-choice";
const OLD_KEY = "ugo-senses-explained";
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

const stored = (page: Page, key: string = KEY): Promise<string | null> =>
  page.evaluate((k) => localStorage.getItem(k), key);

test("«Attiva sensi» spiega prima; «Non adesso» non apre niente e non lascia traccia", async ({ page }) => {
  await openFace(page);
  await expect(page.getByTestId("senses-overlay")).toBeHidden();

  await page.getByTestId("btn-mic").click();
  const overlay = page.getByTestId("senses-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay).toContainText("Microfono");
  await expect(overlay).toContainText("Fotocamera");
  // chi tiene i dati, e per quanto si tiene l'impronta di chi non si conosce
  await expect(overlay).toContainText("OMEGA NODES COMPANY LIMITED");
  await expect(overlay).toContainText("30 giorni");

  await page.getByTestId("senses-cancel").click();
  await expect(overlay).toBeHidden();
  // i sensi non si sono accesi: il pulsante c'è ancora, e niente è segnato come scelto
  await expect(page.getByTestId("btn-mic")).toBeVisible();
  expect(await stored(page)).toBeNull();
  await expect(page.getByTestId("app")).not.toHaveAttribute("data-camera", /.+/u);

  // al tocco dopo torna
  await page.getByTestId("btn-mic").click();
  await expect(overlay).toBeVisible();
});

test("«Solo la voce» accende il microfono, NON apre la fotocamera e non si ricorda", async ({ page }) => {
  await openFace(page);
  await page.getByTestId("btn-mic").click();
  await page.getByTestId("senses-voice-only").click();
  await expect(page.getByTestId("senses-overlay")).toBeHidden();
  await expect(page.getByTestId("btn-mic")).toBeHidden({ timeout: SENSES_ON_TIMEOUT_MS });
  await expect(page.getByTestId("app")).toHaveAttribute("data-camera", "off");
  // nessun segno: chi ha detto no può ancora dire sì alla visita dopo
  expect(await stored(page)).toBeNull();

  await openFace(page);
  await page.getByTestId("btn-mic").click();
  await expect(page.getByTestId("senses-overlay")).toBeVisible();
});

test("«Sì, voce e fotocamera» accende tutto e la spiegazione non torna sullo stesso dispositivo", async ({ page }) => {
  await openFace(page);
  await page.getByTestId("btn-mic").click();
  await page.getByTestId("senses-go").click();
  await expect(page.getByTestId("senses-overlay")).toBeHidden();
  // il microfono finto di Chrome concede il permesso: il pulsante lascia il posto alle orecchie.
  // Ma si nasconde SOLO dopo che il rilevatore di volti (WASM + modello MediaPipe) ha finito di
  // caricarsi: su un runner CI supera i 5 s di default, e in CI è già fallito per questo.
  await expect(page.getByTestId("btn-mic")).toBeHidden({ timeout: SENSES_ON_TIMEOUT_MS });
  await expect(page.getByTestId("app")).toHaveAttribute("data-camera", "on");
  expect(await stored(page)).toBe("voice-and-camera");

  // un'altra visita sullo stesso dispositivo: il tocco accende subito, senza rileggere
  await openFace(page);
  await page.getByTestId("btn-mic").click();
  await expect(page.getByTestId("btn-mic")).toBeHidden({ timeout: SENSES_ON_TIMEOUT_MS });
  await expect(page.getByTestId("senses-overlay")).toBeHidden();
});

test("il vecchio «letta» (bastava «Ho capito») non vale più: la scelta si rifà", async ({ page }) => {
  await openFace(page);
  await page.evaluate((key) => {
    localStorage.setItem(key, "1");
  }, OLD_KEY);
  await page.getByTestId("btn-mic").click();
  await expect(page.getByTestId("senses-overlay")).toBeVisible();
});
