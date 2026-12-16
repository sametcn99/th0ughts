const labels = {
  en: {
    local: "Only in this browser · Use test data",
    owner: "Owner",
    reader: "Reader",
    options: "Demo tools",
    close: "Close",
    loading: "Opening your copy of th0ughts",
    hint: "The first visit downloads the app. Posts and changes stay in this browser.",
    error: "Couldn’t open the demo",
    retry: "Try again",
    requirements:
      "Use a browser with JavaScript, WebAssembly, service workers and site storage enabled. Check available space and reload.",
    title: "Your local demo",
    about:
      "Changes are shared by tabs in this browser. Use fictional details only. Database drivers, S3, email, webhooks, updates and passkeys are simulated. Email and authenticator codes appear in this bar.",
    loginHint:
      "The sample password and setup key are both th0ughts-demo. After a fresh setup, use the password you chose.",
    theme:
      "Open Settings → Appearance to upload your own HTML theme or try this example.",
    download: "Download the Ink theme ↓",
    restart: "Start over",
    warning:
      "Both choices erase this browser’s demo. Start empty to try setup or restore a demo backup.",
    reset: "Restore samples",
    setup: "Start empty",
    confirm:
      "Erase this browser’s demo, including all posts, settings and files?",
    otp: "Demo authenticator",
    mail: "Demo email code",
    login: "Sample password or setup key",
  },
  tr: {
    local: "Yalnızca bu tarayıcıda · Örnek veri kullan",
    owner: "Yazar",
    reader: "Okur",
    options: "Demo araçları",
    close: "Kapat",
    loading: "th0ughts kopyan açılıyor",
    hint: "İlk ziyarette uygulama indirilir. Gönderilerin ve değişikliklerin bu tarayıcıda kalır.",
    error: "Demo açılamadı",
    retry: "Tekrar dene",
    requirements:
      "JavaScript, WebAssembly, servis çalışanları ve site depolaması açık bir tarayıcı kullan. Boş alanı kontrol edip yeniden dene.",
    title: "Yerel demon",
    about:
      "Bu tarayıcıdaki sekmeler aynı demoyu kullanır. Yalnızca örnek veri gir. Veritabanları, S3, e-posta, webhook, güncelleme ve geçiş anahtarları simüle edilir. E-posta ve doğrulayıcı kodları üst çubukta görünür.",
    loginHint:
      "Örnek parola ve kurulum anahtarı th0ughts-demo. Sıfırdan kurulum yaptıysan seçtiğin parolayı kullan.",
    theme:
      "Ayarlar → Görünüm bölümünden kendi HTML temanı yükle veya bu örneği dene.",
    download: "Ink temasını indir ↓",
    restart: "Baştan başla",
    warning:
      "İki seçenek de bu tarayıcıdaki demoyu siler. Kurulumu veya demo yedeğini geri yüklemeyi denemek için boş siteyle başla.",
    reset: "Örnekleri geri getir",
    setup: "Boş siteyle başla",
    confirm:
      "Bu tarayıcıdaki demo tüm gönderiler, ayarlar ve dosyalarla birlikte silinsin mi?",
    otp: "Demo doğrulayıcı",
    mail: "Demo e-posta kodu",
    login: "Örnek parola veya kurulum anahtarı",
  },
};

const $ = (selector) => document.querySelector(selector);
const frame = $("iframe"),
  dialog = $("dialog"),
  status = $("section");
let lang =
  new URLSearchParams(location.search).get("lang") === "tr" ? "tr" : "en";
function translate() {
  document.documentElement.lang = lang;
  $("#home").href = lang === "tr" ? "../tr/" : "../";
  for (const node of document.querySelectorAll("[data-label]"))
    node.textContent = labels[lang][node.dataset.label];
}
translate();
function notice(text) {
  $("output").textContent = text;
  $("output").hidden = !text;
}
function failed() {
  frame.hidden = true;
  status.hidden = false;
  $("section h2").textContent = labels[lang].error;
  $("section p").textContent = labels[lang].requirements;
  $(".loader").hidden = true;
  $("#retry").hidden = false;
}
$("#options").onclick = () => dialog.showModal();
$("#retry").onclick = () => location.reload();
let worker,
  requestOwner = false;
function open(path) {
  frame.src = "./app/" + path + "?lang=" + lang;
}
let timer;
frame.onload = () => {
  clearTimeout(timer);
  const doc = frame.contentDocument;
  if (!doc || !doc.URL.startsWith(new URL("./app/", location).href)) return;
  const data = doc.querySelector("#state");
  if (!data) {
    if (
      doc.body.textContent.includes("not_found") &&
      doc.location.search.includes("post=")
    )
      open("");
    else if (doc.body.textContent.includes("internal_error") || frame.hidden)
      failed();
    return;
  }
  const state = JSON.parse(data.textContent);
  if (requestOwner) {
    requestOwner = false;
    if (!state.owner && !state.setup) return open("login");
  }
  lang = state.lang;
  translate();
  frame.title = "th0ughts · " + doc.title;
  frame.hidden = false;
  status.hidden = true;
  for (const key of ["owner", "reader"]) {
    const button = $("#" + key);
    button.disabled = false;
    button.setAttribute(
      "aria-pressed",
      String(
        (key === "owner") ===
          !!(state.owner || state.setup || doc.querySelector("#login")),
      ),
    );
  }
  const hint = doc.querySelector("#login")
    ? labels[lang].login + " · th0ughts-demo"
    : "";
  notice(hint);
  async function authenticator() {
    clearTimeout(timer);
    try {
      const response = await frame.contentWindow.fetch("./demo/code");
      const { code } = await response.json();
      if (doc !== frame.contentDocument) return;
      if (!code) return notice(hint);
      notice(
        [hint, labels[lang].otp + " · " + code].filter(Boolean).join("   /   "),
      );
      timer = setTimeout(authenticator, 30100 - (Date.now() % 30000));
    } catch {
      /* The frame may have navigated away. */
    }
  }
  if ((hint && !state.newSite) || state.owner) void authenticator();
  frame.contentWindow.navigator.serviceWorker.onmessage = ({ data }) => {
    if (data.authenticator) void authenticator();
    if (/^\d{6}$/.test(data.mail))
      notice(labels[lang].mail + " · " + data.mail);
  };
};
$("#reader").onclick = () => open("reader/");
$("#owner").onclick = () => {
  requestOwner = true;
  open("");
};
async function initialize(action) {
  const reset = action !== "open";
  if (reset && !confirm(labels[lang].confirm)) return;
  dialog.close();
  if (reset) {
    frame.src = "about:blank";
    frame.hidden = true;
    status.hidden = false;
    notice("");
  }
  try {
    const ok = await new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(reject, 90000);
      channel.port1.onmessage = (e) => {
        clearTimeout(timer);
        resolve(e.data);
      };
      worker.postMessage({ action, lang }, [channel.port2]);
    });
    if (!ok) return failed();
    if (reset) {
      history.replaceState(null, "", "?lang=" + lang);
      for (const key of ["editing", "timeline-like", "timeline-bookmark"])
        sessionStorage.removeItem("th0ughts-demo:" + key);
    }
    const post = new URLSearchParams(location.search).get("post");
    if (!reset && post && /^[a-zA-Z0-9_-]{1,128}$/.test(post)) {
      frame.src = "./app/?lang=" + lang + "&post=" + post;
    } else open(action === "setup" ? "login" : "");
  } catch {
    failed();
  }
}
for (const action of ["setup", "reset"])
  $("#" + action).onclick = () => initialize(action);
try {
  const registration = await navigator.serviceWorker.register("./worker.js", {
    scope: "./app/",
  });
  worker =
    registration.active || registration.installing || registration.waiting;
  if (worker.state !== "activated")
    await new Promise((resolve, reject) => {
      worker.onstatechange = () => {
        if (worker.state === "activated") resolve();
        if (worker.state === "redundant") reject();
      };
    });
  await initialize("open");
} catch {
  failed();
}
