import { appRoot, assetRoot, simulatePasskey } from "./platform.ts";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { state, t, req, ceremony } from "./request.ts";
export { state, t, req, ceremony };
export const api = (name, data) => req("/api/v1/" + name, data);
export function mount(id, node) {
  const host = document.getElementById(id);
  if (!host) return;
  const root = host.attachShadow({ mode: "open" });
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = assetRoot + "panel.css";
  root.append(css);
  const box = document.createElement("div");
  root.append(box);
  createRoot(box).render(node);
}
export function useAction() {
  const [message, updateMessage] = useState("");
  const [failed, setFailed] = useState(false);
  function set(text) {
    setFailed(false);
    updateMessage(text);
  }
  const [busy, lock] = useState(false);
  async function run(fn, success = t("saved")) {
    if (busy) return;
    const host = document.activeElement;
    const trigger = host?.shadowRoot?.activeElement;
    set("");
    lock(true);
    try {
      await fn();
      set(success);
    } catch (e) {
      setFailed(true);
      updateMessage(e.message);
    } finally {
      lock(false);
      // Disabled or inert controls lose focus during an asynchronous request.
      // Never override a deliberate move to another field or dialog.
      if (trigger instanceof HTMLElement) requestAnimationFrame(() => {
        if (document.activeElement === document.body && trigger.isConnected &&
            !trigger.matches(":disabled") && !trigger.closest("[inert]"))
          trigger.focus();
      });
    }
  }
  return { run, busy, message, failed, set };
}
export function Field({ label, value, onChange, type = "text", ...props }) {
  return (
    <label>
      {t(label)}
      <input
        type={type}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </label>
  );
}
export function Notice({ action }) {
  return (
    <p className="notice" role={action.failed ? "alert" : "status"}>
      {action.busy ? t("working") : action.message}
    </p>
  );
}
export function SignIn({
  reauth = false,
  bootstrap = false,
  onDone = () => location.assign(appRoot + "/?lang=" + state.lang),
}) {
  const [password, p] = useState(""),
    [code, c] = useState("");
  const a = useAction();
  const init = bootstrap || (state.newSite && !reauth);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        a.run(async () => {
          await req(
            "/auth/" + (init ? "bootstrap" : "login"),
            init ? { master: password } : { password, code },
          );
          onDone();
        });
      }}
    >
      {reauth ? <h3>{t("reauth")}</h3> : <h1>{t("login")}</h1>}
      <Field
        label={init ? "master" : "password"}
        type="password"
        value={password}
        onChange={p}
        autoComplete="current-password"
        required
      />
      {!init && (
        <Field
          label="login_otp"
          value={code}
          onChange={c}
          autoComplete="one-time-code"
        />
      )}
      <div className="row">
        <button disabled={a.busy}>{t("login")}</button>
        {!init &&
          (simulatePasskey || typeof window === "undefined" || window.PublicKeyCredential) && (
            <button
              type="button"
              className="secondary"
              onClick={() =>
                a.run(async () => {
                  await ceremony(false);
                  onDone();
                })
              }
            >
              {t("passkey")}
            </button>
          )}
      </div>
      <Notice action={a} />
    </form>
  );
}
