// Orchestrate the existing Go, Python and browser workloads on disposable instances.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { availableParallelism, cpus, release } from "node:os";
import { once } from "node:events";
import { createInterface } from "node:readline";

process.chdir(resolve(import.meta.dirname, "../.."));
process.umask(0o077);
const [driver, profile, flag] = process.argv.slice(2);
const smoke = flag === "--smoke";
if (
  !["sqlite", "redb", "lmdb", "postgres", "storage"].includes(driver) ||
  !(driver === "storage"
    ? profile === "store"
    : ["heavy", "steady"].includes(profile))
)
  throw Error("Expected storage store or DRIVER heavy|steady");
const ci = process.env.GITHUB_ACTIONS === "true";
if (ci && smoke) throw Error("Short runs are local only");
if (!ci && driver === "postgres")
  throw Error("PostgreSQL requires the dedicated workflow service");
const root = resolve(smoke ? ".audit/smoke" : ".audit/release");
mkdirSync(root, { recursive: true });
const dir = mkdtempSync(root + "/instance-");
const file = root + "/" + driver + "-" + profile + ".json";
const command = (exe: string, ...args: string[]) =>
  execFileSync(exe, args, { encoding: "utf8" }).trim();
const env: NodeJS.ProcessEnv = { ...process.env, TMPDIR: dir };
for (const key of Object.keys(env))
  if (key.startsWith("TH0UGHTS_") || (!ci && key.startsWith("TEST_")))
    delete env[key];
const meta = {
  driver,
  profile,
  smoke,
  version: readFileSync("updates/VERSION", "utf8").trim(),
  commit: command("git", "rev-parse", "HEAD"),
  date: new Date().toISOString(),
  os: release(),
  cpu: cpus()[0].model,
  cores: availableParallelism(),
  node: process.version,
  go: command("go", "version"),
  rust: command("rustc", "--version"),
};
const results: Record<string, unknown> = {};
const failures: string[] = [];
const save = () =>
  writeFileSync(
    file,
    JSON.stringify({ meta, results, failures }, null, 2) + "\n",
  );
function step(name: string, bin: string, args: string[], output?: string) {
  console.log(driver, profile, name);
  const result = spawnSync(bin, args, {
    encoding: "utf8",
    env,
    timeout: 1500000,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0)
    failures.push(name + " (exit " + (result.status ?? "timeout/error") + ")");
  try {
    const raw = output ? readFileSync(output, "utf8") : result.stdout;
    if (name === "store") {
      results.store = raw
        .split("\n")
        .filter((s) => s.startsWith("BenchmarkStore/") && s.includes("ns/op"));
    } else if (name === "contracts") {
      results.contracts = raw
        .split("\n")
        .filter((s) =>
          /--- (PASS|SKIP|FAIL): Test(Drivers|PublishingMatrix)\//.test(s),
        )
        .map((s) => s.trim());
    } else results[name] = JSON.parse(raw);
  } catch {
    failures.push(name + " missing output");
  }
  save();
}
async function serve(data: string, key: string, round: number) {
  const bin = resolve(".audit/bin/release-app");
  const proc = spawn(bin, ["-listen", "127.0.0.1:0", "-data", data, "serve"], {
    env: {
      PATH: env.PATH,
      TMPDIR: dir,
      TH0UGHTS_MASTER_KEY: key,
      GOMAXPROCS: "2",
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  const exit = once(proc, "close");
  try {
    for await (const line of createInterface({ input: proc.stderr })) {
      const port = line.match(/^Listening on 127\.0\.0\.1:(\d+)$/)?.[1];
      if (!port) continue;
      const base = "http://127.0.0.1:" + port;
      if (profile === "heavy")
        step("burst" + round, ".audit/bin/scale", [
          "-port",
          port,
          "-burst",
          "10000",
        ]);
      else
        step(
          "sustained",
          "python3",
          [
            "scripts/benchmark.py",
            base,
            data + "/bench-token",
            "--warmup",
            smoke ? "2" : "120",
            "--duration",
            smoke ? "10" : "900",
            "--output",
            dir + "/sustained.json",
          ],
          dir + "/sustained.json",
        );
      results["peakKiB" + round] = Number(
        readFileSync("/proc/" + proc.pid + "/status", "utf8").match(
          /^VmHWM:\s+(\d+)/m,
        )?.[1],
      );
      if (round === 1)
        step(
          "mobile",
          process.execPath,
          ["scripts/mobile-vitals.mjs", base, dir + "/mobile.json"],
          dir + "/mobile.json",
        );
      return;
    }
    throw Error("Server did not start");
  } finally {
    proc.kill();
    await exit;
  }
}
try {
  save();
  if (driver === "storage") {
    step("contracts", "go", [
      "test",
      "-tags=nativekv",
      "-count=1",
      "./storage",
      "./feed",
      "-run",
      "^(TestDrivers|TestPublishingMatrix)$",
      "-v",
    ]);
    step("store", "go", [
      "test",
      "-tags=nativekv",
      "./storage",
      "-run",
      "^$",
      "-bench",
      "^BenchmarkStore$",
      "-benchtime=100x",
      "-count=3",
      "-benchmem",
    ]);
  } else {
    const key = randomBytes(32).toString("hex");
    const data = dir + "/data";
    results.hash = createHash("sha256")
      .update(readFileSync(".audit/bin/release-app"))
      .digest("hex");
    const args = [
      "-data",
      data,
      "-driver",
      driver,
      "-posts",
      "10000",
      "-image",
      "scripts/fixtures/great-wave.jpg",
      "-image-every",
      profile === "heavy" ? "2" : "50",
    ];
    if (driver === "postgres")
      args.push(
        "-address",
        "postgres://postgres@127.0.0.1:5432/postgres?sslmode=disable",
      );
    const seed = spawnSync(".audit/bin/release-seed", args, {
      env: { ...env, TH0UGHTS_MASTER_KEY: key },
      timeout: 900000,
    });
    if (seed.status !== 0) throw Error("Seed failed");
    for (let n = 1; n <= (profile === "heavy" ? 3 : 1); n++) {
      rmSync(data + "/thumbnails", { recursive: true, force: true });
      await serve(data, key, n);
    }
  }
} catch (e) {
  failures.push("Incomplete execution");
  throw e;
} finally {
  save();
  rmSync(dir, { recursive: true, force: true });
}
if (failures.length) {
  console.error(failures);
  process.exitCode = 1;
}
