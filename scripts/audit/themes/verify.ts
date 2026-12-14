import "../common.ts";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import type { Result } from "./report.ts";

const url = pathToFileURL(".audit/builtin-themes.html");
const rows: Result[] = JSON.parse(
  readFileSync(".audit/raw/builtin-themes.json", "utf8"),
).results;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ offline: true, colorScheme: "light" });
  await page.goto(url.href);
  assert.equal(
    await page.locator("article").count(),
    new Set(rows.map((r) => r.id)).size,
  );
  assert.equal(await page.locator("article li").count(), rows.length);
  for (const href of await page
    .locator("a")
    .evaluateAll((links) => links.map((a) => a.href))) {
    const file = new URL(href);
    assert(file.protocol === "file:" && existsSync(file), href);
  }
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(async () => {
      for (const d of document.querySelectorAll("details")) d.open = true;
      await Promise.all(Array.from(document.images, (i) => i.decode()));
    });
    const { overflow, scheme } = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      scheme: getComputedStyle(document.documentElement).colorScheme,
    }));
    assert.equal(overflow, 0, "Report overflow at " + width);
    assert.equal(scheme, "dark");
  }
  console.log(
    "Offline HTML, screenshots and links verified at 320, 390 and 1440 px.",
  );
} finally {
  await browser.close();
}
