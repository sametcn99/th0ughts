import React, { useState } from "react";
import { t } from "./request";
import catalog from "../feed/analytics.json";
import { simulatePasskey } from "./platform";

const bytes = (value) => new TextEncoder().encode(value).length;
function validURL(value, originOnly = false) {
  if (
    !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:[/?]|$)/i.test(value) ||
    !value.startsWith("https://") ||
    /[\s#\\<>"]|%(?![\da-f]{2})/i.test(value) ||
    bytes(value) > (originOnly ? 128 : 1024)
  )
    return false;
  try {
    const url = new URL(value);
    return (
      /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(url.hostname) &&
      url.port !== "0" &&
      (!originOnly || !/[/?]/.test(value.slice(8)))
    );
  } catch {
    return false;
  }
}

function source(row) {
  const c = catalog[row.provider];
  const host = (row.host || c.host || "").replace(/\/+$/, "");
  return (
    row.script ||
    (c.src || "")
      .replace("{host}", host)
      .replace(
        "{assets}",
        host.replace(".i.posthog.com", "-assets.i.posthog.com"),
      )
      .replace("{id}", row.id || "")
  );
}

function issues(row, rows) {
  const c = catalog[row.provider],
    errors = {};
  if (
    c.id &&
    !new RegExp(
      "^" + (c.pattern || "[A-Za-z0-9_-][A-Za-z0-9_.-]{0,159}") + "$",
    ).test(row.id || "")
  )
    errors.id = t("analytics_bad_id") + (c.example ? " · " + c.example : "");
  const host = row.host || c.host;
  if (host !== undefined && (!validURL(host) || host.includes("?")))
    errors.host = t("analytics_bad_host");
  if ((row.script || !c.src) && !validURL(row.script || ""))
    errors.script = t("analytics_bad_script");
  else if (!errors.host && !errors.id && bytes(source(row)) > 1024)
    errors.host = t("analytics_bad_host");
  if (
    row.provider === "custom" &&
    row.script &&
    rows.some((other) => other !== row && other.script === row.script)
  )
    errors.script = t("analytics_duplicate");
  const origins = row.connect?.trim().split(/\s+/).filter(Boolean) || [];
  if (
    bytes(row.connect || "") > 512 ||
    origins.length > 4 ||
    origins.some((x) => !validURL(x, true))
  )
    errors.connect = t("analytics_bad_connect");
  const used = new Set(Object.keys(c.attrs || {}));
  for (const { name, value } of row.attributes || []) {
    if (
      !/^data-[a-z0-9][a-z0-9_-]{0,58}$/.test(name) ||
      used.has(name) ||
      bytes(value) > 512
    )
      errors.attributes = t("analytics_bad_attr");
    used.add(name);
  }
  return errors;
}

export function invalidAnalytics(settings) {
  return settings?.providers?.some(
    (row, _, rows) => Object.keys(issues(row, rows)).length > 0,
  );
}

function Check({ checked, onChange, children }) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={!!checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  );
}

// Extract a single external tag in an inert template. Never mount pasted HTML.
function readScript(text) {
  if (text.length > 16384) return;
  const template = document.createElement("template");
  template.innerHTML = text.trim();
  const node = template.content.firstChild;
  if (
    node?.nodeName !== "SCRIPT" ||
    node.nextSibling ||
    node.textContent.trim()
  )
    return;
  let script = node.getAttribute("src") || "";
  if (script.startsWith("//")) script = "https:" + script;
  if (!validURL(script)) return;
  const attributes = [];
  for (const { name, value } of node.attributes) {
    if (
      ["src", "defer", "async"].includes(name) ||
      (name === "type" && value === "text/javascript")
    )
      continue;
    if (!name.startsWith("data-") || attributes.length >= 16) return;
    attributes.push({ name, value });
  }
  return { script, attributes };
}

function Provider({ row, rows, change, remove }) {
  const c = catalog[row.provider],
    errors = issues(row, rows);
  const name = row.provider === "custom" ? t("analytics_custom") : c.name;
  const attrs = row.attributes || [];
  const [pasteError, setPasteError] = useState(false);
  const prefix = React.useId();
  const advanced = React.useRef(null);
  function changeAttributes(attributes, index) {
    change({ attributes });
    requestAnimationFrame(() => {
      const panel = advanced.current;
      if (!panel) return;
      const row = panel.querySelectorAll(".analytics-row")[index];
      (row?.querySelector("input") || panel.querySelector(":scope > button"))?.focus();
    });
  }
  function paste(event) {
    const text = event.clipboardData.getData("text");
    if (!text.trim().startsWith("<")) return;
    event.preventDefault();
    const patch = readScript(text);
    setPasteError(!patch);
    if (patch) {
      change(patch);
      advanced.current.open = true;
    }
  }
  const field = (key, label, placeholder) => (
    <label>
      <span id={prefix + key}>{t(label)}</span>
      <input
        value={row[key] || ""}
        autoCapitalize="none"
        spellCheck={false}
        placeholder={placeholder}
        aria-labelledby={prefix + key}
        aria-required={key === "id" || (key === "host" && c.host === "") || (key === "script" && !c.src)}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? prefix + key + "-issue" : undefined}
        onPaste={
          key === "script" && row.provider === "custom" ? paste : undefined
        }
        onChange={(e) => {
          setPasteError(false);
          change({ [key]: e.target.value.trim() });
        }}
      />
      {errors[key] && <span id={prefix + key + "-issue"} role="alert">{errors[key]}</span>}
    </label>
  );
  const hostField = field(
    "host",
    "analytics_host",
    c.host || (!c.id && c.example) || "https://stats.example.org",
  );
  const scriptField = field(
    "script",
    "analytics_script",
    c.src ? source({ ...row, script: "" }) : c.example,
  );
  return (
    <fieldset className="analytics-card">
      <legend>{name}</legend>
      <div className="analytics-row">
        <Check
          checked={row.enabled}
          onChange={(enabled) => change({ enabled })}
        >
          {t("analytics_active")}
        </Check>
        {c.docs && (
          <a href={c.docs} target="_blank" rel="noopener noreferrer">
            {t("analytics_docs")} ↗
          </a>
        )}
        <button
          className="secondary"
          aria-label={t("remove") + " " + name}
          onClick={remove}
        >
          {t("remove")}
        </button>
      </div>
      {c.id && field("id", "analytics_" + c.id, c.example || c.name)}
      {c.host === "" && hostField}
      {!c.src && scriptField}
      {row.provider === "custom" && <p>{t("analytics_custom_hint")}</p>}
      {row.provider === "clarity" && <p>{t("analytics_replay")}</p>}
      {row.provider === "gtm" && <p>{t("analytics_gtm")}</p>}
      {c.host && hostField}
      {row.provider === "posthog" && <p>{t("analytics_region")}</p>}
      {pasteError && <p role="alert">{t("analytics_paste_error")}</p>}
      <details ref={advanced}>
        <summary>{t("analytics_advanced")}</summary>
        <div className="field-pair">
          {c.flags?.map((key) => (
            <Check
              key={key}
              checked={row.flags?.[key]}
              onChange={(v) => change({ flags: { ...row.flags, [key]: v } })}
            >
              {t("analytics_" + key)}
            </Check>
          ))}
        </div>
        {c.src && scriptField}
        <label>
          <span id={prefix + "connect"}>{t("analytics_connect")}</span>
          <input
            placeholder={"https://events.example.org"}
            value={row.connect || ""}
            spellCheck={false}
            aria-labelledby={prefix + "connect"}
            aria-invalid={!!errors.connect}
            aria-describedby={errors.connect ? prefix + "connect-issue" : undefined}
            onChange={(e) => change({ connect: e.target.value })}
          />
          {errors.connect && <span id={prefix + "connect-issue"} role="alert">{errors.connect}</span>}
        </label>
        <p>{t("analytics_attr_hint")}</p>
        {attrs.map((attr, i) => (
          <div className="analytics-row" key={i}>
            {["name", "value"].map((key) => (
              <label key={key}>
                {t("analytics_attr_" + key)}
                <input
                  value={attr[key]}
                  aria-invalid={!!errors.attributes}
                  aria-describedby={errors.attributes ? prefix + "attributes" : undefined}
                  spellCheck={false}
                  placeholder={key === "name" ? "data-domains" : "example.org"}
                  onChange={(e) =>
                    change({
                      attributes: attrs.map((a, j) =>
                        i === j ? { ...a, [key]: e.target.value } : a,
                      ),
                    })
                  }
                />
              </label>
            ))}
            <button
              className="secondary"
              onClick={() =>
                changeAttributes(attrs.filter((_, j) => i !== j), i)
              }
              aria-label={t("remove") + " " + (attr.name || i + 1)}
            >
              ×
            </button>
          </div>
        ))}
        {errors.attributes && <p id={prefix + "attributes"} role="alert">{errors.attributes}</p>}
        {attrs.length < 16 && (
          <button
            className="secondary"
            onClick={() =>
              changeAttributes([...attrs, { name: "", value: "" }], attrs.length)
            }
          >
            {t("analytics_add_attr")}
          </button>
        )}
      </details>
      {Object.keys(errors).length ? (
        <p role="alert">{t("analytics_check")}</p>
      ) : (
        <code dir="ltr">{source(row)}</code>
      )}
    </fieldset>
  );
}

export default function AnalyticsSettings({ settings = {}, onChange }) {
  const [selection, select] = useState("umami");
  const container = React.useRef(null);
  const rows = settings.providers || [];
  const update = (patch) =>
    onChange({ providers: rows, ...settings, ...patch });
  const available = Object.keys(catalog).filter(
    (k) => k === "custom" || !rows.some((row) => row.provider === k),
  );
  const next = available.includes(selection) ? selection : available[0];
  const count = rows.filter((row) => row.enabled).length;
  return (
    <div className="analytics-settings" ref={container}>
      <p>{t("analytics_intro")}</p>
      {simulatePasskey && <p role="status">{t("analytics_demo")}</p>}
      <div className="analytics-row">
        <Check
          checked={settings.enabled}
          onChange={(enabled) => update({ enabled })}
        >
          {t("analytics_enable")}
        </Check>
        <span>
          {t("analytics_count").replace("{n}", settings.enabled ? count : 0)}
        </span>
      </div>
      <div className="field-pair">
        <label>
          {t("analytics_scope")}
          <select
            value={settings.scope || ""}
            onChange={(e) => update({ scope: e.target.value })}
          >
            <option value="">{t("analytics_all")}</option>
            <option value="feed">{t("analytics_feed")}</option>
            <option value="post">{t("analytics_post")}</option>
          </select>
        </label>
        <label>
          {t("analytics_when")}
          <select
            value={settings.immediate ? "now" : "ask"}
            onChange={(e) => update({ immediate: e.target.value === "now" })}
          >
            <option value="ask">{t("analytics_ask")}</option>
            <option value="now">{t("analytics_now")}</option>
          </select>
        </label>
      </div>
      <Check
        checked={settings.includeSearch}
        onChange={(includeSearch) => update({ includeSearch })}
      >
        {t("analytics_search")}
      </Check>
      <p>{t("analytics_privacy")}</p>
      {settings.immediate && <p role="status">{t("analytics_immediate")}</p>}
      <div className="analytics-row">
        <label>
          {t("analytics_provider")}
          <select value={next} onChange={(e) => select(e.target.value)}>
            {available.map((k) => (
              <option key={k} value={k}>
                {k === "custom" ? t("analytics_custom") : catalog[k].name}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={rows.length >= 32}
          onClick={() => {
            update({
              enabled: settings.enabled ?? true,
              providers: [{ provider: next, enabled: true }, ...rows],
            });
            requestAnimationFrame(() => {
              const card = container.current?.querySelector(".analytics-card");
              card?.scrollIntoView({ block: "nearest" });
              card
                ?.querySelector("input:not([type=checkbox])")
                ?.focus();
            });
          }}
        >
          {t("analytics_add")}
        </button>
      </div>
      <p>{t("analytics_trust")}</p>
      {rows.map((row, i) => (
        <Provider
          key={row.provider === "custom" ? "custom" + i : row.provider}
          row={row}
          rows={rows}
          change={(patch) =>
            update({
              providers: rows.map((r, j) => (i === j ? { ...r, ...patch } : r)),
            })
          }
          remove={() => {
            update({ providers: rows.filter((_, j) => i !== j) });
            requestAnimationFrame(() => container.current?.querySelector(".analytics-row select")?.focus());
          }}
        />
      ))}
      <p>{t("analytics_verify")}</p>
    </div>
  );
}
