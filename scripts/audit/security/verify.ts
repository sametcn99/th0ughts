import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { missingChecks, requireReleaseChecks } from "./requirements.ts";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { controls } from "./controls.ts";
import { decisions } from "./decisions.ts";
import { save } from "../common.ts";
for (const c of controls)
  for (const source of c.sources) {
    const [file, range] = source.split(":");
    const lines = readFileSync(file, "utf8").trimEnd().split("\n").length;
    if (range)
      assert(
        range.split("–").every((n) => Number(n) > 0 && Number(n) <= lines),
        source,
      );
  }
const evidence = JSON.parse(readFileSync(".audit/raw/security.json", "utf8"));
const digest = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
for (const path of ["go.mod", "go.sum", "native/Cargo.lock", "bun.lock"])
  assert.equal(digest(path), evidence.locks[path], path);
if (existsSync(".audit/bin/security-app"))
  assert.equal(
    digest(".audit/bin/security-app"),
    evidence.sha256,
    "local executable changed",
  );
const missing = missingChecks(evidence);
if (missing.length)
  assert.throws(() => requireReleaseChecks(evidence), /Missing release checks/);
else requireReleaseChecks(evidence);
const browser = await chromium.launch();
const checks = [];
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: "light",
      offline: true,
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto(pathToFileURL(".audit/guvenlik.html").href);
    await page.screenshot({ path: ".audit/tmp/guvenlik-" + width + ".png" });
    for (const item of missing)
      assert.equal(
        await page
          .locator("#dagitim .callout")
          .getByText(item, { exact: true })
          .count(),
        1,
      );
    const expand = page.locator("#expand");
    await expand.click();
    assert.equal(
      await page.locator(".cards details[open]").count(),
      controls.length,
    );
    await expand.click();
    assert.equal(await page.locator(".cards details[open]").count(), 0);
    const tasks = page.locator(".task input");
    assert.equal(await tasks.count(), decisions.length);
    for (const box of await tasks.all()) await box.check();
    assert.equal(
      await page.locator("output").innerText(),
      decisions.length + " / " + decisions.length,
    );
    await page.locator("#reset").click();
    assert.equal(await page.locator(".task :checked").count(), 0);
    const result = await page.evaluate(() => {
      for (const d of document.querySelectorAll("details")) d.open = true;
      const ids = Array.from(document.querySelectorAll("[id]"), (e) => e.id);
      const links = Array.from(document.links, (a) => a.href);
      return {
        duplicate: ids.length !== new Set(ids).size,
        links,
        bad: links.filter(
          (h) =>
            h.includes("#") &&
            !document.getElementById(new URL(h).hash.slice(1)),
        ),
        scheme: getComputedStyle(document.documentElement).colorScheme,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    assert.equal(result.duplicate, false);
    assert.deepEqual(result.bad, []);
    for (const link of result.links)
      assert(link.startsWith("file:") && existsSync(fileURLToPath(link)), link);
    assert.equal(result.overflow, 0);
    assert.equal(result.scheme, "dark");
    assert.deepEqual(errors, []);
    checks.push({
      width,
      links: result.links.length,
      overflow: result.overflow,
      scheme: result.scheme,
      tasks: decisions.length,
      controls: controls.length,
      missingReleaseChecks: missing.length,
    });
    await page.close();
  }
  save("security-report-checks", checks);
  console.log(checks);
} finally {
  await browser.close();
}
