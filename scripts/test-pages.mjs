import AxeBuilder from "@axe-core/playwright";
import { testDemo } from "./test-demo.mjs";
// Smoke-test the built site at its GitHub project path, including direct Turkish navigation.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
const releaseRuns =
  "https://github.com/sametcn99/th0ughts/actions/workflows/release.yml?query=event%3Apush";
for (const file of ["README.md", "scripts/benchmarks/README.md"]) {
  const doc = await readFile(new URL("../" + file, import.meta.url), "utf8");
  assert(doc.includes("(" + releaseRuns + ")"), file);
  assert.doesNotMatch(doc, /\/actions\/runs\/\d+\/artifacts\//, file);
}

const release = process.env.PAGES_LATEST_RELEASE ??
  (await readFile(new URL("../updates/VERSION", import.meta.url), "utf8")).trim();

async function checkRelease(page, lang) {
  const link = page.locator(".sidebar .release");
  await expect(link).toBeVisible();
  await expect(link).toHaveText(release);
  await expect(link).toHaveAccessibleName(
    (lang === "tr" ? "Son sürüm " : "Latest release ") + release,
  );
  await expect(link).toHaveAttribute(
    "href",
    "https://github.com/sametcn99/th0ughts/releases/tag/" + release,
  );
}

async function checkBenchmarkLink(page) {
  await expect(page.locator(".benchmark-link a")).toHaveAttribute("href", releaseRuns);
  await expect(page.locator('a[href*="/artifacts/"]')).toHaveCount(0);
}

const dist = fileURLToPath(new URL("../pages/dist/", import.meta.url));
const mime = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "application/javascript",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
const leaks = [];
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method !== "GET" || url.pathname.startsWith("/th0ughts/demo/app/")) leaks.push(url.pathname);
    if (!url.pathname.startsWith("/th0ughts/")) throw Error();
    let file = path.resolve(dist, "." + url.pathname.slice("/th0ughts".length));
    if (
      !file.startsWith(path.resolve(dist) + path.sep) &&
      file !== path.resolve(dist)
    )
      throw Error();
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
    res.setHeader("Content-Type", mime[path.extname(file)] || "text/plain");
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch();
const violations = [];
let scans = 0;
async function audit(page, label) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  scans++;
  for (const rule of result.violations) {
    for (const node of rule.nodes)
      violations.push([label, rule.id, node.target, node.failureSummary]);
  }
}
try {
  await testDemo(browser, origin);
  assert.deepEqual(leaks, []);
  for (const [lang, width] of [
    ["en", 1360],
    ["tr", 390],
  ]) {
    const ctx = await browser.newContext({
      locale: "tr-TR",
      viewport: { width, height: 900 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await ctx.newPage();
    const broken = [];
    page.on("pageerror", (e) => broken.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) broken.push(r.url());
    });
    await page.goto(origin + "/th0ughts/" + (lang === "tr" ? "tr/" : ""), {
      waitUntil: "networkidle",
    });
    await checkRelease(page, lang);
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
    await audit(page, lang + " home");
    await page.locator("#top .shell button").click();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      "curl -fsSL https://sametcn99.github.io/th0ughts/install.sh | bash",
    );
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("h1")).toHaveText(
      lang === "en" ? "Quick start" : "Hızlı kurulum",
    );
    await expect(page.locator("#themes figure").filter({ hasText: "Index" }).locator("a")).toHaveAttribute(
      "href",
      /theme-index.webp$/,
    );
    await page.locator('#themes a[href="#theme-guide"]').click();
    await expect(page.locator("#theme-guide code")).toBeVisible();
    await page.locator("#theme-guide summary").click();
    for (const button of await page.locator(".methods button").all())
      await button.click();
    await page
      .getByRole("button", { name: "Docker Compose", exact: true })
      .click();
    await page.locator(".guide-panel select").selectOption("mongodb");
    await expect(page.locator(".guide-panel pre")).toContainText(
      "compose.mongodb.yaml",
    );
    await page.locator(".more").click();
    await expect(page.locator(".card").nth(6)).toBeFocused();
    const manifest = await (
      await page.request.get(origin + "/th0ughts/screenshots/manifest.json")
    ).json();
    const themeShots = manifest.filter((shot) => shot.theme);
    if (lang === "en") {
      await page.evaluate(async (shots) => {
        for (const shot of shots) {
          const image = new Image();
          image.src = "./screenshots/" + shot.file;
          await image.decode();
          if (image.naturalWidth !== shot.width || image.naturalHeight !== shot.height)
            throw Error("Screenshot dimensions differ from manifest: " + shot.file);
        }
      }, manifest);
    }
    await expect(page.locator("#themes figure")).toHaveCount(themeShots.length + 1);
    for (const shot of themeShots) {
      const specimen = page.locator("#themes figure").filter({
        has: page.getByText(shot.theme, { exact: true }),
      });
      await expect(specimen.locator("a")).toHaveAttribute(
        "href",
        (lang === "en" ? "./" : "../") + "screenshots/" + shot.file,
      );
    }
    await expect(page.locator(".card")).toHaveCount(manifest.length);
    for (const shot of manifest) {
      assert(
        (
          await page.request.get(origin + "/th0ughts/screenshots/" + shot.file)
        ).ok(),
        shot.file,
      );
    }
    await page.locator(".card").first().click();
    await expect(page.locator("dialog")).toBeVisible();
    await audit(page, lang + " gallery");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("dialog h3")).toHaveText(manifest[1].title[lang]);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog")).toBeHidden();
    await expect(page.locator(".card").first()).toBeFocused();
    await page.locator(".filters button").last().click();
    await expect(page.locator(".card")).toHaveCount(
      manifest.filter((s) => s.group === "storage").length,
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    const themeGuide = page.locator("#handbook details").nth(1);
    await themeGuide.locator("summary").click();
    await expect(themeGuide.locator("code")).toContainText('content="violet"');
    await page
      .getByRole("link", {
        name: lang === "en" ? "Türkçe" : "English",
        exact: true,
      })
      .click();
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      lang === "en" ? "tr" : "en",
    );
    await page.setViewportSize({ width: 320, height: 640 });
    const root = origin + "/th0ughts/" + (lang === "tr" ? "tr/" : "") + "docs/";
    await page.goto(root);
    await audit(page, lang + " documents");
    const articles = await page.locator(".document-list a").evaluateAll((links) => links.map((a) => a.href));
    for (const url of articles) {
      await page.goto(url);
      await audit(page, new URL(url).pathname);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
    }
    assert.deepEqual(broken, []);
    await ctx.close();
  }
  console.log(scans, "WCAG A/AA scans on the static site");
  assert.deepEqual(violations, []);
  const files = (
    await readdir(new URL("../docs/", import.meta.url), { recursive: true })
  ).filter((f) => /\.md$/i.test(f));
  for (const lang of ["en", "tr"]) {
    const ctx = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    });
    const page = await ctx.newPage();
    const home = origin + "/th0ughts/" + (lang === "tr" ? "tr/" : "");
    await page.goto(home);
    await checkRelease(page, lang);
    await checkBenchmarkLink(page);
    await page.locator("#installation a.text-link").click();
    await expect(page).toHaveURL(home + "docs/deployment/");
    await page.locator(".contents a").last().click();
    await expect(page).toHaveURL(home + "docs/");
    await checkBenchmarkLink(page);
    const urls = await page
      .locator(".document-list a")
      .evaluateAll((links) => links.map((a) => a.href));
    assert.deepEqual(
      urls.sort(),
      files
        .map(
          (f) =>
            home +
            "docs/" +
            f.slice(0, -3).split("/").map(encodeURIComponent).join("/") +
            "/",
        )
        .sort(),
    );
    for (const url of urls) {
      assert((await page.goto(url)).ok());
      await checkRelease(page, lang);
      await expect(page.locator("article")).toHaveAttribute("lang", "en");
      await expect(page.locator("main h1").first()).toBeVisible();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      const links = await page
        .locator(".document-contents a, article a")
        .evaluateAll((links) => links.map((a) => a.href));
      for (const link of links) {
        if (link.startsWith(url + "#")) {
          assert(
            await page.evaluate(
              (id) => !!document.getElementById(id),
              decodeURIComponent(new URL(link).hash.slice(1)),
            ),
            link,
          );
        } else if (link.startsWith(origin)) {
          assert((await page.request.get(link)).ok(), link);
        }
      }
    }
    await page.goto(home);
    const backup = page
      .locator("#handbook details")
      .filter({
        has: page.locator('a[href*="#backup-migration-and-recovery"]'),
      });
    await backup.locator("summary").click();
    await backup.locator("a").click();
    await expect(page.locator(":target")).toHaveText(
      "Backup, migration, and recovery",
    );
    await page
      .locator(".resources a[hreflang='" + (lang === "en" ? "tr" : "en") + "']")
      .click();
    await expect(page).toHaveURL(
      origin + "/th0ughts/" + (lang === "en" ? "tr/" : "") + "docs/deployment/",
    );
    await expect(page.locator("article table")).toBeVisible();
    await ctx.close();
  }
  console.log(
    "All Markdown documents, local references and EN/TR routes passed without JavaScript.",
  );
  console.log("Pages passed English desktop and Turkish mobile checks.");
} finally {
  await browser.close();
  server.close();
}
