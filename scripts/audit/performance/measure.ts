import { get } from "node:http";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { local, pct, save } from "../common.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

await local(10000, async (base, _, pid) => {
  const routes: Record<string, (i: number) => string> = {
    timeline: () => "/?lang=tr",
    post: (i) => "/?lang=tr&post=seed-" + String(9000 + i).padStart(5, "0"),
    repeated: () => "/?lang=tr&q=garden",
    varied: (i) => "/?lang=tr&q=Group%20" + (i % 127),
    empty: (i) => "/?lang=tr&q=zeytin" + i,
    rss: () => "/feed.xml?lang=tr",
    md: () => "/feed.md?lang=en",
  };
  function sample(path: string) {
    const start = performance.now();
    return new Promise<{ ms: number; bytes: number; status: number }>(
      (resolve, reject) => {
        const request = get(
          base + path,
          { headers: { "Accept-Encoding": "gzip" }, timeout: 15000 },
          (res) => {
            let bytes = 0;
            res.on("data", (chunk) => (bytes += chunk.length));
            res.on("end", () =>
              resolve({
                ms: performance.now() - start,
                bytes,
                status: res.statusCode!,
              }),
            );
            res.on("error", reject);
          },
        )
          .on("timeout", () => request.destroy(Error("Timeout")))
          .on("error", reject);
      },
    );
  }
  const runs = [];
  const rss = () =>
    Number(
      readFileSync("/proc/" + pid + "/status", "utf8").match(
        /^VmRSS:\s+(\d+)/m,
      )?.[1],
    );
  for (let round = 0; round < 3; round++) {
    const keys = Object.keys(routes);
    for (const name of keys.slice(round * 2).concat(keys.slice(0, round * 2))) {
      const route = routes[name];
      const warm = await sample(route(800));
      const samples: Awaited<ReturnType<typeof sample>>[] = [];
      let i = 0;
      const start = performance.now();
      await Promise.all(
        Array.from({ length: 8 }, async () => {
          while (i < 120) samples.push(await sample(route(120 * round + i++)));
        }),
      );
      const elapsed = performance.now() - start;
      const times = samples.map((s) => s.ms);
      runs.push({
        round,
        name,
        warm,
        samples,
        elapsed,
        rssKiB: rss(),
        errors: samples.filter((s) => s.status !== 200 || !s.bytes).length,
        p50: pct(times, 50),
        p95: pct(times, 95),
        p99: pct(times, 99),
      });
    }
  }
  save("http", {
    runs,
    binary: createHash("sha256")
      .update(readFileSync(".audit/bin/app"))
      .digest("hex"),
  });
  const browser = await chromium.launch();
  try {
    const scroll = [];
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await page.goto(base + "/?lang=tr");
    for (let n = 1; n <= 10; n++) {
      await page.waitForFunction(
        (n) => document.querySelectorAll("[data-post-id]").length >= 20 * n,
        n,
      );
      const info = await page.evaluate(() => ({
        posts: document.querySelectorAll("[data-post-id]").length,
        nodes: document.querySelectorAll("*").length,
        height: document.documentElement.scrollHeight,
        footer: document.querySelector("footer")?.getBoundingClientRect().top,
      }));
      scroll.push(info);
      if (n < 10)
        await page.locator("[data-post-id]").last().scrollIntoViewIfNeeded();
    }
    await page.close();
    const weights = [];
    for (const path of [
      "/?lang=tr",
      "/login?lang=tr",
      "/?lang=tr&post=seed-09950",
      "/?lang=tr&q=zeytin",
      "/feed.xml?lang=tr",
    ]) {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
      });
      await p.goto(base + path, { waitUntil: "networkidle" });
      weights.push({
        path,
        ...(await p.evaluate(() => {
          const entries = [
            ...performance.getEntriesByType("navigation"),
            ...performance.getEntriesByType("resource"),
          ] as PerformanceResourceTiming[];
          return {
            resources: entries.map((r) => ({
              path: new URL(r.name).pathname,
              body: r.encodedBodySize,
              decoded: r.decodedBodySize,
            })),
            total: entries.reduce((n, r) => n + r.encodedBodySize, 0),
            js: entries
              .filter((r) => new URL(r.name).pathname.endsWith(".js"))
              .reduce((n, r) => n + r.encodedBodySize, 0),
          };
        })),
      });
      await p.close();
    }
    save("pages", { scroll, weights, browser: browser.version() });
  } finally {
    await browser.close();
  }
  // Reuse the repository's eight-run profile so that the budgets have identical definitions.
  execFileSync(
    "node",
    ["scripts/mobile-vitals.mjs", base, ".audit/raw/mobile.json"],
    { stdio: "inherit" },
  );
});
