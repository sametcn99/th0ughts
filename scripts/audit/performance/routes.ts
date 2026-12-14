import { chromium } from "playwright";
import { local, save } from "../common.ts";
await local(100, async (base) => {
  const browser = await chromium.launch();
  const paths = ["/?lang=tr", "/?lang=tr&post=seed-00050", "/login?lang=tr"];
  const headers = [];
  for (const path of paths) {
    const res = await fetch(base + path);
    const selected = [
      "cache-control",
      "content-security-policy",
      "x-frame-options",
      "referrer-policy",
      "x-content-type-options",
      "strict-transport-security",
      "content-encoding",
      "vary",
    ];
    headers.push({
      path,
      status: res.status,
      headers: Object.fromEntries(
        selected.map((k) => [
          k,
          res.headers.get(k)?.replace(/nonce-[^']+/g, "nonce-…") ?? null,
        ]),
      ),
    });
    await res.arrayBuffer();
  }
  save("headers", headers);
  const samples = [];
  try {
    for (let i = 0; i < 6; i++)
      for (const path of paths.slice(i % 3).concat(paths.slice(0, i % 3))) {
        const page = await browser.newPage({
          viewport: { width: 390, height: 844 },
          deviceScaleFactor: 2,
          isMobile: true,
          hasTouch: true,
        });
        const client = await page.context().newCDPSession(page);
        await client.send("Network.enable");
        await client.send("Network.emulateNetworkConditions", {
          offline: false,
          latency: 150,
          downloadThroughput: 200000,
          uploadThroughput: 93750,
        });
        await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await page.addInitScript(() => {
          const data = { lcp: 0, cls: 0, element: "", field: 0 };
          Object.assign(window, { sample: data });
          new PerformanceObserver((list) => {
            for (const e of list.getEntries() as LargestContentfulPaint[]) {
              data.lcp = e.startTime;
              data.element = e.element?.tagName ?? "";
            }
          }).observe({ type: "largest-contentful-paint", buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const shift = entry as PerformanceEntry & {
                hadRecentInput: boolean;
                value: number;
              };
              if (!shift.hadRecentInput) data.cls += shift.value;
            }
          }).observe({ type: "layout-shift", buffered: true });
          const measure = () => {
            if (
              document
                .querySelector("#login")
                ?.shadowRoot?.querySelector("input[type=password]")
                ?.getBoundingClientRect().width
            )
              data.field = performance.now();
            else if (performance.now() < 6000) requestAnimationFrame(measure);
          };
          requestAnimationFrame(measure);
        });
        await page.goto(base + path, { waitUntil: "networkidle" });
        if (path.startsWith("/login"))
          await page.locator("input[type=password]").waitFor();
        await page.waitForTimeout(300);
        const metrics = await page.evaluate(() => ({
          ...(window as unknown as Window & { sample: object }).sample,
          fcp: performance.getEntriesByName("first-contentful-paint")[0]
            ?.startTime,
          bytes: [
            ...performance.getEntriesByType("navigation"),
            ...performance.getEntriesByType("resource"),
          ].reduce(
            (s, e) => s + (e as PerformanceResourceTiming).encodedBodySize,
            0,
          ),
        }));
        samples.push({ path, ...metrics });
        await page.close();
      }
    save("routes", samples);
  } finally {
    await browser.close();
  }
});
