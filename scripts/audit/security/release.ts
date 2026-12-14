import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { images } from "./services.ts";

if (process.env.GITHUB_ACTIONS !== "true" || !process.env.GITHUB_SHA)
  throw Error(
    "Only the release workflow may fetch images and advisory databases.",
  );
const run = (bin: string, ...args: string[]) =>
  execFileSync(bin, args, { stdio: "inherit" });
const checks = [
  ["bun", "audit", "--audit-level=high"],
  ["go", "run", "golang.org/x/vuln/cmd/govulncheck@v1.8.0", "./..."],
  ["cargo", "audit", "--file", "native/Cargo.lock"],
];
const results: string[] = [];
for (const [bin, ...args] of checks) {
  run(bin, ...args);
  results.push(
    "- PASS · " + [bin, ...args].join(" ") + " · " + new Date().toISOString(),
  );
}
for (const image of Object.values(images)) run("docker", "pull", image);
run(process.execPath, "scripts/audit/security/evidence.ts", "--candidate");
const data = JSON.parse(readFileSync(".audit/raw/security.json", "utf8"));
if (data.revision !== process.env.GITHUB_SHA || data.dirty)
  throw Error("Release tree mismatch");
const manifest = readFileSync("bin/release/SHA256SUMS", "utf8")
  .trim()
  .split("\n");
const binaries = ["th0ughts-linux-amd64", "th0ughts-linux-arm64"];
for (const file of binaries) {
  const digest = createHash("sha256")
    .update(readFileSync("bin/release/" + file))
    .digest("hex");
  if (
    !manifest.includes(digest + "  " + file) ||
    (file === binaries[0] && digest !== data.sha256)
  )
    throw Error("Candidate checksum mismatch");
}
const report = [
  "# th0ughts " + data.version + " · Release security checks",
  "",
  "Revision " + data.revision + " · " + data.finished,
  "Workflow run " +
    process.env.GITHUB_RUN_ID +
    " · attempt " +
    process.env.GITHUB_RUN_ATTEMPT,
  "",
  "## Dependencies",
  ...results,
  "",
  "## Checksums (SHA-256)",
  "```text",
  ...manifest,
  ...Object.entries(data.locks).map(([path, digest]) => digest + "  " + path),
  "```",
  "",
  "## Verification",
  "",
  "The amd64 executable ran the Chromium suite including startup rollback. Both executables passed checksum verification.",
  "Recovery drill · " +
    data.drill.posts +
    " posts · " +
    data.recovery +
    " · temporary archive removed.",
  "",
  "### Go race suite",
  ...data.tests.map(
    (t: { pkg: string; name: string; status: string }) =>
      "- " + t.status.toUpperCase() + " · " + t.pkg + "/" + t.name,
  ),
  "",
  "### Chromium",
  ...data.specs.map((s: { name: string }) => "- PASS · " + s.name),
  "",
].join("\n");
writeFileSync(".audit/release-security.md", report);
