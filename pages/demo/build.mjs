import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import path from "node:path";
import { build } from "esbuild";

export async function buildDemo(root, dist, ref) {
  const out = path.join(dist, "demo");
  const assets = path.join(out, "assets");
  await mkdir(assets, { recursive: true });
  const wasm = path.join(out, "app.wasm");
  execFileSync(
    "go",
    ["build", "-trimpath", "-ldflags=-s -w", "-o", wasm, "./cmd/demo"],
    {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, GOOS: "js", GOARCH: "wasm", CGO_ENABLED: "0" },
    },
  );
  const packed = gzipSync(await readFile(wasm));
  await writeFile(wasm + ".gz", packed);
  await unlink(wasm);
  console.log(
    "Browser demo · " +
      (packed.length / 1048576).toFixed(1) +
      " MiB compressed",
  );
  const goRoot = execFileSync("go", ["env", "GOROOT"], {
    encoding: "utf8",
  }).trim();
  await cp(
    path.join(goRoot, "lib/wasm/wasm_exec.js"),
    path.join(out, "wasm_exec.js"),
  );
  await cp(path.join(goRoot, "LICENSE"), path.join(out, "go-LICENSE.txt"));
  await cp(
    path.join(root, "scripts/fixtures/great-wave.jpg"),
    path.join(out, "wave.jpg"),
  );
  for (const name of ["index.html", "demo.css", "demo.js"]) {
    await cp(path.join(root, "pages/demo", name), path.join(out, name));
  }
  const sample = await readFile(
    path.join(root, "themes/starter/index.html"),
    "utf8",
  );
  await writeFile(
    path.join(out, "ink.html"),
    sample
      .replace('content="starter" title="Starter"', 'content="ink" title="Ink"')
      .replace(
        "border-radius: 0;",
        "border-radius: 0; border: 2px solid #6558a6;",
      ),
  );
  await cp(path.join(root, "server/assets"), assets, {
    recursive: true,
    filter: (file) =>
      !file.endsWith(".js") || file.endsWith("diagram-worker.js"),
  });
  await writeFile(
    path.join(assets, "diagram-library.js"),
    gunzipSync(await readFile(path.join(root, "server/vendor/mermaid.js.gz"))),
  );
  const diagram = path.join(assets, "diagram.html");
  await writeFile(
    diagram,
    (await readFile(diagram, "utf8")).replaceAll('src="/assets/', 'src="./'),
  );
  const common = {
    absWorkingDir: root,
    bundle: true,
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
  };
  await build({
    ...common,
    define: { DEMO_REVISION: JSON.stringify(ref) },
    entryPoints: ["pages/demo/worker.js"],
    outfile: path.join(out, "worker.js"),
  });
  await build({
    ...common,
    format: "esm",
    outdir: assets,
    entryPoints: {
      login: "web/login.ts",
      owner: "web/owner.jsx",
      thread: "web/thread.jsx",
      social: "web/social.ts",
      reader: "server/assets/reader.js",
      media: "server/assets/media.js",
      "plain-media": "server/assets/plain-media.js",
      viewer: "server/assets/viewer.js",
    },
    plugins: [
      {
        name: "demo-platform",
        setup(builder) {
          builder.onResolve({ filter: /^\.\/platform\.ts$/ }, () => ({
            path: path.join(root, "pages/demo/platform.ts"),
          }));
        },
      },
    ],
  });
}
