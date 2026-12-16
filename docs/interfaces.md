# HTTP, CLI, and agents

Retrieve the live API description at `/api/v1/openapi.json`. Public requests read published translations. An owner session or bearer token with `posts:read` can explicitly request private data. Writes require the corresponding scope. Cookie-authenticated writes also require `X-Th0ughts-Request: 1`.

Use the public feed or RSS for published data. For each integration, create a dedicated short-lived token under **Settings → Access tokens**. The panel starts with no scopes selected. Only select **Read drafts** for clients that need unpublished translations or drafts.

New `create_token` calls require a nonblank `name`, `purpose` and `responsible` (team or person), a future `expires` timestamp and a nonempty list of distinct allowed `scopes`. Maximum lengths are 100, 240 and 100 characters respectively for the three text fields. Keep secrets out of these labels. Existing tokens retain their scope and expiry. Replace legacy grants individually and revoke the old ones. Revocation applies to subsequent MCP operations on open connections.

## REST

```sh
curl 'http://localhost:8080/api/v1/posts?lang=tr&limit=20'
curl 'http://localhost:8080/feed.md?lang=en'
curl -H 'Accept: text/markdown' 'http://localhost:8080/?lang=tr'
```

Create with `POST /api/v1/posts`, update the complete record with `PUT /api/v1/posts/<id>`, and delete with `DELETE /api/v1/posts/<id>`. Supply the current revision when editing. The response to a list contains `posts` and an optional opaque `next` cursor. Include the same search, language, and tag filters when requesting the next page.

The named command endpoints under `/api/v1/<command>` accept JSON objects. Discover permitted commands and their input schemas with `GET /api/v1/tools`. Upload a media file as a raw request body to `POST /api/v1/upload`, then include its ID in the post's `media` and translation's `alt` dictionary. A new attachment remains private until a published post references it.

## Timeline search

Enter a query in the timeline search box and press Enter. For example, `#travel "night train" -delay since:2026-03-01 until:2026-04-01 sort:oldest` finds March posts tagged **travel** with the phrase **night train**, excludes mentions of **delay**, and starts with the earliest match.

| Input | What it matches |
| --- | --- |
| `night train` | Both substrings anywhere in the selected body and title, using the interface language for case conversion. |
| `"night train"` | The exact sequence, ignoring case. Quote operator names like `"is:pinned"` to find literal text. |
| `-rain`, `-"heavy rain"`, `-filter:media` | Exclude matches. A leading minus works on any condition. |
| `#rail train OR #sea ferry` | Either group. Use uppercase `OR`. Terms within each group must all match. |
| `#travel`, `tag:travel`, `tag:"night sky"` | An entire post tag, ignoring case. Multiple tags require all of them. |
| `since:2026-03-01`, `until:2026-04-01`, `on:2026-03-15` | Creation time in UTC. The first day is inclusive, the end day is exclusive, and `on` selects a single day. Editing or publishing an existing draft retains the creation time. |
| `lang:tr`, `lang:en` | The language of the displayed translation after fallback. Choose the interface language first. For example, `lang:en` on a Turkish timeline finds posts displayed in English. |
| `has:media`, `has:links`, `has:title`, `has:tags` | Shared or displayed attachments, an HTTP(S) URL in the title or body, a title, or at least one tag. `filter:` is an alias for `has:`. |
| `is:pinned`, `is:edited` | Pinned posts or posts with more than one revision. |
| `is:published`, `is:draft` | Publication of the original and selected translation. Either being unpublished counts as a draft. Only an authorized private listing can return drafts. |
| `sort:latest`, `sort:oldest`, `sort:updated` | Newest creation first, oldest creation first, or most recently updated first. `sort:newest` also works. The last recognized sort applies across all groups. |

The default timeline puts pinned posts first, then orders each section by newest creation time. An explicit sort ignores pinning. Ties use descending post ID. An existing tag scope and the Media tab apply across every group. Unknown operators and malformed dates are treated as text. Limit queries to 4096 bytes and 64 whitespace-separated tokens, counting a quoted phrase as one token.

Use the same query in `q` on `/`, `/feed.md`, `/feed.xml` or `/api/v1/posts`, or in the `search` field of `list_posts`. URL-encode the query so a hash sign reaches the server. Keep the query and language unchanged while following a cursor. Start a new search without a cursor when changing filters or sort order.

```sh
curl -G 'http://localhost:8080/api/v1/posts' --data-urlencode 'lang=en' --data-urlencode 'q=#travel filter:media sort:latest'
th0ughts -url http://localhost:8080 -json list_posts '{"lang":"en","search":"#travel filter:media sort:latest"}'
```

## Timeline loading

With the `settings` scope, use `get_settings` and send the complete settings to `save_settings`. Set `autoLoadPosts` to `true` for automatic loading on scroll or `false` for manual loading (default). This controls the HTML timeline and search results across themes. API clients continue to follow cursors explicitly.

## Analytics

In **Settings → Analytics**, add a provider, fill in its public tracking fields and save. Adding your first provider turns on analytics unless you explicitly paused it. Use the main switch to pause the entire list or the Active checkbox to pause a single integration. The displayed URL previews the script the browser will load. The editor never runs it. Use the setup link on each card to find your public identifier.

| Integration | Quick setup |
| --- | --- |
| [Umami](https://docs.umami.is/docs/tracker-configuration) | Copy the website ID. For self-hosting, set the base URL, e.g. `https://stats.example.org`. Cloud uses the default script and gateway. |
| [Google Analytics 4](https://developers.google.com/tag-platform/gtagjs) | Enter the web stream’s `G-…` measurement ID. Signals, ad personalization and debug mode are opt-in. |
| [Plausible](https://plausible.io/docs/script-extensions) | Copy the personalized `pa-….js` URL. Choose outbound clicks, file downloads or form submissions under Advanced settings. |
| [Matomo](https://developer.matomo.org/guides/tracking-javascript-guide) | Enter the numeric site ID and installation URL without `matomo.js`. Tracking cookies start disabled. |
| PostHog, Swetrix, OpenPanel, Mixpanel, Amplitude | Use a public browser project identifier. Select the correct region or API host where applicable. PostHog session recording and interaction capture start disabled. |
| Ackee, Shynet, Offen, GoatCounter | Enter the installation base URL, including the subpath if used. GoatCounter accepts a site URL such as `https://mysite.goatcounter.com`. |
| Google Tag Manager, Cloudflare Web Analytics, Microsoft Clarity, Yandex Metrica, Clicky, Fathom, Pirsch, Rybbit, Counter.dev, DataFast, Tinylytics | Use the public ID, code or token from the provider’s installation snippet. Avoid duplicate installation through a tag manager or automatic injection at the CDN. |
| Simple Analytics, Cabin | Register the domain with the provider, then add the preset. |
| Custom script | Paste a single external HTTPS script tag into Script URL to extract its URL and data attributes, or fill them in manually. Configure additional collection origins separately. |

**Advanced settings** supports a script URL override, up to 16 extra lowercase `data-*` attributes and four space-separated HTTPS collection origins per provider. For example, set `data-tag` to `public` in Umami or `data-hostname` to `blog.example.org` in Simple Analytics. Use an origin such as `https://events.example.org` without a path. These entries allow connections and image beacons. Inline JavaScript, arbitrary event handlers and wildcard entries are rejected. Container tags and scripts that need additional resources can be blocked by the site's content security policy. Server-side integrations and custom inline SDK initialization require separate work.

**Privacy and verification.** Analytics starts off. Once enabled, the default is to ask readers before loading any analytics provider. A choice is stored in local storage. Changing active tracker settings invalidates a previous approval. Readers can change their choice at the bottom of the page. Withdrawal reloads the page and stops future loads. It does not erase provider data or cookies. Immediate loading skips this prompt. Both modes honor Do Not Track and Global Privacy Control. Search pages are excluded unless opted in. Post identifiers use the query string, so stripping queries may merge posts in reports.

Only anonymous HTML page loads are eligible. Owner sessions (including public view), setup, login, previews, recovery, feed fragments, RSS, Markdown, APIs and the offline Pages demo do not run trackers. Test in a private browser window. Accept the prompt and check the Network tab and the provider’s live dashboard. Check privacy signals, extensions, collection origins and domain restrictions if events are missing. The site does not verify account ownership or event delivery.

**Owner API.** Only the owner can read or change the full `analytics` object through `get_settings`, `save_settings` or `publish_theme`. A scoped settings token must omit it. Omission preserves the current configuration. Set `providers` to an empty array to clear it. The following example shows the field inside the complete site settings.

```json
{
  "analytics": {
    "enabled": true,
    "immediate": false,
    "includeSearch": false,
    "scope": "",
    "providers": [
      {"provider": "umami", "enabled": true, "id": "00000000-0000-4000-a000-000000000000", "host": "https://stats.example.org", "flags": {"excludeHash": true}},
      {"provider": "ga4", "enabled": false, "id": "G-ABC1234567"}
    ]
  }
}
```

Use `scope` of `feed`, `post` or the empty string for both. Up to 32 entries are supported, one per preset plus distinct custom script URLs. Each row accepts `script`, `attributes` (an array of `name` and `value` pairs) and `connect` (a space-separated string). Supported IDs, hosts and flags are defined in [the preset catalog](https://github.com/sametcn99/th0ughts/blob/main/feed/analytics.json). Backup restoration pauses imported analytics until the owner enables it again.

## External link parameters

Automatic tagging starts off. In **Settings → Site → External links · UTM**, the first switch offers `utm_source=th0ughts`, `utm_medium=referral` and `utm_campaign=posts`. Edit these values or add `utm_content`, `utm_term`, `utm_id` and custom keys. Turning off a row keeps it for later. The main switch pauses all rows.

With the `settings` scope, read `get_settings`, set the `utm` field as shown here and send the complete site settings to `save_settings`. Omitting `utm` preserves any saved configuration. To remove all rows, send `"parameters": []` inside `utm`.

```json
{
  "utm": {
    "enabled": true,
    "parameters": [
      { "key": "utm_source", "value": "th0ughts", "enabled": true },
      { "key": "ref", "value": "reading list", "enabled": true },
      { "key": "utm_campaign", "value": "spring", "enabled": false }
    ]
  }
}
```

For example, `https://example.org/book?utm_source=author#notes` becomes `https://example.org/book?utm_source=author&ref=reading+list#notes`. Existing keys take precedence regardless of case. Fragments and repeated query values stay intact.

- Save up to 20 rows, including disabled ones. Keys must be unique ignoring case and match `^[A-Za-z0-9_][A-Za-z0-9_.~-]{0,63}# HTTP, CLI, and agents

Retrieve the live API description at `/api/v1/openapi.json`. Public requests read published translations. An owner session or bearer token with `posts:read` can explicitly request private data. Writes require the corresponding scope. Cookie-authenticated writes also require `X-Th0ughts-Request: 1`.

Use the public feed or RSS for published data. For each integration, create a dedicated short-lived token under **Settings → Access tokens**. The panel starts with no scopes selected. Only select **Read drafts** for clients that need unpublished translations or drafts.

New `create_token` calls require a nonblank `name`, `purpose` and `responsible` (team or person), a future `expires` timestamp and a nonempty list of distinct allowed `scopes`. Maximum lengths are 100, 240 and 100 characters respectively for the three text fields. Keep secrets out of these labels. Existing tokens retain their scope and expiry. Replace legacy grants individually and revoke the old ones. Revocation applies to subsequent MCP operations on open connections.

## REST

```sh
curl 'http://localhost:8080/api/v1/posts?lang=tr&limit=20'
curl 'http://localhost:8080/feed.md?lang=en'
curl -H 'Accept: text/markdown' 'http://localhost:8080/?lang=tr'
```

Create with `POST /api/v1/posts`, update the complete record with `PUT /api/v1/posts/<id>`, and delete with `DELETE /api/v1/posts/<id>`. Supply the current revision when editing. The response to a list contains `posts` and an optional opaque `next` cursor. Include the same search, language, and tag filters when requesting the next page.

The named command endpoints under `/api/v1/<command>` accept JSON objects. Discover permitted commands and their input schemas with `GET /api/v1/tools`. Upload a media file as a raw request body to `POST /api/v1/upload`, then include its ID in the post's `media` and translation's `alt` dictionary. A new attachment remains private until a published post references it.

## Timeline search

Enter a query in the timeline search box and press Enter. For example, `#travel "night train" -delay since:2026-03-01 until:2026-04-01 sort:oldest` finds March posts tagged **travel** with the phrase **night train**, excludes mentions of **delay**, and starts with the earliest match.

| Input | What it matches |
| --- | --- |
| `night train` | Both substrings anywhere in the selected body and title, using the interface language for case conversion. |
| `"night train"` | The exact sequence, ignoring case. Quote operator names like `"is:pinned"` to find literal text. |
| `-rain`, `-"heavy rain"`, `-filter:media` | Exclude matches. A leading minus works on any condition. |
| `#rail train OR #sea ferry` | Either group. Use uppercase `OR`. Terms within each group must all match. |
| `#travel`, `tag:travel`, `tag:"night sky"` | An entire post tag, ignoring case. Multiple tags require all of them. |
| `since:2026-03-01`, `until:2026-04-01`, `on:2026-03-15` | Creation time in UTC. The first day is inclusive, the end day is exclusive, and `on` selects a single day. Editing or publishing an existing draft retains the creation time. |
| `lang:tr`, `lang:en` | The language of the displayed translation after fallback. Choose the interface language first. For example, `lang:en` on a Turkish timeline finds posts displayed in English. |
| `has:media`, `has:links`, `has:title`, `has:tags` | Shared or displayed attachments, an HTTP(S) URL in the title or body, a title, or at least one tag. `filter:` is an alias for `has:`. |
| `is:pinned`, `is:edited` | Pinned posts or posts with more than one revision. |
| `is:published`, `is:draft` | Publication of the original and selected translation. Either being unpublished counts as a draft. Only an authorized private listing can return drafts. |
| `sort:latest`, `sort:oldest`, `sort:updated` | Newest creation first, oldest creation first, or most recently updated first. `sort:newest` also works. The last recognized sort applies across all groups. |

The default timeline puts pinned posts first, then orders each section by newest creation time. An explicit sort ignores pinning. Ties use descending post ID. An existing tag scope and the Media tab apply across every group. Unknown operators and malformed dates are treated as text. Limit queries to 4096 bytes and 64 whitespace-separated tokens, counting a quoted phrase as one token.

Use the same query in `q` on `/`, `/feed.md`, `/feed.xml` or `/api/v1/posts`, or in the `search` field of `list_posts`. URL-encode the query so a hash sign reaches the server. Keep the query and language unchanged while following a cursor. Start a new search without a cursor when changing filters or sort order.

```sh
curl -G 'http://localhost:8080/api/v1/posts' --data-urlencode 'lang=en' --data-urlencode 'q=#travel filter:media sort:latest'
th0ughts -url http://localhost:8080 -json list_posts '{"lang":"en","search":"#travel filter:media sort:latest"}'
```

. Values must contain non-whitespace text and at most 256 Unicode code points, with no control characters.
- The server tags external HTTP, HTTPS and protocol-relative links in rendered post bodies and RSS. It skips the request hostname and the configured site hostname, relative paths, links with user credentials and URLs with a `sig`, `signature`, `x-amz-signature` or `x-goog-signature` query key.
- Changes apply to existing posts without editing revisions. Images, comments, navigation, Markdown exports and post API content stay unchanged. Turning tagging off restores the original links on subsequent renders.

## Remote CLI

Global flags precede the command. Pass JSON through standard input or as a single argument. The CLI checks command errors through its exit status. `-lang tr -h` displays Turkish help. `-json` produces compact output and retains stable protocol names.

```sh
th0ughts -url https://feed.example.com -lang tr -json list_posts '{"lang":"tr","limit":5}'
th0ughts -url https://feed.example.com -credentials ./writer.token save_post \
  '{"original":"en","text":{"en":{"body":"A new thought.","published":false}}}'
th0ughts -url https://feed.example.com -credentials ./writer.token -file ./photo.jpg upload
```

Create a token in **Settings → Access tokens**. Enter a name, purpose, responsible person or team, and a lifetime of 1–365 days. Choose the required scopes and keep the returned value in a permissions-restricted file. For owner-only maintenance, pipe a JSON object containing `password` and optional `code` into `th0ughts -url <site> -credentials <session-file> login`. For an empty site, the `setup` command accepts `master`, `password`, and optional `driver` and `address` on standard input.

With a recently verified owner session, `-file <new-path.zip> backup` downloads a plaintext ZIP. The CLI refuses to overwrite an existing file. Use `-file <archive.zip> restore` on an empty target. Keep ZIP files on encrypted storage. Use **Settings → Storage** to create or open an encrypted `.tbackup` in the browser. See [backup and migration](deployment.md#backup-migration-and-recovery).

### Application releases

Run `th0ughts version` for the local executable version. With owner credentials, `update_status` reads the running server version and launcher status, and `check_update` checks the latest stable GitHub release. Its `available` and `installable` fields distinguish a newer release from one that can be applied to this server. Send `install_update` with the exact `version` shown in `latest` and a recently authenticated owner session. A successful response means the release was staged. Poll `update_status` after the restart until `current` matches the requested version or `failed` identifies the unsuccessful candidate.

## MCP

- **Browser WebMCP** registers tools with `document.modelContext` when provided by the browser. The page registers names, localized descriptions, and input schemas for the active session. Browsers can read the public feed through HTML, Markdown, or REST independently of that capability.
- **Streamable HTTP** is served at `/mcp`. Supply the normal bearer authorization header and use `?lang=tr` for Turkish tool descriptions. Each request resolves its principal again.
- **stdio** is available through `th0ughts -url <site> -credentials <token-file> -lang en mcp`. The process first discovers authorized tools and forwards calls to the remote API. Standard output is reserved for the MCP protocol.

## Go packages

Embed the same publishing logic with `storage.Open`, `feed.New`, `feed.NewAuth`, `feed.NewThemes`, and `feed.Library`. Use `feed.Actor{}` for a visitor and obtain request actors through `Auth.Resolve` after transport authentication. All supplied Go actors are trusted inputs from the embedding application. Never deserialize an actor from a client payload.

Create a service once with `feed.New(store)` at startup and pass it to the code that needs it. This example reads the public timeline in the requested language.

```go
package reader

import (
    "context"

    "github.com/sametcn99/th0ughts/feed"
)

func Latest(ctx context.Context, service *feed.Service, lang string) (feed.Page, error) {
    return service.List(ctx, feed.Actor{}, feed.Filter{Lang: lang, Limit: 20})
}
```

Reuse one service across requests to share its search index, mutation lock, and cache generation. A single writer process owns each site. Resolve credentials at your transport boundary before calling the service to publish or manage settings.

A new store implements `storage.Store` and its public ordering, cursor, missing-record and durability contract. Pass it to the service directly or register its built-in driver and deployment recipe when contributing it to the project. The local JSON drivers additionally hold an exclusive file lock.

### Theme commands

Use the shared `service.Themes` catalog when embedding the service. `publish_theme` takes `{"settings":{...},"source":"..."}` and commits both changes together. Publishing a file requires both the `settings` and `themes` scopes. `save_settings` validates option overrides against the installed schemas. `get_theme` returns the current HTML in `source`, the last revision in `previous`, and older revisions in `history`. Pass one of these sources to `install_theme` to restore it. `delete_theme` removes an inactive custom theme by ID. These commands are available through the named HTTP endpoints, CLI and agent tools.

### Guest comments

Read the first 20 root comments with `list_comments` and a `post` ID. Pass a `parent` comment ID to read a branch or the returned `next` value as `cursor` to continue. Each item includes `hasReplies`. The `comment_context` command accepts an `id` and returns its visible ancestors and the selected comment. A link to a specific reply uses `/?post=POST_ID#comment-COMMENT_ID`.

Read `comments.requireEmailCode` from `get_settings` to choose the submission flow. By default, submit a multipart form directly to `POST /api/v1/comments/POST_ID` with the required `email` field. The server validates the address syntax and DNS mail route before recording the comment. An invalid address returns HTTP 400; a temporary DNS failure returns HTTP 503 and the guest can retry.

When `requireEmailCode` is true, send `post`, `email` and optional `lang` to `POST /api/v1/comment-code` first. After DNS validation, the guest receives a six-digit code and the response contains a challenge ID. Submit the same multipart form with the `X-Comment-Challenge` and `X-Comment-Code` headers and omit the email field. The challenge is bound to the post, expires after ten minutes and is consumed on success.

Both flows accept `name`, `body`, `format` (`text` or `markdown`), optional `parent`, and repeated `image` file parts. The response status is `pending` or `approved`.

Owners use `pending_comments` with the `pending` or `published` status filter, `moderate_comment` with an `id` and an `approve` or `delete` action, and `set_thread_lock` with a post `id` and a `closed` boolean. These commands use the same permission checks across HTTP, CLI, and MCP.

### Signed comment webhooks

Under **Settings → Comments → Signed comment webhook**, enter your receiver's HTTPS URL and a shared signing secret (generate one with `openssl rand -hex 32`). Enable **Send comment events** and save. A recently authenticated owner can also call `configure_comment_webhook` with `enabled`, `url`, `secret` and `metadataOnly`. An empty secret keeps the current key for the same URL. `get_comment_webhook` returns the URL, enabled state, key presence and most recent delivery result. The master key encrypts the configuration in storage. Portable backups exclude both the configuration and the delivery queue.

| Event | When it is queued |
| --- | --- |
| `comment.created` | A guest submits a root comment or reply. The initial status is `pending` or `approved`. |
| `comment.approved` | The owner approves a pending comment. |
| `comment.deleted` | The owner deletes a comment. The payload retains thread identifiers and timestamps and omits the deleted content. |

New destinations default to `metadataOnly: true`. Explicitly set it to false to send full comments. Omitting the field for the same destination preserves its mode, including full delivery for existing integrations created before this option. Metadata mode omits the display name, body, format and image IDs before writing the intent or queue. Changing modes invalidates pending events. Data already delivered is controlled by the receiver.

The JSON envelope contains a stable event `id`, `type`, UTC `occurred_at` timestamp and a `data` object with the comment snapshot. Use `data.post`, `data.id` and the optional `data.parent` to locate a comment within a thread. Created and approved events can include the display name, text, format and image IDs. Only configure a receiver trusted to handle pending submissions. Email addresses and verification codes are excluded. Post removal, backup import and automatic pruning of deleted ancestors do not generate moderation events.

The server sends an HTTPS POST with `Content-Type: application/json`. Verify the signature on the original request bytes before parsing the JSON. This Python example takes the shared secret as a string, the raw body as bytes and the HTTP headers as a case-insensitive mapping.

```python
import hashlib
import hmac
import json
import time

def verify_comment_event(secret, headers, body):
    timestamp = headers.get("X-Th0ughts-Timestamp", "")
    if not (timestamp.isascii() and timestamp.isdecimal() and len(timestamp) <= 12):
        raise ValueError("Invalid delivery timestamp")
    if abs(time.time() - int(timestamp)) > 300:
        raise ValueError("Expired delivery")
    message = timestamp.encode("ascii") + b"." + body
    expected = "v1=" + hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected.encode(), headers.get("X-Th0ughts-Signature", "").encode()):
        raise ValueError("Invalid delivery signature")
    return json.loads(body)
```

The [TypeScript test receiver](../scripts/fixtures/comment-receiver.ts) verifies signatures before parsing, checks a five-minute window and remembers event IDs for 24 hours in memory. For a real receiver, keep durable deduplication records at least through the retry period. Delete content on `comment.deleted` and keep a minimal deletion marker to prevent a delayed older event from recreating it. Set a separate retention deadline for silent removals and backups.

Record the event ID and the corresponding work atomically before returning a 2xx response. Repeated deliveries carry the same ID and body, and each attempt is signed with its current Unix timestamp. Failed requests, including redirects, are retried after 10 seconds, 1 minute, 5 minutes, 30 minutes, 2 hours, 6 hours and 12 hours. Delivery stops after eight attempts. The queue survives server restarts. Events can arrive out of order when a delivery is retried. Disabling the webhook or changing its URL invalidates queued deliveries to the old destination. Rotating the secret for the same destination signs subsequent attempts with the new key.
