import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { save } from "../common.ts";
const browser = await chromium.launch();
const checks = [];
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: "light",
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const ids = new Set<string>();
    const links: string[] = [];
    for (const file of ["analiz", "iyilestirmeler"]) {
      await page.goto(pathToFileURL(".audit/" + file + ".html").href);
      await page.screenshot({ path: `.audit/tmp/${file}-${width}.png` });
      const result = await page.evaluate(() => {
        for (const el of document.querySelectorAll("details")) el.open = true;
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          scheme: getComputedStyle(document.documentElement).colorScheme,
          ids: [...document.querySelectorAll("[id]")].map(
            (el) => location.href + "#" + el.id,
          ),
          links: [...document.links].map((a) => a.href),
          images: [...document.images].map((i) => i.src),
        };
      });
      assert.equal(result.overflow, 0);
      assert.equal(result.scheme, "dark");
      for (const id of result.ids) {
        assert(!ids.has(id));
        ids.add(id);
      }
      for (const href of [...result.links, ...result.images])
        if (href.startsWith("file:")) {
          assert(existsSync(fileURLToPath(href)), href);
          if (href.includes("#")) links.push(href);
        }
      checks.push({
        file,
        width,
        links: result.links.length,
        images: result.images.length,
      });
    }
    for (const href of links) assert(ids.has(href), href);
    assert.deepEqual(errors, []);
    await page.close();
  }
  save("reports", checks);
} finally {
  await browser.close();
}
