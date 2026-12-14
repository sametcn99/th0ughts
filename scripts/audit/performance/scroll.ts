import { strict as assert } from "node:assert";
import { chromium } from "playwright";
import { local, pct, save } from "../common.ts";
await local(1100, async (base) => {
  const browser = await chromium.launch();
  const samples = [];
  try {
    for (const manual of [false, true]) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await page.addInitScript(() => {
        const tasks: number[] = [];
        Object.assign(window, { tasks });
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) tasks.push(e.duration);
        }).observe({ type: "longtask", buffered: true });
      });
      await page.goto(base + "/?lang=tr");
      if (manual)
        await page
          .locator(".page-mode")
          .evaluate((b: HTMLElement) => b.click());
      const cards = page.locator("[data-post-id]");
      for (let target of [20, 200, 1000]) {
        while ((await cards.count()) < target) {
          const previous = await cards.count();
          if (manual)
            await page
              .locator("a[data-feed-next]")
              .evaluate((el: HTMLElement) => el.click());
          else await cards.last().evaluate((el) => el.scrollIntoView());
          await page.waitForFunction(
            (n) => document.querySelectorAll("[data-post-id]").length > n,
            previous,
          );
        }
        assert.equal(await cards.count(), target);
        const scroll = await page.evaluate(async () => {
          const times: number[] = [];
          let last = performance.now();
          const tasks = (window as unknown as { tasks: number[] }).tasks;
          const loadTasks = tasks.splice(0);
          const articles = document.querySelectorAll("[data-post-id]");
          const bottom =
            articles[Math.floor(articles.length * 0.55)].getBoundingClientRect()
              .top + scrollY;
          for (let i = 0; i < 32; i++) {
            window.scrollTo(0, Math.round(bottom * (1 - i / 31)));
            const t = await new Promise<number>((resolve) =>
              requestAnimationFrame(resolve),
            );
            if (i > 0) times.push(t - last);
            last = t;
          }
          const first = document.querySelector<HTMLElement>(
            "[data-post-id] .byline a",
          )!;
          first.focus();
          const focus = document.activeElement === first;
          window.getSelection()?.removeAllRanges();
          const found = (
            window as unknown as {
              find: (
                s: string,
                caseSensitive: boolean,
                backwards: boolean,
                wrap: boolean,
              ) => boolean;
            }
          ).find("Field note 1099", false, false, true);
          return {
            nodes: document.querySelectorAll("*").length,
            focus,
            found,
            loadTasks,
            scrollTasks: tasks.splice(0),
            times,
          };
        });
        assert(scroll.found && scroll.focus);
        assert.equal(await cards.count(), target);
        const heap = await cdp.send("Runtime.getHeapUsage");
        samples.push({
          manual,
          target,
          ...scroll,
          p95: pct(scroll.times, 95),
          heap: heap.usedSize,
        });
      }
      await page.close();
    }
    save("long-feed", samples);
  } finally {
    await browser.close();
  }
});
