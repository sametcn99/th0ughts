import { appRoot, simulatePasskey } from "./platform.ts";
// Only mount the static form once its submit handler is ready. The host's
// fallback remains readable if the module fails to load.
import { state, t, req, ceremony } from "./request.ts";
const host = document.getElementById("login")!;
const content = host.querySelector("template")!.content;
const form = content.querySelector("form")!;
const password = form.querySelector<HTMLInputElement>("input[type=password]")!;
const code = form.querySelector<HTMLInputElement>(
  "input[autocomplete=one-time-code]",
);
const passkey = form.querySelector<HTMLButtonElement>("button[type=button]");
const status = form.querySelector<HTMLElement>(".notice")!;
let busy = false;
async function submit(useKey: boolean) {
  if (busy) return;
  busy = true;
  const trigger = host.shadowRoot?.activeElement;
  const buttons = form.querySelectorAll("button");
  buttons.forEach((b) => (b.disabled = true));
  status.setAttribute("role", "status");
  status.textContent = t("working");
  try {
    if (useKey) await ceremony(false);
    else if (state.newSite)
      await req("/auth/bootstrap", { master: password.value });
    else
      await req("/auth/login", { password: password.value, code: code?.value });
    form.reset();
    location.assign(appRoot + "/?lang=" + state.lang);
  } catch (e) {
    status.setAttribute("role", "alert");
    status.textContent =
      e instanceof Error && Object.values(state.messages).includes(e.message)
        ? e.message
        : t("internal_error");
    buttons.forEach((b) => (b.disabled = false));
    busy = false;
    if (trigger instanceof HTMLElement && document.activeElement === document.body)
      trigger.focus();
  }
}
form.addEventListener("submit", (e) => {
  e.preventDefault();
  void submit(false);
});
if (!simulatePasskey && !window.PublicKeyCredential) passkey?.remove();
else passkey?.addEventListener("click", () => void submit(true));
host.attachShadow({ mode: "open" }).append(content);
host.replaceChildren();
