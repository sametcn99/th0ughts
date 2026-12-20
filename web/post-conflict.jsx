import React, { useEffect, useRef, useState } from "react";
import { appRoot } from "./platform.ts";
import { req, t, Notice } from "./shared.jsx";

// Attachments can belong to only one post. Copy each distinct file once,
// sequentially, and remap shared references, covers and translated descriptions.
export async function privateCopy(post) {
  const ids = new Set(post.media);
  for (const tr of Object.values(post.text))
    for (const id of tr.media || []) ids.add(id);
  const copies = new Map();
  for (const id of ids) {
    const response = await fetch(appRoot + "/media/" + encodeURIComponent(id));
    if (!response.ok) throw Error(t("copy_media_failed"));
    const copy = await req("/api/v1/upload", await response.blob(), true);
    copies.set(id, copy.id);
  }
  const remap = (items) => (items || []).map((id) => copies.get(id));
  const text = {};
  for (const [lang, tr] of Object.entries(post.text)) {
    const alt = {};
    for (const [id, value] of Object.entries(tr.alt || {}))
      if (copies.has(id)) alt[copies.get(id)] = value;
    text[lang] = {
      ...tr, published: false, alt,
      media: remap(tr.media),
      cover: copies.get(tr.cover) || "",
    };
  }
  return {
    original: post.original, tags: post.tags, commentsClosed: post.commentsClosed,
    text, media: remap(post.media), pinned: false,
  };
}

// Highlight the range between the first and last edits in linear time.
// Compare Unicode code points so a shared surrogate never splits an emoji.
function changed(value, other) {
  if (value === other || !value) return value || "—";
  const a = Array.from(value), b = Array.from(other);
  let start = 0, end = 0;
  const n = Math.min(a.length, b.length);
  while (start < n && a[start] === b[start]) start++;
  while (end < n - start && a[a.length-1-end] === b[b.length-1-end]) end++;
  return <>
    {a.slice(0, start).join("")}
    <mark>{a.slice(start, a.length-end).join("")}</mark>
    {a.slice(a.length-end).join("")}
  </>;
}

function fields(post, lang) {
  const tr = post.text[lang];
  const files = [...(post.media || []), ...(tr?.media || [])];
  const flag = (on) => t(on ? "conflict_yes" : "conflict_no");
  return {
    title: tr?.title || "",
    body: tr?.body || "",
    description: tr?.description || "",
    conflict_visibility: tr ? t(tr.published ? "published" : "draft") : t("missing_translation"),
    media: files.map((id) => [id, tr?.alt?.[id]].filter(Boolean).join(" · ")).join("\n"),
    post_cover: tr?.cover || "",
    tags: (post.tags || []).join(", "),
    original: t("lang_" + post.original),
    pin: flag(post.pinned),
    lock_thread: flag(post.commentsClosed),
  };
}

export function PostConflict({ conflict, initialLang, action, resolve, cancel }) {
  const dialog = useRef(null);
  const [lang, setLang] = useState(initialLang);
  const [choice, choose] = useState("");
  useEffect(() => { dialog.current.showModal(); }, []);
  const { server, local } = conflict;
  const sides = [fields(server, lang), fields(local, lang)];
  return (
    <dialog ref={dialog} className="switch-dialog conflict-dialog"
      aria-labelledby="conflict-heading"
      onCancel={(event) => {
        event.preventDefault();
        if (!action.busy) cancel();
      }}>
      <h2 id="conflict-heading">{t("post_changed")}</h2>
      <p>{t("compare_hint")}</p>
      <div className="tabs">
        {["en", "tr"].map((code) => (
          <button key={code} lang={code} aria-pressed={code === lang}
            disabled={action.busy}
            onClick={() => { setLang(code); choose(""); }}>
            {t("lang_" + code)}
          </button>
        ))}
      </div>
      <div className="versions">
        {sides.map((side, i) => (
          <section key={i} aria-labelledby={"version-" + i}>
            <h3 id={"version-" + i}>{t(i ? "local_version" : "server_version")}</h3>
            <dl>
              {Object.entries(side).map(([key, value]) => {
                const other = sides[1-i][key];
                if (key !== "body" && value === other &&
                    !["title", "conflict_visibility"].includes(key)) return null;
                return <div key={key} className={value !== other ? "different" : ""}>
                  <dt>{t(key)}</dt>
                  <dd lang={["title","body","description"].includes(key) ? lang : undefined}>
                    {changed(value, other)}
                  </dd>
                </div>;
              })}
            </dl>
          </section>
        ))}
      </div>
      <div className="row">
        <button disabled={action.busy} onClick={() => resolve("draft")}>
          {t("copy_draft")}
        </button>
        <button className="secondary" disabled={action.busy} onClick={() => choose("server")}>
          {t("keep_server")}
        </button>
        <button className="secondary" disabled={action.busy} onClick={() => choose("local")}>
          {t("keep_local")}
        </button>
        <button className="secondary" disabled={action.busy} onClick={cancel}>
          {t("keep_writing")}
        </button>
      </div>
      {choice && <div role="group" aria-live="polite" className="conflict-confirm">
        <p>{t(choice === "local" ? "replace_post_hint" : "discard_post_hint")}</p>
        <button disabled={action.busy} onClick={() => resolve(choice)}>
          {t(choice === "local" ? "replace_post" : "discard_local")}
        </button>
      </div>}
      <Notice action={action} />
    </dialog>
  );
}
