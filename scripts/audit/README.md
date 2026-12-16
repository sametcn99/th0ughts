# Local product review

Run from the repository root on Linux with Node 24 or newer, Go, Bun and Playwright Chromium. The checks use the existing lockfile, embedded assets, Go tests, browser specs and public-domain image fixture. They create private disposable instances on IPv4 loopback. No running site or existing database is needed.

```sh
bun install --frozen-lockfile
node node_modules/@playwright/test/cli.js install chromium
node scripts/audit/run.ts
```

The default run builds two binaries, runs the race detector and the Chromium suite, measures the UI and HTTP workloads, generates both Turkish HTML reports, then verifies their local links and page widths. Run `node scripts/audit/run.ts reports` to render existing results again. The interpretation and acceptance criteria cover the changes from `3240ba6` to the local v0.1.2 build. The editor measurement also tests previous binaries if `.audit/bin/before` (original) and `.audit/bin/compact` (reduced login messages) exist. Only use trusted local builds. The search test creates disposable 10k and 100k post databases and restarts each three times. Reassess the editorial text after product changes. Automatic checks cover only the scenarios in these scripts.

- `.audit/analiz.html` and `.audit/iyilestirmeler.html` link to each other. Keep the directory together when moving the reports.
- `.audit/raw/` holds measurements and test output. `.audit/screens/` contains synthetic UI captures.
- `.audit/tmp/` and `.audit/bin/` hold local working data and executables. The runner removes its disposable site directories in a finally block. A force-killed run may leave temporary credentials in its working directory. Never publish the whole directory.
- The optional [release rehearsal](../benchmarks/README.md) adds the image-heavy tables and a Markdown preview. All generated output is ignored by Git and Docker.

## Security review

Run `node scripts/audit/security/run.ts` from the project root with the dependencies above, an offline Go module cache and a native archive built with `bash scripts/build-native.sh`. This builds a separate local executable, runs the existing Go race and Chromium suites and reads four HTTP responses from a temporary loopback instance. The runner strips service test variables. It does not query vulnerability databases or deploy infrastructure.

Open `.audit/guvenlik.html` for the Turkish report. The inputs in `.audit/raw/security.json` include selected response fields, verdicts, deployment declarations and the executable digest. The report links to the earlier product reports when present. Use `node scripts/audit/security/run.ts report` to render and check the saved evidence again. Source interpretations and line references describe the v0.1.2 working tree. Revisit them after source changes.

Use `node scripts/audit/security/run.ts services` to include available database and object-store images already cached on the local Docker daemon. The TypeScript runner uses the Unix socket, refuses pulls, binds temporary ports to 127.0.0.1 and removes its disposable containers and anonymous volumes. It ignores existing test connection strings. A missing image is recorded as a skipped test. The comment browser test builds a test-only Go server with synthetic DNS and uses a local TLS inbox and webhook receiver.

For tagged releases and manual release builds, the release workflow fetches the required images and advisory data. It checks Go, Bun (high and above) and Rust dependencies and uses the packaged amd64 executable for the browser rollback test. It requires both storage tests for each of nine drivers, the S3 round trip against a digest-pinned RustFS container, HTTPS and recovery tests. The release-security artifact contains Markdown with the revision, run identity, test results and checksums. A failed check stops publication. This record does not provide an independent publisher signature.

## All built-in themes

Run `bun run test:themes` from the repository root with the same local dependencies, a populated Go module cache and Chromium. If you have edited web sources, run `bun run build` first to refresh the embedded bundles. The runner builds a fresh Go executable offline, starts a temporary loopback site, and uses synthetic posts and a local image. No Docker services or live site are needed.

The test compares the installed built-ins and their sources with `themes/*/index.html`. A new theme must use its ID as the directory name. Each theme goes through activation, reader and author flows, login, media, the comment form, search, manual and automatic loading under the site owner’s control, pagination without JavaScript, keyboard navigation, the seven preview screens, and long profile values. The search check combines a quoted phrase, a date range, an additional tag, a negative media filter and a sort order in the search box. It verifies the result, the empty state for a conflicting filter and the absence of optional custom-theme controls. Animated themes also run a JavaScript-disabled check for reduced motion, playback and keyboard pause/resume. The feed matrix uses 11 widths between 320 and 1440 pixels. The 320-pixel checks also increase line, paragraph, letter and word spacing and test keyboard focus in forced colors at 320 × 256. Selected screens run axe with WCAG 2.0, 2.1 and 2.2 A/AA tags. The appearance panel has a separate contrast check. Browser errors, failed assertions or axe violations fail the command. Inconclusive axe checks are listed for manual review.

Open `.audit/builtin-themes.html` for the Turkish report. See `.audit/raw/builtin-themes.json` for measurements and `.audit/screens/builtins/` for evidence. These paths are reused on each run. Archive them together before a comparison. To check the report and its images independently, run `node scripts/audit/themes/verify.ts`.

## Dark timeline gallery

After building the web assets, run `go build -o .audit/bin/themes ./cmd/th0ughts` and `node scripts/audit/ui/social.ts`. Open `.audit/temalar.html` to compare the desktop, mobile and owner views on a disposable site. Screenshots and the layout measurements remain under `.audit/`.
