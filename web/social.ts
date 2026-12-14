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
  const collections = new Map<string, Map<string, string>>();
  for (const type of ["like", "bookmark"]) {
    const store = new Map<string, string>();
    try {
      for (const [id, date] of JSON.parse(
        sessionStorage.getItem("timeline-" + type) || "[]",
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
    for (const button of post.querySelectorAll<HTMLButtonElement>(
      "[data-social]",
    )) {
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
    if (store.has(id)) store.delete(id);
    else store.set(id, date);
    try {
      sessionStorage.setItem("timeline-" + type, JSON.stringify([...store]));
    } catch {
      tell("error");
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
      a.href = "/?lang=" + language + "&post=" + encodeURIComponent(id);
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
        toggle(type, id, date);
        show(type);
        dialog.querySelector("button")?.focus();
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
    const url = new URL("/", location.origin);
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
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const menu = root.querySelector<HTMLDetailsElement>(".social-menu[open]");
      if (menu) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    }
  });
  root.classList.add("ready");
}
