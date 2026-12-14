import { diagnostics } from "./diagnostics.ts";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
process.chdir(resolve(import.meta.dirname, "../.."));
const smoke = process.argv.includes("--smoke");
const dir = smoke ? ".audit/smoke/" : ".audit/release/";
mkdirSync(dir, { recursive: true });
const sha = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const version = readFileSync("updates/VERSION", "utf8").trim();
const env = process.env;
const drivers = ["sqlite", "redb", "lmdb", "postgres"];
const stores = [...drivers, "mysql", "mariadb", "mongodb", "json", "json-dir"];
const problems: string[] = [],
  sections: string[] = [];
const clean = (x: unknown) => String(x ?? "—").replace(/[|<>\r\n`]/g, " ");
const line = (...cells: unknown[]) =>
  "| " + cells.map(clean).join(" | ") + " |";
function table(columns: string[], rows: unknown[][]) {
  return [
    line(...columns),
    line(...columns.map(() => "---")),
    ...rows.map((r) => line(...r)),
  ].join("\n");
}
const status: unknown[][] = [];
const hosts: unknown[][] = [];
type Burst = {
  Requests: number;
  Errors: number;
  CacheMisses: number;
  BodyBytes: number;
  Seconds: number;
  P50ms: number;
  P95ms: number;
  P99ms: number;
};
type RecordSet = {
  hash?: string;
  store?: string[];
  contracts?: string[];
  mobile?: {
    browser: string;
    profile: string;
    runs: {
      LCP: number;
      CLS?: number;
      INP?: number;
      interactions: number;
      js: number;
    }[];
    p75: { LCP: number; CLS: number; INP: number };
  };
  sustained?: {
    warmup: number;
    seconds: number;
    elapsed_seconds: number;
    read_rps: number;
    cache: Record<string, number>;
    cold: Record<string, { ms: number; ok: boolean }>;
    latency: Record<string, { count: number; p95_ms: number; p99_ms: number }>;
    errors: Record<string, number>;
  };
  [key: `burst${number}`]: Record<string, Burst>;
  [key: `peakKiB${number}`]: number;
};
function load(id: string): RecordSet | undefined {
  try {
    const {
      meta: m,
      results,
      failures,
    } = JSON.parse(readFileSync(dir + id + ".json", "utf8"));
    if (
      m.commit !== sha ||
      m.version !== version ||
      m.smoke !== smoke ||
      m.driver + "-" + m.profile !== id
    )
      throw Error();
    hosts.push([
      id,
      m.date,
      m.cpu,
      m.cores,
      m.os,
      m.go,
      m.rust,
      m.node,
      results.hash,
    ]);
    for (const f of failures) problems.push(id + " · " + f);
    return results;
  } catch {
    problems.push(id + " · missing, invalid or different revision");
    return;
  }
}
const summary: unknown[][] = [];
const tasks = [
  "cold_timeline",
  "cold_thumbnails",
  "mixed_64",
  "uncached_search",
  "deep_cursor",
  "warm_timeline_burst",
  "two_photo_visits",
];
for (const id of [
  "storage-store",
  ...drivers.flatMap((d) => [d + "-heavy", d + "-steady"]),
]) {
  if (smoke && id.startsWith("postgres-")) {
    status.push([id, "EXCLUDED", "Dedicated workflow database only"]);
    continue;
  }
  const before = problems.length;
  const data = load(id);
  const issue = (s: string) => problems.push(id + " · " + s);
  if (data) {
    sections.push("## " + id);
    if (id === "storage-store") {
      const rows: unknown[][] = [];
      for (const driver of stores) {
        if (
          smoke &&
          ["postgres", "mysql", "mariadb", "mongodb"].includes(driver)
        )
          continue;
        for (const test of ["TestDrivers", "TestPublishingMatrix"])
          if (
            !data.contracts?.some((x) =>
              x.includes("PASS: " + test + "/" + driver + " "),
            )
          )
            issue(test + "/" + driver + " missing or skipped");
        for (const op of ["page20", "update"]) {
          const readings = (data.store ?? [])
            .filter((x) =>
              x.startsWith("BenchmarkStore/" + driver + "/" + op + "-"),
            )
            .map((x) => x.trim().split(/\s+/));
          if (
            readings.length !== 3 ||
            readings.some((x) => x[1] !== "100" || !Number.isFinite(+x[2]))
          )
            issue(driver + " " + op + " needs three 100x samples");
          const median =
            readings.length === 3
              ? readings.map((x) => +x[2]).sort((a, b) => a - b)[1] / 1000
              : undefined;
          rows.push([
            driver,
            op,
            median,
            ...readings.map((x) => +x[2] / 1000),
            ...Array(Math.max(0, 3 - readings.length)).fill("—"),
          ]);
        }
      }
      sections.push(
        "500 records per store. Each value is the mean time per operation in µs for 100 iterations. The middle of three means is the median.",
        table(
          ["Driver", "Operation", "Median", "Run 1", "Run 2", "Run 3"],
          rows,
        ),
        "### Contracts and individual allocation results",
        "\n~~~text\n" +
          [...(data.contracts ?? []), ...(data.store ?? [])].join("\n") +
          "\n~~~",
      );
    } else {
      if (id.endsWith("heavy")) {
        const rows: unknown[][] = [];
        for (let n = 1; n <= 3; n++)
          for (const name of tasks) {
            const b = data[`burst${n}`]?.[name];
            if (!b) {
              issue("missing " + name + " run " + n);
              continue;
            }
            if (b.Errors || !b.Requests)
              issue(name + " run " + n + " errors " + b.Errors);
            rows.push([
              n,
              name,
              b.Requests,
              b.Errors,
              b.CacheMisses,
              b.BodyBytes,
              b.Seconds.toFixed(4),
              b.P50ms,
              b.P95ms,
              b.P99ms,
              data[`peakKiB${n}`],
            ]);
          }
        sections.push(
          "5,000 photos. Three server starts with empty thumbnail caches. One two_photo_visits sample includes the page and two images. Peak RSS is the server high-water mark in KiB for the whole round, excluding external databases.",
          table(
            [
              "Run",
              "Scenario",
              "Samples",
              "Errors",
              "Misses",
              "Body B",
              "Seconds",
              "p50 ms",
              "p95 ms",
              "p99 ms",
              "Peak KiB",
            ],
            rows,
          ),
        );
      } else {
        const s = data.sustained;
        if (!s) issue("missing sustained workload");
        else {
          if (!smoke && (s.seconds !== 900 || s.warmup !== 120))
            issue("unexpected duration");
          const rows: unknown[][] = [];
          for (const kind of [
            "feed",
            "post",
            "search",
            "rss",
            "markdown",
            "write",
          ]) {
            const v = s.latency[kind],
              cold = s.cold[kind],
              budget = kind === "search" ? 400 : kind === "write" ? 500 : 200;
            if (
              !v ||
              s.errors[kind] ||
              v.p95_ms > budget ||
              (kind !== "write" && !cold?.ok)
            )
              issue(kind + " incomplete, errors or over budget");
            rows.push([
              kind,
              cold?.ms,
              cold?.ok,
              v?.count,
              s.errors[kind] ?? 0,
              v?.p95_ms,
              v?.p99_ms,
              budget,
            ]);
          }
          sections.push(
            `200 photos · ${s.warmup} s warmup · ${s.seconds} s measured (${s.elapsed_seconds} s elapsed) · ${s.read_rps} reads/s · one publication change every 5 s · peak server RSS ${data.peakKiB1} KiB. Cache counts ${JSON.stringify(s.cache)}.`,
            table(
              [
                "Route",
                "Cold ms",
                "Cold OK",
                "Samples",
                "Errors",
                "p95 ms",
                "p99 ms",
                "p95 limit ms",
              ],
              rows,
            ),
          );
        }
      }
      const m = data.mobile;
      if (!m || m.runs.length !== 8) issue("expected eight mobile samples");
      if (m) {
        summary.push([
          id,
          m.p75.LCP,
          m.p75.INP,
          m.p75.CLS,
          Math.max(...m.runs.map((r) => r.js)),
        ]);
        sections.push(
          "### Chromium " + m.browser,
          m.profile +
            ". Missing values are shown as dashes. The harness substitutes 16 ms for sub-threshold interactions and 0 for an unreported CLS when calculating p75.",
          table(
            ["Run", "LCP ms", "INP ms", "CLS", "Interactions", "JS bytes"],
            m.runs.map((r, i) => [
              i + 1,
              r.LCP,
              r.INP,
              r.CLS,
              r.interactions,
              r.js,
            ]),
          ),
        );
      }
    }
  }
  status.push([
    id,
    problems.length === before ? "PASS" : data ? "CHECK" : "MISSING",
    problems
      .slice(before)
      .map((p) => p.slice(id.length + 3))
      .join(" / ") || "—",
  ]);
}
try {
  const d = diagnostics(smoke ? ".audit/raw/" : dir, table);
  sections.push(d.body);
  if (d.errors) problems.push("SQLite diagnostic errors");
  status.push([
    "sqlite-diagnostics",
    d.errors ? "CHECK" : "PASS",
    d.errors + " request errors or missing samples",
  ]);
} catch {
  problems.push("SQLite diagnostics missing");
  status.push([
    "sqlite-diagnostics",
    "MISSING",
    "Run all five audit performance scripts",
  ]);
}
for (const key of ["STORAGE_STATUS", "HTTP_STATUS"])
  if (env[key] && env[key] !== "success") problems.push(key + " " + env[key]);
const title = smoke ? "Local benchmark rehearsal" : "Release benchmarks";
const output = [
  "# th0ughts · " + clean(version) + " · " + title,
  "**" +
    (problems.length ? "INCOMPLETE / CHECK RESULTS" : "PASS") +
    "** · " +
    clean(env.GITHUB_REF_NAME ?? "local") +
    " · " +
    sha +
    " · " +
    new Date().toISOString(),
  env.GITHUB_ACTIONS
    ? `[Workflow run](${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}) · storage ${env.STORAGE_STATUS} · HTTP ${env.HTTP_STATUS}`
    : "Local process. No GitHub run.",
  smoke
    ? "Short sustained test (10 s, 2 s warmup). PostgreSQL, MySQL, MariaDB and MongoDB are excluded. PASS covers only the local subset."
    : "Nine storage engines and four HTTP engines. Each HTTP fixture has 10,000 posts. The server uses GOMAXPROCS=2. Hosted CPU, filesystem and network scheduling vary between jobs. Compare trends across multiple releases.",
  table(["Suite", "Status", "Exceptions"], status),
  "## Mobile p75",
  "Budgets are 2,500 ms LCP, 200 ms INP, 0.1 CLS and 100 KiB of encoded JavaScript per run.",
  table(["Fixture", "LCP ms", "INP ms", "CLS", "Max JS bytes"], summary),
  ...sections,
  "## Reproduction context",
  "Storage uses PostgreSQL 18, MySQL 8.4, MariaDB 11.8 and MongoDB 8 in the workflow. Server SHA-256 identifies the nativekv build from the tested source.",
  table(
    [
      "Suite",
      "UTC",
      "CPU",
      "Cores",
      "Kernel",
      "Go",
      "Rust",
      "Node",
      "Server SHA-256",
    ],
    hosts,
  ),
].join("\n\n");
writeFileSync(dir + "benchmarks.md", output + "\n");
if (problems.length) process.exitCode = 1;
