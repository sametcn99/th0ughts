// Offline consistency checks for the working tree, including new, untracked docs.
import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import GithubSlugger from "github-slugger";
import MarkdownIt from "markdown-it";
import { drivers, text } from "../../pages/content.js";
import { handbook } from "../../pages/handbook.js";

process.chdir(resolve(import.meta.dirname, "../.."));
const read = (file: string) => readFileSync(file, "utf8");
const pkg = JSON.parse(read("package.json"));
const problems = new Set<string>();
const check = (ok: boolean, message: string) => {
  if (!ok) problems.add(message);
};
const md = new MarkdownIt();
const headings = new Map<string, Set<string>>();
const links: [string, string][] = [];
const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter((f) => /\.md$/i.test(f) && existsSync(f));
for (const file of files) {
  const source = read(file);
  const tokens = md.parse(source, {});
  const ids = new Set<string>();
  const slugger = new GithubSlugger();
  headings.set(file, ids);
  for (const [i, token] of tokens.entries()) {
    if (token.type === "heading_open") {
      const label = tokens[i + 1].children!.map((t) => t.content).join("");
      ids.add(slugger.slug(label));
    }
    for (const child of token.children ?? []) {
      const href = child.attrGet("href") ?? child.attrGet("src");
      if (href && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href))
        links.push([file, href]);
    }
  }
  for (const [, name] of source.matchAll(
    /\bbun run ([a-zA-Z0-9][\w:.-]*\b)/g,
  )) {
    check(
      Object.hasOwn(pkg.scripts, name),
      file + ": unknown package script " + name,
    );
  }
  for (const [, path] of source.matchAll(
    /\b(?:node|bun|bash|python3) (scripts\/[\w./-]+\.(?:mjs|ts|sh|py))\b/g,
  )) {
    check(existsSync(path), file + ": missing script " + path);
  }
}

for (const lang of ["en", "tr"] as const) {
  const guides = text[lang].guides;
  for (const [, , target] of guides) {
    links.push(["README.md", target]);
    check(
      Boolean(handbook[target as keyof typeof handbook]?.[lang]?.length),
      "Missing " + lang + " handbook entry for " + target,
    );
  }
  for (const target of Object.keys(handbook))
    check(
      guides.some((g) => g[2] === target),
      "Missing " + lang + " guide for " + target,
    );
}
for (const [file, href] of links) {
  const [path, fragment] = href.split("#");
  const target = path
    ? normalize(
        join(
          path.startsWith("/") ? "." : dirname(file),
          decodeURIComponent(path.split("?")[0]),
        ),
      )
    : file;
  check(
    !target.startsWith("../") && existsSync(target),
    file + ": missing " + href,
  );
  if (fragment && headings.has(target))
    check(
      headings.get(target)!.has(decodeURIComponent(fragment)),
      file + ": missing heading " + href,
    );
}

const version = read("updates/VERSION").trim();
for (const [label, v] of [
  ["package.json", pkg.version],
  [
    "native/Cargo.toml",
    Bun.TOML.parse(read("native/Cargo.toml")).package.version,
  ],
  [
    "native/Cargo.lock",
    Bun.TOML.parse(read("native/Cargo.lock")).package.find(
      (p: { name: string }) => p.name === "th0ughts-kv",
    )?.version,
  ],
])
  check(
    "v" + v === version,
    label + ": version disagrees with updates/VERSION",
  );
const deployment = read("docs/deployment.md");
const recipes = readdirSync("deploy").filter((f) =>
  /^compose\..+\.yaml$/.test(f),
);
for (const recipe of recipes)
  check(
    deployment.includes("deploy/" + recipe),
    "Missing deployment recipe " + recipe,
  );
for (const driver of Object.keys(drivers))
  check(
    recipes.includes("compose." + driver + ".yaml"),
    "Missing Pages driver recipe " + driver,
  );
for (const recipe of recipes) {
  const driver = recipe.slice("compose.".length, -".yaml".length);
  if (!["coolify", "dokploy"].includes(driver))
    check(Object.hasOwn(drivers, driver), "Missing Pages driver " + driver);
}

const dir = "pages/public/screenshots/";
const shots: {
  id: string;
  file: string;
  theme?: string;
  title: { en: string; tr: string };
}[] = JSON.parse(read(dir + "manifest.json"));
const gallery =
  read("README.md").match(
    /<!-- gallery:start -->([\s\S]*?)<!-- gallery:end -->/,
  )?.[1] ?? "";
check(
  gallery.includes("Application screenshots (" + shots.length + ")"),
  "README gallery count differs from manifest",
);
check(
  new Set(shots.map((s) => s.id)).size === shots.length,
  "Duplicate screenshot ID",
);
check(
  (gallery.match(/!\[/g) ?? []).length === shots.length,
  "README gallery image list differs from manifest",
);
for (const shot of shots) {
  check(
    existsSync(dir + shot.file) && !!shot.title.en && !!shot.title.tr,
    "Missing screenshot or caption " + shot.id,
  );
  check(
    gallery.includes(
      "![" +
        shot.title.en +
        "](https://sametcn99.github.io/th0ughts/screenshots/" +
        shot.file +
        ")",
    ),
    "README gallery missing " + shot.file,
  );
}
const themes = globSync("*/index.html", { cwd: "themes" }).map(dirname);
const guide = read("docs/themes.md");
for (const id of themes) {
  const file = join("themes", id, "index.html");
  const meta = read(file).match(
    /<meta\b[^>]*\bname="theme"[^>]*>/i,
  )?.[0];
  const title = meta?.match(/\btitle="([^"]+)"/)?.[1];
  check(
    meta?.match(/\bcontent="([^"]+)"/)?.[1] === id,
    "Theme directory and ID differ: " + file,
  );
  check(
    Boolean(title && guide.includes("| " + title + " |")),
    "Missing theme in layout table: " + id,
  );
  // The site uses the main timeline screenshot for the default Paper theme.
  check(
    shots.some((s) =>
      id === "paper"
        ? s.id === "timeline"
        : s.id === "theme-" + id && s.theme === title,
    ),
    "Missing or outdated gallery theme: " + id,
  );
}
for (const s of shots.filter((s) => s.theme))
  check(
    themes.includes(s.id.slice(6)),
    "Unknown gallery theme " + s.id,
  );
console.log(
  files.length +
    " Markdown files, " +
    links.length +
    " local links, " +
    recipes.length +
    " Compose recipes, " +
    themes.length +
    " themes, " +
    shots.length +
    " screenshots",
);
for (const p of problems) console.error("- " + p);
if (problems.size) process.exitCode = 1;
