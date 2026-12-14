import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { once } from "node:events";
process.chdir(resolve(import.meta.dirname, "../.."));
process.umask(0o077);
for (const dir of ["bin", "tmp", "raw", "screens"])
  mkdirSync(".audit/" + dir, { recursive: true });
process.env.TMPDIR = resolve(".audit/tmp");
for (const k of Object.keys(process.env))
  if (/^(TEST_|TH0UGHTS_)/.test(k)) delete process.env[k];
export const app = resolve(".audit/bin/app");
export const save = (name: string, value: unknown) =>
  writeFileSync(
    ".audit/raw/" + name + ".json",
    JSON.stringify(value, null, 2) + "\n",
  );
export const pct = (values: number[], p: number) =>
  values.toSorted((a, b) => a - b)[Math.ceil((values.length * p) / 100) - 1];
export async function local<T>(
  posts: number,
  run: (url: string, key: string, pid: number, round: number) => Promise<T>,
  options: { binary?: string; rounds?: number; imageEvery?: number; autoLoadPosts?: boolean } = {},
) {
  const dir = mkdtempSync(resolve(".audit/tmp/site-"));
  const key = randomBytes(32).toString("hex");
  const env = {
    TH0UGHTS_MASTER_KEY: key,
    PATH: process.env.PATH,
    TMPDIR: process.env.TMPDIR,
    HOME: dir,
  };
  try {
    if (posts)
      execFileSync(
        ".audit/bin/seed",
        [
          "-data",
          dir,
          "-posts",
          String(posts),
          "-image",
          "scripts/fixtures/great-wave.jpg",
          "-image-every",
          String(options.imageEvery ?? 50),
          ...(options.autoLoadPosts ? ["-auto-load-posts"] : []),
        ],
        { env },
      );
    for (let round = 1; round <= (options.rounds ?? 1); round++) {
      const server = spawn(
        options.binary ?? app,
        ["-data", dir, "-listen", "127.0.0.1:0", "serve"],
        { env, stdio: ["ignore", "ignore", "pipe"] },
      );
      const closed = once(server, "close");
      try {
        for await (const line of createInterface({ input: server.stderr })) {
          const port = line.match(/^Listening on 127\.0\.0\.1:(\d+)$/)?.[1];
          if (port) {
            const result = await run(
              "http://127.0.0.1:" + port,
              key,
              server.pid!,
              round,
            );
            if (round === (options.rounds ?? 1)) return result;
            break;
          }
        }
        if (server.exitCode !== null) throw Error("No local listener");
      } finally {
        server.kill();
        await closed;
      }
    }
    throw Error("No server run completed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
