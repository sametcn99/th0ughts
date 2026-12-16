import { local, save } from "../common.ts";
import { chromium, type Page } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import assert from "node:assert/strict";
import { report, type Result } from "./report.ts";

const binary = resolve(".audit/bin/builtin-themes");
execFileSync("go", ["build", "-o", binary, "./cmd/th0ughts"], {
  env: { ...process.env, GOPROXY: "off", GOTOOLCHAIN: "local" },
  stdio: "inherit",
});
const version = execFileSync(binary, ["version"], { encoding: "utf8" }).trim();
const browser = await chromium.launch();
const results: Result[] = [];
const started = new Date().toISOString();
const screens = ".audit/screens/builtins/";
type Theme = {
  id: string;
  name: string;
  builtin: boolean;
  missing?: string[];
  options?: {
    key: string;
    default: string;
    unit?: string;
    type?: string;
    max: number;
    choices?: { value: string }[];
  }[];
};

async function run(baseURL: string, master: string) {
  const owner = await browser.newContext({ baseURL });
  const guest = await browser.newContext({ baseURL });
  const plain = await browser.newContext({ baseURL, javaScriptEnabled: false });
  for (const c of [guest, owner, plain]) {
    c.setDefaultTimeout(4500);
    await c.route("**/*", (route) =>
      new URL(route.request().url()).origin === baseURL
        ? route.continue()
        : route.abort(),
    );
  }
  async function post(path: string, data: object = {}) {
    const res = await owner.request.post(path, {
      headers: { "X-Th0ughts-Request": "1" },
      data,
    });
    assert(res.ok(), path + " HTTP " + res.status());
    return res.json();
  }
  const api = (op: string, data?: object) => post("/api/v1/" + op, data);
  await post("/auth/bootstrap", { master });
  await post("/auth/setup", { password: randomBytes(24).toString("hex") });
  const site = {
    ...(await api("get_settings")),
    name: "Kıyı Defteri",
    author: "Deniz Kaya",
    description: "İstanbul, görsel kültür ve deniz üzerine kısa notlar.",
    comments: { mode: "open", markdown: true, images: 3 },
  };
  const themes: Theme[] = (await api("list_themes")).filter(
    (t: Theme) => t.builtin,
  );
  const ids = globSync("*/index.html", { cwd: "themes" }).map(dirname).sort();
  assert(ids.length);
  assert.deepEqual(
    themes.map((t) => t.id).sort(),
    ids,
    "Built-in registry must match themes/*/index.html",
  );
  const photo = await api(
    "upload",
    readFileSync("scripts/fixtures/great-wave.jpg"),
  );
  async function publish(
    body: string,
    tags: string[],
    title = "",
    image = false,
    published = true,
  ) {
    const tr = {
      body,
      title,
      published,
      alt: image ? { [photo.id]: "Büyük Dalga" } : {},
    };
    await api("save_post", {
      original: "tr",
      tags,
      media: image ? [photo.id] : [],
      text: { tr },
    });
  }
  for (let n = 1; n <= 20; n++)
    await publish("İskele notları " + n, ["iskele"]);
  await publish(
    "Kıyıdaki izler\n\n~~~\n" + "a".repeat(140) + "\n~~~",
    ["yolculuk"],
    "Yolculuk" + "a".repeat(68),
  );
  await publish("Vapurda eski bir bilet buldum. Aynı iskele, aynı saat.", [
    "vapur",
    "istanbul",
  ]);
  await publish(
    "Hokusai’nin Büyük Dalga’sında her defasında başka bir ayrıntı görüyorum.",
    ["sanat", "japonya"],
    "Büyük Dalga",
    true,
  );
  await publish("TaslakKontrol", ["taslak"], "", false, false);
  for (const theme of themes) {
    const { id } = theme;
    const source = readFileSync("themes/" + id + "/index.html", "utf8");
    const animated = source.includes('<slot name="motion">');
    const first = results.length;
    const reader = await guest.newPage(),
      panel = await owner.newPage(),
      nojs = await plain.newPage();
    const events = new Map<Page, string[]>();
    for (const p of [reader, panel, nojs]) {
      const errors: string[] = [];
      events.set(p, errors);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => {
        if (m.type() === "error")
          errors.push(
            m
              .text()
              .replace(/nonce-[\w/+\-=]+/g, "nonce-…")
              .slice(0, 220),
          );
      });
      p.on("response", (r) => {
        if (r.status() >= 400)
          errors.push(r.status() + " " + new URL(r.url()).pathname);
      });
      p.on("requestfailed", (r) => {
        if (r.failure()?.errorText !== "net::ERR_ABORTED")
          errors.push(r.failure()?.errorText + " " + new URL(r.url()).pathname);
      });
    }
    async function check(
      p: Page,
      test: string,
      action: (r: Result) => Promise<void>,
    ) {
      const row: Result = { id, name: theme.name, test, errors: [] };
      results.push(row);
      try {
        await action(row);
      } catch (e) {
        row.errors.push(
          (e as Error).message.replace(/\x1b\[[0-9;]*m/g, "").slice(0, 500),
        );
      }
      row.errors.push(...events.get(p)!.splice(0));
      if (row.errors.length) {
        if (!row.image) await capture(p, row).catch(() => {});
        console.log(id, test, row.errors.join(" | ").slice(0, 245));
      }
    }
    async function capture(p: Page, row: Result) {
      const name = id + "-" + row.test + ".png";
      await p.screenshot({ path: screens + name, animations: "disabled" });
      row.image = "screens/builtins/" + name;
    }
    async function open(p: Page, path: string, width: number) {
      await p.setViewportSize({ width, height: 860 });
      await p.emulateMedia({
        colorScheme: width < 600 ? "dark" : "light",
        reducedMotion: "reduce",
      });
      const res = await p.goto(path);
      assert.equal(res?.status(), 200, path);
      if (
        !path.startsWith("/login") &&
        !/screen=(composer|settings)/.test(path)
      ) {
        const active = await p
          .locator("#feed-content")
          .getAttribute("data-feed-theme");
        assert.equal(active?.split("/")[0], id);
      }
      if (
        (await p.locator(".social-shell").count()) &&
        p !== nojs &&
        !path.includes("preview=")
      )
        await p.locator(".social-shell.ready").waitFor();
    }
    async function layout(p: Page, row: Result, axe = false) {
      const info = await p.evaluate(async () => {
        await document.fonts.ready;
        const doc = document.documentElement;
        const overflow = doc.scrollWidth - doc.clientWidth;
        const out = Array.from(
          document.querySelectorAll<HTMLElement>(
            ".mast,.language-picker summary,.language-picker nav,.search,.entry,.attachment,.entry h2,.byline,.tag,#composer,#settings,#login,.social-actions,.social-meta summary,.intro,.prose,.social-tabs,.comment-thread,.empty",
          ),
        )
          .filter((el) => {
            const b = el.getBoundingClientRect();
            return (
              b.width > 0 &&
              (b.left < -1 ||
                b.right > doc.clientWidth + 1 ||
                (el.scrollWidth > el.clientWidth + 1 &&
                  getComputedStyle(el).overflowX === "visible" &&
                  getComputedStyle(el).display !== "inline"))
            );
          })
          .map((el) => el.className || el.id || el.tagName);
        return {
          overflow,
          out: [...new Set(out)],
          width: innerWidth,
          lang: doc.lang,
          scheme: getComputedStyle(doc).colorScheme,
        };
      });
      Object.assign(row, info);
      if (info.overflow || info.out.length)
        row.errors.push("Taşma " + info.overflow + "px " + info.out.join(", "));
      if (axe) {
        // Axe CSS preloading injects inline copies of shadow styles, blocked by the site CSP.
        const scan = await new AxeBuilder({ page: p })
          .options({
            preload: false,
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          })
          .analyze();
        row.rules = scan.passes.length + scan.violations.length;
        row.incomplete = scan.incomplete.map((i) => i.id);
        row.review = scan.incomplete.flatMap((i) =>
          i.nodes.map((n) => ({
            rule: i.id,
            target: n.target,
            reason: n.failureSummary,
          })),
        );
        for (const v of scan.violations)
          row.errors.push(
            v.id +
              " (" +
              v.nodes.length +
              ") " +
              JSON.stringify(v.nodes[0].target) +
              " " +
              v.nodes[0].failureSummary,
          );
      }
    }
    await check(panel, "activate", async () => {
      assert(!theme.missing?.length);
      assert.equal(
        (await api("get_theme", { id })).source,
        source,
      );
      await api("save_settings", { ...site, theme: id });
      assert.equal((await api("get_settings")).theme, id);
    });
    if (!results[first].errors.length) {
      for (const width of [
        1440, 1161, 1024, 991, 901, 791, 768, 651, 621, 390, 320,
      ]) {
        await check(reader, "feed-" + width, async (row) => {
          const lang = width === 1440 || width === 390 ? "en" : "tr";
          await open(reader, "/?lang=" + lang, width);
          assert.equal(await reader.locator("html").getAttribute("lang"), lang);
          assert.equal(await reader.locator(".entry").count(), 20);
          assert.equal(
            await reader.locator("#composer,[data-edit]").count(),
            0,
          );
          assert(
            !(await reader.locator("body").innerText()).includes(
              "TaslakKontrol",
            ),
          );
          await reader
            .locator('img.attachment[alt="Büyük Dalga"]')
            .first()
            .evaluate((i: HTMLImageElement) => i.decode());
          const adjacent = await reader
            .locator(".read-post:has(+ .tag)")
            .evaluateAll((links) =>
              links.some((link) => {
                const rect = link.getBoundingClientRect(),
                  tag = link.nextElementSibling!.getBoundingClientRect();
                return (
                  Math.min(rect.bottom, tag.bottom) >
                    Math.max(rect.top, tag.top) && tag.left - rect.right < 4
                );
              }),
            );
          if (adjacent) row.errors.push("Okuma bağlantısı ve etiket bitişik");
          await layout(reader, row, width === 1440 || width === 320);
          if ([1440, 390].includes(width)) await capture(reader, row);
        });
      }
      await check(reader, "media", async (row) => {
        await open(reader, "/?lang=tr", 320);
        await reader.locator(".attachment").first().click();
        const viewer = reader.locator(".media-viewer[open]");
        await viewer.waitFor();
        await layout(reader, row);
        await reader.keyboard.press("Escape");
        await viewer.waitFor({ state: "hidden" });
      });
      await check(reader, "detail", async (row) => {
        await open(reader, "/?lang=tr", 320);
        await reader.locator(".read-post").first().click();
        await reader.locator(".entry-detail h1").waitFor();
        await reader
          .locator("#comments")
          .getByRole("button", { name: "Yorum yaz" })
          .click();
        await reader.locator("#comments textarea").first().waitFor();
        await layout(reader, row, true);
      });
      await check(reader, "login", async (row) => {
        await open(reader, "/login?lang=tr", 320);
        await reader.locator("#login input[type=password]").waitFor();
        await layout(reader, row, true);
      });
      await check(panel, "owner", async (row) => {
        await open(panel, "/?lang=en", 320);
        await panel.locator("#composer textarea").first().waitFor();
        await panel
          .locator(".entry")
          .filter({ hasText: "TaslakKontrol" })
          .locator("[data-edit]")
          .waitFor();
        await layout(panel, row, true);
        await capture(panel, row);
      });
      await check(panel, "edit-draft", async (row) => {
        await panel
          .locator(".entry")
          .filter({ hasText: "TaslakKontrol" })
          .locator("[data-edit]")
          .click();
        await panel.waitForFunction(
          () =>
            document
              .querySelector("#composer")
              ?.shadowRoot?.querySelector("textarea")?.value ===
            "TaslakKontrol",
        );
        await layout(panel, row);
      });
      await check(panel, "settings", async (row) => {
        await open(panel, "/?lang=en", 1280);
        await panel.locator(".settings-launch button").click();
        await panel
          .getByRole("button", { name: "Appearance", exact: true })
          .click();
        const active = panel.getByLabel("Active theme");
        await active
          .locator('option[value="' + id + '"]')
          .waitFor({ state: "attached" });
        assert.equal(await active.inputValue(), id);
        assert.equal(await panel.getByLabel("Loading more posts and search results").inputValue(), "manual");
        assert.equal(
          await panel.locator(".option-grid label").count(),
          theme.options?.length ?? 0,
        );
        // The native dialog can obscure axe's background probe. Read the selected control directly.
        const contrast = await panel
          .locator('.settings-nav button[aria-pressed="true"]')
          .evaluate((el) => {
            function luminance(rgb: string) {
              const channels = rgb
                .match(/[0-9.]+/g)!
                .map((n) => Number(n) / 255)
                .map((c) =>
                  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
                );
              return (
                0.2126 * channels[0] +
                0.7152 * channels[1] +
                0.0722 * channels[2]
              );
            }
            const style = getComputedStyle(el);
            const a = luminance(style.color),
              b = luminance(style.backgroundColor);
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          });
        row.contrast = contrast;
        if (contrast < 4.5)
          row.errors.push(
            "Seçili ayar kontrastı " + contrast.toFixed(2) + " < 4.5",
          );
        await layout(panel, row, true);
      });
      if (animated) {
        await check(nojs, "motion", async (row) => {
          await open(nojs, "/?lang=tr", 320);
          const pause = nojs.getByRole("checkbox", { name: "Animasyonları duraklat" });
          const states = () => nojs.locator(".motion-art").evaluate((stage) =>
            stage.getAnimations({ subtree: true }).map((a) => a.playState),
          );
          assert.deepEqual(await states(), []);
          assert.equal(await pause.isVisible(), false);
          await nojs.emulateMedia({ reducedMotion: "no-preference" });
          await pause.waitFor();
          const overlapsMast = await pause.evaluate((input) => {
            const mast = input.closest(".night-scene")?.querySelector(".mast");
            if (!mast) return false;
            const control = input.closest("label")!.getBoundingClientRect();
            const header = mast.getBoundingClientRect();
            return control.bottom > header.top && control.top < header.bottom;
          });
          assert(!overlapsMast, "Motion control overlaps the mobile header");
          const running = await states();
          assert(running.length >= 3 && running.every((s) => s === "running"));
          await pause.focus();
          await nojs.keyboard.press("Space");
          assert.deepEqual(await states(), running.map(() => "paused"));
          await layout(nojs, row);
          await nojs.keyboard.press("Space");
          assert.deepEqual(await states(), running);
          await nojs.emulateMedia({ reducedMotion: "reduce" });
          assert.deepEqual(await states(), []);
        });
      }
      await check(nojs, "pagination", async (row) => {
        await open(nojs, "/?lang=tr", 390);
        await nojs.locator("[data-feed-next]").click();
        assert.equal(await nojs.locator(".entry").count(), 3);
        await layout(nojs, row);
      });
      await check(reader, "filters", async (row) => {
        await open(reader, "/?lang=tr", 1440);
        await reader
          .locator(".entry .tag")
          .filter({ hasText: "#vapur" })
          .first()
          .click();
        assert.equal(await reader.locator(".entry").count(), 1);
        const input = reader.locator("input[type=search]");
        const query =
          '"eski bir bilet" #istanbul since:2000-01-01 until:2100-01-01 -filter:media sort:oldest';
        await input.fill(query);
        await input.press("Enter");
        await reader.waitForURL((url) => url.searchParams.get("q") === query);
        assert.equal(await input.inputValue(), query);
        assert.equal(await reader.locator(".entry").count(), 1);
        assert.equal(
          await reader.locator(".search-chips,.search-sort").count(),
          0,
        );
        await input.fill("#istanbul filter:media sort:updated");
        await input.press("Enter");
        await reader.locator(".empty a").waitFor();
        await input.fill("kayipkelime");
        await input.press("Enter");
        await reader.waitForURL(
          (url) => url.searchParams.get("q") === "kayipkelime",
        );
        await reader.locator(".empty a").waitFor();
        assert.equal(new URL(reader.url()).searchParams.get("tag"), "vapur");
        await layout(reader, row);
        await reader.locator(".empty a").click();
        await reader.locator(".entry").first().waitFor();
      });
      await check(reader, "keyboard", async (row) => {
        await open(reader, "/?lang=tr", 390);
        await reader.keyboard.press("Tab");
        assert(await reader.locator(".skip-content:focus").count());
        await reader.keyboard.press("Enter");
        await reader.locator("#feed-content:focus").waitFor();
        await reader.locator(".language-picker summary").click();
        await reader.locator(".language-picker a[lang=en]").click();
        await reader.locator("html[lang=en]").waitFor();
        await layout(reader, row);
      });
      await check(reader, "spacing", async (row) => {
        await open(reader, "/?lang=tr", 320);
        // Emulate the reader's user stylesheet without relaxing CSP.
        await reader.evaluate(() => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(
            "* { line-height:1.5 !important; letter-spacing:.12em !important; word-spacing:.16em !important } p { margin-bottom:2em !important }",
          );
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        });
        await layout(reader, row);
      });
      await check(reader, "forced-colors", async (row) => {
        try {
          await open(reader, "/?lang=en", 320);
          await reader.emulateMedia({ forcedColors: "active", reducedMotion: "no-preference" });
          await reader.setViewportSize({ width: 320, height: 256 });
          await reader.keyboard.press("Tab");
          assert(await reader.locator(".skip-content:focus").count());
          await reader.keyboard.press("Enter");
          await reader.keyboard.press("Tab");
          const visible = await reader.evaluate(() => {
            const el = document.activeElement!;
            const rect = el.getBoundingClientRect();
            return el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none" &&
              rect.bottom > 0 && rect.top < innerHeight &&
              el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
          });
          assert(visible, "İlk içerik bağlantısının odağı görünmüyor");
          assert.equal(await reader.locator(".motion-art:visible").count(), 0);
          await layout(reader, row);
        } finally {
          await reader.emulateMedia({ forcedColors: "none", reducedMotion: "reduce" });
        }
      });
      await check(reader, "language-menu", async (row) => {
        await open(reader, "/?lang=en", 768);
        await reader.locator(".language-picker summary").click();
        const menu = await reader.locator(".language-picker nav").boundingBox();
        assert(
          menu &&
            menu.x >= 0 &&
            menu.x + menu.width <= 768 &&
            menu.y >= 0 &&
            menu.y + menu.height <= 860,
          "Dil menüsü ekran dışında",
        );
        // A popover can legitimately extend beyond the masthead. Check it separately.
        await reader.locator(".language-picker a[lang=tr]").click();
        await reader.locator("html[lang=tr]").waitFor();
        await layout(reader, row);
      });
      await check(reader, "load-more", async (row) => {
        await open(reader, "/?lang=tr", 768);
        assert.equal(await reader.locator(".page-mode").count(), 0);
        const next = reader.locator("[data-feed-next]");
        await next.scrollIntoViewIfNeeded();
        assert.equal(await reader.locator(".entry").count(), 20);
        await next.click();
        await reader.locator(".entry").nth(22).waitFor();
        assert.equal(
          await reader
            .locator(".entry")
            .evaluateAll(
              (els) =>
                new Set(els.map((e) => e.getAttribute("data-post-id"))).size,
            ),
          23,
        );
        await layout(reader, row);
      });
      await check(reader, "auto-load", async (row) => {
        await api("save_settings", { ...site, theme: id, autoLoadPosts: true });
        try {
          await open(reader, "/?lang=en", 390);
          assert.equal(await reader.locator(".page-mode").count(), 0);
          const entries = reader.locator(".entry");
          await entries.nth(19).scrollIntoViewIfNeeded();
          await entries.nth(22).waitFor({ state: "attached" });
          assert.equal(await entries.count(), 23);
          assert.equal(await reader.locator("[data-feed-next]").count(), 0);
          await layout(reader, row);
        } finally {
          await api("save_settings", { ...site, theme: id });
        }
      });
      const previews: Record<string, string> = {
        feed: ".entry",
        short: ".entry-detail",
        "article-list": ".article-preview .read-post",
        article: ".entry-detail h1",
        login: "#login form",
        composer: "#composer .compose-panel",
        settings: "#settings dialog[open]",
      };
      for (const [screen, selector] of Object.entries(previews)) {
        await check(panel, "preview-" + screen, async (row) => {
          const params = new URLSearchParams({
            preview: id,
            screen,
            sample: "1",
            lang: "tr",
            view: ["composer", "settings"].includes(screen)
              ? "owner"
              : "public",
          });
          await open(
            panel,
            (screen === "login" ? "/login?" : "/?") + params,
            390,
          );
          await panel.locator(selector).first().waitFor();
          assert.equal(await panel.locator("script[src]").count(), 0);
          await layout(panel, row);
        });
      }
      // Use valid but demanding profile values and option extremes, with no CSS overrides in the browser.
      const options: Record<string, string> = {};
      for (const o of theme.options ?? [])
        options[o.key] =
          o.type === "range"
            ? String(o.max)
            : o.type === "select"
              ? o.choices!.at(-1)!.value
              : o.default;
      await check(panel, "options", async (row) => {
        await api("save_settings", {
          ...site,
          theme: id,
          options: { [id]: options },
          name: "KıyıDefteri".repeat(7),
          author: "DenizKaya".repeat(6),
          description: "https://example.invalid/" + "yolculuk".repeat(18),
        });
        await open(panel, "/?lang=tr", 768);
        await panel.locator("#composer textarea").first().waitFor();
        await layout(panel, row);
        for (const [key, value] of Object.entries(options)) {
          const actual = await panel.evaluate(
            (key) =>
              getComputedStyle(document.documentElement)
                .getPropertyValue("--" + key)
                .trim(),
            key,
          );
          assert.equal(
            actual,
            value + (theme.options!.find((o) => o.key === key)?.unit ?? ""),
          );
        }
      });
      await check(reader, "long-login", async (row) => {
        await open(reader, "/login?lang=en", 320);
        await reader.locator("#login input[type=password]").waitFor();
        await layout(reader, row);
      });
      for (const width of [320, 768, 1161])
        await check(reader, "long-" + width, async (row) => {
          await open(reader, "/?lang=en", width);
          await layout(reader, row);
          if (width === 320) await capture(reader, row);
        });
    }
    await Promise.all([reader.close(), panel.close(), nojs.close()]);
    console.log(id, results.length - first, "checks");
  }
}
try {
  await local(0, run, { binary });
} catch (e) {
  results.push({
    id: "setup",
    name: "Çalıştırma",
    test: "setup",
    errors: [(e as Error).message],
  });
  throw e;
} finally {
  await browser.close();
  save("builtin-themes", {
    started,
    version,
    chromium: browser.version(),
    results,
  });
  report(started, version, results);
}
if (!results.length || results.some((r) => r.errors.length))
  process.exitCode = 1;
