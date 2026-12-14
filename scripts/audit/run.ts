import { execFileSync } from "node:child_process";
import "./common.ts";
const mode = process.argv[2] ?? "all";
if (!["all", "reports", "smoke"].includes(mode))
  throw Error("Use all, reports or smoke");
function run(script: string, ...args: string[]) {
  execFileSync(process.execPath, ["scripts/" + script + ".ts", ...args], {
    stdio: "inherit",
  });
}
if (mode === "all") {
  run("audit/checks/baseline");
  run("audit/ui/review");
  run("audit/performance/measure");
  run("audit/performance/routes");
  run("audit/performance/editor");
  run("audit/performance/scroll");
  run("audit/performance/search");
}
if (mode === "smoke") {
  // The native archive is built with the existing repository helper.
  execFileSync("bash", ["scripts/build-native.sh"], { stdio: "inherit" });
  for (const [binary, path] of [
    ["release-app", "cmd/th0ughts"],
    ["release-seed", "scripts/benchseed"],
    ["scale", "scripts/scalebench"],
  ]) {
    execFileSync(
      "go",
      ["build", "-tags=nativekv", "-o", ".audit/bin/" + binary, "./" + path],
      { stdio: "inherit" },
    );
  }
  run("benchmarks/run", "storage", "store", "--smoke");
  for (const driver of ["sqlite", "redb", "lmdb"])
    for (const profile of ["steady", "heavy"])
      run("benchmarks/run", driver, profile, "--smoke");
  run("benchmarks/report", "--smoke");
}
run("audit/reports/analysis");
run("audit/reports/plan");
run("audit/checks/reports");
