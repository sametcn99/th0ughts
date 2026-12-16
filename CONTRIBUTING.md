# Contributing

For a new theme, copy `themes/starter/index.html` to `themes/<id>/index.html` and use the same unique ID in the metadata. The Go embed declaration discovers it automatically. Run `go test ./themes` and `bun run test:themes`. Update the [built-in layout table](docs/themes.md#built-in-layouts) and refresh the screenshot gallery below.

To share a theme directly with other owners, start a thread in Show and tell. Use a pull request if you would also like it bundled with th0ughts. [Share a theme](https://github.com/sametcn99/th0ughts/discussions/new?category=show-and-tell)

For a product change, keep public visibility and write authorization in the shared Go service. Include both translations of new product strings in `server/locales`. Use stable English identifiers in code and protocol payloads. A new language needs a catalog, supported locale registration, date and search behavior, language selector entries, and browser coverage. Include placeholders consistently across catalogs, and use plural rules when displaying counts.

Run `bun run check:i18n`, `bun run build`, `go test -race ./...`, and the affected browser tests. Include the generated login, owner, social and thread bundles, preview markup and any updated vendored assets with their frontend sources. Driver tests use disposable local databases named by the optional `TEST_postgres`, `TEST_mysql`, `TEST_mariadb`, and `TEST_mongodb` test variables. S3 tests use `TEST_S3`, optionally `TEST_S3_ACCESS` and `TEST_S3_SECRET`, and a disposable bucket named `thoughts-test`. These variables belong to the test process.

## Documentation maintenance

Use [`$th0ughts-docs`](.agents/skills/th0ughts-docs/SKILL.md) for a code-to-documentation review, or run the checks directly from the repository root. Read the implementation and its tests before changing examples, limits or defaults. Update Markdown in English and keep the English and Turkish guides in `pages/content.js` and `pages/handbook.js` aligned. The two documentation routes share English articles from `docs/`.

With the locked Bun dependencies and Playwright Chromium installed, run the following checks after editing.

```sh
bun run check:docs
bun run check:i18n
bun run build:pages
bun scripts/test-pages.mjs
git diff --check
```

`check:docs` checks local Markdown links and anchors, documented package commands, version consistency, deployment recipes, handbook entries and the theme gallery. The Pages test serves the local build on loopback, checks mobile and desktop layouts, and follows both language routes with JavaScript disabled. Build output under `pages/dist/` is disposable.

### Browser demo

The Pages build compiles `cmd/demo` with the project Go toolchain for `GOOS=js GOARCH=wasm`. The demo uses the same Go handlers, theme compiler and web sources as the server. Browser-only adapters use Go’s `_js.go` suffix. Keep driver, file, email, WebAuthn and network interactions out of this target. The service worker controls only `/th0ughts/demo/app/` and commits changed records and media together to IndexedDB. Use HTTPS or loopback with JavaScript, service workers, WebAssembly and site storage enabled. Serve `pages/dist` at the project path `/th0ughts/`, as the Pages test does. When adding routes or browser requests, check the project prefix and test that no API request reaches the static host.

### Screenshot capture

After UI changes, rebuild the embedded bundles and regenerate the gallery. The following offline procedure uses the browser test server with synthetic mail DNS and requires a populated Go module cache.

```sh
mkdir -p .audit/bin .audit/tmp
export TMPDIR="$PWD/.audit/tmp" GOPROXY=off GOTOOLCHAIN=local
bun run build
go test -c -tags=browserfixture -o .audit/bin/gallery ./server
TEST_COMMENT_BINARY="$PWD/.audit/bin/gallery" bun run screenshots
```

Review `pages/public/screenshots/`, its manifest and the generated README gallery together. Verify that credentials and recovery codes are masked. The Pages workflow uses the application executable for capture and checks that the README gallery is up to date. Rerun the documentation checks after capture.

The Pages workflow reads the latest published release from GitHub when building the site. It refreshes the site after the release workflow completes. Local previews use `updates/VERSION` by default. Set `PAGES_LATEST_RELEASE` to preview a different stable tag.

## Publishing a GitHub Release

The version embedded in the executable comes from `updates/VERSION`. Set it to a stable `vMAJOR.MINOR.PATCH`, align `package.json`, `native/Cargo.toml` and the `th0ughts-kv` entry in `native/Cargo.lock`, rebuild the embedded assets and merge the changes. From the verified commit, create and push the matching annotated tag.

```sh
version=$(cat updates/VERSION)
git tag -a "$version" -m "Release $version"
git push origin "refs/tags/$version"
```

**Build release** rebuilds the React assets, runs the Go race suite, cross-compiles standalone Linux amd64 and arm64 binaries, and generates `SHA256SUMS`. It creates a draft with generated release notes, uploads all assets, checks their GitHub-reported digests and then publishes. A rerun can resume an unfinished draft. Published tags and releases must remain immutable; ship corrections as a new version. Run the workflow manually on a branch to test packaging without publishing a tag or a release.

Before publication, the [release workflow](.github/workflows/release.yml) also checks dependency advisories, storage services and startup rollback. It retains the `release-security-<sha>` artifact for 90 days. After publication, [Release benchmarks](scripts/benchmarks/README.md) runs independently of the release assets. Check the run’s **Summary** for missing samples, failed budgets and driver results. The same Markdown is saved as an artifact.

Keep the managed launch protocol compatible across versions. The existing launcher invokes the candidate with the original flags and the private `serve-worker` command. File descriptor 3 carries its newline-terminated version once the listener and store are ready, and exit status 75 requests an update restart.
