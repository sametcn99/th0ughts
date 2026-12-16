import { appRoot, shareRoot, storagePrefix } from "./platform.ts";
// Social layouts enhance existing links. Only public IDs and timestamps are
// saved, scoped to the current browser tab. No reactions leave the browser.
const shell = document.querySelector<HTMLElement>(".social-shell");
if (
  shell?.querySelector(".social-library") &&
  shell.querySelector(".social-notice")
)
  enhance(shell);
function enhance(root: HTMLElement) {
  const notice = root.querySelector<HTMLElement>(".social-notice")!;
  const dialog = root.querySelector<HTMLDialogElement>(".social-library")!;
  const list = dialog.querySelector("div")!;
  const title = dialog.querySelector("strong")!;
  const language = document.documentElement.lang;
  let timer: number;
  function tell(value: string) {
    clearTimeout(timer);
    notice.textContent = notice.dataset[value]!;
    timer = window.setTimeout(() => (notice.textContent = ""), 2400);
  }
  // Preserve saved IDs from the previous heart control.
  const storageKey = (type: string) =>
    storagePrefix + (type === "favorite" ? "timeline-like" : "timeline-bookmark");
  let canSave = false;
  try {
    const probe = storagePrefix + "timeline-probe";
    sessionStorage.setItem(probe, "1");
    sessionStorage.removeItem(probe);
    canSave = typeof dialog.showModal === "function";
  } catch {}
  if (!canSave)
    root
      .querySelectorAll("[data-library]")
      .forEach((button) => button.remove());
  const collections = new Map<string, Map<string, string>>();
  for (const type of ["favorite", "bookmark"]) {
    const store = new Map<string, string>();
    try {
      for (const [id, date] of JSON.parse(
        sessionStorage.getItem(storageKey(type)) || "[]",
      )) {
        if (
          typeof id === "string" &&
          /^[\w-]{1,128}$/.test(id) &&
          typeof date === "string" &&
          Number.isFinite(Date.parse(date))
        )
          store.set(id, date);
      }
    } catch {}
    collections.set(type, store);
  }
  function sync(post: HTMLElement) {
    const description = post.getAttribute("aria-label");
    for (const action of post.querySelectorAll<HTMLElement>(
      ".social-actions :is(button,a), .social-menu :is(summary,a)",
    )) {
      action.lang = language;
      if (description) action.setAttribute("aria-description", description);
    }
    for (const button of post.querySelectorAll<HTMLButtonElement>(
      "[data-social]",
    )) {
      if (button.dataset.social === "share") {
        if (typeof navigator.share === "function") {
          button.querySelector(".si-copy")?.remove();
        } else if (typeof navigator.clipboard?.writeText === "function") {
          button.querySelector(".si-share")?.remove();
          button.title = button.dataset.copyLabel!;
          button.setAttribute("aria-label", button.title);
          button.dataset.social = "copy";
        } else {
          button.remove();
        }
        continue;
      }
      if (!canSave) {
        button.remove();
        continue;
      }
      const store = collections.get(button.dataset.social!);
      if (store)
        button.setAttribute(
          "aria-pressed",
          String(store.has(post.dataset.postId!)),
        );
    }
  }
  function toggle(type: string, id: string, date: string) {
    const store = collections.get(type)!;
    const next = new Map(store);
    if (next.has(id)) next.delete(id);
    else next.set(id, date);
    try {
      sessionStorage.setItem(storageKey(type), JSON.stringify([...next]));
      collections.set(type, next);
    } catch {
      tell("error");
      return;
    }
    const post = root.querySelector<HTMLElement>(
      `[data-post-id="${CSS.escape(id)}"]`,
    );
    if (post) sync(post);
  }
  function show(type: string) {
    list.replaceChildren();
    for (const [id, date] of [...collections.get(type)!].reverse()) {
      const row = document.createElement("p"),
        a = document.createElement("a"),
        remove = document.createElement("button");
      a.href = appRoot + "/?lang=" + language + "&post=" + encodeURIComponent(id);
      const current = root.querySelector(`[data-post-id="${CSS.escape(id)}"]`);
      a.textContent =
        current
          ?.querySelector(".social-meta .visually-hidden")
          ?.textContent?.replace(/^ · /, "") ||
        new Date(date).toLocaleString(language);
      remove.textContent = "×";
      remove.setAttribute(
        "aria-label",
        dialog.dataset.remove! + " · " + a.textContent,
      );
      remove.onclick = () => {
        const index = Array.from(list.children).indexOf(row);
        toggle(type, id, date);
        show(type);
        const next = list.children[Math.min(index, list.children.length - 1)];
        (next?.querySelector("a") ?? dialog.querySelector("button"))?.focus();
      };
      row.append(a, remove);
      list.append(row);
    }
    if (!list.childElementCount) list.textContent = dialog.dataset.empty!;
  }
  const feed = root.querySelector(".entries");
  feed?.querySelectorAll<HTMLElement>("[data-post-id]").forEach(sync);
  if (feed)
    new MutationObserver((changes) => {
      for (const change of changes)
        for (const node of change.addedNodes)
          if (node instanceof HTMLElement && node.dataset.postId) sync(node);
    }).observe(feed, { childList: true });
  root.addEventListener("click", async (e) => {
    if (!(e.target instanceof Element)) return;
    const target = e.target;
    for (const menu of root.querySelectorAll<HTMLDetailsElement>(
      ".social-menu[open]",
    ))
      if (!menu.contains(target)) menu.open = false;
    const library = target.closest<HTMLButtonElement>("[data-library]");
    if (library) {
      title.textContent = library.getAttribute("aria-label");
      show(library.dataset.library!);
      dialog.showModal();
      return;
    }
    const button = target.closest<HTMLButtonElement>("[data-social]");
    const post = button?.closest<HTMLElement>("[data-post-id]");
    if (!button || !post) return;
    const type = button.dataset.social!,
      id = post.dataset.postId!;
    if (collections.has(type)) {
      const date = post.querySelector("time")?.dateTime;
      if (date) toggle(type, id, date);
      return;
    }
    const url = new URL(shareRoot, location.origin);
    url.searchParams.set("lang", language);
    url.searchParams.set("post", id);
    try {
      if (type === "share" && navigator.share)
        await navigator.share({ url: url.href });
      else {
        await navigator.clipboard.writeText(url.href);
        tell("copy");
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError"))
        window.prompt(button.title, url.href);
    }
  });
  root.addEventListener("focusout", (e) => {
    const menu = e.target instanceof Element && e.target.closest<HTMLDetailsElement>(".social-menu[open]");
    if (menu && e.relatedTarget instanceof Node && !menu.contains(e.relatedTarget)) menu.open = false;
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const menu = e.target instanceof Element && e.target.closest<HTMLDetailsElement>(".social-menu[open]");
      if (menu) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    }
  });
  root.classList.add("ready");
}
