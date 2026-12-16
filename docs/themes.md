# Single-file themes

The same UTF-8 HTML file can be uploaded at runtime or added to `themes/` in a pull request. Use a unique ID and include all four templates. Start with [Starter](../themes/starter/index.html) or save this example as `violet.html`.

```html
<meta name="theme" content="violet" title="Violet">
<style>.entry { border-color: #7666a1; border-radius: 2px; }</style>
<template id="feed">
  <slot name="header"></slot>
  <slot name="filters"></slot>
  <slot name="posts"></slot>
  <slot name="composer"></slot>
  <slot name="settings"></slot>
  <slot name="pagination"></slot>
</template>
<template id="post">
  <slot name="header"></slot>
  <slot name="posts"></slot>
  <slot name="comments"></slot>
  <slot name="composer"></slot>
  <slot name="settings"></slot>
  <slot name="pagination"></slot>
</template>
<template id="login">
  <slot name="header"></slot>
  <slot name="login"></slot>
</template>
<template id="item">
  <slot name="byline"></slot>
  <slot name="title"></slot>
  <slot name="body"></slot>
  <slot name="readmore"></slot>
  <slot name="media"></slot>
  <slot name="tags"></slot>
  <slot name="actions"></slot>
</template>
```

A file must define one theme name and ID. Built-in IDs are reserved. Every upload is checked before the editor selects it. A valid file gets a session-bound preview. Saving installs and activates that revision. A later upload with the same custom ID keeps the previous source for rollback.

## Built-in layouts

Select a theme under **Settings → Appearance → Active theme**. Use **Preview** to compare it with your current layout before saving.

**Loading more posts and search results** applies to every built-in and uploaded theme. The default is **Manually**. Choose **Automatically on scroll** and save to load the next page as readers approach the end of the feed. Only the owner sees this control. Keep the `pagination` slot visible so readers can continue without JavaScript or retry a failed request.

| Theme | Feed layout | Adjustable details |
| --- | --- | --- |
| Paper | Default single-column feed with article cards | Accent, reading font and post padding |
| Index | Filters and settings beside a wider feed on large screens, stacked on phones | Fixed styling |
| Dusk | Single column with warm light and dark palettes that follow the system preference | Fixed styling |
| Vaporwave | Sunset over a neon ocean, palms and pastel desktop windows | Sun and horizon colors, wave cycle |
| Plain HTML | Browser defaults, native controls and horizontal rules between posts | No theme CSS or options |
| Starter | Default layout with square entry corners, intended as a starting point for authors | Fixed styling |
| GeoCities Detention FM | Pop-punk gig poster with a jumping guitarist, vinyl and taped notebook pages | Mohawk and guitar color, stickers, animation tempo (80–200 BPM) |
| GeoCities Cyberpunk | Pirate radio with a cat DJ, flying noodles, a cassette and a neon skyline with a passing air taxi | Neon tube and visor colors, flight time |
| GeoCities Matrix | A terminal with three layers of falling code, a blinking eye, a hopping wireframe rabbit and a smiling CRT | Code and iris colors, rain cycle |
| GeoCities Banana Eclipse | Two bananas orbit a sun in sunglasses above a starry feed | Banana peel and solar corona colors |
| GeoCities Ghost Laundry | Floating ghosts, rising bubbles and a spinning washing machine beside stitched posts | Soap bubble and moonlight colors |
| GeoCities Mansion Outbreak | A Resident Evil-inspired save room with a restless zombie, swooping bats and bubbling flasks under a blood moon | Serum and blood moon colors |
| GeoCities Toad FM | Three frogs hop to different beats on rippling lily pads at sunset | Frog and lily pad colors |
| GeoCities Toast Patrol | A dancing toaster launches a smiling slice of bread between spinning pats of butter | Toaster enamel and kitchen tile colors |
| GeoCities Turbo Snail | A racing snail trails flames over moving lane markings above a timing board | Racing stripe and shell colors |
| GeoCities Alien Hotline | A flying saucer over a pirate radio station beside a column of neon transmissions | Tractor beam color and signal spacing |
| GeoCities Doom Disco | A skull wearing headphones between speakers, a fluorescent equalizer and record sleeves on a geometric print | Laser stripe and sleeve colors |
| GeoCities Dragon Keep | A dragon above castle walls, a heraldic sidebar and parchment scrolls | Sunset and mortar colors |
| GeoCities Pizza Panic | A pizza slice above a checkered tablecloth and an Italian menu with dotted lines | Tablecloth and menu border colors |
| GeoCities Shark Tank | A pixel shark above a wave pattern and underwater logs with life rings beside the author | Reef and porthole rim colors |
| GeoCities Starport | Dark space homepage with a pixel-art planet, star field, rainbow rule and framed posts | Link and star colors |
| GeoCities Desktop 98 | Teal desktop with beveled windows, a pixel computer and a blue title bar per post | Desktop color and window spacing |
| GeoCities Cherry Diary | Gingham background, a cherry sidebar and ruled journal pages stacked on phones | Gingham color and page spacing |
| Twitter Classic | Dark navy timeline with a horizontal toolbar, profile card and tag rankings | Accent, post padding and media corners |
| Twitter Classic Minimal | Centered navy column with compact navigation | Accent, post padding and media corners |
| X Dark | Black timeline, vertical navigation, discovery rail and mobile bottom bar | Accent, post padding and media corners |
| X Dark Minimal | Centered black column with compact navigation | Accent, post padding and media corners |
| Switchyard | Compact dark rows with a separate timestamp column and amber signal stripe | Signal color and row padding |
| Postmark | Cream letter sheets with airmail edging and a date stamp | Seal ink and space between letters |
| Contact Sheet | A dark three-column proof sheet with images above their captions, collapsing to a single column on phones | Frame color and gutter width |
| Lagoon | A mint sidebar alongside a stream of rounded speech bubbles | Sidebar color and bubble corners |
| Risograph | Bold masthead, ink outlines, and offset shadows on stacked print cards | Masthead stock color and print offset |

[Plain HTML](../themes/plain-html/index.html) skips the shared stylesheet and inline theme styles on the timeline, posts and sign-in page. Image links open the original file without JavaScript. With JavaScript, a native dialog offers a full-size link. Mermaid blocks show their source. The private editor and settings keep their own styles inside shadow roots. This behavior is specific to the built-in theme. Uploaded templates without a style block still inherit the shared stylesheet.

### Keyboard and motion controls

Press **Tab** to find **Skip to content**. Activate it to bypass the header and focus the feed, editor or login form. Open the language picker with **Enter** or **Space**. Press **Escape** to return to its button or tab past the links to dismiss it. In Settings, activating a section button focuses its content. Narrow and short screens use a section selector instead.

In forced colors mode, styled themes hide decorative animations and use system colors for keyboard focus. Plain HTML keeps the browser’s own controls and focus indicators. With JavaScript enabled, its GIF viewer starts on a still frame. Select **Animate GIF** to play it.

Nine GeoCities layouts include animated illustrations. Detention FM, Cyberpunk, Matrix and the standalone Vaporwave theme animate the background on the feed, post and login screens. Narrow screens hide the side decorations and keep the animated banner. The SVG scenes are bundled in `server/scenes/` and load with `geo-scenes.css` only on these four themes. Use **Pause animations** to freeze the scene without JavaScript. With JavaScript and local storage available, this choice carries over to other pages on the same origin. Pausing also starts GIF attachments on a still frame in the media viewer. Browsers with reduced motion enabled show a still scene and hide the pause control. The application supplies the motion styles for these built-ins. Uploaded HTML cannot use the reserved `motion` slot, CSS animations or keyframes.

Each built-in lives in `themes/<id>/index.html`. The directory name must match the theme ID in the HTML metadata. For example, contribute the Violet theme as `themes/violet/index.html`. Uploaded themes still use a single HTML file. Run `go test ./themes` to check compilation and required slots, then `bun run test:themes` to exercise the full catalog on a local site. The [browser test guide](../scripts/audit/README.md#all-built-in-themes) explains the test data, screenshots and offline report.

### Social timelines

These four layouts stay dark regardless of system appearance. The media tab filters by attachments visible in the selected language and works with search, tags and pagination. Share the filtered HTML feed with `/?tab=media&lang=en`. RSS and Markdown ignore this tab. The full layouts use the current page of results for topic counts and suggested reading. The profile handle is derived from the author name or falls back to the site name.

RSS opens the site's feed. The comments icon opens the discussion on a published post when comments are enabled. A single button shares the post through the browser or copies its link if only clipboard access is available. Browsers with neither feature omit that button. The date always links to the post.

Stars mark favorites in the current tab. Bookmarks are a separate list available in X Dark and both Minimal layouts. Both lists store only public post IDs and dates in session storage. Their controls stay hidden when storage is unavailable. The Minimal layouts omit the side panels.

These files use host-rendered social slots and require a build containing the social timeline components. A feed with `social-nav` enables the shared controls. Use `social-tabs`, `social-profile`, `social-topics` and `social-picks` on feed or post layouts, `social-search` for a permalink, and `social-handle` and `social-menu` inside an item. The host fills the standard filters slot with the timeline search form. Themes still contain no executable scripts.

## Optional search controls

All built-in themes accept [search operators](interfaces.md#timeline-search) in the existing search box. A custom theme can add either or both of the following slots once inside the `feed` template. Keep the required `filters` slot for the search form.

```html
<template id="feed">
  <header><slot name="header"></slot></header>
  <main class="reading">
    <slot name="filters"></slot>
    <slot name="search-chips"></slot>
    <aside class="orders"><slot name="search-sort"></slot></aside>
    <slot name="composer"></slot>
    <slot name="settings"></slot>
    <slot name="posts"></slot>
    <slot name="pagination"></slot>
  </main>
</template>
```

The host renders removable `.search-chip` links inside `.search-chips` when the query has terms. A `.search-or` separator marks alternatives. The `.search-sort` navigation contains localized `.search-order` links with the current order marked by `aria-current`. The links work without JavaScript, preserve the language, tag scope, media tab and public view, and start at the first page.

Style the slots independently. For example, add these rules to the theme's style block for a vertical list of sort links and rectangular filters.

```css
.orders .search-sort { flex-direction: column; align-items: flex-start; }
.search-chips .search-chip { border-radius: 4px; }
```

## Share your theme

Download your HTML file from **Settings → Appearance → Download theme file**. Start a discussion with the theme name as the title and link the file or paste its source. A screenshot helps readers decide whether to try it. [Share a theme](https://github.com/sametcn99/th0ughts/discussions/new?category=show-and-tell)

To try someone else's theme, download their HTML file and open **Settings → Appearance → Upload a theme → Preview**. Reply in the original thread with feedback or screenshots. Authors can edit the opening post when they release an update. [Browse community themes](https://github.com/sametcn99/th0ughts/discussions/categories/show-and-tell)

## Change a layout

A named `template` wraps slots in semantic HTML. Keep every slot of the layout exactly once. The engine iterates over the page of posts, renders the `item` layout for each, and bounds rendering to that page.

| Template | Slots |
| --- | --- |
| `feed` | `header`, `filters`, `posts`, `composer`, `settings`, `pagination` |
| `post` | `header`, `posts`, `comments`, `composer`, `settings`, `pagination` |
| `item` | `byline`, `title`, `body`, `readmore`, `media`, `tags`, `actions` |
| `login` | `header`, `login` |

```html
<template id="item">
  <header class="entry-heading">
    <slot name="title"></slot>
    <slot name="byline"></slot>
  </header>
  <section data-if="media"><slot name="media"></slot></section>
  <section><slot name="body"></slot><slot name="readmore"></slot></section>
  <footer><slot name="tags"></slot><slot name="actions"></slot></footer>
</template>
```

Use `div`, `section`, `aside`, `header`, `main`, `footer`, or `article` as containers. `data-if` supports `owner`, `pinned`, `draft`, `title`, `media`, and `tags`. A theme can supply its own localized text with `<theme-text en="…" tr="…"></theme-text>`. The application owns the SEO head, authentication controls, and interactive slot contents.

## Style and options

CSS accepts class selectors and descendant elements or classes. Supported properties cover typography, spacing, borders, color, flex, and grid. Functions include `var`, `minmax`, `repeat`, `clamp`, and `linear-gradient`. Use a separate style element with `media="(max-width: 650px)"` for a breakpoint. The validator scopes rules to the theme, rejects network-loading declarations and active content, and caps source size at 64 KiB and layout nesting at 12 levels.

Declare color controls inside the same file. The selected value is available as a CSS custom property. Supply nonempty English and Turkish labels for every option and choice. Use one JSON options array with up to 64 uniquely named options and at most 64 distinct choices per select. Unknown fields and duplicate JSON keys fail validation.

```html
<script type="application/json" id="options">
[{"key":"accent","labels":{"en":"Accent color","tr":"Vurgu rengi"},"default":"#7666a1"}]
</script>
<style>.entry-heading { color: var(--accent); }</style>
```

Preview a theme and its unsaved options from the timeline before activation. The preview ticket for an uploaded file lasts five minutes. Close and reopen the preview to refresh it. Its preview frame is sandboxed and contains no session controls or executable theme code. Open `/?recover=1` in an owner session to restore a usable view. Offline recovery is available through the CLI. The complete Paper and Index files demonstrate different timelines and entry layouts.

The option type defaults to `color`. Use `select` with localized `choices` to offer fonts or layout presets, `range` with `min`, `max`, and an optional `px`, `rem`, or `%` unit for spacing, and `toggle` for a numeric CSS switch. Defaults and persisted values pass the same type-specific checks. Paper includes working font and spacing controls.

### Layouts for short posts and Articles

A translation with a title or more than 280 visible characters is an Article. The timeline displays an excerpt and the permalink displays the full body. To give each a different structure, define `item-short`, `item-article`, `item-short-detail`, or `item-article-detail`. A permalink first tries its detail template, then the type-specific template, then `item`. Every variant accepts the same slots as `item`.

Use `data-if="article"`, `short`, `detail`, or `list` on an item container, slot, or localized label. For example, an Article card can place the author at the top and the permalink below its excerpt.

```html
<template id="item-article">
  <header><slot name="author"></slot><slot name="status"></slot><slot name="title"></slot></header>
  <section><slot name="body"></slot><slot name="media"></slot></section>
  <footer>
    <slot name="readmore"></slot><slot name="date"></slot>
    <slot name="tags"></slot><slot name="actions"></slot>
  </footer>
</template>
```

Replace `byline` with `author`, `date` and `status` together. The decorative `avatar` is optional when splitting the byline. Include `readmore` in every item variant. The host supplies its link only for Article previews.

### Shared palette and responsive CSS

Set custom properties on `:root` to style the timeline, permalink, footer, and the controls inside the login, composer, and settings shadow roots. Ordinary selectors stay within the public themed layout. The following properties are shared across the application.

| Properties | Appearance |
| --- | --- |
| `--canvas`, `--surface`, `--subtle` | Page, panel and input backgrounds, secondary surfaces |
| `--ink`, `--muted`, `--line` | Primary text, secondary text and borders |
| `--accent`, `--on-accent`, `--accent-surface` | Buttons, links, selected states and their foregrounds |
| `--focus`, `--shadow`, `--panel-shadow`, `--backdrop` | Keyboard focus, menus, dialog shadows and overlays |
| `--footer-surface`, `--footer-ink` | Footer background and link text |
| `--ui-font`, `--scheme` | Local font stack and native control color scheme |

Define your own variables in a class or on the root. Use CSS comments, child and descendant selectors, and interactive states including `:hover`, `:focus-visible`, `:focus-within`, `:active`, `:checked`, and `:disabled`. A style element can contain regular `@media` blocks or use a `media` attribute. Both accept width breakpoints, preferred color schemes, and reduced-motion preferences. Option overrides are emitted after theme rules.

```css
:root { --accent: #85462e; --surface: #fffaf2; }
.read-post:focus-visible { outline: 2px solid var(--accent); }
@media (prefers-color-scheme: dark) {
  :root { --scheme: dark; --canvas: #171419; --surface: #211d24; --ink: #f7edf0; }
}
```

See `themes/dusk/index.html` for a complete light and dark palette. A range can use fractional bounds and a positive numeric `step`, such as `"min":0.5,"max":2,"step":0.25,"unit":"rem","default":"0.75"`. Steps are counted from the minimum. Omitting the step accepts any in-range decimal. The server validates overrides for every theme on save. When importing an updated schema in Appearance, compatible overrides carry forward.

### Validate, preview and manage revisions

The server checks template structure, component reachability, CSS, option schemas and shared color contrast. Close every container and slot. Leave slots empty. Inline event handlers, inline style attributes, extra attributes, executable elements and external CSS resources are rejected. An enclosing condition must hold whenever its slot is needed. For example, `data-if="media"` can wrap the media slot. Putting the login form inside an owner-only section would hide it from signed-out readers and fails validation.

Custom themes cannot hide components with `display: none`, reduced opacity, zero-size text or a suppressed focus outline. Keep the shared ink, canvas, surface, accent, on-accent and focus colors in six-digit hex. The validator requires at least 4.5 to 1 for ink against surface and canvas and for button text against accent, and 3 to 1 for focus against surface. Keep each palette in one root block. Built-in social layouts use reviewed responsive exceptions for secondary controls.

In Appearance the browser also opens sandboxed samples at 320, 768 and 1280 CSS pixels. The checks cover the timeline with owner controls, Article preview, short and Article permalinks, sign-in and settings. They inspect layout overflow, key controls, keyboard eligibility and contrast for sample text, links, controls and headings on solid backgrounds. An error identifies the screen, width and component. The browser repeats these checks before publishing or restoring a custom file. Direct CLI and API operations use server checks only. Test real content, keyboard navigation, gradients and other breakpoints separately.

Run `th0ughts -file ./my-theme.html theme-check` locally, before uploading anything. Add `-lang tr` before the command for Turkish diagnostics. The UI and API also report the line, the affected rule or field, and its token.

In **Settings → Appearance**, upload an HTML file, choose **Preview**, and select the timeline, a short permalink, an Article card or permalink, sign-in, composer, or settings. The controls shown in previews are inert snapshots rendered from the application components. **Save** commits the new active revision and site settings together. A failed save keeps the last published revision visible.

**Download theme file** exports the selected source. **Version history** lists earlier distinct revisions, newest first. Restoring a revision takes effect immediately and keeps the replaced version in history. To delete a custom theme, activate another theme first, then select the inactive custom theme and choose **Delete theme**. Built-in themes are protected. If an installed theme fails validation after an upgrade, the site serves Paper and marks the invalid entry as blocked. The original file stays in storage. Upload a corrected version under its original custom ID. New ZIP exports keep incompatible revisions as inert text in `rejected-themes/`, outside the list of restorable themes. Restores validate every theme and historical revision in the manifest before writing. Earlier archives that list incompatible themes in the manifest fail validation.

### Comment threads

Every post template must place `<slot name="comments"></slot>` exactly once. Both short posts and Articles use the same thread. The preview of a post permalink includes a sample comment.

The thread uses the shared surface, text, accent, border, and focus tokens. Use class selectors such as `.comment-thread`, `.thread-heading`, `.thread-node`, `.comment-branch`, `.comment-meta`, `.comment-images`, and `.guest-comment` to change its layout. The reply tree and guest form render inside the themed document.

### Diagrams and the media viewer

Post bodies expose rendered diagrams through `.mermaid-figure`, with a focusable image button and a native source disclosure. The media dialog uses the shared palette (including `--surface`, `--ink`, `--line`, and `--focus`). Include the body slot in both timeline and detail views. Keep linked images reachable by keyboard and give date, tag, and action links enough space for touch. Test your palette with the keyboard focus ring visible and at a viewport width of 320 CSS pixels.
