import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { local, save } from "../common.ts";
const runs: object[] = [];
const browser = await chromium.launch();
try {
  for (const variant of ["before", "compact", "app"]) {
    const binary = ".audit/bin/" + variant;
    if (variant !== "app" && !existsSync(binary)) continue;
    await local(
      0,
      async (base, key) => {
        const password = randomBytes(24).toString("hex");
        const setup = await browser.newContext({ baseURL: base });
        for (const [op, data] of [
          ["bootstrap", { master: key }],
          ["setup", { password }],
        ] as const)
          await setup.request.post("/auth/" + op, {
            data,
            failOnStatusCode: true,
          });
        await setup.close();
        for (let round = 0; round < 6; round++) {
          const page = await browser.newPage({
            viewport: { width: 390, height: 844 },
            deviceScaleFactor: 2,
            isMobile: true,
            hasTouch: true,
          });
          const cdp = await page.context().newCDPSession(page);
          let transferred = 0;
          cdp.on("Network.loadingFinished", (e) => {
            transferred += e.encodedDataLength;
          });
          await cdp.send("Network.enable");
          await cdp.send("Network.emulateNetworkConditions", {
            offline: false,
            latency: 150,
            downloadThroughput: 200000,
            uploadThroughput: 93750,
          });
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
          const navBytes = () =>
            page.evaluate(() =>
              [
                ...performance.getEntriesByType("navigation"),
                ...performance.getEntriesByType("resource"),
              ].reduce(
                (sum, item) =>
                  sum + (item as PerformanceResourceTiming).encodedBodySize,
                0,
              ),
            );
          // Locator polling can quantize a 1s result in 500ms steps. Timestamp
          // the first rendered frame inside each document instead.
          await page.addInitScript(() => {
            const login = location.pathname === "/login";
            const watch = () => {
              const host = document.querySelector(
                login ? "#login" : "#composer",
              );
              const control = host?.shadowRoot?.querySelector(
                login ? "input[type=password]" : "textarea",
              );
              if (control?.getBoundingClientRect().width) {
                performance.mark("control-ready");
              } else requestAnimationFrame(watch);
            };
            requestAnimationFrame(watch);
          });
          const ready = async () => {
            await page.waitForFunction(
              () => performance.getEntriesByName("control-ready").length > 0,
            );
            return page.evaluate(() => ({
              origin: performance.timeOrigin,
              elapsed:
                performance.getEntriesByName("control-ready")[0].startTime,
            }));
          };
          await page.goto(base + "/login?lang=tr", { waitUntil: "commit" });
          const input = page.locator("#login input[type=password]");
          await input.waitFor();
          const field = (await ready()).elapsed;
          await page.waitForLoadState("networkidle");
          const first = await navBytes();
          const firstWire = transferred;
          const submit = await page.evaluate(
            () => performance.timeOrigin + performance.now(),
          );
          await input.fill(password);
          await page.locator("#login form button").first().click();
          await page.locator("#composer textarea").waitFor();
          const composer = await ready();
          const editor = composer.origin + composer.elapsed - submit;
          await page.waitForLoadState("networkidle");
          const navigated = await navBytes();
          runs.push({
            variant,
            round,
            field,
            editor,
            combinedMs: field + editor,
            first,
            navigated,
            firstWire,
            transferred,
          });
          await page.close();
        }
      },
      { binary },
    );
    save("editor", runs);
  }
} finally {
  await browser.close();
}
