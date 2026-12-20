import {
  test,
  expect,
  type Browser,
  type BrowserContext,
} from "@playwright/test";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import AxeBuilder from "@axe-core/playwright";

let baseURL: string, owner: BrowserContext;
const password = randomBytes(24).toString("hex");
let cleanup: () => Promise<void>;
const api = async (name: string, data: object = {}) =>
  (
    await owner.request.post("/api/v1/" + name, {
      data,
      headers: { "X-Th0ughts-Request": "1" },
      failOnStatusCode: true,
    })
  ).json();
const publish = async (body: string, tags: string[]) =>
  api("save_post", {
    original: "en",
    tags,
    text: { en: { body, published: true } },
  });
async function startSite(browser: Browser) {
  let baseURL = "",
    owner: BrowserContext;
  const dir = await mkdtemp(join(tmpdir(), "review-"));
  const master = randomBytes(32).toString("hex");
  const proc = spawn(
    process.env.TEST_BINARY || "bin/th0ughts",
    ["-data", dir, "-listen", "127.0.0.1:0", "serve"],
    {
      env: { ...process.env, TH0UGHTS_MASTER_KEY: master },
      stdio: ["ignore", "ignore", "pipe"],
    },
  );
  const closed = once(proc, "close");
  const cleanup = async () => {
    await owner?.close();
    proc.kill();
    await closed;
    await rm(dir, { recursive: true, force: true });
  };
  for await (const line of createInterface({ input: proc.stderr })) {
    const port = line.match(/^Listening on 127\.0\.0\.1:(\d+)$/)?.[1];
    if (port) {
      baseURL = "http://127.0.0.1:" + port;
      break;
    }
  }
  try {
    if (!baseURL) throw Error("Local site failed to start");
    owner = await browser.newContext({ baseURL });
    await owner.request.post("/auth/bootstrap", {
      data: { master },
      failOnStatusCode: true,
    });
    await owner.request.post("/auth/setup", {
      data: { password },
      failOnStatusCode: true,
    });
    return { baseURL, owner, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
test.beforeAll(async ({ browser }) => {
  ({ baseURL, owner, cleanup } = await startSite(browser));
  for (let n = 0; n < 22; n++) await publish("Journal entry " + n, ["city"]);
  await publish("Journal outsider", ["sea"]);
});
test.afterAll(async () => await cleanup?.());

test("switching protects unsaved text, language, attachments and published content", async () => {
  const page = await owner.newPage();
  await page.goto("/?lang=en");
  const area = page.locator("#composer textarea"),
    options = page.locator(".compose-options summary");
  const dialog = page.locator(".switch-dialog");
  const edit = page.locator("[data-edit]");
  await area.fill("An unfinished note");
  await options.click();
  await page.locator("#composer .tabs button[lang=tr]").click();
  await area.fill("Çeviri");
  await page
    .locator("#composer input[type=file]")
    .setInputFiles("scripts/fixtures/great-wave.jpg");
  await expect(
    page.locator("#composer").getByRole("button", { name: "Remove" }),
  ).toBeVisible();
  await page.reload();
  await expect(area).toHaveValue("Çeviri");
  await edit.first().click();
  await expect(
    dialog.getByRole("button", { name: "Keep writing" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(area).toBeFocused();
  await expect(area).toHaveValue("Çeviri");
  await edit.first().click();
  await page.route(
    "**/api/v1/save_post",
    (route) => route.fulfill({ status: 409, json: { error: "conflict" } }),
    { times: 1 },
  );
  await dialog.getByText("Save draft and switch").click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(area).toHaveValue("Çeviri");
  await dialog.getByText("Save draft and switch").click();
  await expect(area).toHaveValue("Journal outsider");
  const draft = (
    await api("list_posts", { private: true, lang: "en" })
  ).posts.find(
    (p: { text: { en: { body: string } } }) =>
      p.text.en?.body === "An unfinished note",
  );
  expect(draft.text.tr.media).toHaveLength(1);
  expect(draft.text.en.published).toBe(false);
  await area.fill("Unpublished change");
  await edit.nth(1).click();
  await expect(dialog.getByText("Save draft and switch")).toHaveCount(0);
  await dialog.getByText("Keep writing").click();
  await expect(area).toHaveValue("Unpublished change");
  await edit.nth(1).click();
  await dialog.getByText("Discard changes").click();
  await expect(area).toHaveValue("Journal entry 21");
  await options.click();
  await page.locator("#composer").getByLabel(/Tags/).fill("other");
  await edit.first().click();
  await expect(dialog).toBeVisible();
  await dialog.getByText("Discard changes").click();
  await expect(area).toHaveValue("Journal outsider");
  await page.close();
});
test("two simultaneous edit clicks only load the first selection", async () => {
  const page = await owner.newPage();
  await page.goto("/?lang=en");
  const area = page.locator("#composer textarea");
  await area.waitFor();
  let requests = 0;
  await page.route("**/api/v1/get_post", async (route) => {
    requests++;
    await route.continue();
  });
  await page
    .locator("article")
    .filter({ hasText: "Journal" })
    .locator("[data-edit]")
    .evaluateAll((links) => {
      for (const link of links.slice(0, 2)) (link as HTMLElement).click();
    });
  await expect(area).toHaveValue("Journal outsider");
  expect(requests).toBe(1);
  await page.close();
});
test("search with a tag keeps scope and clears old cursors without JavaScript", async ({
  browser,
}) => {
  const guest = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    for (const lang of ["tr", "en"]) {
      const p = await guest.newPage();
      await p.goto("/?lang=" + lang + "&tag=city");
      await p.locator("[data-feed-next]").click();
      expect(p.url()).toContain("cursor=");
      await p.locator("input[type=search]").fill("Journal");
      await p.locator(".search button").click();
      expect(p.url()).not.toContain("cursor=");
      expect(p.url()).toContain("tag=city");
      await expect(p.locator("article")).toHaveCount(20);
      await expect(p.locator("body")).not.toContainText("outsider");
      await p.locator(".filter-scope a").click();
      expect(p.url()).toContain("q=Journal");
      await expect(p.locator("body")).toContainText("outsider");
      for (const query of ["q=absent", "tag=missing", "tag=city&q=absent"]) {
        await p.goto("/?lang=" + lang + "&" + query);
        await expect(p.locator(".empty a")).toHaveAttribute(
          "href",
          "/?lang=" + lang,
        );
        await p.locator(".empty a").click();
        await expect(p.locator(".empty")).toHaveCount(0);
      }
      await p.goto("/login?lang=" + lang);
      expect(await p.locator("#login").innerText()).toContain("JavaScript");
      await p.close();
    }
  } finally {
    await guest.close();
  }
});
test("outbound UTM presets and custom parameters can be switched off without rewriting posts", async ({
  browser,
}, info) => {
  const site = await startSite(browser);
  const guest = await browser.newContext({
    baseURL: site.baseURL,
    javaScriptEnabled: false,
  });
  try {
    const url = "https://example.org/post?utm_campaign=existing#chapter";
    const body = "[Read](" + url + ")";
    await site.owner.request.post("/api/v1/save_post", {
      data: { original: "en", text: { en: { body, published: true } } },
      headers: { "X-Th0ughts-Request": "1" },
      failOnStatusCode: true,
    });
    const reader = await guest.newPage();
    await reader.goto("/?lang=en");
    const link = reader.locator(".prose a");
    await expect(link).toHaveAttribute("href", url);
    const panel = await site.owner.newPage();
    await panel.goto("/?lang=en");
    await panel.locator(".settings-launch button").click();
    const settings = panel.locator("#settings");
    const global = settings.getByLabel("Add parameters to external post links");
    const save = settings.getByRole("button", { name: "Save", exact: true });
    const saveAndWait = async () => {
      await save.click();
      await expect(settings.locator(".notice")).toHaveText("Saved.");
    };
    await expect(global).not.toBeChecked();
    await global.check();
    await expect(settings.locator(".utm-row")).toHaveCount(3);
    await settings.getByLabel("Active · utm_medium").uncheck();
    await settings.getByRole("button", { name: "+ utm_content" }).click();
    await settings.getByRole("button", { name: "Remove utm_content" }).click();
    await settings
      .getByRole("button", { name: "Add custom parameter" })
      .click();
    const custom = settings.locator(".utm-row").last();
    await custom.getByLabel("Parameter").fill("UTM_SOURCE");
    await custom.getByLabel("Value").fill("Kıyı & 42");
    await expect(save).toBeDisabled();
    await custom.getByLabel("Parameter").fill("ref");
    await expect(save).toBeEnabled();
    await expect(settings.locator(".utm-example code")).toContainText(
      "ref=K%C4%B1y%C4%B1+%26+42",
    );
    await settings.locator(".utm-example").scrollIntoViewIfNeeded();
    await panel.screenshot({ path: info.outputPath("utm-desktop.png") });
    await saveAndWait();
    await reader.reload();
    await expect(link).toHaveAttribute(
      "href",
      "https://example.org/post?utm_campaign=existing&utm_source=th0ughts&ref=K%C4%B1y%C4%B1+%26+42#chapter",
    );
    await expect(settings.getByLabel("Active · utm_medium")).not.toBeChecked();
    await panel.setViewportSize({ width: 320, height: 720 });
    await settings.locator(".utm-example").scrollIntoViewIfNeeded();
    expect(
      await settings
        .locator(".settings-content")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    await panel.screenshot({ path: info.outputPath("utm-mobile.png") });
    await global.uncheck();
    await saveAndWait();
    await reader.reload();
    await expect(link).toHaveAttribute("href", url);
    await global.check();
    await expect(custom.getByLabel("Value")).toHaveValue("Kıyı & 42");
    await settings.getByRole("button", { name: "Remove ref" }).click();
    await saveAndWait();
    await reader.reload();
    await expect(link).toHaveAttribute(
      "href",
      "https://example.org/post?utm_campaign=existing&utm_source=th0ughts#chapter",
    );
    await panel.goto("/?lang=tr");
    await panel.locator(".settings-launch button").click();
    await expect(
      settings.getByLabel("Gönderilerdeki dış bağlantılara parametre ekle"),
    ).toBeChecked();
  } finally {
    await guest.close();
    await site.cleanup();
  }
});

test("theme validation rejects inaccessible files before changing the active theme", async () => {
  const page = await owner.newPage();
  try {
    await page.goto("/?lang=en");
    const panel = page.locator("#settings");
    await panel.getByRole("button", { name: "Settings", exact: true }).click();
    await panel
      .getByRole("button", { name: "Appearance", exact: true })
      .click();
    const original = (await api("get_settings")).theme;
    const source = (await readFile("themes/starter/index.html", "utf8")).replace(
      'content="starter"',
      'content="candidate"',
    );
    for (const [input, message] of [
      [source.replace('<slot name="settings"></slot>', ""), "feed.settings"],
      [
        source.replace(
          '<slot name="login"',
          '<slot data-if="owner" name="login"',
        ),
        "login.login",
      ],
      [source.replace("<slot ", '<slot onclick="bad" '), "slot.onclick"],
      [source + "<style>.entry {display:none}</style>", "display = none"],
      [
        source + "<style>.prose p {color:#ffffff}</style>",
        "Low post text contrast",
      ],
      [
        source + "<style>.entry .tag {color:#ffffff}</style>",
        "Low contrast in a theme control or heading",
      ],
      [
        source +
          "<style>@media (max-width: 390px){.entry {min-width:800px}}</style>",
        "Horizontal overflow",
      ],
    ]) {
      await panel.getByLabel("Upload a theme").setInputFiles({
        name: "broken.html",
        mimeType: "text/html",
        buffer: Buffer.from(input),
      });
      await expect(panel.getByRole("alert")).toContainText(message);
      await expect(panel.getByLabel("Active theme")).toHaveValue(original);
      await expect(page.locator("iframe.theme-check-frame")).toHaveCount(0);
    }
    expect((await api("get_settings")).theme).toBe(original);
    expect(
      (await api("list_themes")).some(
        (item: { id: string }) => item.id === "candidate",
      ),
    ).toBe(false);
  } finally {
    await page.close();
  }
});

test("optional theme controls edit advanced queries without JavaScript", async ({
  browser,
}) => {
  const settings = await api("get_settings");
  const guest = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 320, height: 760 },
  });
  try {
    await api("publish_theme", {
      settings: { ...settings, theme: "custom-search" },
      source: (await readFile("themes/starter/index.html", "utf8"))
        .replace('content="starter"', 'content="custom-search"')
        .replace(
          /<template id="feed">[\s\S]*?<\/template>/,
          `
        <style>.search-sort { flex-direction: column; }</style>
        <template id="feed"><main>
          <slot name="header"></slot><slot name="filters"></slot>
          <slot name="search-chips"></slot><slot name="search-sort"></slot>
          <slot name="composer"></slot><slot name="settings"></slot>
          <slot name="posts"></slot><slot name="pagination"></slot>
        </main></template>`,
        ),
    });
    const p = await guest.newPage();
    await p.goto("/?lang=en&tag=city&view=public");
    const input = p.locator("input[type=search]");
    const query = '"Journal entry" -#sea lang:en sort:oldest';
    await input.fill(query);
    await input.press("Enter");
    await expect(p.locator(".search-chip")).toHaveCount(4);
    await expect(p.locator(".entry")).toHaveCount(20);
    const firstPage = await p
      .locator(".entry")
      .evaluateAll((nodes) =>
        nodes.map((el) => el.getAttribute("data-post-id")),
      );
    await p.getByRole("link", { name: "More results" }).click();
    await expect(p.locator(".entry")).toHaveCount(2);
    await expect(input).toHaveValue(query);
    for (const post of await p.locator(".entry").all()) {
      expect(firstPage).not.toContain(await post.getAttribute("data-post-id"));
    }
    await p.getByRole("link", { name: "Recently updated" }).click();
    await expect(input).toHaveValue(
      '"Journal entry" -#sea lang:en sort:updated',
    );
    expect(p.url()).not.toContain("cursor=");
    await expect(p.locator('.search-order[aria-current="true"]')).toHaveText(
      "Recently updated",
    );
    await p.getByRole("link", { name: "Remove -#sea" }).click();
    await expect(input).toHaveValue('"Journal entry" lang:en sort:updated');
    expect(p.url()).toContain("tag=city");
    expect(p.url()).toContain("view=public");
    await p.getByRole("link", { name: "Timeline order" }).click();
    await expect(input).toHaveValue('"Journal entry" lang:en');
    await p.goto(
      "/?lang=tr&tab=media&view=public&q=" +
        encodeURIComponent('"<b>etiket</b>" OR #city sort:latest'),
    );
    await expect(p.locator(".search-chip b")).toHaveCount(0);
    await expect(p.locator(".search-or")).toHaveText("OR");
    await p.locator(".search-chip").first().click();
    await expect(input).toHaveValue("#city sort:latest");
    expect(p.url()).toContain("tab=media");
    await p.getByRole("link", { name: "Önce en eski" }).click();
    await expect(input).toHaveValue("#city sort:oldest");
    await expect(p.locator(".empty a")).toHaveAttribute(
      "href",
      "/?lang=tr&view=public",
    );
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      320,
    );
  } finally {
    await guest.close();
    await api("save_settings", settings);
  }
});
test("module failure leaves a retry link and login does not fetch the editor bundle", async ({
  page,
}) => {
  const assets: string[] = [];
  page.on("request", (r) => assets.push(new URL(r.url()).pathname));
  await page.route("**/assets/login.js*", (route) => route.abort(), {
    times: 1,
  });
  await page.goto(baseURL + "/login?lang=tr");
  await page.locator("#login a").click();
  await expect(page.locator("input[type=password]")).toBeVisible();
  await expect(page.locator("#login")).toContainText("iki adımlı doğrulama");
  expect(assets).not.toContain("/assets/owner.js");
});
test("login remains usable after an interrupted request and keeps secrets out of storage", async ({
  page,
}) => {
  await page.goto(baseURL + "/login?lang=en");
  const field = page.locator("#login input[type=password]");
  const submit = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(field).toHaveAttribute("autocomplete", "current-password");
  await expect(
    page.locator("#login input[autocomplete=one-time-code]"),
  ).toHaveCount(1);
  await field.fill(password);
  await page.route("**/auth/login", (route) => route.abort(), { times: 1 });
  await submit.click();
  await expect(page.locator("#login [role=alert]")).toBeVisible();
  await expect(submit).toBeEnabled();
  const saved = await page.evaluate((value) => {
    return [localStorage, sessionStorage].some((storage) =>
      Object.values(storage).some((v) => String(v).includes(value)),
    );
  }, password);
  expect(saved).toBe(false);
  await submit.click();
  await expect(page.locator("#composer textarea")).toBeVisible();
});
test("manual pagination is the default and preserves keyboard focus", async ({ page }) => {
  await page.goto(baseURL + "/?lang=en&autoLoadPosts=true");
  await expect(page.locator(".page-mode")).toHaveCount(0);
  const next = page.locator("[data-feed-next]");
  await next.focus();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("article")).toHaveCount(20);
  await page.keyboard.press("Enter");
  await expect(page.locator("article")).toHaveCount(23);
  await expect(page.locator("article").nth(20)).toBeFocused();
});
test("only the owner controls automatic loading for every reader", async ({ page }) => {
  const site = await api("get_settings");
  expect(site.autoLoadPosts).toBe(false);
  const denied = await page.request.post(baseURL + "/api/v1/save_settings", {
    data: { ...site, autoLoadPosts: true },
    headers: { "X-Th0ughts-Request": "1" },
  });
  expect(denied.status()).toBe(403);
  const panel = await owner.newPage();
  try {
    await panel.goto("/?lang=en");
    await panel.locator(".settings-launch button").click();
    await panel.getByRole("button", { name: "Appearance", exact: true }).click();
    const mode = panel.getByLabel("Loading more posts and search results");
    await expect(mode).toHaveValue("manual");
    await page.addInitScript(() => sessionStorage.setItem("manual-pages", "1"));
    for (const value of ["auto", "manual"]) {
      await mode.selectOption(value);
      await panel.locator("#settings").getByRole("button", { name: "Save", exact: true }).click();
      await expect(panel.locator("#settings .notice")).toHaveText("Saved.");
      await expect(mode).toHaveValue(value);
      expect((await api("get_settings")).autoLoadPosts).toBe(value === "auto");
      await page.goto(baseURL + "/?lang=en");
      await expect(page.locator(".page-mode")).toHaveCount(0);
      await expect(page.getByLabel("Loading more posts and search results")).toHaveCount(0);
      await page.locator("article").nth(19).scrollIntoViewIfNeeded();
      await page.waitForLoadState("networkidle");
      await expect(page.locator("article")).toHaveCount(value === "auto" ? 23 : 20);
    }
  } finally {
    await panel.close();
    await api("save_settings", site);
  }
});
test("photo tags and populated Lagoon pass the focused accessibility checks", async ({
  browser,
}) => {
  const photo = await owner.request.post("/api/v1/upload", {
    data: await readFile("scripts/fixtures/great-wave.jpg"),
    headers: { "X-Th0ughts-Request": "1", "Content-Type": "image/jpeg" },
    failOnStatusCode: true,
  });
  const media = (await photo.json()).id;
  const article = await api("save_post", {
    original: "tr",
    tags: ["sanat", "baskı"],
    media: [media],
    text: {
      tr: {
        body: "Dalga",
        title: "Başlık",
        alt: { [media]: "Deniz" },
        published: true,
      },
    },
  });
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  const site = await api("get_settings");
  try {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/?lang=tr&post=" + article.id);
      await expect(page.locator(".tag")).toHaveCount(2);
      expect(
        (await new AxeBuilder({ page }).withRules(["target-size"]).analyze())
          .violations,
      ).toEqual([]);
      await page.locator(".tag").first().click();
      expect(page.url()).toContain("tag=sanat");
    }
    await api("save_settings", {
      ...site,
      theme: "lagoon",
      description: "İstanbul’dan kısa notlar.",
    });
    for (const width of [320, 1280])
      for (const lang of ["tr", "en"])
        for (const colorScheme of ["light", "dark"] as const) {
          await page.setViewportSize({ width, height: 844 });
          await page.emulateMedia({ colorScheme });
          await page.goto("/?lang=" + lang);
          await expect(page.locator(".quay .intro p")).toBeVisible();
          expect(
            (
              await new AxeBuilder({ page })
                .withRules(["color-contrast"])
                .analyze()
            ).violations,
          ).toEqual([]);
        }
    const o = await owner.newPage();
    await o.goto("/?lang=en");
    await o.locator(".settings-launch button").click();
    await o.getByRole("button", { name: "Appearance" }).click();
    await o.locator("input[type=color]").first().fill("#153c33");
    await expect(o.locator(".contrast-warning")).toBeVisible();
    await o.getByText("Restore default color").click();
    await expect(o.locator(".contrast-warning")).toHaveCount(0);
    await o.close();
  } finally {
    await api("save_settings", site);
    await context.close();
  }
});

async function panel(context: BrowserContext, name: string) {
  const page = await context.newPage();
  await page.goto("/?lang=en");
  await page.locator(".settings-launch button").click();
  await page.getByRole("button", { name, exact: true }).click();
  return page;
}

test("private access requires explicit selection and shows grant ownership", async () => {
  const page = await panel(owner, "Access tokens");
  const create = page.getByRole("button", { name: "Create", exact: true });
  await expect(page.locator(".scope-grid :checked")).toHaveCount(0);
  await page.getByLabel("Token name").fill("Archive");
  await page.getByLabel("Purpose", { exact: true }).fill("Export drafts");
  await page.getByLabel("Responsible person or team").fill("Editors");
  await expect(create).toBeDisabled();
  await page.getByLabel("Read drafts").check();
  await expect(page.getByText(/includes private drafts/)).toBeVisible();
  await create.click();
  const grant = page.locator(".grant-row");
  await expect(grant).toContainText(
    /Export drafts.*Editors.*Read drafts.*Expires/s,
  );
  await expect(page.locator(".scope-grid :checked")).toHaveCount(0);
  page.on("dialog", (d) => d.accept());
  await grant.getByRole("button", { name: "Revoke" }).click();
  await expect(grant).toHaveCount(0);
  await expect(page.locator("dialog output")).toHaveCount(0);
  await page.close();
});

test("encrypted backup rejects wrong passphrases and corruption before restoring to an empty site", async ({
  browser,
}) => {
  const page = await panel(owner, "Storage");
  const key = randomBytes(24).toString("hex");
  const pass = "Backup passphrase";
  const encrypt = page.getByRole("button", {
    name: "Download encrypted backup",
  });
  const repeat = page.getByLabel("Repeat passphrase for download only");
  await page.getByLabel(pass, { exact: true }).fill("short");
  await repeat.fill("short");
  await encrypt.click();
  await expect(
    page.getByText("Use at least 16 characters.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel(pass, { exact: true }).fill(key);
  await encrypt.click();
  await expect(page.getByText("The passphrases do not match.")).toBeVisible();
  const archive = page.waitForEvent("download");
  await page.getByLabel(pass, { exact: true }).fill(key);
  await repeat.fill(key);
  await encrypt.click();
  const download = await archive;
  const bytes = await readFile(await download.path());
  await download.delete();
  expect(bytes.subarray(0, 9).toString()).toBe("TH0UGHTS1");
  expect(bytes.includes("Journal entry")).toBe(false);
  await page.close();
  const dst = await startSite(browser);
  try {
    const restore = await panel(dst.owner, "Storage");
    restore.on("dialog", (d) => d.accept());
    let requests = 0;
    restore.on("request", (r) => {
      if (r.url().endsWith("/api/v1/restore")) requests++;
    });
    const upload = async (password: string, buffer: Buffer) => {
      await restore.getByLabel(pass, { exact: true }).fill(password);
      await restore.locator('input[accept=".tbackup"]').setInputFiles({
        name: "test.tbackup",
        mimeType: "application/octet-stream",
        buffer,
      });
    };
    const damaged = Buffer.from(bytes);
    damaged[damaged.length - 1] ^= 1;
    for (const [secret, data] of [
      [key + "!", bytes],
      [key, damaged],
    ] as const) {
      await upload(secret, data);
      await expect(restore.getByLabel(pass, { exact: true })).toBeEnabled();
      await expect(restore.getByText(/Check your passphrase/)).toBeVisible();
      expect(requests).toBe(0);
    }
    const response = restore.waitForResponse((r) =>
      r.url().endsWith("/api/v1/restore"),
    );
    await upload(key, bytes);
    expect((await response).status()).toBe(200);
    expect(requests).toBe(1);
    await expect(
      restore.getByText("Journal outsider", { exact: true }).first(),
    ).toBeVisible();
  } finally {
    await dst.cleanup();
  }
});

test("settings confirm unsaved changes on Escape, close and backdrop clicks", async () => {
  const page = await panel(owner, "Site");
  const settings = page.locator(".settings-dialog");
  const launch = page.locator(".settings-launch button");
  const name = settings.getByLabel("Name", { exact: true });
  const original = await name.inputValue();
  const prompts: string[] = [];
  let discard = false;
  page.on("dialog", (dialog) => {
    prompts.push(dialog.type() + ": " + dialog.message());
    return discard ? dialog.accept() : dialog.dismiss();
  });

  await name.fill("Edited site name");
  await settings.locator("h2").click();
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  expect(prompts).toHaveLength(0);
  const prompt = "confirm: Discard unsaved changes and close settings?";
  for (const close of [
    () => page.keyboard.press("Escape"),
    () => settings.getByRole("button", { name: "Close" }).click(),
    () => page.mouse.click(5, 5),
  ]) {
    await close();
    await expect.poll(() => prompts).toEqual([prompt]);
    prompts.length = 0;
    await expect(name).toHaveValue("Edited site name");
  }

  await settings.getByRole("button", { name: "Security", exact: true }).click();
  discard = true;
  await page.mouse.click(5, 5);
  await expect(launch).toBeFocused();
  expect(prompts).toEqual([prompt]);
  await launch.click();
  await settings.getByRole("button", { name: "Site", exact: true }).click();
  await expect(name).toHaveValue(original);
  await expect(settings.locator(".dirty-state")).toHaveCount(0);
  await page.mouse.click(5, 5);
  await expect(settings).toHaveCount(0);
  expect(prompts).toEqual([prompt]);
  await page.close();
});

test("site settings warn about HTTP and legacy ZIP requires confirmation", async ({
  browser,
}) => {
  const page = await panel(owner, "Site");
  const url = page.getByLabel("Public site URL");
  const warning = page.getByText(/Use your canonical HTTPS address/);
  await url.fill("http://example.test");
  await expect(warning).toBeVisible();
  await url.fill("https://example.test");
  await expect(warning).toHaveCount(0);
  await page.getByRole("button", { name: "Storage", exact: true }).click();
  const link = page.getByRole("link", { name: "Download backup", exact: true });
  await expect(link).toBeHidden();
  await page.getByText("Unencrypted ZIP import and export").click();
  let allowed = false,
    requested = 0,
    prompt = "";
  page.on("request", (r) => {
    if (r.url().endsWith("/api/v1/backup")) requested++;
  });
  page.on("dialog", (d) => {
    prompt = d.message();
    return allowed ? d.accept() : d.dismiss();
  });
  await link.click();
  expect(prompt).toContain("private content in plaintext");
  expect(requested).toBe(0);
  allowed = true;
  const file = page.waitForEvent("download");
  await link.click();
  const download = await file;
  const buffer = await readFile(await download.path());
  await download.delete();
  expect(buffer.subarray(0, 2).toString()).toBe("PK");
  await page.close();
  const dst = await startSite(browser);
  try {
    const restore = await panel(dst.owner, "Storage");
    restore.on("dialog", (d) => d.accept());
    await restore.getByText("Unencrypted ZIP import and export").click();
    const response = restore.waitForResponse((r) =>
      r.url().endsWith("/api/v1/restore"),
    );
    await restore.locator('input[accept=".zip"]').setInputFiles({
      name: "legacy.zip",
      mimeType: "application/zip",
      buffer,
    });
    expect((await response).status()).toBe(200);
    await expect(
      restore.getByText("Journal outsider", { exact: true }).first(),
    ).toBeVisible();
  } finally {
    await dst.cleanup();
  }
});

test("classic and modern timelines support full and minimal layouts, private drafts and media", async ({
  browser,
}) => {
  const site = await startSite(browser);
  const guest = await browser.newContext({
    baseURL: site.baseURL,
    colorScheme: "light",
  });
  const page = await guest.newPage();
  const panel = await site.owner.newPage();
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const call = async (command: string, data: object = {}) =>
    (
      await site.owner.request.post("/api/v1/" + command, {
        headers: { "X-Th0ughts-Request": "1" },
        data,
        failOnStatusCode: true,
      })
    ).json();
  try {
    const settings = await call("get_settings");
    const photo = await call(
      "upload",
      await readFile("scripts/fixtures/great-wave.jpg"),
    );
    for (const [body, published, media] of [
      ["Moonlit sea", true, [photo.id]],
      ["Early walk", true, []],
      ["Hidden draft", false, []],
    ] as const) {
      await call("save_post", {
        original: "en",
        tags: ["city"],
        media,
        text: { en: { body, published } },
      });
    }
    const themes = await call("list_themes");
    const restricted = await guest.newPage();
    const native = await guest.newPage();
    await restricted.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", { value: undefined });
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw new DOMException("Storage disabled", "SecurityError");
        },
      });
    });
    await native.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        value: async ({ url }: ShareData) => {
          document.body.dataset.shared = url;
        },
      });
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (url: string) => {
            document.body.dataset.copied = url;
          },
        },
      });
    });
    for (const theme of [
      "twitter-classic",
      "x-dark",
      "twitter-classic-minimal",
      "x-dark-minimal",
    ]) {
      expect(
        themes.some(
          (t: { id: string; builtin: boolean }) => t.id === theme && t.builtin,
        ),
      ).toBeTruthy();
      await call("save_settings", {
        ...settings,
        author: "Ada",
        theme,
        comments: { mode: "open", markdown: true, images: 3 },
      });
      await panel.goto("/?lang=en");
      await expect(panel.locator("#composer textarea").first()).toBeVisible();
      const draft = panel.locator(".entry").filter({ hasText: "Hidden draft" });
      await expect(draft.locator(".edit")).toBeVisible();
      await expect(draft.locator("[data-social],.sa-reply")).toHaveCount(0);
      await panel.locator(".settings-launch button").click();
      await panel
        .getByRole("button", { name: "Appearance", exact: true })
        .click();
      await expect(panel.getByLabel("Active theme")).toHaveValue(theme);
      await panel.goto("/?preview=" + theme + "&view=public&sample=1&lang=en");
      await expect(panel.locator(".entry")).toBeVisible();
      await expect(panel.locator("script[src]")).toHaveCount(0);
      await page.goto("/?lang=en");
      await expect(page.locator(".social-shell.ready")).toBeVisible();
      await expect(page.locator(".social-card").first()).toHaveCount(
        theme.endsWith("minimal") ? 0 : 1,
      );
      await expect(page.locator(".entry")).toHaveCount(2);
      await expect(page.locator("body")).not.toContainText("Hidden draft");
      const first = page.locator(".entry").first();
      await expect(
        page.locator(".sa-link,.si-link,.sn-follow,.social-follow,.sa-like"),
      ).toHaveCount(0);
      await expect(page.locator(".social-nav .sn-rss")).toHaveAttribute(
        "href",
        "/feed.xml?lang=en",
      );
      if (theme.endsWith("minimal"))
        await expect(page.locator(".sn-profile")).toHaveCount(0);
      const permalink =
        site.baseURL +
        "/?lang=en&post=" +
        (await first.getAttribute("data-post-id"));
      await first.getByRole("button", { name: "Copy post link" }).click();
      await expect(page.locator("body")).toHaveAttribute(
        "data-copied",
        permalink,
      );
      await expect(first.locator(".si-share")).toHaveCount(0);
      const favorite = first.locator(".sa-favorite");
      await favorite.click();
      await expect(favorite).toHaveAttribute("aria-pressed", "true");
      await page.locator(".sn-favorite").click();
      await expect(page.locator(".social-library a")).toContainText(
        "Early walk",
      );
      await page.locator(".social-library p button").click();
      await page.keyboard.press("Escape");
      await expect(favorite).toHaveAttribute("aria-pressed", "false");
      if (theme === "twitter-classic") {
        await expect(first.locator(".sa-bookmark")).toBeHidden();
      } else {
        await first.locator(".sa-bookmark").click();
        await page.locator(".sn-bookmark").click();
        await expect(page.locator(".social-library a")).toContainText(
          "Early walk",
        );
        await page.locator(".social-library p button").click();
        await page.keyboard.press("Escape");
      }
      await page.locator(".social-tabs a").last().click();
      await expect(page.locator(".entry")).toHaveCount(1);
      await expect(page.locator(".entry .attachment")).toBeVisible();
      await page.locator(".sa-reply").click();
      await expect(page.locator(".entry-detail")).toBeVisible();
      await expect(page.locator("#comments")).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/?lang=tr");
      if (theme === "x-dark") await page.locator(".sn-explore").click();
      await page.locator("#social-search").fill("Moonlit");
      await page.locator("#social-search").press("Enter");
      await expect(page.locator(".entry")).toHaveCount(1);
      await expect(page.locator(".entry")).toContainText("Moonlit sea");
      await call("save_settings", {
        ...settings,
        theme,
        comments: { mode: "off" },
      });
      await restricted.goto("/?lang=en");
      await expect(restricted.locator(".social-shell.ready")).toBeVisible();
      await expect(
        restricted.locator(".sa-reply,[data-social],[data-library]"),
      ).toHaveCount(0);
      await expect(
        restricted.locator(".social-meta time").first(),
      ).toBeVisible();
      await native.goto(permalink);
      await expect(native.locator(".sa-reply,.si-copy")).toHaveCount(0);
      await native.getByRole("button", { name: "Share post" }).click();
      await expect(native.locator("body")).toHaveAttribute(
        "data-shared",
        permalink,
      );
      await page.setViewportSize({ width: 1280, height: 850 });
    }
    expect(errors).toEqual([]);
  } finally {
    await guest.close();
    await site.cleanup();
  }
});

test("analytics settings persist, require consent and respect privacy signals", async ({
  browser,
}, info) => {
  const site = await startSite(browser);
  const reader = await browser.newContext({ baseURL: site.baseURL });
  site.owner.setDefaultTimeout(4000);
  reader.setDefaultTimeout(4000);
  try {
    const panel = await site.owner.newPage();
    await panel.goto("/?lang=en");
    await panel.locator(".settings-launch button").click();
    const settings = panel.locator("#settings");
    await settings
      .getByRole("button", { name: "Analytics", exact: true })
      .click();
    const add = settings.getByRole("button", { name: "Add provider" });
    const save = settings.getByRole("button", { name: "Save", exact: true });
    await add.click();
    await expect(save).toBeDisabled();
    const website = settings.getByRole("textbox", { name: "Website ID", exact: true });
    await expect(website).toBeFocused();
    await expect(website).toHaveAccessibleDescription(/Enter a valid public ID/);
    await website.fill("my-test-website");
    await expect(website).toHaveAccessibleDescription("");
    await settings.getByLabel(/Server URL/).fill("https://stats.example.org");
    await settings.locator(".analytics-card summary").click();
    await settings.getByLabel("Strip URL fragments").check();
    await settings.getByRole("button", { name: "Add attribute" }).click();
    await settings.getByLabel(/^Attribute/).fill("onclick");
    await expect(save).toBeDisabled();
    await settings.getByLabel(/^Attribute/).fill("data-tag");
    await settings.getByLabel(/^Value/).fill("trial");
    await settings
      .getByRole("combobox", { name: "Provider" })
      .selectOption("ga4");
    await add.click();
    await settings.getByLabel(/Measurement ID/).fill("bad-id");
    await expect(save).toBeDisabled();
    await settings.getByLabel(/Measurement ID/).fill("G-1234567890");
    await settings
      .getByRole("combobox", { name: "Provider" })
      .selectOption("custom");
    await add.click();
    const custom = settings.locator(".analytics-card").first();
    const paste = async (text: string) =>
      custom.getByLabel(/Script URL/).evaluate((el, value) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData("text", value);
        el.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData,
            bubbles: true,
            cancelable: true,
          }),
        );
      }, text);
    await paste(
      '<script src="https://stats.example.org/extra.js" onload="alert(1)"></script>',
    );
    await expect(custom.getByText(/Use a single HTTPS/)).toBeVisible();
    await paste(
      '<script async src="https://stats.example.org/extra.js" data-site="extra"></script>',
    );
    await expect(custom.getByLabel(/^Value/)).toHaveValue("extra");
    await expect(custom.getByLabel(/^Attribute/)).toHaveValue("data-site");
    await expect(panel.locator('script[src*="extra.js"]')).toHaveCount(0);
    await custom.getByRole("button", { name: "Remove Custom script" }).click();
    await expect(settings.getByRole("combobox", { name: "Provider" })).toBeFocused();
    await save.click();
    await expect(settings.locator(".notice")).toHaveText("Saved.");
    await expect(settings.locator(".analytics-card")).toHaveCount(2);
    await expect(panel.locator("#analytics-config")).toHaveCount(0);
    await panel.screenshot({ path: info.outputPath("desktop.png") });
    await panel.setViewportSize({ width: 320, height: 720 });
    await panel.goto("/?lang=tr");
    await panel.locator(".settings-launch button").click();
    await settings.locator(".section-select select").selectOption("analytics");
    await expect(settings.getByLabel(/Ölçüm kimliği/)).toHaveValue(
      "G-1234567890",
    );
    await settings.locator(".analytics-card summary").last().click();
    await settings
      .getByLabel("Özellik", { exact: true })
      .scrollIntoViewIfNeeded();
    expect(
      await settings
        .locator(".settings-content")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    await panel.screenshot({ path: info.outputPath("mobile.png") });

    const page = await reader.newPage();
    const requests: string[] = [];
    await page.route(/^https:/, (route) => {
      requests.push(route.request().url());
      return route.fulfill({
        contentType: "text/javascript",
        body: "/* test */",
      });
    });
    await page.goto("/?lang=en");
    const choice = page.locator("#analytics-choice");
    await expect(choice).toBeVisible();
    expect(requests).toEqual([]);
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-content")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(choice.getByText("Decline")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(choice.getByText("Analytics preferences")).toBeFocused();
    await page.reload();
    await choice.getByText("Analytics preferences").click();
    expect(requests).toEqual([]);
    await choice.getByText("Allow", { exact: true }).click();
    await expect.poll(() => requests.length).toBe(2);
    expect(requests.sort()).toEqual([
      "https://stats.example.org/script.js",
      "https://www.googletagmanager.com/gtag/js?id=G-1234567890",
    ]);
    const script = page.locator('script[data-website-id="my-test-website"]');
    await expect(script).toHaveAttribute("data-tag", "trial");
    await expect(script).toHaveAttribute("data-exclude-hash", "true");
    expect(
      await page.evaluate(() =>
        Array.from((window as any).dataLayer[1]).slice(0, 2),
      ),
    ).toEqual(["config", "G-1234567890"]);
    await page.reload();
    await expect.poll(() => requests.length).toBe(4);
    await choice.getByText("Analytics preferences").click();
    await expect(choice.getByText("Decline")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(script).toHaveCount(0);
    await page.reload();
    expect(requests.length).toBe(4);
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true }),
    );
    await page.goto("/?lang=en");
    await expect(choice).toBeHidden();
    expect(requests.length).toBe(4);
  } finally {
    await reader.close();
    await site.cleanup();
  }
});

test("analytics presets load once on anonymous pages with no inline script exceptions", async ({
  browser,
}) => {
  const catalog = JSON.parse(await readFile("feed/analytics.json", "utf8"));
  const ids: Record<string, string> = {
    ga4: "G-ABCD123456",
    gtm: "GTM-ABCD123",
    posthog: "phc_test",
    cloudflare: "a".repeat(32),
  };
  const providers = Object.keys(catalog).map((provider) => {
    const item = catalog[provider];
    return {
      provider,
      enabled: true,
      ...(item.id && { id: ids[provider] || "12345678" }),
      ...(item.host === "" && { host: "https://" + provider + ".example.org" }),
      ...(!item.src && {
        script: "https://" + provider + ".example.org/script.js",
      }),
    };
  });
  const site = await api("get_settings");
  const guest = await browser.newContext({ baseURL });
  try {
    await api("save_settings", {
      ...site,
      analytics: { enabled: true, immediate: true, providers },
    });
    const page = await guest.newPage();
    const requests: string[] = [],
      errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route(/^https:/, (route) => {
      requests.push(route.request().url());
      return route.fulfill({
        contentType: "text/javascript",
        body: "window.swetrix={init(){},trackViews(){}};window.amplitude={init(){return {promise:Promise.resolve()}},track(){}};",
      });
    });
    await page.goto("/");
    await expect.poll(() => requests.length).toBe(providers.length);
    expect(new Set(requests).size).toBe(providers.length);
    expect(errors).toEqual([]);
    await expect(page.locator("#analytics-choice")).toHaveCount(0);
    await expect(
      page.locator("script[data-website-id]").first(),
    ).toHaveAttribute("data-website-id", "12345678");
    expect(await page.evaluate(() => (window as any)._paq)).toContainEqual([
      "trackPageView",
    ]);
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "doNotTrack", { value: "1" }),
    );
    await page.reload();
    expect(requests.length).toBe(providers.length);
  } finally {
    await guest.close();
    await api("save_settings", {
      ...site,
      analytics: { enabled: false, providers: [] },
    });
  }
});

test("post conflicts preserve both languages, attachments and a private copy", async ({ request }) => {
  const upload = await owner.request.post("/api/v1/upload", {
    headers: { "X-Th0ughts-Request": "1", "Content-Type": "image/jpeg" },
    data: await readFile("scripts/fixtures/great-wave.jpg"),
    failOnStatusCode: true,
  });
  const { id: media } = await upload.json();
  const post = await api("save_post", {
    original: "en", tags: ["sea"], pinned: true,
    text: {
      en: { body: "Initial text", published: true, media: [media], cover: media, alt: { [media]: "Wave" } },
      tr: { body: "İlk metin", published: true },
    },
  });
  const phone = await owner.newPage(), desktop = await owner.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  for (const page of [phone, desktop]) {
    await page.goto(page === phone ? "/?lang=tr" : "/?lang=en");
    await page.locator('[data-edit="' + post.id + '"]').first().click();
    await expect(page.locator("#composer textarea")).toHaveValue("Initial text");
  }
  await phone.locator("#composer textarea").fill("Local wave");
  await phone.locator(".compose-options summary").click();
  await phone.locator(".compose-options button[lang=tr]").click();
  await phone.locator("#composer textarea").fill("Yerel dalga");
  await desktop.locator("#composer textarea").fill("Server wave");
  await Promise.all([
    desktop.waitForEvent("load"),
    desktop.locator("#composer").getByRole("button", { name: "Publish", exact: true }).click(),
  ]);
  const publish = phone.locator("#composer").getByRole("button", { name: "Yayımla", exact: true });
  await publish.click();
  const dialog = phone.getByRole("dialog", { name: "Bu yazı başka bir yerde değişti" });
  await expect(dialog.locator(".versions")).toContainText("İlk metin");
  await expect(dialog.locator(".versions")).toContainText("Yerel dalga");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByText("English", { exact: true }).click();
  await expect(dialog.locator(".versions")).toContainText("Server wave");
  await expect(dialog.locator(".versions")).toContainText("Local wave");
  await phone.keyboard.press("Escape");
  await expect(phone.locator("#composer textarea")).toHaveValue("Yerel dalga");
  await publish.click();
  const copy = dialog.getByText("Yeni taslak olarak kaydet");
  await phone.route("**/media/" + media, (r) => r.fulfill({ status: 503 }), { times: 1 });
  await copy.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await Promise.all([phone.waitForEvent("load"), copy.click()]);
  const posts = (await api("list_posts", { private: true, lang: "en" })).posts;
  const draft = posts.find((p: typeof post) => p.text.en?.body === "Local wave");
  expect(draft.id).not.toBe(post.id);
  expect(draft.revision).toBe(1);
  expect(draft.text.en.published).toBe(false);
  expect(draft.text.tr.published).toBe(false);
  expect(draft.text.tr.body).toBe("Yerel dalga");
  expect(draft.pinned).toBeFalsy();
  expect(draft.text.en.cover).not.toBe(media);
  expect(draft.text.en.media).toEqual([draft.text.en.cover]);
  expect(draft.text.en.alt[draft.text.en.cover]).toBe("Wave");
  const original = await api("get_post", { id: post.id, private: true });
  expect(original.text.en.body).toBe("Server wave");
  expect(original.text.en.cover).toBe(media);
  const publicPost = (id: string) =>
    request.post(baseURL + "/api/v1/get_post", { data: { id } });
  expect((await publicPost(post.id)).status()).toBe(200);
  expect((await publicPost(draft.id)).status()).toBe(404);
  expect((await request.get(baseURL + "/media/" + media)).status()).toBe(200);
  expect((await request.get(baseURL + "/media/" + draft.text.en.cover)).status()).toBe(404);
  await desktop.close();
  await phone.close();
});

test("post conflicts require fresh confirmation when the revision changes again", async () => {
  const page = await owner.newPage();
  const first = await publish("Before editing", []);
  await page.goto("/?lang=en");
  await page.locator('[data-edit="' + first.id + '"]').first().click();
  const area = page.locator("#composer textarea");
  await expect(area).toHaveValue("Before editing");
  await area.fill("Local edit");
  first.text.en.body = "Second revision";
  const second = await api("save_post", first);
  await page.locator("#composer").getByRole("button", { name: "Publish", exact: true }).click();
  const dialog = page.locator(".conflict-dialog");
  await expect(dialog).toContainText("Second revision");
  await dialog.getByText("Use my version").click();
  second.text.en.body = "Third revision";
  await api("save_post", second);
  const confirm = dialog.getByText("Replace server version", { exact: true });
  await confirm.click();
  await expect(dialog).toContainText("Third revision");
  await expect(confirm).toHaveCount(0);
  expect((await api("get_post", { id: first.id, private: true })).revision).toBe(3);
  await dialog.getByText("Use my version").click();
  await Promise.all([page.waitForEvent("load"), confirm.click()]);
  const updated = await api("get_post", { id: first.id, private: true });
  expect(updated.text.en.body).toBe("Local edit");
  expect(updated.revision).toBe(4);
  await page.close();
});

test("post conflicts during save and switch respect the server choice", async () => {
  const other = await publish("Switch destination", []);
  const draft = await api("save_post", { original: "en", text: { en: { body: "First draft" } } });
  const page = await owner.newPage();
  await page.goto("/?lang=en");
  await page.locator('[data-edit="' + draft.id + '"]').first().click();
  const area = page.locator("#composer textarea");
  await expect(area).toHaveValue("First draft");
  await area.fill("My draft");
  draft.text.en.body = "Remote draft";
  await api("save_post", draft);
  await page.locator('[data-edit="' + other.id + '"]').first().click();
  await page.getByText("Save draft and switch").click();
  const dialog = page.locator(".conflict-dialog");
  await expect(dialog).toContainText("Remote draft");
  await dialog.getByText("Use server version").click();
  await dialog.getByText("Discard my edits").click();
  await expect(area).toHaveValue("Switch destination");
  expect((await api("get_post", { id: draft.id, private: true })).text.en.body).toBe("Remote draft");
  await page.close();
});
