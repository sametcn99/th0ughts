import assert from "node:assert/strict";
import { expect } from "@playwright/test";

// Exercise the static Pages artifact, with no application server running.
export async function testDemo(browser, origin) {
  const ctx = await browser.newContext();
  const errors = [];
  ctx.on("request", (request) => {
    if (
      !request.url().startsWith(origin + "/th0ughts/") &&
      /^https?:/.test(request.url())
    )
      errors.push(request.url());
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) => errors.push(error.message));
  const app = page.frameLocator("iframe");
  const button = (name) => app.getByRole("button", { name, exact: true });
  const state = () =>
    app.locator("#state").evaluate((el) => JSON.parse(el.textContent));
  const api = (name, input = {}, code = 200) =>
    app.locator("body").evaluate(
      async (_, { name, input, code }) => {
        const url = new URL(
          name.startsWith("/") ? "." + name : "./api/v1/" + name,
          location.href,
        );
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "X-Th0ughts-Request": "1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(input),
        });
        if (response.status !== code)
          throw Error(name + " returned " + response.status);
        return response.json();
      },
      { name, input, code },
    );
  try {
    await page.goto(origin + "/th0ughts/");
    await page.locator(".demo-intro a").click();
    await expect(button("Settings")).toBeVisible({ timeout: 45000 });
    await expect(app.locator(".entry")).toHaveCount(20);
    await app.locator("[data-feed-next]").click();
    await expect(app.locator(".entry")).toHaveCount(22);
    await app
      .locator(".language-mermaid, .mermaid-figure")
      .first()
      .scrollIntoViewIfNeeded();
    await expect(app.locator(".mermaid-figure")).toHaveCount(1);
    await app.locator("#composer textarea").fill("A local test post");
    await app.locator("#composer summary").first().click();
    await app
      .locator("#composer input[type=file]")
      .setInputFiles("scripts/fixtures/great-wave.jpg");
    await expect(app.getByText("1 attachment", { exact: true })).toBeVisible();
    await button("Publish").click();
    await expect(
      app.locator(".entry").filter({ hasText: "A local test post" }),
    ).toHaveCount(1);
    await button("Settings").click();
    await button("Appearance").click();
    const themes = app.getByLabel("Active theme");
    const builtins = (await api("list_themes")).filter((t) => t.builtin);
    const scenes = [
      "geocities-cyberpunk",
      "geocities-detention-fm",
      "geocities-matrix",
      "vaporwave",
    ];
    for (const id of [...scenes, "plain-html"])
      assert(builtins.some((theme) => theme.id === id), id);
    assert(builtins.length >= 32);
    await expect(themes.locator("option")).toHaveCount(builtins.length);
    await themes.selectOption("geocities-toad");
    await button("Preview").click();
    const preview = app.frameLocator("iframe[title='Theme preview']");
    await expect(preview.locator(".themed")).toBeVisible();
    for (const { id } of builtins) {
      await themes.selectOption(id);
      await expect
        .poll(async () =>
          preview
            .locator("body")
            .evaluate((body) => {
              const doc = body.ownerDocument;
              return (
                doc.querySelector(".themed .entry") &&
                new URL(doc.URL).searchParams.get("preview")
              );
            })
            .catch(() => null),
        )
        .toBe(id);
      if (id === "plain-html") {
        await expect(preview.locator('head style, head link[rel="stylesheet"], .entry [style]')).toHaveCount(0);
        await expect(preview.locator(".entry hr").first()).toBeVisible();
      }
      if (scenes.includes(id)) {
        await expect(preview.locator(".motion-art .world")).toHaveCSS("position", "fixed");
        await expect(preview.locator("svg.banner-art")).toBeVisible();
      }
    }
    console.log(
      "Rendered " +
        builtins.length +
        " bundled themes through the demo preview.",
    );
    await button("Preview").click();
    await expect(button("Preview")).toHaveAttribute("aria-expanded", "false");
    await expect(app.locator("iframe[title='Theme preview']")).toHaveCount(0);
    const upload = app.locator('input[accept=".html"]');
    await expect(upload).toBeEnabled();
    const invalid = page.waitForResponse(response =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/v1/preview_theme"),
    );
    await upload.setInputFiles({
      name: "invalid.html",
      mimeType: "text/html",
      buffer: Buffer.from("<script>throw Error()</script>"),
    });
    assert.equal((await invalid).status(), 400);
    await expect(app.locator(".settings-footer [role=alert]")).toBeVisible();
    await expect(upload).toBeEnabled();
    await upload.setInputFiles("pages/dist/demo/ink.html");
    await expect(themes).toHaveValue("ink", { timeout: 20000 });
    await button("Preview").click();
    await expect(preview.locator(".entry").first()).toHaveCSS(
      "border-top-width",
      "2px",
    );
    await app.locator(".settings-footer button").click();
    await expect(app.locator(".settings-footer")).toContainText("Saved.", {
      timeout: 20000,
    });
    await page.reload();
    await expect(button("Settings")).toBeVisible();
    // A sleeping service worker must reconstruct the site from IndexedDB.
    const devtools = await ctx.newCDPSession(page);
    await devtools.send("ServiceWorker.enable");
    await devtools.send("ServiceWorker.stopAllWorkers");
    await devtools.detach();
    await page.reload();
    await expect(button("Settings")).toBeVisible({ timeout: 20000 });
    assert.equal((await state()).site.theme, "ink");
    await expect(app.locator(".entry").first()).toHaveCSS(
      "border-top-width",
      "2px",
    );
    await expect(
      app.locator(".entry").filter({ hasText: "A local test post" }),
    ).toHaveCount(1);

    const { source } = await api("get_theme", { id: "ink" });
    const revision = source.replace("2px solid", "3px solid");
    await api("install_theme", { source: revision });
    assert.equal((await api("get_theme", { id: "ink" })).previous, source);
    await api("install_theme", { rollback: "ink" });
    assert.equal((await api("get_theme", { id: "ink" })).source, source);
    const prefs = await api("get_settings");
    prefs.comments.requireEmailCode = true;
    prefs.utm = {
      enabled: true,
      parameters: [{ key: "utm_source", value: "journal", enabled: true }],
    };
    prefs.name = "Local journal";
    prefs.url = "https://journal.invalid";
    await api("configure_comment_mail", {
      host: "smtp.invalid",
      port: 587,
      tlsMode: "starttls",
      from: "blog@example.invalid",
    });
    await api("configure_comment_webhook", {
      enabled: true,
      url: "https://receiver.invalid/comments",
      secret: "x".repeat(32),
    });
    await api("save_settings", prefs);
    await page.locator("#reader").click();
    await expect(app.locator("#composer")).toHaveCount(0);
    await expect(app.locator(".wordmark")).toContainText("Local journal");
    await expect(app.getByText(/To finish tomorrow/)).toHaveCount(0);
    await expect(
      app.locator('.prose a[href*="metmuseum.org"]'),
    ).toHaveAttribute("href", /utm_source=journal/);
    await api("list_tokens", {}, 403);
    await app.locator(".thread-link").first().click();
    await button("Add a comment").click();
    await app
      .locator(".guest-comment textarea")
      .fill("Hello from the local reader");
    await app
      .locator(".guest-comment input[type=email]")
      .fill("guest@example.invalid");
    await button("Send verification code").click();
    await expect(page.locator("output")).toContainText(/\d{6}/);
    const code = (await page.locator("output").innerText()).match(/\d{6}/)[0];
    await app.locator(".guest-comment input[inputmode=numeric]").fill(code);
    await button("Submit comment").click();
    await expect(app.getByText(/Submitted for approval/)).toBeVisible();
    await page.locator("#owner").click();
    await expect(button("Settings")).toBeVisible();
    const pending = await api("pending_comments");
    const comment = pending.items.find(
      (row) => row.body === "Hello from the local reader",
    );
    assert(comment);
    await api("moderate_comment", { id: comment.id, action: "approve" });
    assert.equal((await api("get_comment_webhook")).last.state, "delivered");
    await api("configure_media", {
      endpoint: "s3.invalid",
      bucket: "example",
      access: "demo",
      secret: "demo",
      tls: true,
    });
    const token = await api("create_token", {
      name: "demo",
      responsible: "Guest",
      purpose: "Test the demo",
      expires: new Date(Date.now() + 86400000).toISOString(),
      scopes: ["posts:read"],
    });
    assert(token);
    await api("revoke_token", { id: (await api("list_tokens"))[0].id });
    assert.deepEqual(await api("list_tokens"), []);
    const update = await api("check_update");
    assert(update.installable);
    await api("install_update", { version: update.latest });
    assert.equal((await api("update_status")).current, update.latest);
    await button("Settings").click();
    await button("Security").click();
    await button("Register a passkey").click();
    await expect(app.locator(".settings-footer")).toContainText("Saved.");
    await button("Set up authenticator").click();
    await expect(page.locator("output")).toContainText(/Demo authenticator/);
    const otp = (await page.locator("output").innerText()).match(/\d{6}/)[0];
    await app
      .getByLabel("Authenticator or recovery code", { exact: true })
      .fill(otp);
    await button("Save").click();
    await expect(app.locator("#settings output")).toBeVisible();
    await button("Sign out").click();
    await expect(app.locator("#composer")).toHaveCount(0);
    await page.locator("#owner").click();
    await button("Use a passkey").click();
    await expect(button("Settings")).toBeVisible();
    await button("Settings").click();
    await button("Storage").click();
    await expect(app.locator("#settings select:visible")).toHaveValue("S3");
    await app.locator(".close-settings").click();
    const zip = await app.locator("body").evaluate(async () => {
      const r = await fetch("./api/v1/backup");
      if (!r.ok || r.headers.get("Content-Type") !== "application/zip")
        throw Error("backup");
      return Array.from(new Uint8Array(await r.arrayBuffer()));
    });
    page.on("dialog", (d) => d.accept());
    await page.locator("#options").click();
    await page.locator("#setup").click();
    await app.locator("#login input[type=password]").fill("th0ughts-demo");
    await app.locator("#login button").first().click();
    await app
      .locator("#composer input[type=password]")
      .first()
      .fill("demo-test-only");
    await app.locator("#composer select").selectOption("lmdb");
    await app.locator("#composer button").first().click();
    await expect(button("Settings")).toBeVisible();
    assert.equal((await state()).driver, "lmdb");
    await expect(app.locator(".entry")).toHaveCount(0);
    const restored = await app.locator("body").evaluate(
      async (_, bytes) =>
        (
          await fetch("./api/v1/restore", {
            method: "POST",
            headers: { "X-Th0ughts-Request": "1" },
            body: new Uint8Array(bytes),
          })
        ).status,
      zip,
    );
    assert.equal(restored, 200);
    await page.reload();
    await expect(app.locator(".wordmark")).toContainText("Local journal");
    await expect(
      app.locator(".entry").filter({ hasText: "A local test post" }),
    ).toHaveCount(1);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(origin + "/th0ughts/tr/");
    await page.locator(".demo-intro a").click();
    await expect(button("Ayarlar")).toBeVisible();
    await page.locator("#options").click();
    await page.locator("#reset").click();
    await expect(app.locator(".wordmark")).toContainText("th0ughts");
    await expect(button("Ayarlar")).toBeVisible();
    assert.equal((await state()).site.theme, "paper");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Demo passed publishing, theme checks, reader moderation, settings, login, backup, setup and reset.",
    );
  } finally {
    await ctx.close();
  }
}
