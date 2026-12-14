import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { cpus, arch, platform } from "node:os";
import { app, save } from "../common.ts";
const steps: Record<string, number | null> = {};
function check(log: string, command: string, ...args: string[]) {
  const fd = openSync(".audit/raw/" + log, "w");
  try {
    const r = spawnSync(command, args, { stdio: ["ignore", fd, "inherit"] });
    steps[log] = r.status;
    if (r.status !== 0) throw r.error ?? Error("Check failed: " + log);
  } finally {
    closeSync(fd);
  }
}
const version = (bin: string, ...args: string[]) =>
  execFileSync(bin, args, { encoding: "utf8" }).trim();
check("install.log", "bun", "install", "--frozen-lockfile", "--offline");
check("app.log", "go", "build", "-o", app, "./cmd/th0ughts");
check(
  "seed.log",
  "go",
  "build",
  "-o",
  ".audit/bin/seed",
  "./scripts/benchseed",
);
process.env.TEST_BINARY = app;
check("modules.log", "go", "mod", "verify");
check("vet.log", "go", "vet", "./...");
check("i18n.log", "bun", "run", "check:i18n");
check("go.jsonl", "go", "test", "-race", "-count=1", "-json", "./...");
check(
  "browser.json",
  "node",
  "node_modules/@playwright/test/cli.js",
  "test",
  "--output=.audit/tmp/playwright",
  "--reporter=json",
);
save("baseline", {
  version: version(app, "version"),
  revision: version("git", "rev-parse", "HEAD"),
  date: new Date(),
  cpu: cpus()[0].model,
  platform: platform() + " " + arch(),
  go: version("go", "version"),
  bun: version("bun", "--version"),
  node: process.version,
  steps,
});
