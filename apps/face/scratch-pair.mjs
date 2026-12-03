import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const owner = readFileSync("C:/Users/jk/AppData/Local/Temp/claude/3b865651d161f5d1/cfba2221-8592-4696-aa5d-05da8493f47f/scratchpad/owner.txt", "utf8");
const b = await chromium.launch();
for (let round = 1; round <= 1; round++) {
  const r = await fetch("http://127.0.0.1:3000/v1/pairing-codes", { method: "POST", headers: { authorization: "Bearer " + owner, "content-type": "application/json", origin: "http://127.0.0.1:3000", "sec-fetch-site": "same-origin" }, body: "{}" });
  const code = (await r.json()).code;
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  p.on("request", (x) => { if (!x.url().includes("fontsource") && !x.url().endsWith(".js") && !x.url().endsWith(".css")) console.log("  req", x.method(), x.url().slice(0,90)); if (x.url().includes("/v1/pair")) console.log("  HDR", JSON.stringify(x.headers()), "BODY", x.postData()); });
  p.on("response", (x) => { if (x.url().includes("/v1/pair")) console.log("  round", round, "pair ->", x.status()); });
  p.on("requestfailed", (x) => console.log("  round", round, "FALLITA", x.url(), x.failure()?.errorText));
  await p.goto("http://127.0.0.1:3000/");
  await p.locator("[data-testid=pair-code-input]").waitFor();
  await p.fill("[data-testid=pair-code-input]", code);
  await p.getByRole("button", { name: "Entra" }).click();
  const t0 = Date.now(); let ok = false;
  while (Date.now() - t0 < 110000) {
    const t = await p.locator("body").innerText();
    if (/(?<!dis)connesso/i.test(t) && !/Fammi entrare/.test(t)) { ok = true; break; }
    await p.waitForTimeout(2000);
  }
  console.log("round", round, ok ? "CONNESSO dopo " + Math.round((Date.now() - t0) / 1000) + "s dal clic" : "NON connesso in 110s", "| stato:", await p.locator("#pair-status").innerText().catch(() => "?"));
}
await b.close();
