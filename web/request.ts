import { appRoot, simulatePasskey } from "./platform.ts";
export const state =
  typeof document === "undefined"
    ? {}
    : JSON.parse(document.querySelector("#state")!.textContent!);
export const t = (k: string): string => state.messages[k] || k;
export async function req(url: string, body: unknown = {}, raw = false) {
  const res = await fetch(appRoot + url, {
    method: "POST",
    headers: {
      "X-Th0ughts-Request": "1",
      ...(!raw && { "Content-Type": "application/json" }),
    },
    body: raw ? (body as BodyInit) : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: "internal_error" }));
  if (!res.ok) {
    const d = data.diagnostic;
    if (d)
      throw Error(
        t("theme_diagnostic")
          .replace("{line}", d.line)
          .replace("{kind}", t("theme_error_" + d.kind))
          .replace("{token}", () => d.token),
      );
    throw Object.assign(Error(t(data.error)), {
      status: res.status,
      code: data.error,
    });
  }
  return data;
}
export async function ceremony(register: boolean) {
  const opts = await req("/auth/passkey-" + (register ? "register" : "login"));
  if (simulatePasskey) return opts;
  const pk = opts.publicKey;
  const credential = register
    ? await navigator.credentials.create({
        publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(pk),
      })
    : await navigator.credentials.get({
        publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(pk),
      });
  if (!(credential instanceof PublicKeyCredential)) throw Error(t("forbidden"));
  return req(
    "/auth/" + (register ? "register" : "login") + "-finish",
    credential.toJSON(),
  );
}
