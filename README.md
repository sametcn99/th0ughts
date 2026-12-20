# th0ughts

**[Try the live demo](https://sametcn99.github.io/th0ughts/demo/?lang=en)** · [Türkçe demo](https://sametcn99.github.io/th0ughts/demo/?lang=tr)

Publish a post, switch between owner and reader, or upload an HTML theme in **Settings → Appearance**. Open **Demo tools** to download a sample theme, start with an empty installation, or reset the sample data. The demo saves changes in this browser’s IndexedDB. Use fictional data only. No account is required. Database drivers, S3, mail, webhooks, passkeys and updates are simulated. The sample password and setup key are both `th0ughts-demo`.

A single-owner microblog with two pages. Readers open the timeline at `/`. The owner opens `/login` directly, signs in, and writes, translates, uploads media, changes themes, and manages the site on the same timeline.

Go serves the initial HTML and the embedded React application. Reading, searching, pagination, per-post links, RSS, and Markdown work without JavaScript. The timeline shows up to 20 posts at a time. By default, select **Older posts** or **More results** to continue. The owner can enable automatic loading on scroll for all themes under **Settings → Appearance**. Search keeps the current tag. Select **Remove tag filter** to search the entire timeline. One server process owns the data store. On managed installations, a launcher restarts the server during updates.

## Install on a VPS

Run the interactive wizard in a Bash terminal on the server.

```sh
curl -fsSL https://sametcn99.github.io/th0ughts/install.sh | bash
```

Choose English or Turkish, a database, host port, binding, directory and Compose project. The wizard generates a private master key and waits for a healthy installation. [Documentation and screenshot gallery](https://sametcn99.github.io/th0ughts/) · [Inspect the installer](deploy/install.sh)

## Start with SQLite

From the repository root, create a persistent master key and start the service.

```sh
umask 077
test -e master.key || openssl rand -hex 32 > master.key
export TH0UGHTS_MASTER_KEY="$(cat master.key)"
docker compose -p thoughts -f deploy/compose.sqlite.yaml up -d --build
```

Open `http://localhost:8080/login`. Enter the master key, choose an owner password on the timeline, and open **Settings → Site** to set your public URL, author, and default language. Use an HTTPS domain or `localhost` for passkeys. For an internet deployment, terminate TLS at a reverse proxy. Keep the master key and the data volume across restarts. Keep the key outside your checkout when distributing or archiving the repository.

The application requires one environment variable, `TH0UGHTS_MASTER_KEY`. The initial database locator is encrypted in the data directory. Site preferences, translations, themes, accounts, and credentials live in the selected store. Uploaded files use disk or an S3-compatible service.

## Publishing

Use the search box in any built-in theme to combine [search operators](docs/interfaces.md#timeline-search). Try `"night sky" #photo since:2026-03-01 until:2026-04-01 -rain sort:oldest` for March photos tagged **photo** with that phrase and no mention of rain. Dates use UTC. For posts with attachments, add `filter:media`. Custom themes can also offer [removable filters and sort links](docs/themes.md#optional-search-controls).

Write directly in the timeline and select **Publish** or **Save draft**. Short posts appear in full. A title or more than 280 visible characters gives the post an article preview in the same timeline. Its permanent link opens the complete text and attachments. Use **Post options** to add a title, tags, media or a translation. English and Turkish tabs edit the same post. **Original language** controls the fallback when a translation has not been published. The original must be published for the post to appear publicly. **Edit** opens its current revision. Concurrent edits return a conflict so another client's changes survive.

Open **Settings → Analytics** to add Umami, Google Analytics 4, Plausible, Matomo or another [analytics integration](docs/interfaces.md#analytics). Configure multiple providers, consent, page scope and advanced script options without editing themes. Tracking starts off.

To tag outbound links, open **Settings → Site → External links · UTM**. This is off by default. Enable it to edit the suggested source, medium and campaign, add custom parameters and preview the result. Each row has its own switch. Saving changes updates links in existing and future posts on the site and in RSS. [Parameter rules and examples](docs/interfaces.md#external-link-parameters) explain which links are skipped.

Before switching posts with unsaved changes, choose **Keep writing** or **Discard changes**. For an unpublished draft, **Save draft and switch** saves to the server before changing posts. Published posts keep their publication status when switching. The editor also keeps a working copy in session storage when available. Save to the server before closing a tab or signing out.

If another editor saves first, compare **Server version** and **Your version** in each language. **Save as new draft** keeps the server post intact and copies both translations and attachments into a separate private draft. **Use server version** discards your edits after confirmation. **Use my version** replaces the whole post after confirmation, including publication settings for both languages. If the server revision changes again, review the new comparison before saving.

Press **Tab** on a new page and activate **Skip to content** to reach the timeline, editor or sign-in form. **Escape** closes the language menu or a dialog. On animated themes, **Pause animations** remembers your choice in this browser when storage is available. [Keyboard and motion controls](docs/themes.md#keyboard-and-motion-controls) also cover system color and motion preferences.

In **Post options**, write a **Media description** for each attachment in each translation. Include any important text in an image. For video, add a transcript to the post and include captions in the video.

Use a fenced `mermaid` block to publish a diagram. Give it an accessible title and description so readers can follow it by ear or in text.

````markdown
```mermaid
flowchart LR
    accTitle: Print workflow
    accDescr: A draft becomes a proof before the final edition is printed.
    Draft --> Proof --> Edition
```
````

Select a diagram, Markdown image, or photo attachment to open the media viewer. Pinch or use the zoom buttons, drag or use the directional buttons, and choose **Lock view** to hold the current position. With a keyboard, use **+** and **−** to zoom, the arrow keys to pan, **0** to fit, and **Escape** to return to the image. GIF attachments open on a still frame when the reader prefers reduced motion. **Animate GIF** toggles playback. **Diagram source** reveals the original text. The source also remains readable with JavaScript disabled and through the Markdown API.

The language in a shared URL takes precedence over a saved reader preference, followed by the owner's default. A post keeps one ID across languages, theme changes, and backup restores. Public HTML contains canonical and alternate links, Open Graph, social cards, and JSON-LD. The default social image is generated locally.

| Resource | Address |
| --- | --- |
| Timeline and focused post | `/?lang=en`, `/?post=<id>&lang=tr` |
| Markdown | `/feed.md`, `/post/<id>.md`, or `Accept: text/markdown` on the timeline |
| RSS and discovery | `/feed.xml?lang=tr`, `/sitemap.xml`, `/robots.txt` |
| REST and OpenAPI | `/api/v1/posts`, `/api/v1/openapi.json` |
| Agent discovery | `/api/v1/tools?lang=en`, `/mcp`, browser WebMCP |
| Health | `/healthz` |

## Customize and deploy

- Check **Settings → Updates** for stable GitHub releases. The Linux launcher can install a verified update and restart the server from this panel. [Updating an installation](docs/deployment.md#application-updates) · [GitHub Releases](https://github.com/sametcn99/th0ughts/releases)
- Send [signed comment webhooks](docs/interfaces.md#signed-comment-webhooks) to your own HTTPS receiver when guests comment or the owner approves or deletes a comment.
- Enable guest discussions in **Settings → Comments**. Readers can reply with text, Markdown, and images with a required, DNS-checked email address. Inbox codes are optional. The owner can review submissions, delete comments, or lock individual threads. [Comment verification settings](docs/deployment.md#guest-comments-and-verification-mail)
- Try [Vaporwave](themes/vaporwave/index.html) for a pastel desktop above a neon ocean. Adjust the sunset, horizon and wave speed in **Settings → Appearance**.
- Choose [Plain HTML](themes/plain-html/index.html) in **Settings → Appearance** to use the browser’s default styles for the timeline, posts and sign-in page.
- Choose from 17 **GeoCities** layouts for a 1990s personal homepage. **Detention FM** turns posts into a pop-punk zine with a guitarist and a spinning record. **Cyberpunk** broadcasts from a neon skyline with a cat DJ. **Matrix** surrounds the feed with cascading code and a blinking eye. Six more themes feature animated pixel art. Pause the animations or use your system’s reduced motion setting. [Built-in layouts](docs/themes.md#built-in-layouts)
- Choose **Twitter Classic** or **X Dark** under **Settings → Appearance** for a dark social timeline. Both include a single-column Minimal edition. [Layout and interaction guide](docs/themes.md#social-timelines)
- Upload a single HTML file from **Settings → Appearance**. Start with [Starter](themes/starter/index.html) and change its ID. Keep all four templates. The server validates structure and styles, and the editor checks sample screens at three widths before publishing. Preview the result, select its options, and save. Browse community themes and leave feedback in Discussions, or start a thread for your own theme. [Community themes](https://github.com/sametcn99/th0ughts/discussions/categories/show-and-tell) · [Share a theme](https://github.com/sametcn99/th0ughts/discussions/new?category=show-and-tell) · [Theme authoring guide](docs/themes.md)
- Choose SQLite, redb, LMDB, PostgreSQL, MySQL, MariaDB, MongoDB, single-file JSON, or directory JSON. Each has a standalone Compose file. Platform-specific instructions cover repository builds, TLS routing, volumes, and secrets. [Deployment guide](docs/deployment.md)
- Download a [passphrase-encrypted backup](docs/security.md#encrypted-retention-and-recovery-drill) from the storage panel and restore it on a fresh site. Legacy ZIP import remains available.
- Automate with scoped bearer tokens, the CLI, WebMCP, or standalone MCP. [API and CLI guide](docs/interfaces.md)
- Review [security controls and verification tests](docs/security.md).
- Find [release benchmarks on GitHub Actions](https://github.com/sametcn99/th0ughts/actions/workflows/release.yml?query=event%3Apush). Open a run’s **Summary** to read the full report. The same `benchmarks.md` is available under **Artifacts** for 30 days.

## Local development

For all nine drivers, install Rust 1.100 or later, a C compiler and GNU binutils on Linux. The release executables include both native engines. A Go-only source build supports the original seven drivers. Use the Go toolchain specified in `go.mod` and Bun 1.4.4. The compiled web assets are included so a Go build can run directly from a checkout.

```sh
bun install --frozen-lockfile
bun run check:i18n
bun run build
bash scripts/build-native.sh
export GOFLAGS="-tags=nativekv"
go build -o bin/th0ughts ./cmd/th0ughts
go test ./...
bin/th0ughts -listen localhost:8080 -data ./data serve
```

Set the master key before starting the server. Rebuild the binary after updating frontend assets. Run `bun run --bun playwright install chromium` and `bun run test:browser` for the mobile and desktop browser flows. The browser suite includes keyboard and touch interactions and axe checks for the bundled themes and owner settings. Run the tagged media tests with `bun run test:browser --browser=webkit --grep @media` or `--browser=firefox` after installing the matching Playwright browsers. Source code, comments, documentation, and test names are in English. Product text belongs in both language catalogs. [Contribution guide](CONTRIBUTING.md)

Run `bun run test:themes` with Node 24 or newer and Chromium to exercise every built-in theme. Open `.audit/builtin-themes.html` for the results and screenshots. The [local product review](scripts/audit/README.md) generates separate analysis and improvement reports. The [release benchmark suite](scripts/benchmarks/README.md) generates a detailed Markdown artifact and supports a shorter local rehearsal.

## Documentation site and screenshots

Use `bun run check:docs` to check repository references, commands, theme coverage and gallery files. See [documentation maintenance](CONTRIBUTING.md#documentation-maintenance) for the repo-local agent skill, offline screenshot capture and browser checks.

The documentation opens in [English](https://sametcn99.github.io/th0ughts/). Select [Türkçe](https://sametcn99.github.io/th0ughts/tr/) for Turkish.

Every Markdown file under `docs/` is published in the [documentation index](https://sametcn99.github.io/th0ughts/docs/). Article pages are generated from the repository at build time and can be read with JavaScript disabled.

Run `bun run build:pages` to render the English and Turkish React site into `pages/dist`. After building `bin/th0ughts` and installing Playwright Chromium, run `bun run screenshots` to refresh the images in `pages/public/screenshots`, their manifest and the gallery below. Capture uses a disposable SQLite instance with sample content. GitHub Actions captures fresh images and publishes the site on each push to main.

<!-- gallery:start -->
<details>
<summary>Application screenshots (84)</summary>

Build the Go binary (see Local development), install Chromium with `bun run --bun playwright install chromium`, and run `bun run screenshots` to refresh this gallery. The script creates and removes its own demo instance.

**The public timeline**

![The public timeline](https://sametcn99.github.io/th0ughts/screenshots/timeline.webp)

**Starting an empty timeline**

![Starting an empty timeline](https://sametcn99.github.io/th0ughts/screenshots/empty.webp)

**First sign-in with the master key**

![First sign-in with the master key](https://sametcn99.github.io/th0ughts/screenshots/bootstrap.webp)

**Owner and database setup**

![Owner and database setup](https://sametcn99.github.io/th0ughts/screenshots/setup.webp)

**Connecting an external database**

![Connecting an external database](https://sametcn99.github.io/th0ughts/screenshots/setup-database.webp)

**Password, authenticator and passkey login**

![Password, authenticator and passkey login](https://sametcn99.github.io/th0ughts/screenshots/login.webp)

**Choosing the interface language**

![Choosing the interface language](https://sametcn99.github.io/th0ughts/screenshots/language.webp)

**A short post at its permanent link**

![A short post at its permanent link](https://sametcn99.github.io/th0ughts/screenshots/short-post.webp)

**An article opened from the timeline**

![An article opened from the timeline](https://sametcn99.github.io/th0ughts/screenshots/post.webp)

**Search results**

![Search results](https://sametcn99.github.io/th0ughts/screenshots/search.webp)

**Search without matches**

![Search without matches](https://sametcn99.github.io/th0ughts/screenshots/search-empty.webp)

**Posts with the studio tag**

![Posts with the studio tag](https://sametcn99.github.io/th0ughts/screenshots/tag.webp)

**Older posts**

![Older posts](https://sametcn99.github.io/th0ughts/screenshots/archive.webp)

**The owner's timeline**

![The owner's timeline](https://sametcn99.github.io/th0ughts/screenshots/owner.webp)

**Writing a post**

![Writing a post](https://sametcn99.github.io/th0ughts/screenshots/compose.webp)

**Editing attachments and sharing metadata**

![Editing attachments and sharing metadata](https://sametcn99.github.io/th0ughts/screenshots/edit-media.webp)

**Editing a Turkish translation**

![Editing a Turkish translation](https://sametcn99.github.io/th0ughts/screenshots/translation.webp)

**A private draft**

![A private draft](https://sametcn99.github.io/th0ughts/screenshots/draft.webp)

**Comparing two edits to the same post**

![Comparing two edits to the same post](https://sametcn99.github.io/th0ughts/screenshots/post-conflict.webp)

**Site profile and language settings**

![Site profile and language settings](https://sametcn99.github.io/th0ughts/screenshots/settings.webp)

**Automatic parameters for external post links**

![Automatic parameters for external post links](https://sametcn99.github.io/th0ughts/screenshots/outbound-utm.webp)

**Application updates**

![Application updates](https://sametcn99.github.io/th0ughts/screenshots/updates.webp)

**Theme, typography and spacing**

![Theme, typography and spacing](https://sametcn99.github.io/th0ughts/screenshots/appearance.webp)

**Theme preview with published posts**

![Theme preview with published posts](https://sametcn99.github.io/th0ughts/screenshots/preview.webp)

**Sample content in owner preview**

![Sample content in owner preview](https://sametcn99.github.io/th0ughts/screenshots/preview-owner.webp)

**Short post permalink preview**

![Short post permalink preview](https://sametcn99.github.io/th0ughts/screenshots/preview-short.webp)

**Article card preview**

![Article card preview](https://sametcn99.github.io/th0ughts/screenshots/preview-article-list.webp)

**Full Article preview**

![Full Article preview](https://sametcn99.github.io/th0ughts/screenshots/preview-article.webp)

**Sign-in preview**

![Sign-in preview](https://sametcn99.github.io/th0ughts/screenshots/preview-login.webp)

**Composer preview**

![Composer preview](https://sametcn99.github.io/th0ughts/screenshots/preview-composer.webp)

**Settings dialog preview**

![Settings dialog preview](https://sametcn99.github.io/th0ughts/screenshots/preview-settings.webp)

**Theme downloads and revision history**

![Theme downloads and revision history](https://sametcn99.github.io/th0ughts/screenshots/theme-history.webp)

**Scoped access token settings**

![Scoped access token settings](https://sametcn99.github.io/th0ughts/screenshots/tokens.webp)

**Issued token and revocation**

![Issued token and revocation](https://sametcn99.github.io/th0ughts/screenshots/token-issued.webp)

**Local storage, backup and restore**

![Local storage, backup and restore](https://sametcn99.github.io/th0ughts/screenshots/storage.webp)

**S3-compatible storage**

![S3-compatible storage](https://sametcn99.github.io/th0ughts/screenshots/storage-s3.webp)

**Passkey and authenticator settings**

![Passkey and authenticator settings](https://sametcn99.github.io/th0ughts/screenshots/security.webp)

**Verify identity for sensitive actions**

![Verify identity for sensitive actions](https://sametcn99.github.io/th0ughts/screenshots/reauth.webp)

**Authenticator enrollment**

![Authenticator enrollment](https://sametcn99.github.io/th0ughts/screenshots/authenticator.webp)

**Single-use recovery codes**

![Single-use recovery codes](https://sametcn99.github.io/th0ughts/screenshots/recovery-codes.webp)

**Contact Sheet theme**

![Contact Sheet theme](https://sametcn99.github.io/th0ughts/screenshots/theme-contact-sheet.webp)

**Dusk theme**

![Dusk theme](https://sametcn99.github.io/th0ughts/screenshots/theme-dusk.webp)

**GeoCities Alien Hotline theme**

![GeoCities Alien Hotline theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-alien.webp)

**GeoCities Banana Eclipse theme**

![GeoCities Banana Eclipse theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-banana.webp)

**GeoCities Cherry Diary theme**

![GeoCities Cherry Diary theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-cherry.webp)

**GeoCities Cyberpunk theme**

![GeoCities Cyberpunk theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-cyberpunk.webp)

**GeoCities Desktop 98 theme**

![GeoCities Desktop 98 theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-desktop.webp)

**GeoCities Detention FM theme**

![GeoCities Detention FM theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-detention-fm.webp)

**GeoCities Doom Disco theme**

![GeoCities Doom Disco theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-disco.webp)

**GeoCities Dragon Keep theme**

![GeoCities Dragon Keep theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-dragon.webp)

**GeoCities Ghost Laundry theme**

![GeoCities Ghost Laundry theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-haunt.webp)

**GeoCities Mansion Outbreak theme**

![GeoCities Mansion Outbreak theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-mansion.webp)

**GeoCities Matrix theme**

![GeoCities Matrix theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-matrix.webp)

**GeoCities Pizza Panic theme**

![GeoCities Pizza Panic theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-pizza.webp)

**GeoCities Shark Tank theme**

![GeoCities Shark Tank theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-shark.webp)

**GeoCities Starport theme**

![GeoCities Starport theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-starport.webp)

**GeoCities Toad FM theme**

![GeoCities Toad FM theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-toad.webp)

**GeoCities Toast Patrol theme**

![GeoCities Toast Patrol theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-toast.webp)

**GeoCities Turbo Snail theme**

![GeoCities Turbo Snail theme](https://sametcn99.github.io/th0ughts/screenshots/theme-geocities-turbo.webp)

**Index theme**

![Index theme](https://sametcn99.github.io/th0ughts/screenshots/theme-index.webp)

**Lagoon theme**

![Lagoon theme](https://sametcn99.github.io/th0ughts/screenshots/theme-lagoon.webp)

**Plain HTML theme**

![Plain HTML theme](https://sametcn99.github.io/th0ughts/screenshots/theme-plain-html.webp)

**Postmark theme**

![Postmark theme](https://sametcn99.github.io/th0ughts/screenshots/theme-postmark.webp)

**Risograph theme**

![Risograph theme](https://sametcn99.github.io/th0ughts/screenshots/theme-risograph.webp)

**Starter theme**

![Starter theme](https://sametcn99.github.io/th0ughts/screenshots/theme-starter.webp)

**Switchyard theme**

![Switchyard theme](https://sametcn99.github.io/th0ughts/screenshots/theme-switchyard.webp)

**Twitter Classic theme**

![Twitter Classic theme](https://sametcn99.github.io/th0ughts/screenshots/theme-twitter-classic.webp)

**Twitter Classic Minimal theme**

![Twitter Classic Minimal theme](https://sametcn99.github.io/th0ughts/screenshots/theme-twitter-classic-minimal.webp)

**Vaporwave theme**

![Vaporwave theme](https://sametcn99.github.io/th0ughts/screenshots/theme-vaporwave.webp)

**X Dark theme**

![X Dark theme](https://sametcn99.github.io/th0ughts/screenshots/theme-x-dark.webp)

**X Dark Minimal theme**

![X Dark Minimal theme](https://sametcn99.github.io/th0ughts/screenshots/theme-x-dark-minimal.webp)

**Mobile timeline in Turkish**

![Mobile timeline in Turkish](https://sametcn99.github.io/th0ughts/screenshots/mobile.webp)

**A short post on mobile**

![A short post on mobile](https://sametcn99.github.io/th0ughts/screenshots/mobile-short-post.webp)

**Translated post on mobile**

![Translated post on mobile](https://sametcn99.github.io/th0ughts/screenshots/mobile-post.webp)

**Mobile sign-in in Turkish**

![Mobile sign-in in Turkish](https://sametcn99.github.io/th0ughts/screenshots/mobile-login.webp)

**Appearance settings on mobile**

![Appearance settings on mobile](https://sametcn99.github.io/th0ughts/screenshots/mobile-appearance.webp)

**Threaded comments and images**

![Threaded comments and images](https://sametcn99.github.io/th0ughts/screenshots/comment-thread.webp)

**Reading replies on mobile**

![Reading replies on mobile](https://sametcn99.github.io/th0ughts/screenshots/comment-mobile.webp)

**Guest comment form**

![Guest comment form](https://sametcn99.github.io/th0ughts/screenshots/guest-comment.webp)

**Guest comment verification policy**

![Guest comment verification policy](https://sametcn99.github.io/th0ughts/screenshots/comment-verification.webp)

**Signed comment webhook settings**

![Signed comment webhook settings](https://sametcn99.github.io/th0ughts/screenshots/comment-webhook.webp)

**Comment settings and moderation queue**

![Comment settings and moderation queue](https://sametcn99.github.io/th0ughts/screenshots/comment-moderation.webp)

**A Mermaid diagram in a post**

![A Mermaid diagram in a post](https://sametcn99.github.io/th0ughts/screenshots/mermaid-post.webp)

**Inspecting a diagram on mobile**

![Inspecting a diagram on mobile](https://sametcn99.github.io/th0ughts/screenshots/mobile-media-viewer.webp)

</details>
<!-- gallery:end -->
