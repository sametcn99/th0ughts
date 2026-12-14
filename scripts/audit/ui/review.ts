import { chromium, type Page } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { local, save } from "../common.ts";

const views: unknown[] = [];
async function capture(p: Page, id: string) {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: ".audit/screens/" + id + ".png",
    animations: "disabled",
  });
  const layout = await p.evaluate(() => {
    const targets = [
      ...document.querySelectorAll<HTMLElement>(
        "a,button,summary,input,select,textarea",
      ),
    ]
      .filter(
        (el) => el.checkVisibility() && !el.classList.contains("skip-content"),
      )
      .map((el) => {
        const { width, height } = el.getBoundingClientRect();
        return {
          name: el.className || el.tagName,
          w: Math.round(width),
          h: Math.round(height),
        };
      });
    return {
      lang: document.documentElement.lang,
      overflow: document.documentElement.scrollWidth - innerWidth,
      width: innerWidth,
      targets: targets.length,
      small: targets.filter((t) => t.w < 24 || t.h < 24),
      firstText: document.querySelector(".prose")?.getBoundingClientRect()
        .width,
      headings: [...document.querySelectorAll("h1,h2")]
        .slice(0, 5)
        .map((el) => el.textContent),
    };
  });
  const result = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const violations = result.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.helpUrl,
    count: v.nodes.length,
    example: v.nodes[0].target,
    reason: v.nodes[0].failureSummary,
  }));
  views.push({
    id,
    ...layout,
    violations,
    passed: result.passes.length,
    manual: result.incomplete.map((x) => x.id),
  });
  console.log(
    id,
    layout.overflow,
    violations.map((v) => v.id),
  );
}
function context(width: number) {
  return {
    viewport: { width, height: width < 700 ? 844 : 900 },
    isMobile: width < 700,
    hasTouch: width < 700,
    locale: "tr-TR",
    reducedMotion: "reduce" as const,
  };
}
await local(0, async (baseURL, key) => {
  const browser = await chromium.launch();
  try {
    const open = async (width: number) => {
      const p = await (
        await browser.newContext({ baseURL, ...context(width) })
      ).newPage();
      p.setDefaultTimeout(8000);
      return p;
    };
    const owner = await open(390),
      reader = await open(390);
    await reader.goto("/?lang=tr");
    const initial = await reader.locator(".empty").innerText();
    await capture(reader, "empty");
    await owner.goto("/login?lang=tr");
    await owner.locator("input[type=password]").fill(key);
    await owner.locator("form button").first().click();
    await owner.locator("#composer input[type=password]").waitFor();
    await capture(owner, "setup");
    await owner
      .locator("#composer input[type=password]")
      .fill(randomBytes(24).toString("hex"));
    await owner.locator("#composer button").click();
    const editor = owner.locator("#composer textarea").first();
    await editor.waitFor();
    const headers = { "X-Th0ughts-Request": "1" };
    const api = async (name: string, data: object = {}) =>
      (
        await owner.request.post("/api/v1/" + name, {
          headers,
          data,
          failOnStatusCode: true,
        })
      ).json();
    const original = await api("get_settings");
    const site = {
      ...original,
      name: "Kıyı Defteri",
      author: "Deniz",
      description: "İstanbul’dan kısa notlar, çizimler ve okuma listeleri.",
      comments: { mode: "open", markdown: true, images: 3 },
    };
    await api("save_settings", site);
    for (let i = 0; i < 23; i++)
      await api("save_post", {
        original: "tr",
        tags: [i % 2 ? "gezi" : "kitap"],
        text: {
          tr: {
            body:
              "Not " +
              (i + 1) +
              " · " +
              (i % 2
                ? "Vapurun arkasından martılar hiç ayrılmadı."
                : "Okurken altını çizdiğim birkaç satırı defterime aldım."),
            published: true,
          },
        },
      });
    const upload = await owner.request.post("/api/v1/upload", {
      headers: { ...headers, "Content-Type": "image/jpeg" },
      data: readFileSync("scripts/fixtures/great-wave.jpg"),
      failOnStatusCode: true,
    });
    const photo = await upload.json();
    const article = await api("save_post", {
      original: "tr",
      tags: ["sanat", "baskı"],
      media: [photo.id],
      text: {
        tr: {
          title: "Dalganın ardında",
          body: "Hokusai’nin baskısına yakından bakınca kayıkların içindeki insanları fark ettim. Uzakta ise Fuji Dağı var.\n\nMavi çizgileri defterime aktarmayı denedim.",
          published: true,
          alt: { [photo.id]: "Büyük Dalga ve Fuji Dağı" },
        },
      },
    });
    const note = await api("save_post", {
      original: "tr",
      tags: ["gezi", "istanbul"],
      text: {
        tr: {
          body: "Sabah vapurunda **Kadıköy** iskelesini çizdim. Dönüşte aynı köşeye bir daha bakacağım.",
          published: true,
        },
      },
    });
    await reader.goto("/login?lang=tr");
    await reader.locator("input[type=password]").waitFor();
    await capture(reader, "login");
    await owner.goto("/?lang=tr");
    await editor.waitFor();
    await capture(owner, "owner");
    await owner.getByRole("button", { name: "Ayarlar", exact: true }).click();
    await owner.locator("dialog[open] select").first().waitFor();
    await capture(owner, "settings");
    await owner.keyboard.press("Escape");
    const focusBack = await owner.evaluate(
      () => document.activeElement?.shadowRoot?.activeElement?.textContent,
    );
    const marker = "Yarım kalan yazım";
    await editor.fill(marker);
    await owner.reload();
    const recovered = (await editor.inputValue()) === marker;
    await owner.locator("[data-edit]").first().click();
    const prompt = owner.locator(".switch-dialog[open]");
    await prompt.waitFor();
    const prompts = await prompt.count();
    await capture(owner, "switch");
    await owner.keyboard.press("Escape");
    await prompt.waitFor({ state: "detached" });
    const overwritten = (await editor.inputValue()) !== marker;
    await owner.reload();
    const afterReload = (await editor.inputValue()) === marker;
    await reader.goto("/?lang=tr");
    await capture(reader, "feed");
    await reader.locator(".language-picker summary").focus();
    await reader.keyboard.press("Enter");
    await reader.keyboard.press("Escape");
    const pickerFocus = await reader
      .locator(".language-picker summary")
      .evaluate(
        (el) =>
          el === document.activeElement &&
          !el.parentElement?.hasAttribute("open"),
      );
    await reader.locator("a.tag").first().click();
    const tag = new URL(reader.url()).searchParams.get("tag");
    await reader.locator("[type=search]").fill("defterime");
    await reader.locator(".search button").click();
    const tagAfter = new URL(reader.url()).searchParams.get("tag");
    const matches = await reader.locator("article").count();
    await capture(reader, "filtered");
    await reader.goto("/?lang=tr&q=denizfeneri");
    const noMatch = await reader.locator(".empty").innerText();
    await capture(reader, "no-match");
    await reader.goto("/?lang=tr&post=" + note.id);
    await reader.locator("#comments .comment-primary").first().click();
    await reader.locator("#comments form").waitFor();
    await capture(reader, "comments");
    await reader.goto("/?lang=tr&post=" + article.id);
    await reader.locator("img.attachment").first().waitFor();
    await capture(reader, "article");
    await reader.locator("img.attachment").first().click();
    await reader.locator(".media-viewer[open] img").waitFor();
    await capture(reader, "viewer");
    const nojs = await browser.newPage({
      baseURL,
      ...context(390),
      javaScriptEnabled: false,
    });
    await nojs.goto("/?lang=tr");
    const first = await nojs.locator("article").count();
    await nojs.locator("[data-feed-next]").click();
    const second = await nojs.locator("article").count();
    await nojs.goto("/login?lang=tr");
    const nojsLogin = await nojs.locator("body").innerText();
    await nojs.screenshot({ path: ".audit/screens/nojs.png" });
    const flows = {
      initial,
      noMatch,
      tag,
      tagAfter,
      matches,
      recovered,
      overwritten,
      prompts,
      afterReload,
      focusBack,
      pickerFocus,
      first,
      second,
      nojsLogin,
    };
    const wide = await open(1440);
    for (const width of [320, 768, 1440]) {
      const p = width === 320 ? reader : wide;
      await p.setViewportSize(context(width).viewport);
      await p.goto("/?lang=" + (width === 768 ? "en" : "tr"));
      await capture(p, "paper-" + width);
    }
    for (const theme of await api("list_themes")) {
      if (!theme.builtin || theme.id === "paper") continue;
      await api("save_settings", { ...site, theme: theme.id });
      await reader.emulateMedia({
        colorScheme: theme.id === "dusk" ? "dark" : "light",
      });
      await reader.goto("/?lang=tr");
      await capture(reader, "theme-" + theme.id);
    }
    save("ui", {
      views,
      flows,
      axe: JSON.parse(
        readFileSync("node_modules/axe-core/package.json", "utf8"),
      ).version,
    });
  } finally {
    await browser.close();
  }
});
