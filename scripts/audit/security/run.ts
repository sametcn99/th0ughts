import "../common.ts";
import { execFileSync } from "node:child_process";
const mode = process.argv[2] ?? "all";
if (!["all", "services", "report"].includes(mode))
  throw Error("Use all, services or report");
for (const step of mode !== "report"
  ? ["evidence", "report", "verify"]
  : ["report", "verify"]) {
  execFileSync(
    process.execPath,
    [
      "scripts/audit/security/" + step + ".ts",
      ...(step === "evidence" && mode === "services" ? ["--services"] : []),
    ],
    {
      stdio: "inherit",
    },
  );
}
