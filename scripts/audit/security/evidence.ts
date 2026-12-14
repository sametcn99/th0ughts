import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { requireReleaseChecks } from "./requirements.ts";
import { withServices } from "./services.ts";
import { local, save } from "../common.ts";

// Only retain test identifiers, verdicts and selected response metadata.
Object.assign(process.env, {
  GOPROXY: "off",
  GOSUMDB: "off",
  CARGO_NET_OFFLINE: "true",
  GOFLAGS: "-tags=nativekv",
  GOTOOLCHAIN: "local",
});
const cmd = (bin: string, ...args: string[]) =>
  execFileSync(bin, args, {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const release = process.argv.includes("--candidate");
const binary = resolve(
  release ? "bin/release/th0ughts-linux-amd64" : ".audit/bin/security-app",
);
const version = readFileSync("updates/VERSION", "utf8").trim();
const revision = cmd("git", "rev-parse", "HEAD");
const dirty = !!cmd("git", "status", "--porcelain");
const started = new Date().toISOString();
cmd("go", "mod", "verify");
if (!release) cmd("go", "build", "-o", binary, "./cmd/th0ughts");
if (cmd(binary, "version") !== version) throw Error("Version mismatch");
process.env.TEST_BINARY = binary;
const sha256 = createHash("sha256").update(readFileSync(binary)).digest("hex");
const tests: { name: string; status: string; pkg: string }[] = [];
let recovery: string | undefined;
let drill:
  { posts: number; bytes: number; ageMs: number; removed: boolean } | undefined;
const suite = (env: NodeJS.ProcessEnv) => {
  const result = spawnSync(
    "go",
    ["test", "-p", "1", "-race", "-count=1", "-json", "./..."],
    { env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
  );
  if (result.status !== 0) {
    const failures = result.stdout?.split("\n").flatMap((line) => {
      try {
        const row = JSON.parse(line);
        return row.Action === "fail" ? [row.Test || row.Package] : [];
      } catch {
        return [];
      }
    });
    throw Error(
      "Go suite failed: " +
        (failures?.join(", ") || "check build and test environment"),
    );
  }
  return result.stdout.trim();
};
const output =
  release || process.argv.includes("--services")
    ? await withServices(suite, release)
    : suite(process.env);
for (const line of output.split("\n")) {
  const r = JSON.parse(line);
  if (!r.Test) continue;
  if (
    r.Test === "TestEncryptedRecoveryDrill" &&
    r.Output?.includes("recovery drill including checks")
  ) {
    recovery = r.Output.match(/checks: ([\d.]+(?:µs|ms|s))/)?.[1];
    const data = r.Output.match(
      /posts=(\d+) bytes=(\d+) age_ms=(\d+) removed=true/,
    );
    if (data)
      drill = {
        posts: +data[1],
        bytes: +data[2],
        ageMs: +data[3],
        removed: true,
      };
  }
  if (["skip", "pass"].includes(r.Action))
    tests.push({
      name: r.Test,
      status: r.Action,
      pkg: r.Package.split("/").at(-1),
    });
}
type Suite = {
  suites?: Suite[];
  specs?: {
    title: string;
    file: string;
    ok: boolean;
    tests: { results: { status: string }[] }[];
  }[];
};
const browser = JSON.parse(
  cmd(
    process.execPath,
    "node_modules/@playwright/test/cli.js",
    "test",
    "--output=.audit/tmp/security-playwright",
    "--reporter=json",
  ),
);
function rows(s: Suite): { name: string; file: string; passed: boolean }[] {
  return [
    ...(s.specs ?? []).map((x) => ({
      name: x.title,
      file: x.file,
      passed:
        x.ok && x.tests.some((t) => t.results.at(-1)?.status === "passed"),
    })),
    ...(s.suites ?? []).flatMap(rows),
  ];
}
const specs = rows(browser);
if (
  !specs.length ||
  specs.some((s) => !s.passed) ||
  !drill ||
  !tests.length ||
  browser.stats.unexpected ||
  browser.stats.flaky
)
  throw Error("Review test evidence");
if (release) requireReleaseChecks({ tests, specs });
const headers: {
  path: string;
  status: number;
  cache: string;
  frame: string;
  referrer: string;
  mime: string;
  csp: string;
  hsts: string;
}[] = [];
await local(
  0,
  async (base) => {
    for (const path of [
      "/?lang=tr",
      "/?lang=en",
      "/login?lang=tr",
      "/login?lang=en",
    ]) {
      const r = await fetch(base + path, { redirect: "error" });
      const h = (key: string) => r.headers.get(key) ?? "—";
      await r.arrayBuffer();
      headers.push({
        path,
        status: r.status,
        cache: h("cache-control"),
        frame: h("x-frame-options"),
        referrer: h("referrer-policy"),
        mime: h("x-content-type-options"),
        csp: h("content-security-policy").replace(/nonce-[^']+/g, "nonce-…"),
        hsts: h("strict-transport-security"),
      });
    }
  },
  { binary },
);
const compose = readdirSync("deploy")
  .filter((n) => /^compose\..+\.yaml$/.test(n))
  .sort()
  .map((file) => {
    // These are declarations in the checked-in app block, not live container settings.
    const block =
      readFileSync("deploy/" + file, "utf8")
        .split(/^  app:\s*$/m)[1]
        ?.split(/^(?:  \S|\S)/m)[0] ?? "";
    return {
      file,
      ro: /^    read_only: true$/m.test(block),
      drop: block.includes("cap_drop: [ALL]"),
      priv: block.includes("no-new-privileges:true"),
      port: block.includes("127.0.0.1:8080}:8080")
        ? "Loopback"
        : block.includes("expose:")
          ? "İç port"
          : "İncele",
    };
  });
const workflows = readdirSync(".github/workflows")
  .filter((n) => /\.ya?ml$/.test(n))
  .sort()
  .map((file) => {
    const uses = Array.from(
      readFileSync(".github/workflows/" + file, "utf8").matchAll(
        /^\s*(?:- )?uses:\s*([^\s#]+)/gm,
      ),
      (m) => m[1],
    ).filter((x) => !x.startsWith("./"));
    return {
      file,
      count: uses.length,
      pinned: uses.filter((x) => /@[0-9a-f]{40}$/i.test(x)).length,
    };
  });
save("security", {
  started,
  finished: new Date(),
  version,
  revision,
  dirty,
  sha256,
  go: cmd("go", "version"),
  tests,
  specs,
  recovery,
  drill,
  locks: Object.fromEntries(
    ["go.mod", "go.sum", "native/Cargo.lock", "bun.lock"].map((f) => [
      f,
      createHash("sha256").update(readFileSync(f)).digest("hex"),
    ]),
  ),
  headers,
  compose,
  workflows,
});
console.log(
  version,
  tests.length,
  "Go records,",
  specs.length,
  "Chromium scenarios,",
  headers.length,
  "responses",
);
