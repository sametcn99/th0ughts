import "../common.ts";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { safe, stats, styles, table } from "../reports/shared.ts";
import { drivers, missingChecks } from "./requirements.ts";
import { controls } from "./controls.ts";
import { decisions } from "./decisions.ts";

type Evidence = {
  version: string;
  revision: string;
  dirty: boolean;
  sha256: string;
  go: string;
  finished: string;
  recovery?: string;
  drill: { posts: number; bytes: number; ageMs: number; removed: boolean };
  locks: Record<string, string>;
  tests: { pkg: string; name: string; status: string }[];
  specs: { name: string; file: string; passed: boolean }[];
  headers: {
    path: string;
    status: number;
    cache: string;
    frame: string;
    referrer: string;
    mime: string;
    hsts: string;
    csp: string;
  }[];
  compose: {
    file: string;
    ro: boolean;
    drop: boolean;
    priv: boolean;
    port: string;
  }[];
  workflows: { file: string; count: number; pinned: number }[];
};
const e: Evidence = JSON.parse(
  readFileSync(".audit/raw/security.json", "utf8"),
);
const passed = e.tests.filter((t) => t.status === "pass"),
  skipped = e.tests.filter((t) => t.status === "skip");
const ok = (name: string) => passed.some((t) => t.name === name);
const recovery = e.recovery?.endsWith("ms")
  ? parseFloat(e.recovery).toLocaleString("tr-TR", {
      maximumFractionDigits: 1,
    }) + " ms"
  : e.recovery?.endsWith("s") && !e.recovery.includes("µ")
    ? parseFloat(e.recovery).toLocaleString("tr-TR", {
        maximumFractionDigits: 3,
      }) + " sn"
    : (e.recovery ?? "ölçülmedi");
const titleDate = new Date(e.finished).toLocaleString("tr-TR", {
  timeZone: "Europe/Istanbul",
  dateStyle: "long",
  timeStyle: "short",
});
const yes = (v: boolean) => (v ? "Var" : "İncele");
const labels = [
  "Özet",
  "Erişim",
  "Kontroller",
  "HTTP",
  "Dağıtım",
  "Düzeltmeler",
  "Kanıtlar",
];
const nav = [
  "ozet",
  "erisim",
  "kontroller",
  "http",
  "dagitim",
  "oneriler",
  "kanit",
];
const pins = e.workflows.reduce((sum, w) => sum + w.pinned, 0);
const uses = e.workflows.reduce((sum, w) => sum + w.count, 0);
const matched = e.compose.filter((r) => r.ro && r.drop && r.priv).length;
const missing = missingChecks(e);
const driverPass = drivers.filter(
  (d) => ok("TestDrivers/" + d) && ok("TestPublishingMatrix/" + d),
);
const deps = (s: string) =>
  e.tests.find((t) => t.name === s)?.status === "skip"
    ? "Atlandı"
    : ok(s)
      ? "Geçti"
      : "Kayıt yok";
const link = (id: string) => `<a href="#${id}" class="pill">${id} ↗</a>`;
const htmlLink = (file: string, label: string) =>
  existsSync(".audit/" + file) ? `<a href="${file}">${label} ↗</a>` : "";
const cards = controls
  .map((c) => {
    const refs = [...c.tests, ...(c.browser ?? [])];
    const verified =
      c.tests.every(ok) &&
      (c.browser ?? []).every((name) =>
        e.specs.some((s) => s.name === name && s.passed),
      );
    if (!verified) throw Error("Evidence missing for " + c.id);
    return `<article id="${c.id}"><div class="row"><span class="pill">${c.id} · Yerel test</span><span class="small">${refs.length} senaryo</span></div>
 <h3>${safe(c.title)}</h3><p>${safe(c.evidence)}</p><p class="limit"><b>Sınır</b> · ${safe(c.limit)}</p>
 <details><summary>Kaynak ve testler</summary><ul>${c.sources.map((s) => `<li><code>${safe(s)}</code></li>`).join("")}</ul>${refs.map((s) => `<div class="mono proof">✓ ${safe(s)}</div>`).join("")}</details></article>`;
  })
  .join("");
const checks = decisions
  .map(
    (
      d,
      i,
    ) => `<article class="task" id="is-${i + 1}"><div class="row"><span class="eyebrow">0${i + 1}　 ${safe(d.when)}</span><span class="small">${safe(d.owner)}</span></div>
<h3>${safe(d.title)}</h3><p>${safe(d.risk)}</p><div class="grid"><div><b>Yerelde uygulandı</b><p>${safe(d.choice)}</p></div><div><b>Gerçek kurulumda doğrulanacaklar</b><p>${safe(d.accept)}</p>${d.links.map(link).join(" ")}</div></div>
<label><input type="checkbox"> Bu maddenin kanıtını inceledim</label></article>`,
  )
  .join("");
function interactive() {
  const tasks = document.querySelectorAll<HTMLInputElement>(".task input");
  const count = document.querySelector("output")!;
  const progress = document.querySelector("progress")!;
  function sync() {
    const done = Array.from(tasks).filter((x) => x.checked).length;
    count.textContent = done + " / " + tasks.length;
    progress.value = done;
  }
  tasks.forEach((x) => x.addEventListener("change", sync));
  document.querySelector("#reset")!.addEventListener("click", () => {
    tasks.forEach((x) => (x.checked = false));
    sync();
  });
  const btn = document.querySelector<HTMLButtonElement>("#expand")!;
  btn.addEventListener("click", () => {
    const next = btn.getAttribute("aria-expanded") !== "true";
    document
      .querySelectorAll<HTMLDetailsElement>(".cards details")
      .forEach((x) => (x.open = next));
    btn.setAttribute("aria-expanded", String(next));
    btn.textContent = next ? "Kaynakları kapat" : "Tüm kaynakları göster";
  });
  sync();
}
const js = "(" + interactive.toString() + ")()";
const hash = createHash("sha256").update(js).digest("base64");
const method = `<section id="kanit"><div class="eyebrow">07　 TEKRARLANABİLİRLİK</div><h2>Ölçüm kaydı</h2>
<p>${safe(titleDate)} · İstanbul · ${safe(e.go)} · nativekv · Go yarış denetimi ve Chromium. Çalışma ağacı ${e.dirty ? "yerel değişiklikler içeriyordu" : "temizdi"}. Temel commit ile incelenen derlemeyi ayırt etmek için dosya özeti ayrıca verildi.</p>
<div class="chart"><b>Temel commit</b><div class="mono">${safe(e.revision)}</div><b>Yerel uygulama · SHA-256</b><div class="mono">${safe(e.sha256)}</div></div>
<details><summary>Bağımlılık dosyaları · SHA-256</summary>${table(["Dosya", "Özet"], Object.entries(e.locks))}</details>
<p>Go modül önbelleği <code>go mod verify</code> ile doğrulandı. Harici güvenlik bültenleri, güncel CVE eşleştirmesi, bağımsız sızma testi ve canlı altyapı kapsam dışında. Projenin <code>docs/security.md</code> içindeki ASVS eşlemesi incelemeye yön verdi. Bağımsız bir ASVS uygunluk seviyesi belirlenmedi.</p>
<details><summary>Atlanan testler · ${skipped.length}</summary>${table(
  ["Paket", "Test"],
  skipped.map((t) => [t.pkg, t.name]),
)}</details>
<details><summary>Tüm Go test kayıtları · ${e.tests.length}</summary>${table(
  ["Paket", "Test", "Sonuç"],
  e.tests.map((t) => [t.pkg, t.name, deps(t.name)]),
)}</details>
<details><summary>Chromium senaryoları · ${e.specs.length}</summary>${table(
  ["Dosya", "Senaryo", "Sonuç"],
  e.specs.map((t) => [t.file, t.name, t.passed ? "Geçti" : "İncele"]),
)}</details>
<p>Yeniden üretmek için proje kökünde <code>node scripts/audit/security/run.ts</code> çalıştır. İnceleme metni v0.1.2 kaynaklarına aittir. Yeni sürümlerde gözlemler yeniden değerlendirilmeli.</p>
<div class="row">${htmlLink("raw/security.json", "Süzülmüş test kanıtları")} ${htmlLink("before-security/guvenlik.html", "Düzeltme öncesi rapor")} ${htmlLink("analiz.html", "Ürün incelemesi")} ${htmlLink("iyilestirmeler.html", "İyileştirme planı")}</div></section>`;
const html = `<!doctype html><html lang="tr"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>th0ughts · Güvenlik araştırması · ${safe(e.version)}</title>
<style>${styles(false)}
body{overflow-wrap:anywhere}h2{margin-top:9px}.eyebrow{letter-spacing:.065em}.hero{padding-top:38px}nav{gap:12px 20px}
.pill,.proof{color:var(--accent)}.proof{padding-block:4px}.limit{border-left:2px solid var(--amber);padding-left:12px}.limit b{color:var(--amber)}
.cards article{display:flex;flex-direction:column}.cards details{margin:auto 0 0;padding:14px;background:var(--bg)}
summary{font-size:16px}.task h3{margin-top:10px}.task label{display:block;padding-block:10px;cursor:pointer}.task:has(input:checked){border-color:var(--accent)}
input,progress{accent-color:var(--accent)}input{width:18px;height:18px;vertical-align:middle}progress{width:min(320px,100%);height:12px}
button{background:#19303b;color:var(--accent);font:inherit;border:1px solid #385363;border-radius:8px;padding:9px 13px;cursor:pointer}
button:focus-visible,input:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
output{font:600 18px ui-monospace,monospace}.chart .mono{color:var(--accent);margin:4px 0 14px}.row{margin-bottom:12px}
.flow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.flow article{border-top:3px solid var(--accent)}.flow article:last-child{border-color:var(--amber)}
@media(max-width:760px){.flow{grid-template-columns:1fr}.stats strong{font-size:22px}nav{gap:10px 14px}.task h3{font-size:21px}.grid{gap:12px}}
@media print{details>*{display:block!important}body{print-color-adjust:exact}button{display:none}.scroll{overflow:visible}article{break-inside:avoid}table{font-size:10px}th{white-space:normal}}
</style><body id="top"><header><b>◒ th0ughts</b>${htmlLink("analiz.html", "Ürün incelemesi")}</header>
<main><section class="hero"><div class="eyebrow">GÜVENLİK ARAŞTIRMASI　·　${safe(e.version)}　·　${safe(titleDate)}</div>
<h1>Özel içerik nerede korunuyor?</h1>
<p>Yayına alınmamış bir çeviri okurdan gizli kalıyor. Aynı metin, izin verilen bir otomasyon istemcisine ve taşınabilir yedeğe ulaşabiliyor. Bu iki kopyanın kimde kaldığı, yayına çıkmadan önce verilecek en önemli güvenlik kararlarından biri.</p></section>
<nav>${nav.map((id, i) => `<a href="#${id}">${labels[i]}</a>`).join("")}</nav>
${stats([
  [String(passed.length), "Go başarısı · alt testler dahil"],
  [String(e.specs.filter((s) => s.passed).length), "Geçen Chromium senaryosu"],
  [driverPass.length + " / " + drivers.length, "Her iki testi geçen sürücü"],
  [String(skipped.length), "Atlanan Go testi"],
])}
<section id="ozet"><div class="eyebrow">01　 YÖNETİCİ ÖZETİ</div><h2>Beş güvenlik önerisi için yapılan değişiklikler</h2>
<p>Şifreli indirme ve açık izin seçimi eklendi. Yeni yorum bildirimleri içerik paylaşmadan başlıyor. HTTPS oturumu ve geri yükleme yerelde sınandı. Sürüm iş akışı eksik servis kanıtında yayını durduracak şekilde düzenlendi. Üretimdeki sertifikalar, arşiv erişimi ve harici servisler için işletim kanıtı gerekiyor.</p>
<div class="grid"><article><span class="pill">S1 · Yerel TLS</span><h3>Giriş ve çıkış doğrulandı</h3><p>Test proxy’sinde sunucu sertifikası zinciri, özel önizleme, HSTS, çerez nitelikleri ve oturum iptali beklenen sonuçları verdi.</p>${link("K03")}</article>
<article><span class="pill">S2 · Kurtarma</span><h3>Örnek geri yükleme · ${safe(recovery)}</h3> <p>SQLite → şifreli saklama → JSON dizini. Ölçüm şifreli kopyanın okunmasıyla başladı ve içerik kontrolleriyle bitti. Yedek oluşturmayı kapsamıyor.</p><p>${e.drill.posts.toLocaleString("tr-TR")} gönderi · ${e.drill.bytes.toLocaleString("tr-TR")} bayt · geri yükleme başında kopya yaşı ${e.drill.ageMs} ms. Geçici arşiv ${e.drill.removed ? "silindi" : "kontrol edilmeli"}. Bu sentetik ölçüm gerçek kesinti ve veri kaybı hedeflerinin yerini tutmaz.</p>${link("K10")}</article></div>
<div class="callout"><b>Dağıtımdan önce</b><p>İlk gerçek yedeğin nasıl korunacağını ve genel HTTPS adresinin nasıl doğrulanacağını kayıt altına al. Beş düzeltmenin ayrıntılarını <a href="#oneriler">uygulama listesinde</a> incele. Sayılar tüm test paketini içeriyor. Güvenlik puanı veya üretim onayı vermiyor.</p></div></section>
<section id="erisim"><div class="eyebrow">02　 VERİ AKIŞI</div><h2>Bir taslağın üç farklı kopyası</h2>
<div class="flow"><article><b>01 · Tarayıcı</b><p>Yazım sırasında sekme depolaması. Yazar düzenlemeyi sürdürebiliyor. Çıkış işleyicisi yerel kopyayı temizliyor.</p>${link("K05")}</article>
<article><b>02 · Sunucu</b><p>Kaydedilmiş taslak ve özel çeviri. Yayın durumu, yazar oturumu ve otomasyon kapsamı görünürlüğü belirliyor.</p>${link("K04")}</article>
<article><b>03 · Dış kopya</b><p>Yedek ZIP veya yetkili istemciye aktarılmış veri. Saklama ve silme sorumluluğu kopyayı alan sisteme geçiyor.</p>${link("K10")}</article></div>
${table(
  ["Aktör", "Sınır", "Gerekli karar"],
  [
    [
      "Anonim okur",
      "Yayımlanan içerik, RSS, Markdown ve genel medya",
      "Özel yanıtları paylaşılan önbellekten ayır.",
    ],
    [
      "Yazar",
      "12 saatlik oturum. Bazı işlemler son 10 dakika içinde doğrulama ister.",
      "İkinci faktör ve hesap kurtarma yöntemini belirle.",
    ],
    [
      "API / MCP istemcisi",
      "Özel içerik, posts:read yetkisiyle istenebilir.",
      "Genel okuma için anonim erişimi tercih et.",
    ],
    [
      "Misafir yorumcu",
      "Moderasyon ve isteğe bağlı posta kodu",
      "Gerekli e-posta güvencesini seç.",
    ],
    [
      "Webhook alıcısı",
      "Etkinleştirildiğinde yorum olayı ve içeriği",
      "İmza ve saklama sorumluluğunu yazılı belirle.",
    ],
    [
      "İşletmeci",
      "Yedekler, ana anahtar, günlükler, TLS ve sürüm zinciri",
      "Kurtarma yetkisini ve saklama süresini sınırla.",
    ],
  ],
)}
<p class="small">Kaynaklar · feed/service.go satır 47, feed/auth.go satır 215, docs/interfaces.md ve aşağıdaki testler.</p></section>
<section id="kontroller"><div class="eyebrow">03　 UYGULAMA KONTROLLERİ</div><div class="row"><h2>${controls.length} kontrol alanı</h2><button id="expand" aria-expanded="false">Tüm kaynakları göster</button></div><p>Her kartta kodun ne yaptığı, ilgili testlerin neyi sınadığı ve gözlemin sınırı birlikte veriliyor. Bir test birden fazla kontrolü destekleyebilir.</p><div class="grid cards">${cards}</div></section>
<section id="http"><div class="eyebrow">04　 TARAYICI YANITLARI</div><h2>Akış ve giriş aynı önbellek politikasını kullanmıyor</h2>
<p>Boş bir örnek kurulumda Türkçe ve İngilizce sayfalar oturumsuz açıldı. Akış yanıtı yeniden doğrulama istiyor. Giriş sayfası tarayıcıya yanıtı saklamamasını bildiriyor. Dört ölçüm HTTP üzerinden yerelde alındı. HSTS ayrı TLS testiyle sınandı.</p>
${table(
  ["Yol", "Durum", "Cache-Control", "Çerçeve", "Referrer", "MIME", "HSTS"],
  e.headers.map((h) => [
    h.path,
    h.status,
    h.cache,
    h.frame,
    h.referrer,
    h.mime,
    h.hsts,
  ]),
)}
<details><summary>İçerik güvenliği politikası</summary><p>Betikler aynı kökenle sınırlı. Nesne yükleme ve temel URL değişikliği kapalı. Her yanıta özgü stil değeri kayıttan çıkarıldı.</p>
${[...new Set(e.headers.map((h) => h.csp))].map((s) => `<code>${safe(s)}</code>`).join("")}</details></section>
<section id="dagitim"><div class="eyebrow">05　 DAĞITIM VE TEDARİK ZİNCİRİ</div><h2>Hangi katmanlar yerelde sınandı?</h2>
<div class="callout"><b>${missing.length ? "Sürüm için " + missing.length + " test sonucu eksik" : "Zorunlu testler geçti"}</b><p>${missing.length ? "Bu kayıtla yayın durur. Eksik kontroller aşağıda listeleniyor." : "Bağımlılık bültenleri ve sürüm dosyaları ayrıca doğrulanmalı."}</p>${missing.map((name) => `<div class="mono">${safe(name)}</div>`).join("")}</div>
<p>İki sütun sırasıyla sürücünün temel sözleşmesini ve yayın görünürlüğünü gösterir. <code>TestS3RoundTrip</code> sonucu · ${deps("TestS3RoundTrip")}. Sağlayıcı erişimi kullanılmadı.</p>
${table(
  ["Sürücü", "TestDrivers", "TestPublishingMatrix"],
  drivers.map((d) => [
    d,
    deps("TestDrivers/" + d),
    deps("TestPublishingMatrix/" + d),
  ]),
)}
<div class="grid"><article><h3>${matched} / ${e.compose.length} Compose tarifi</h3><p>Uygulama hizmetinde salt okunur kök dosya sistemi, tüm Linux yeteneklerinin bırakılması ve yeni ayrıcalık kazanımının engellenmesi birlikte aranıyor. Dockerfile son aşamada app kullanıcısına geçiyor.</p></article>
<article><h3>${pins} / ${uses} Action başvurusu</h3><p>Harici <code>uses</code> satırlarında tam commit kimliği arandı. Aynı Action farklı adımlarda sayılabilir. Konteyner etiketleri, paket sürümleri ve yayıncı güveni bu ölçüme dahil değil.</p></article></div>
<details><summary>Dosya bazında yapılandırma</summary><p>Uygulama bloklarındaki bildirimler sayıldı. Çalışan bir kümenin ayarları, ortam değişkenleri ve birleştirilmiş Compose çıktısı incelenmedi.</p>
${table(
  [
    "Dosya",
    "Salt okunur",
    "cap_drop ALL",
    "no-new-privileges",
    "Varsayılan erişim",
  ],
  e.compose.map((r) => [r.file, yes(r.ro), yes(r.drop), yes(r.priv), r.port]),
)}
${table(
  ["İş akışı", "Harici başvuru", "Commit ile sabit"],
  e.workflows.map((w) => [w.file, w.count, w.pinned]),
)}</details></section>
<section id="oneriler"><div class="eyebrow">06　 UYGULAMA KAYDI</div><h2>Yerel düzeltmeler ve dağıtım kontrolleri</h2>
<p>Öncelik sırası, özel verinin etkisi ve kontrolün ne zaman gerekli olduğuna göre verildi. İşaretler yalnızca bu sayfadaki inceleme ilerlemesini gösteriyor. Proje ayarları değişmez.</p>
<div class="row"><output aria-live="polite">0 / ${decisions.length}</output><progress aria-label="İncelenen maddeler" value="0" max="${decisions.length}"></progress><button id="reset">İşaretleri temizle</button></div>
${checks}</section>${method}</main><footer><a href="#top">Başlangıca dön ↑</a>${htmlLink("raw/security.json", "Kanıt dosyası")}</footer><script>${js}</script></body></html>`;
writeFileSync(".audit/guvenlik.html", html);
