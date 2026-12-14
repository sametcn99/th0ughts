import { readFileSync } from "node:fs";
// The local preview uses audit files in place. CI downloads the allowlisted files.
export function diagnostics(
  dir: string,
  table: (heads: string[], rows: unknown[][]) => string,
) {
  const missing: string[] = [];
  const read = (name: string, fallback: unknown = []) => {
    try {
      return JSON.parse(readFileSync(dir + name + ".json", "utf8"));
    } catch {
      missing.push(name);
      return fallback;
    }
  };
  const { runs, binary } = read("http", { runs: [], binary: "unavailable" }),
    { weights, scroll, browser } = read("pages", {
      weights: [],
      scroll: [],
      browser: "unavailable",
    }),
    routes = read("routes"),
    mobile = read("mobile", { runs: [], profile: "No samples" });
  const login: {
    variant: string;
    round: number;
    field: number;
    editor: number;
    combinedMs: number;
    first: number;
    firstWire: number;
    transferred: number;
  }[] = read("editor");
  const editor = login.filter((r) => r.variant === "app");
  const feed: {
    manual: boolean;
    target: number;
    nodes: number;
    heap: number;
    focus: boolean;
    found: boolean;
    p95: number;
    loadTasks: number[];
    scrollTasks: number[];
  }[] = read("long-feed");
  const search: {
    count: number;
    round: number;
    mode: string;
    cache: Record<string, number>;
    beforeKiB: number;
    rssKiB: number;
    p95: number;
    times: number[];
  }[] = read("search-scale");
  const incomplete =
    runs.length !== 21 ||
    weights.length !== 5 ||
    scroll.length !== 10 ||
    routes.length !== 18 ||
    mobile.runs.length !== 8 ||
    editor.length !== 6 ||
    new Set(editor.map((r) => r.round)).size !== 6 ||
    feed.length !== 6 ||
    feed.some((r) => !r.focus || !r.found) ||
    [20, 200, 1000].some((n) =>
      [true, false].some(
        (manual) => !feed.some((r) => r.manual === manual && r.target === n),
      ),
    ) ||
    search.length !== 30 ||
    [10000, 100000].some((count) =>
      [1, 2, 3].some((round) =>
        ["cold", "repeat", "unique", "empty", "api"].some(
          (mode) =>
            !search.some(
              (r) =>
                r.count === count &&
                r.round === round &&
                r.mode === mode &&
                r.times.length === (mode === "cold" ? 1 : 60),
            ),
        ),
      ),
    );
  type Run = {
    name: string;
    round: number;
    samples: object[];
    p50: number;
    p95: number;
    p99: number;
    elapsed: number;
    rssKiB: number;
    errors: number;
  };
  type Row = Record<string, number | string>;
  return {
    errors:
      Number(incomplete) +
      runs.reduce(
        (n: number, r: Run) => n + r.errors + Math.abs(r.samples.length - 120),
        0,
      ),
    body: [
      "## SQLite diagnostics",
      ...(incomplete
        ? [
            "**Incomplete diagnostics.** Missing or unreadable inputs · " +
              (missing.join(", ") || "check sample counts and assertions"),
          ]
        : []),
      `Server SHA-256 ${binary}. Chromium ${browser}. The seven HTTP cases use 10,000 posts, 200 photos, three rotating rounds, eight workers and 120 measured responses per case. Timings include the full body. RSS is sampled at the end of each case.`,
      table(
        [
          "Route",
          "Round",
          "Count",
          "Errors",
          "p50 ms",
          "p95 ms",
          "p99 ms",
          "Elapsed ms",
          "RSS KiB",
        ],
        runs.map((r: Run) => [
          r.name,
          r.round + 1,
          r.samples.length,
          r.errors,
          ...[r.p50, r.p95, r.p99, r.elapsed].map((v) => v.toFixed(3)),
          r.rssKiB,
        ]),
      ),
      "### Response sizes at DPR 1",
      table(
        ["Page", "Resource", "Encoded B", "Decoded B"],
        weights.flatMap((w: { path: string; resources: Row[] }) =>
          w.resources.map((r) => [w.path, r.path, r.body, r.decoded]),
        ),
      ),
      "### Incremental feed",
      table(
        ["Posts", "DOM elements", "Height px", "Footer offset px"],
        scroll.map((r: Row) => [r.posts, r.nodes, r.height, r.footer]),
      ),
      "### Route samples at DPR 2",
      "100 posts with two photos. Six fresh contexts per path. Shift is the sum of non-input layout shifts during the observation window. The login field timestamp measures first nonzero width.",
      table(
        [
          "Path",
          "FCP ms",
          "LCP ms",
          "LCP element",
          "Shift",
          "Password ms",
          "Body B",
        ],
        routes.map((r: Row) => [
          r.path,
          r.fcp,
          r.lcp,
          r.element || "—",
          r.cls,
          r.field || "—",
          r.bytes,
        ]),
      ),
      "### Password to composer",
      "Six fresh mobile contexts, 390 × 844, DPR 2, 4× CPU slowdown and 150 ms latency. Combined excludes the artificial network-idle wait between field visibility and submission. Transferred bytes include both navigations and sign-in.",
      table(
        [
          "Round",
          "Field ms",
          "Submit to composer ms",
          "Combined ms",
          "Initial bodies B",
          "Initial wire B",
          "All wire B",
        ],
        editor.map((r) => [
          r.round + 1,
          r.field.toFixed(1),
          r.editor.toFixed(1),
          r.combinedMs.toFixed(1),
          r.first,
          r.firstWire,
          r.transferred,
        ]),
      ),
      "### Long feed",
      "Backscroll on Chromium with 4× CPU slowdown. Heap is a point-in-time reading in bytes. Load tasks cover the interval since the previous sample.",
      table(
        [
          "Mode",
          "Posts",
          "Nodes",
          "Heap B",
          "Frame p95 ms",
          "Long loads",
          "Long scroll tasks",
          "Focus",
          "Find",
        ],
        feed.map((r) => [
          r.manual ? "manual" : "auto",
          r.target,
          r.nodes,
          r.heap,
          r.p95.toFixed(2),
          r.loadTasks.length,
          r.scrollTasks.length,
          r.focus,
          r.found,
        ]),
      ),
      "### Search scale",
      "Three process starts per size. Cold includes first index construction. Other cases have 60 serial requests each. BYPASS counts responses without a cache indicator. RSS is sampled at start and after each group.",
      table(
        [
          "Posts",
          "Round",
          "Query",
          "Samples",
          "HIT",
          "MISS",
          "BYPASS",
          "p95 ms",
          "Start KiB",
          "RSS KiB",
        ],
        search.map((r) => [
          r.count,
          r.round,
          r.mode,
          r.times.length,
          r.cache.HIT,
          r.cache.MISS,
          r.cache.BYPASS,
          r.p95.toFixed(3),
          r.beforeKiB,
          r.rssKiB,
        ]),
      ),
      "### Additional reader samples",
      mobile.profile,
      table(
        ["Run", "LCP ms", "INP ms", "CLS", "Interactions", "JS B"],
        [...mobile.runs, mobile.p75]
          .filter(Boolean)
          .map((r: Row, i: number) => [
            i === 8 ? "p75" : i + 1,
            r.LCP,
            r.INP,
            r.CLS,
            r.interactions,
            r.js,
          ]),
      ),
    ].join("\n\n"),
  };
}
