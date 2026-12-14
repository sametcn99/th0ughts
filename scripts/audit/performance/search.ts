import { readFileSync } from "node:fs";
import { local, pct, save } from "../common.ts";
const rows: object[] = [];
for (const count of [10000, 100000]) {
  await local(
    count,
    async (base, _, pid, round) => {
      const rss = () =>
        Number(
          readFileSync("/proc/" + pid + "/status", "utf8").match(
            /^VmRSS:\s+(\d+)/m,
          )?.[1],
        );
      const before = rss();
      for (const [mode, n] of [
        ["cold", 1],
        ["repeat", 60],
        ["unique", 60],
        ["empty", 60],
        ["api", 60],
      ] as const) {
        const times: number[] = [];
        const cache: Record<string, number> = { HIT: 0, MISS: 0, BYPASS: 0 };
        for (let i = 0; i < n; i++) {
          const q =
            mode === "unique"
              ? "Field note " + (count - 1 - i)
              : mode === "empty"
                ? "nothing" + i
                : "gardens";
          const path =
            mode === "api"
              ? "/api/v1/list_posts?input=" +
                encodeURIComponent(
                  JSON.stringify({ search: q, lang: "en", limit: 20 }),
                )
              : "/?lang=en&q=" + encodeURIComponent(q);
          const t = performance.now();
          const res = await fetch(base + path);
          const body = await res.text();
          times.push(performance.now() - t);
          if (
            !res.ok ||
            !body ||
            (mode === "empty"
              ? !body.includes('class="empty"')
              : !body.includes("Field note"))
          )
            throw Error(mode + " failed " + res.status);
          cache[res.headers.get("x-cache") ?? "BYPASS"]++;
        }
        rows.push({
          count,
          round,
          mode,
          cache,
          beforeKiB: before,
          rssKiB: rss(),
          p95: pct(times, 95),
          times,
        });
      }
      console.log(count, round);
      save("search-scale", rows);
    },
    { rounds: 3, imageEvery: 100001 },
  );
}
