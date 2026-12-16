import React from "react";
import { t } from "./request";

type Parameter = { key: string; value: string; enabled: boolean };
type UTM = { enabled: boolean; parameters: Parameter[] | null };
const presets = [
  ["utm_source", "th0ughts"],
  ["utm_medium", "referral"],
  ["utm_campaign", "posts"],
  ["utm_content", "timeline"],
  ["utm_term", "microblog"],
  ["utm_id", "posts"],
];
const initial: UTM = {
  enabled: false,
  parameters: presets
    .slice(0, 3)
    .map(([key, value]) => ({ key, value, enabled: true })),
};

function errorAt(rows: Parameter[], i: number) {
  const { key, value } = rows[i];
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.~-]{0,63}$/.test(key))
    return "utm_invalid_key";
  if (rows.some((p, j) => i !== j && p.key.toLowerCase() === key.toLowerCase()))
    return "utm_duplicate";
  if (!value.trim() || [...value].length > 256 || /\p{Cc}/u.test(value))
    return "utm_invalid_value";
  return "";
}

export function invalidUTM(settings?: UTM) {
  const rows = settings?.parameters ?? [];
  return rows.some((_, i) => errorAt(rows, i));
}

export default function UTMSettings({
  settings = initial,
  onChange,
}: {
  settings?: UTM;
  onChange: (settings: UTM) => void;
}) {
  const prefix = React.useId();
  const list = React.useRef<HTMLDivElement>(null);
  const addButton = React.useRef<HTMLButtonElement>(null);
  function focusRow(index: number) {
    requestAnimationFrame(() => {
      const row = list.current?.children[index];
      (row?.querySelector<HTMLInputElement>("input:not([type=checkbox])") ?? addButton.current)?.focus();
    });
  }
  const rows = settings.parameters ?? [];
  const update = (parameters: Parameter[]) =>
    onChange({ ...settings, parameters });
  const change = (index: number, patch: Partial<Parameter>) =>
    update(rows.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  const add = (key = "", value = "") => {
    update([...rows, { key, value, enabled: true }]);
    focusRow(rows.length);
  };
  const unused = presets.filter(
    ([key]) => !rows.some((p) => p.key.toLowerCase() === key),
  );
  const sample = new URL("https://example.org/article");
  rows.forEach((p, i) => {
    if (settings.enabled && p.enabled && !errorAt(rows, i))
      sample.searchParams.append(p.key, p.value);
  });
  return (
    <fieldset className="utm-settings">
      <legend>{t("utm_heading")}</legend>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.enabled}
          onChange={(e) => onChange({ ...settings, enabled: e.target.checked })}
        />
        {t("utm_enable")}
      </label>
      <p>{t("utm_hint")}</p>
      {(settings.enabled || invalidUTM(settings)) && (
        <>
          <div className="utm-rows" ref={list}>
            {rows.map((row, i) => {
              const issue = errorAt(rows, i);
              const errorId = prefix + i;
              const label = row.key || String(i + 1);
              return (
                <div className="utm-row" key={i}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={row.enabled}
                      aria-label={t("utm_toggle").replace("{key}", label)}
                      onChange={(e) => change(i, { enabled: e.target.checked })}
                    />
                    <span>{t("utm_active")}</span>
                  </label>
                  <label>
                    {t("utm_key")}
                    <input
                      value={row.key}
                      maxLength={64}
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={!!issue && issue !== "utm_invalid_value"}
                      aria-describedby={issue && issue !== "utm_invalid_value" ? errorId : undefined}
                      onChange={(e) => change(i, { key: e.target.value })}
                    />
                  </label>
                  <label>
                    {t("utm_value")}
                    <input
                      value={row.value}
                      aria-invalid={issue === "utm_invalid_value"}
                      aria-describedby={issue === "utm_invalid_value" ? errorId : undefined}
                      onChange={(e) => change(i, { value: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary"
                    aria-label={t("remove") + " " + label}
                    onClick={() => {
                      update(rows.filter((_, j) => i !== j));
                      focusRow(i);
                    }}
                  >
                    {t("remove")}
                  </button>
                  {issue && <p id={errorId} role="alert">{t(issue)}</p>}
                </div>
              );
            })}
          </div>
          {rows.length < 20 ? (
            <>
              {unused.length > 0 && (
                <div className="utm-presets">
                  <strong>{t("utm_presets")}</strong>
                  <div className="row">
                    {unused.map(([k, v]) => (
                      <button
                        type="button"
                        className="secondary"
                        key={k}
                        onClick={() => add(k, v)}
                      >
                        + {k}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button ref={addButton} type="button" className="secondary" onClick={() => add()}>
                {t("utm_add")}
              </button>
            </>
          ) : (
            <p>{t("utm_limit")}</p>
          )}
          <div className="utm-example">
            <strong>{t("utm_sample")}</strong>
            <code dir="ltr">{sample.href}</code>
            <p>{t("utm_privacy")}</p>
          </div>
        </>
      )}
    </fieldset>
  );
}
