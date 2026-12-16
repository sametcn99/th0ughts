import { appRoot } from "./platform.ts";
import { req, state, t } from "./request";

type Options = Record<string, Record<string, string>>;
type Preview = {
  ticket: string;
  theme: { id: string };
  options: Record<string, string> | null;
};

export async function readTheme(file: File) {
  if (!/\.html$/i.test(file.name) || file.size > 65536)
    throw Error(t("theme_invalid_file"));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    throw Error(t("theme_invalid_file"));
  }
}

function readable(el: HTMLElement) {
  const view = el.ownerDocument.defaultView!;
  const rgb = (color: string) => color.match(/[0-9.]+/g)?.map(Number);
  const light = (channels: number[]) =>
    channels.slice(0, 3).reduce((sum, n, index) => {
      const c = n / 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][index] *
          (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
  const style = view.getComputedStyle(el);
  const fg = rgb(style.color);
  if (!fg || fg.length !== 3) return false;
  for (let node: Element | null = el; node;) {
    const current = view.getComputedStyle(node);
    if (current.backgroundImage !== "none") return true; // A gradient has no single background color.
    const bg = rgb(current.backgroundColor);
    if (bg && bg.length === 3) {
      const a = light(fg),
        b = light(bg);
      const large =
        parseFloat(style.fontSize) >= 24 ||
        (parseFloat(style.fontSize) >= 19 && Number(style.fontWeight) >= 700);
      return (
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= (large ? 3 : 4.5)
      );
    }
    if (bg?.[3]) return true;
    node = node.parentElement || (node.getRootNode() as ShadowRoot).host;
  }
  return true;
}

function inspect(frame: HTMLIFrameElement, screen: string, width: number) {
  const doc = frame.contentDocument;
  const fail = (part: string): never => {
    throw Error(
      t("theme_check_failed")
        .replace("{screen}", t("preview_" + screen))
        .replace("{width}", String(width))
        .replace("{part}", part),
    );
  };
  if (
    !doc ||
    !doc.querySelector(".themed") ||
    doc.querySelector("#state,script[src]")
  ) {
    return fail("HTML");
  }
  if (doc.documentElement.scrollWidth > width + 2) fail(t("theme_overflow"));
  const check = (sel: string, root: Document | ShadowRoot = doc) => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) return fail(sel);
    const rect = el.getBoundingClientRect();
    const style = doc.defaultView!.getComputedStyle(el);
    if (
      rect.width < 4 ||
      rect.height < 4 ||
      rect.right <= 0 ||
      rect.left >= width ||
      style.visibility !== "visible" ||
      Number(style.opacity) === 0 ||
      parseFloat(style.fontSize) < 12
    )
      fail(sel);
    if (
      el.matches("input,textarea,button,a,summary") &&
      (el.tabIndex < 0 ||
        el.matches(":disabled") ||
        (!el.matches("[aria-label]") &&
          !el.innerText.trim() &&
          !el.closest("label") &&
          !el.querySelector("time")))
    )
      fail(sel);
    if (el.matches("input,textarea,button,a,summary,time,h1,h2") && !readable(el))
      fail(t("theme_control_contrast") + " · " + sel);
    return el;
  };
  const panel = (id: string) => {
    // Measure the actual controls inside each inert preview shadow root.
    const root = doc.getElementById(id)?.shadowRoot;
    if (!root) return fail(id);
    return root;
  };
  check(".language-picker summary");
  if (screen === "login") {
    const login = panel("login");
    check("input[type=password]", login);
    check("button", login);
    return;
  }
  if (screen === "settings") {
    check("dialog[open]", panel("settings"));
    return;
  }
  const text = check(".entry .prose p");
  if (!readable(text)) fail(t("theme_contrast"));
  check(".entry time");
  check('.entry a[href*="post="]');
  check(".entry .tag");
  check(".entry .attachment");
  if (screen === "feed" || screen === "article-list") {
    check("input[type=search]");
    check(".search button");
    check("[data-feed-next]");
    if (screen === "article-list") {
      check(".read-post");
      check(".entry h2 a");
    } else {
      check(".edit");
      check("textarea", panel("composer"));
      check("button", panel("settings"));
    }
  } else {
    check(".comment-thread h2");
    if (screen === "article") check(".entry h1");
  }
}

// Only load host-compiled, session-bound samples. The parent can read the
// layout. The sandbox grants no scripts, forms, popups or top navigation.
async function probe(result: Preview, screen: string) {
  const owner = screen === "feed" || screen === "settings";
  const query = new URLSearchParams({
    preview: result.theme.id,
    draft: result.ticket,
    screen,
    view: owner ? "owner" : "public",
    sample: "1",
    check: "1",
    lang: state.lang,
  });
  for (const [key, value] of Object.entries(result.options ?? {}))
    query.set("option." + key, value);
  const frame = document.createElement("iframe");
  frame.sandbox.add("allow-same-origin");
  frame.className = "theme-check-frame";
  frame.inert = true;
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  frame.referrerPolicy = "no-referrer";
  frame.width = "320";
  frame.height = "900";
  let timer: number | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      const failed = () => reject(Error(t("theme_check_unavailable")));
      timer = window.setTimeout(failed, 10000);
      frame.onerror = failed;
      frame.onload = () => resolve();
      frame.src = appRoot + (screen === "login" ? "/login?" : "/?") + query;
      document.body.append(frame);
    });
    for (const width of [320, 768, 1280]) {
      frame.width = String(width);
      frame.getBoundingClientRect();
      inspect(frame, screen, width);
    }
  } finally {
    window.clearTimeout(timer);
    frame.remove();
  }
}

export async function checkTheme(source: string, options: Options) {
  const result: Preview = await req("/api/v1/preview_theme", {
    source,
    options,
  });
  for (const pair of [
    ["feed", "login"],
    ["article-list", "article"],
    ["short", "settings"],
  ]) {
    const probes = await Promise.allSettled(
      pair.map((screen) => probe(result, screen)),
    );
    for (const step of probes)
      if (step.status === "rejected") throw step.reason;
  }
  return result;
}
