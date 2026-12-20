import { storagePrefix } from "./platform.ts";
import React, { useEffect, useRef, useState } from "react";
import {
  state,
  t,
  api,
  req,
  mount,
  Field,
  Notice,
  useAction,
} from "./shared.jsx";
import { createRoot } from "react-dom/client";
import { Thread } from "./comments.jsx";
import { PostConflict, privateCopy } from "./post-conflict.jsx";
import Settings from "./settings.jsx";

function Setup() {
  const [password, p] = useState(""),
    [driver, d] = useState(state.driver),
    [address, setAddress] = useState("");
  const a = useAction();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        a.run(async () => {
          await req("/auth/setup", { password, driver, address });
          location.reload();
        });
      }}
    >
      <h2>{t("setup")}</h2>
      <p>{t("setup_hint")}</p>
      <Field
        label="password"
        value={password}
        type="password"
        minLength={12}
        required
        onChange={p}
        autoComplete="new-password"
      />
      <label>
        {t("driver")}
        <select value={driver} onChange={(e) => d(e.target.value)}>
          {[
            "sqlite",
            ...(state.nativeKV ? ["redb", "lmdb"] : []),
            "postgres",
            "mysql",
            "mariadb",
            "mongodb",
            "json",
            "json-dir",
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {!["sqlite", "json", "json-dir", "redb", "lmdb"].includes(driver) && (
        <Field
          label="address"
          value={address}
          type="password"
          onChange={setAddress}
        />
      )}
      <button disabled={a.busy}>{t("setup")}</button>
      <Notice action={a} />
    </form>
  );
}
const translation = () => ({
  body: "",
  title: "",
  description: "",
  published: false,
  alt: {},
});
function blank() {
  return {
    id: "",
    original: state.lang,
    text: { [state.lang]: translation() },
    tags: [],
    media: [],
    pinned: false,
    revision: 0,
  };
}
function restoreEditor() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storagePrefix + "editing"));
    // Older clients stored a bare post. Treat it as unsaved on upgrade.
    const post = saved?.post ?? saved;
    if (post?.text && ["tr", "en"].includes(post.original)) {
      return {
        post,
        lang: saved.lang ?? post.original,
        clean: saved.clean === true,
      };
    }
  } catch {
    // Storage is optional in private browsing.
  }
  return { post: blank(), lang: state.lang, clean: true };
}
function clearEditor() {
  try {
    sessionStorage.removeItem(storagePrefix + "editing");
  } catch {
    /* Storage unavailable. */
  }
}
export function Composer() {
  const editor = useRef(null),
    mediaPicker = useRef(null),
    dialog = useRef(null),
    switching = useRef(false);
  const [initial] = useState(restoreEditor);
  const [post, set] = useState(initial.post),
    [lang, langSet] = useState(initial.lang);
  const [baseline, setBaseline] = useState(() =>
    initial.clean ? JSON.stringify(initial.post) : null,
  );
  const [pending, ask] = useState(null);
  const [conflict, compare] = useState(null);
  const [storageFailed, warn] = useState(false);
  const a = useAction();
  const clean = baseline === JSON.stringify(post);
  const hasDraft = Boolean(post.id || !clean);
  const publishedPost = Object.values(post.text).some((tr) => tr.published);
  useEffect(() => {
    try {
      if (hasDraft)
        sessionStorage.setItem(
          storagePrefix + "editing",
          JSON.stringify({ post, lang, clean }),
        );
      else sessionStorage.removeItem(storagePrefix + "editing");
      warn(false);
    } catch {
      warn(hasDraft);
    }
  }, [post, lang, clean, hasDraft]);
  useEffect(() => {
    if (pending !== null) dialog.current?.showModal();
  }, [pending]);
  function load(next) {
    setBaseline(JSON.stringify(next));
    set(next);
    langSet(next.original);
    ask(null);
    requestAnimationFrame(() => editor.current?.focus());
  }
  function switchTo(id, saveFirst = false) {
    if (switching.current || a.busy) return;
    switching.current = true;
    a.run(async () => {
      try {
        // Fetch first so a failed switch never duplicates a saved draft.
        const next = id
          ? await api("get_post", { id, private: true })
          : blank();
        if (saveFirst && !(await persist(payload(false), next))) return;
        load(next);
      } finally {
        switching.current = false;
      }
    }, "");
  }
  function changePost(id) {
    if (switching.current || a.busy || conflict || pending !== null) return;
    if (id && id === post.id) {
      editor.current?.focus();
      return;
    }
    if (!clean) {
      a.set("");
      ask(id);
      return;
    }
    switchTo(id);
  }
  useEffect(() => {
    const click = (event) => {
      const id = event.target.closest?.("[data-edit]")?.dataset.edit;
      if (id) changePost(id);
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  });
  const edit = (key, val) => set((p) => ({ ...p, [key]: val }));
  const tr = post?.text[lang] || translation();
  const shownMedia = [...(post?.media || []), ...(tr.media || [])];
  const setTr = (key, val) =>
    set((p) => ({
      ...p,
      text: {
        ...p.text,
        [lang]: { ...(p.text[lang] || translation()), [key]: val },
      },
    }));
  function payload(published) {
    return {
      ...post,
      tags: (post.tags || []).filter(Boolean),
      text: {
        ...post.text,
        [lang]: {
          ...tr,
          cover: shownMedia.includes(tr.cover) ? tr.cover : "",
          published,
        },
      },
    };
  }
  async function persist(local, next = null) {
    try {
      await api("save_post", local);
      return true;
    } catch (error) {
      if (!local.id || error.status !== 409 || error.code !== "conflict")
        throw error;
      const server = await api("get_post", { id: local.id, private: true });
      ask(null);
      compare({ server, local, next });
      return false;
    }
  }
  function saved(next) {
    compare(null);
    if (next) load(next);
    else {
      clearEditor();
      location.reload();
    }
  }
  function save(published) {
    a.run(async () => {
      if (await persist(payload(published))) saved(null);
    }, "");
  }
  function resolve(choice) {
    a.run(async () => {
      const { local, server, next } = conflict;
      if (choice === "server") {
        const latest = await api("get_post", { id: server.id, private: true });
        compare(null);
        load(next || latest);
        return;
      }
      const candidate = choice === "draft"
        ? await privateCopy(local)
        : { ...local, revision: server.revision };
      // If another writer won while this dialog was open, compare again.
      if (await persist(candidate, next)) saved(next);
    }, "");
  }
  const hasContent = Boolean(tr.body?.trim() || shownMedia.length);
  return (
    <section
      className="panel compose-panel"
      aria-label={t(post.id ? "edit" : "write")}
    >
      {conflict && (
        <PostConflict
          key={conflict.server.revision}
          conflict={conflict}
          initialLang={lang}
          action={a}
          resolve={resolve}
          cancel={() => {
            compare(null);
            a.set("");
            requestAnimationFrame(() => editor.current?.focus());
          }}
        />
      )}
      {pending !== null && (
        <dialog
          ref={dialog}
          className="switch-dialog"
          aria-labelledby="switch-title"
          onCancel={(e) => {
            e.preventDefault();
            if (!a.busy) {
              ask(null);
              requestAnimationFrame(() => editor.current?.focus());
            }
          }}
        >
          <h2 id="switch-title">{t("unsaved")}</h2>
          <p>{t(publishedPost ? "published_switch" : "switch_hint")}</p>
          <div className="row">
            <button
              autoFocus
              disabled={a.busy}
              onClick={() => {
                ask(null);
                requestAnimationFrame(() => editor.current?.focus());
              }}
            >
              {t("keep_writing")}
            </button>
            {!publishedPost && pending && (
              <button
                className="secondary"
                disabled={a.busy || !hasContent}
                onClick={() => switchTo(pending, true)}
              >
                {t("save_switch")}
              </button>
            )}
            <button
              className="secondary"
              disabled={a.busy}
              onClick={() => switchTo(pending)}
            >
              {t("discard_switch")}
            </button>
          </div>
          <Notice action={a} />
        </dialog>
      )}
      {storageFailed && <p role="alert">{t("local_draft_failed")}</p>}
      <div inert={a.busy}>
        {post.id && <h2>{t("edit")}</h2>}
        <label className="compose-body">
          <span className="visually-hidden">{t("body")}</span>
          <textarea
            ref={editor}
            lang={lang}
            placeholder={t("compose_hint")}
            rows={2}
            value={tr.body}
            onChange={(e) => setTr("body", e.target.value)}
          />
        </label>
        <details className="compose-options" key={post.id || "new"}>
          <summary>{t("post_options")}</summary>
          <div className="tabs">
            {["en", "tr"].map((l) => (
              <button
                key={l}
                lang={l}
                aria-pressed={l === lang}
                onClick={() => langSet(l)}
              >
                {t("lang_" + l)}
              </button>
            ))}
          </div>
          <label>
            {t("original")}
            <select
              value={post.original}
              onChange={(e) => edit("original", e.target.value)}
            >
              <option value="en">{t("lang_en")}</option>
              <option value="tr">{t("lang_tr")}</option>
            </select>
          </label>
          <Field
            label="title"
            lang={lang}
            value={tr.title}
            onChange={(v) => setTr("title", v)}
          />
          <Field
            label="description"
            lang={lang}
            value={tr.description}
            onChange={(v) => setTr("description", v)}
          />
          <Field
            label="tags"
            value={(post.tags || []).join(",")}
            onChange={(v) =>
              edit(
                "tags",
                v.split(",").map((s) => s.trim()),
              )
            }
          />
          <label>
            {t("media")}
            <input
              ref={mediaPicker}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm"
              onChange={(e) => {
                const files = [...e.target.files];
                a.run(async () => {
                  for (const file of files) {
                    const m = await req("/api/v1/upload", file, true);
                    set((p) => ({
                      ...p,
                      text: {
                        ...p.text,
                        [lang]: {
                          ...(p.text[lang] || translation()),
                          media: [...(p.text[lang]?.media || []), m.id],
                        },
                      },
                    }));
                  }
                });
              }}
            />
          </label>
          {shownMedia.length > 0 && (
            <p role="status">
              {t(
                "media_count_" +
                  new Intl.PluralRules(state.lang).select(shownMedia.length),
              ).replace(
                "{count}",
                new Intl.NumberFormat(state.lang).format(shownMedia.length),
              )}
            </p>
          )}
          {shownMedia.length > 0 && (
            <label>
              {t("post_cover")}
              <select
                value={tr.cover || ""}
                onChange={(e) => setTr("cover", e.target.value)}
              >
                <option value="">{t("automatic")}</option>
                {shownMedia.map((id, index) => (
                  <option key={id} value={id}>
                    {tr.alt?.[id] || t("media") + " " + (index + 1)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {shownMedia.length > 0 && <p id="alt-help">{t("alt_help")}</p>}
          {shownMedia.map((id, index) => (
            <div key={id} role="group" aria-labelledby={"attachment-" + index}>
              <strong id={"attachment-" + index}>{t("media")} {index + 1}</strong>
              <Field
                label="alt"
                lang={lang}
                aria-describedby={"attachment-" + index + " alt-help"}
                value={tr.alt?.[id]}
                onChange={(v) => setTr("alt", { ...tr.alt, [id]: v })}
              />
              <button
                className="secondary"
                aria-describedby={"attachment-" + index}
                onClick={() => {
                  if (post.media?.includes(id))
                    edit("media", post.media.filter((m) => m !== id));
                  else setTr("media", tr.media.filter((m) => m !== id));
                  requestAnimationFrame(() => mediaPicker.current?.focus());
                }}
              >
                {t("remove")}
              </button>
            </div>
          ))}
          {["review", "open"].includes(state.site.comments?.mode) && (
            <label className="check">
              <input
                type="checkbox"
                checked={!!post.commentsClosed}
                onChange={(e) => edit("commentsClosed", e.target.checked)}
              />
              {t("lock_thread")}
            </label>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={post.pinned}
              onChange={(e) => edit("pinned", e.target.checked)}
            />
            {t("pin")}
          </label>
        </details>
        <div className="row">
          <button disabled={a.busy || !hasContent} onClick={() => save(true)}>
            {t("publish")}
          </button>
          <button
            className="secondary"
            disabled={a.busy || !hasContent}
            onClick={() => save(false)}
          >
            {t(tr.published ? "unpublish" : "save_draft")}
          </button>
          {hasDraft && (
            <button
              className="secondary"
              disabled={a.busy}
              onClick={() => changePost("")}
            >
              {t("cancel")}
            </button>
          )}
          {post.id && (
            <button
              className="secondary"
              onClick={() => {
                if (confirm(t("confirm_delete")))
                  a.run(async () => {
                    await api("delete_post", { id: post.id });
                    clearEditor();
                    location.reload();
                  });
              }}
            >
              {t("delete")}
            </button>
          )}
        </div>
      </div>
      {!conflict && pending === null && <Notice action={a} />}
    </section>
  );
}
if (typeof document !== "undefined") {
  const thread = document.getElementById("comments");
  if (thread && state.thread) createRoot(thread).render(<Thread />);
  if (state.setup) mount("composer", <Setup />);
  else if (state.owner) {
    mount("composer", <Composer />);
    mount("settings", <Settings />);
  }
}
