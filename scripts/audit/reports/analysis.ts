import { readFileSync, existsSync } from "node:fs";
import { pct } from "../common.ts";
import { base, read, table, bar, shot, stats, render, safe } from "./layout.ts";
type View = {
  id: string;
  width: number;
  lang: string;
  overflow: number;
  passed: number;
  manual: string[];
  violations: { id: string; count: number }[];
};
const ui = read("raw/ui"),
  views: View[] = ui.views,
  f = ui.flows;
const m = read("raw/mobile"),
  pages = read("raw/pages"),
  http = read("raw/http"),
  routes: Record<string, number | string>[] = read("raw/routes");
const tests = readFileSync(".audit/raw/go.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l))
  .filter((x) => x.Test);
const passed = tests.filter((t) => t.Action === "pass"),
  skipped = tests.filter((t) => t.Action === "skip");
const perf = read("raw/browser").stats;
const names: Record<string, string> = {
  timeline: "Akış",
  post: "Farklı gönderiler",
  repeated: "Tek arama",
  varied: "Grup aramaları",
  empty: "Sonuçsuz arama",
  rss: "RSS",
  md: "Markdown",
};
type Run = {
  name: string;
  errors: number;
  samples: object[];
  p50: number;
  p95: number;
  p99: number;
};
const runs: Run[] = http.runs;
const total = runs.reduce((a, r) => a + r.samples.length, 0),
  errors = runs.reduce((a, r) => a + r.errors, 0);
const median = (key: string, field: "p50" | "p95" | "p99") =>
  +pct(
    runs.filter((r) => r.name === key).map((r) => r[field]),
    50,
  ).toFixed(2);
const routeRows = [...new Set(routes.map((r) => r.path))].map((path) => {
  const rows = routes.filter((r) => r.path === path);
  const p = (key: string) =>
    pct(
      rows.map((r) => Number(r[key])),
      75,
    );
  return [
    path,
    rows.length,
    p("fcp"),
    p("lcp"),
    p("field") ? Math.round(p("field")) : "—",
    p("cls").toFixed(3),
    p("bytes"),
  ];
});
const native = ["sqlite", "redb", "lmdb"]
  .flatMap((driver) => {
    const name = "smoke/" + driver + "-heavy";
    if (!existsSync(".audit/" + name + ".json")) return [];
    const { results: r, failures, meta } = read(name);
    if (
      !r.burst3 ||
      !r.mobile ||
      meta.commit !== base.revision ||
      meta.version !== base.version ||
      failures.length
    )
      return [];
    const rows = Object.keys(r.burst1).map((k) => {
      const values = [1, 2, 3].map((n) => r["burst" + n][k].P95ms);
      return [k, ...values, pct(values, 50)];
    });
    return [
      `<h3>${driver} · Mobil LCP ${r.mobile.p75.LCP} ms</h3>${table(["Senaryo", "1. tur", "2. tur", "3. tur", "Medyan p95 · ms"], rows)}`,
    ];
  })
  .join("");
function finding(
  id: string,
  p: number,
  title: string,
  text: string,
  source: string,
) {
  return `<article id="${id}"><a class="pill p${p}" href="iyilestirmeler.html#${id}">P${p} · ${id} ↗</a><h3>${title}</h3><p>${text}</p><small class="mono">${source}</small></article>`;
}
type Login = {
  variant: string;
  first: number;
  firstWire: number;
  field: number;
  editor: number;
  transferred: number;
  combinedMs: number;
};
const login: Login[] = read("raw/editor");
const variants = [...new Set(login.map((r) => r.variant))];
const loginP75 = (variant: string, key: Exclude<keyof Login, "variant">) =>
  Math.round(
    pct(
      login.filter((r) => r.variant === variant).map((r) => r[key]),
      75,
    ),
  );
const compare = variants.includes("before")
  ? " İlk gövde yükü %" +
    Math.round(
      100 * (1 - loginP75("app", "first") / loginP75("before", "first")),
    ) +
    " azaldı. İki aşamanın toplam p75 farkı " +
    (loginP75("app", "combinedMs") - loginP75("before", "combinedMs")) +
    " ms."
  : "";
type Search = {
  count: number;
  round: number;
  mode: string;
  p95: number;
  rssKiB: number;
  cache: Record<string, number>;
};
const search: Search[] = read("raw/search-scale");
const oldSearch: Search[] = existsSync(".audit/before/raw/search-scale.json")
  ? read("before/raw/search-scale")
  : [];
const feed: {
  manual: boolean;
  target: number;
  nodes: number;
  p95: number;
  heap: number;
  found: boolean;
  focus: boolean;
  loadTasks: number[];
  scrollTasks: number[];
}[] = read("raw/long-feed");
const drift =
  f.overwritten ||
  !f.recovered ||
  !f.afterReload ||
  f.prompts !== 1 ||
  !f.tag ||
  f.tagAfter !== f.tag ||
  f.initial === f.noMatch ||
  !f.nojsLogin.includes("JavaScript") ||
  views.some((v) => v.violations.length || v.overflow) ||
  perf.unexpected ||
  errors ||
  !["TestHTTPSProxySession", "TestEncryptedRecoveryDrill"].every((name) =>
    passed.some((t) => t.Test === name),
  );
const recovery = tests
  .find(
    (t) =>
      t.Test === "TestEncryptedRecoveryDrill" &&
      t.Output?.includes("recovery drill including checks"),
  )
  ?.Output.match(/checks: ([\d.]+ms)/)?.[1];
const archive = existsSync(".audit/before/analiz.html")
  ? '<p><a href="before/analiz.html">İlk analizi aç</a> · <a href="before/iyilestirmeler.html">İlk önerileri aç</a></p>'
  : "";
render(
  false,
  "11 bulgunun yerel doğrulaması",
  "Taslak geçişi, arama kapsamı ve giriş ekranı için yeni kontroller eklendi. Okur arayüzünü, HTTPS oturumunu, geri yüklemeyi ve performans değişimlerini aynı incelemede takip edebilirsin.",
  `
${archive}${drift ? '<div class="callout">Yeni ölçüm beklenen davranıştan ayrıldı. Ham sonuçları kontrol et.</div>' : ""}
${stats([
  [String(views.length), "axe ile incelenen görünüm"],
  [
    String(
      views.reduce(
        (n, v) => n + v.violations.reduce((s, x) => s + x.count, 0),
        0,
      ),
    ),
    "işaretlenen öğe",
  ],
  [m.p75.LCP + " ms", "Mobil akış · LCP p75"],
  [errors + " / " + total, "HTTP hatası / ölçüm"],
])}
<section id="ux"><div class="eyebrow">01　 GÖREVLER</div><h2>Yazarın metni ve okurun araması</h2>
<div class="grid">
${finding("UX1", 1, "Yazıya dön, kaydet veya vazgeç", "Yenilemeden sonra geri gelen metinle başka bir yazı seçildi. Açılan onay sayısı " + f.prompts + ". Escape ve ikinci yenilemeden sonra metin " + (f.afterReload ? "korundu." : "kayboldu.") + " Etkin dil, ek, etiket, kayıt çakışması ve eşzamanlı seçimler tarayıcı testinde. Yayındaki yazıda kaydet ve geç seçeneği kapalı. Tarayıcının oturum depolaması yoksa editör uyarır.", "web/owner.jsx · web/settings.jsx · tests/browser/review.spec.ts")}
${finding("UX2", 2, "Etiket aramanın parçası", "“defterime” aramasında önceki etiket #" + f.tag + ", gönderimden sonra #" + f.tagAfter + ". Eşleşme sayısı " + f.matches + ". Etiket kaldırılırsa sorgu ve dil kalır. Yeni arama ilk sayfaya döner. Bu bağlantılar JavaScript kapalıyken de çalışır.", "server/page.go · feed/integration_test.go")}
${finding("UX3", 2, "Boşluğun nedeni ve çıkış yolu", "Sıfır gönderiyle ilk açılışta “" + f.initial + "” görülüyor. Sonuç vermeyen aramada “" + f.noMatch + "” gösteriliyor. Temizleme bağlantısı seçili dilin ilk sayfasına dönüyor.", "server/page.go · server/locales/")}
${finding("UX4", 2, "Girişin bekleme ve hata durumları", "Modül yüklenirken açıklama ve tekrar deneme bağlantısı var. JavaScript kapalıysa sunucu gereksinimi açıklıyor. Okur aynı koşulda ilk " + f.first + " ve sonraki " + f.second + " yazıya erişti. Giriş formu iki adımlı kodun hangi durumda gerekli olduğunu belirtiyor.", "web/login.ts · web/shared.jsx · server/page.go")}
</div>
<div class="shots">${shot("switch", "Yazarın geçiş onayı")}${shot("filtered", "Etiketten sonra arama")}${shot("no-match", "Sonuçsuz sorgu")}${shot("nojs", "JavaScript kapalı giriş")}</div>
<p><b>Korunacak davranışlar</b> · Dil menüsünde Enter ve Escape sonrasında odak düğmeye döndü. Ayarlar kapandığında odak “${safe(f.focusBack)}” üzerinde kaldı. Yorum formu açıldığında imleç metin alanına geçti. Sayfalama JavaScript kapalıyken de bağlantıyla ilerliyor. Bunlar klavye kullanımı ve kesintili bağlantı açısından değerli.</p>
</section>
<section id="ui"><div class="eyebrow">02　 GÖRSEL DÜZEN VE ERİŞİLEBİLİRLİK</div><h2>Okuma alanı ve dokunma hedefleri</h2>
<p>Varsayılan Paper temasında ilk metnin genişliği 320 px ekranda ${ui.views.find((v: View) => v.id === "paper-320")?.firstText} px, 390 px ekranda ${ui.views.find((v: View) => v.id === "feed")?.firstText} px ve 1440 px ekranda ${ui.views.find((v: View) => v.id === "paper-1440")?.firstText} px. Avatar için ayrılan sabit 50 px, dar ekranda satırları kısaltıyor. Büyük ekranda ortalanmış tek sütun ve kısa satırlar korunuyor. Kısa notta kalıcı bağlantı tarih üzerinde, makalede başlık ve “Yazıyı oku” da var. Dokunmatik ekranda tarihin bağlantı olduğu zor anlaşılabilir.</p>
<div class="grid">
${finding("UI1", 2, "Görselden sonra dokunma alanı", "İlk incelemede 15 px yüksekliğindeki etiketleri işaretleyen denetim artık 320 ve 390 px genişliklerde tekrarlanıyor. Etiket kutuları iki yönde en az 24 CSS px, görselle aralarında ek boşluk var. Dokunma testi etiketin kendi listesine yönlendiriyor.", "server/assets/app.css · .tag")}
${finding("UI2", 2, "Lagoon açıklamasında kontrast", "Önceki 4,32∶1 oranı için varsayılan metin rengi #153c33 oldu. Özel zeminde oran 4,5∶1 altına düştüğünde ayarlar uyarıyor ve varsayılan rengi geri getirebiliyor. Açık ve koyu sistem tercihleri iki dilde ve iki genişlikte taranıyor.", "themes/lagoon/index.html · web/settings.jsx")}
</div>
<div class="shots">${shot("paper-320", "Paper · 320 px")}${shot("article", "Makale sonundaki etiketler")}${shot("theme-lagoon", "Lagoon · açıklama metni")}${shot("comments", "Yorum formu ve odak")}</div>
<p>${views.filter((v) => v.overflow === 0).length} görünümde belge düzeyinde yatay taşma yok. Tablo axe-core ${ui.axe} ile WCAG 2.0, 2.1 ve 2.2 A/AA etiketli kontrolleri kapsıyor. Kural sayıları puan değildir. Elle kontrol sütunundaki sonuçlar kesin ihlal olarak sayılmadı. Ekran okuyucuyla canlı oturum ve gerçek cihaz kullanıcı araştırması yapılmadı.</p>
${table(
  [
    "Ekran",
    "px",
    "Dil",
    "Taşma px",
    "Geçen kural",
    "İşaretlenen",
    "Elle kontrol",
  ],
  views.map((v) => [
    v.id,
    v.width,
    v.lang,
    v.overflow,
    v.passed,
    v.violations.map((x) => x.id + " × " + x.count).join(", ") || "—",
    v.manual.join(", "),
  ]),
)}
<details><summary>Tüm ekran görüntülerini incele</summary><div class="shots">${views.map((v) => shot(v.id, v.id)).join("")}</div></details>
<p class="small"><a href="https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html">W3C · Hedef boyutu ve istisnalar</a>　 <a href="https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html">W3C · Metin kontrastı</a></p></section>
<section id="guvenlik"><div class="eyebrow">03　 GÜVENLİK</div><h2>Kim hangi veriye erişiyor?</h2>
<p>Tek sahipli kurulumda anonim okur, yorumcu, oturum açmış yazar ve kapsamlı otomasyon anahtarı farklı yetkilere sahip. Aşağıdaki değerlendirme kaynak koduna, projenin savunma testlerine ve üç normal HTTP yanıtına dayanıyor. Üretim altyapısı, bağımsız ASVS uygunluğu, sızma testi ve güncel bağımlılık açıklarının taranması kapsam dışında.</p>
${table(
  ["Sınır", "Mevcut koruma", "Kanıt ve kapsam"],
  [
    [
      "Hesap",
      "Argon2id, 64 MiB, 3 tur. Karşılaştırma sabit zamanlı. İkinci faktör ve kurtarma testleri geçti.",
      "feed/auth.go 84–157 · TestTOTPAndRevocation",
    ],
    [
      "Oturum",
      "12 saatlik kayıt. HttpOnly, SameSite=Strict ve güvenli taşıma dalında __Host- ile Secure. Yazmada origin, fetch metadata ve oturum başlığı kontrolü.",
      "feed/auth.go 206–218 · server/app.go 227–282. TestHTTPSProxySession.",
    ],
    [
      "Yetki",
      "CLI ve MCP araçları kapsamla filtreleniyor. İptal ve görünürlük testleri geçti.",
      "TestCLIAndStdio · TestMCPBearerRevocation · TestUpdateCommandsRequireOwner",
    ],
    [
      "Taslak ve medya",
      "Oturumlu istekler genel önbelleğin dışında. Yayından kaldırma ve küçük görsel görünürlüğü testleri geçti.",
      "server/cache.go 158–184 · TestPublicVisibility · TestThumbnailRevalidationFollowsVisibility",
    ],
    [
      "Tema ve çıktı",
      "Kısıtlı tema derlemesi, yerel betik politikası ve stil nonce değeri. Tema testleri ve kayıtlı fuzz örnekleri geçti.",
      "themes/theme.go · TestRestrictedTheme · server/page.go 303–315. Süreli fuzz çalışması yok.",
    ],
    [
      "Yorumlar",
      "Posta doğrulama politikası, tek kullanımlık kod ve yükleme kuralları test edildi. DNS iletimi tek başına posta kutusu sahipliğini göstermez.",
      "TestGuestCommentEmailPolicies · TestCodeOnlyWorksOnceForItsPost · docs/deployment.md",
    ],
    [
      "Yedek",
      "Yakın zamanda doğrulanmış sahip kontrolü. ZIP aktarımı ve kesilen geri yüklemeyi toparlama testi geçti.",
      "server/backup.go 12–58 · TestPortableMediaBackup · TestRestartRollsBackInterruptedRestore",
    ],
    [
      "İşletim",
      "Eylem listesi, kimlik türü, durum ve süre kaydı. Son Docker aşaması app kullanıcısıyla çalışıyor.",
      "server/audit.go 17–48 · Dockerfile. Log saklama ve gerçek dosya izinleri doğrulanmadı.",
    ],
  ],
)}
<h3>Yerel yanıtlar</h3>${table(
    ["Yol", "HTTP", "Cache-Control", "Kodlama", "Çerçeve", "HSTS"],
    read("raw/headers").map(
      (x: {
        path: string;
        status: number;
        headers: Record<string, string>;
      }) => [
        x.path,
        x.status,
        x.headers["cache-control"],
        x.headers["content-encoding"],
        x.headers["x-frame-options"],
        x.headers["strict-transport-security"] ?? "Yerelde yok",
      ],
    ),
  )}
<p>Üç yanıtta da <code>nosniff</code>, <code>same-origin</code> referrer politikası ve CSP içinde <code>script-src 'self'</code>, <code>object-src 'none'</code>, <code>base-uri 'none'</code> görüldü. Yerel HTTP üzerinde HSTS beklenmiyor. Proxy arkasındaki gerçek sertifika ve çerez davranışı bu ölçümden çıkarılamaz.</p>
<div class="grid">${finding("S1", 2, "Yerel proxy üzerinden HTTPS", "Test sertifikasıyla doğrulanan alan adı ve HTTP üst sunucusuyla giriş denendi. HSTS, no-store, __Host-session çerezinin Secure, HttpOnly, Strict ve 12 saatlik yaşam süresi ile çıkıştaki iptal kontrol edildi. Gerçek alan adı, sertifika yenilemesi ve alt alanlar dağıtım kontrol listesinde.", "server/operations_test.go · docs/deployment.md")}
${finding("S2", 2, "Şifreli saklama ve geri dönüş", "SQLite üzerinde örnek içerik ZIP olarak alındı. Ayrı saklama katmanında AES-GCM ile şifrelendi. Temiz JSON dizinine dönüş ve kontroller " + (recovery ?? "ölçülmedi") + ". Gönderi, özel çeviri, taslak, medya, yorum sayısı, anonim görünüm ve denetim kaydı incelendi. Uygulamanın ZIP çıktısı düz metin. Gerçek yedeklerin şifrelenmesi işletmeciye ait.", "TestEncryptedRecoveryDrill · docs/security.md")}
</div><p class="small">Başvuru kaynakları　<a href="https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html">OWASP HTTP başlıkları</a>　<a href="https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html">OWASP oturum yönetimi</a></p></section>
<section id="hiz"><div class="eyebrow">04　 PERFORMANS</div><h2>Açılış, etkileşim ve sunucu maliyeti</h2>
${stats([
  [m.p75.LCP + " ms", "En büyük içerik · p75"],
  [m.p75.INP + " ms", "Etkileşim · p75"],
  [String(m.p75.CLS), "Düzen kayması · p75"],
  [(pages.weights[0].js / 1024).toFixed(2) + " KiB", "Akış JavaScript boyutu"],
])}
<p>SQLite, 10.000 gönderi, her 50 kayıtta bir fotoğraf. İlk sayfada resim yok. Chromium ${m.browser}, 390 × 844, DPR 2, CPU 4× yavaşlatma, 150 ms gecikme, 1,6 Mbit/sn indirme. Sekiz yeni tarayıcı bağlamında TR/EN sırayla açıldı. Arama alanına dokunma ve “garden” yazma ölçüldü. Gönderim süresi INP örneğine dahil değil. <a href="https://web.dev/articles/vitals">Web Vitals</a> için 2500 ms, 200 ms ve 0,1 eşikleri bu laboratuvar örneğinde karşılandı. Gerçek ziyaretçilerin p75 değeri bilinmiyor.</p>
<div class="chart"><h3>Aynı mobil profilde sayfa türü · p75</h3>${routeRows.map((r, i) => bar(["Akış", "Fotoğraflı gönderi", "Giriş"][i], Number(r[3]), Math.max(...routeRows.map((v) => Number(v[3]))), "ms")).join("")}</div>
${table(["Yol", "n", "FCP ms", "LCP ms", "Parola alanı ms", "Kayma toplamı", "Gövde B"], routeRows)}
<p class="small">Ayrı deney · 100 gönderi, 2 fotoğraf, her rota için 6 temiz bağlam. Parola alanı ilk kez genişlik kazandığında zaman kaydedildi. Kayma toplamı, kullanıcı girdisi dışındaki olayların kısa gözlem aralığındaki toplamı. Tam oturum CLS ölçümü farklıdır.</p>
<div class="grid">${finding("P1", 3, "Giriş paketi ayrıldı", "İlk ekranda yalnızca gerekli form ve çeviriler yükleniyor. Editör paketi başarılı girişten sonraki sayfaya kaldı. Girişteki kazancın bir bölümü bu adımda geri veriliyor." + compare, "web/login.ts · server/page.go · package.json")}
${finding("P2", 3, "Uzun akışta yükleme biçimini site sahibi seçiyor", "Varsayılan olarak okur bağlantıya tıklayarak devam ediyor. Site sahibi Görünüm ayarlarından tüm temalar için otomatik yüklemeyi açabiliyor. İki kipte de yüklenen yazılar sayfada kaldığından aynı sayıda yazıda benzer DOM maliyeti var. Tarayıcı içi arama ve klavye odağı korunuyor.", "server/assets/reader.js · scripts/audit/performance/scroll.ts")}</div>
<h3>Girişten yazmaya · 6 temiz oturum, p75</h3>
${variants.includes("before") && loginP75("app", "combinedMs") > loginP75("before", "combinedMs") ? '<div class="callout"><b>Toplam süre hedefi bu örnekte karşılanmadı.</b> Parola alanı daha erken görünse de otomatik form doldurmayla editöre varışın p75 süresi arttı. Bu farkı uzun dönem kullanıcı verisiyle doğrulamak gerekir.</div>' : ""}
${table(
  [
    "Yapı",
    "İlk gövdeler B",
    "İlk aktarım B",
    "Parola ms",
    "Gönder → editör ms",
    "Toplam ms",
    "Tüm aktarım B",
  ],
  variants.map((v) => [
    v === "before"
      ? "İlk sürüm"
      : v === "compact"
        ? "Azaltılmış çeviri"
        : "Ayrı giriş",
    loginP75(v, "first"),
    loginP75(v, "firstWire"),
    loginP75(v, "field"),
    loginP75(v, "editor"),
    loginP75(v, "combinedMs"),
    loginP75(v, "transferred"),
  ]),
)}
<p>İlk aktarım ve tüm aktarım tarayıcının ağ kayıtlarından alındı. Süre toplamı her turda parola alanının görünmesi ve otomatik form doldurmadan editörün görünmesine kadar geçen sürenin toplamıdır. Testin aradaki beklemesi hariçtir. Küçük farklar için daha fazla tekrar gerekir.</p>
<h3>Geri kaydırma · 390 px, CPU 4×</h3>
${table(
  [
    "Kip",
    "Yazı",
    "DOM",
    "JS MiB",
    "Kare p95 ms",
    "Uzun yükleme / kaydırma",
    "Odak / bul",
  ],
  feed.map((r) => [
    r.manual ? "Elle" : "Otomatik",
    r.target,
    r.nodes,
    (r.heap / 1048576).toFixed(1),
    r.p95.toFixed(1),
    r.loadTasks.length + " / " + r.scrollTasks.length,
    r.focus && r.found ? "Geçti" : "İncele",
  ]),
)}
<p>Her durakta 31 kare aralığı kaydedildi. Bellek o andaki JS yığınıdır. Uzun görev sayıları son ölçümden bu yana kaydedildi. Fiziksel düşük bellekli telefon kullanılmadı.</p>
<details><summary>Aktarılan yanıt gövdeleri ve kaydırma örnekleri</summary>${table(
    ["DPR 1 · yol", "Kaynak sayısı", "JS B", "Toplam B"],
    pages.weights.map(
      (p: { path: string; resources: object[]; total: number; js: number }) => [
        p.path,
        p.resources.length,
        p.js,
        p.total,
      ],
    ),
  )}${table(
    ["Gönderi", "DOM öğesi", "Belge yüksekliği px"],
    pages.scroll.map((s: Record<string, number>) => [
      s.posts,
      s.nodes,
      s.height,
    ]),
  )}</details>
<h3>Yedi HTTP senaryosu · 8 eşzamanlı istemci</h3>
<p>Üç tur, senaryo başına 120 ölçüm ve hariç tutulan bir ön istek. Dönen sıra, HTTP/1.1, gzip, süreç yeniden başlatılmadan yerel bağlantı. Süre son bayta kadar ölçüldü. Her yüzdelik için üç tur değerinin medyanı gösteriliyor. Hata tanımı 200 dışı durum veya boş gövde.</p>
${table(
  ["İş yükü", "p50 ms", "p95 ms", "p99 ms", "Tur p95 aralığı"],
  Object.keys(names).map((k) => {
    const values = runs.filter((r) => r.name === k).map((r) => r.p95);
    return [
      names[k],
      median(k, "p50"),
      median(k, "p95"),
      median(k, "p99"),
      Math.min(...values).toFixed(2) + " – " + Math.max(...values).toFixed(2),
    ];
  }),
)}
${finding("P3", 3, "İndeks ve önbellek ayrı ölçülüyor", "İndeksi oluştururken her dil için dönüştürücüler tekrar kullanılıyor. İki dilin aynı metni üretmesi halinde tek dize saklanıyor. Soğuk satır ilk isteğin indeks maliyetini içeriyor. Diğer gruplarda tur başına 60 istek var. 400 ms hedefi sürekli arama yüküne ait.", "feed/search.go · scripts/audit/performance/search.ts")}
${table(
  [
    "Kayıt",
    "Sorgu",
    "Önce p95 ms",
    "Şimdi p95 ms",
    "HIT",
    "MISS",
    "BYPASS",
    "RSS MiB",
  ],
  [10000, 100000].flatMap((count) =>
    ["cold", "repeat", "unique", "empty", "api"].map((mode, i) => {
      const filter = (a: Search[]) =>
        a.filter((r) => r.mode === mode && r.count === count);
      const prev = filter(oldSearch),
        curr = filter(search);
      const value = (a: Search[]) =>
        a.length === 3
          ? pct(
              a.map((r) => r.p95),
              50,
            ).toFixed(2)
          : "—";
      return [
        count,
        ["İlk", "Tekrar", "Benzersiz", "Sonuçsuz", "API"][i],
        value(prev),
        value(curr),
        ...["HIT", "MISS", "BYPASS"].map((key) =>
          curr.reduce((n, r) => n + r.cache[key], 0),
        ),
        (
          pct(
            curr.map((r) => r.rssKiB),
            50,
          ) / 1024
        ).toFixed(1),
      ];
    }),
  ),
)}
<p>SQLite süreci her ölçekte üç kez açıldı. Gecikme ve süreç belleği sütunları üç turun medyanını, önbellek sütunları toplam yanıt sayılarını gösteriyor. X-Cache başlığı olmayan yanıtlar BYPASS grubunda. Önceki veri mevcutsa ilk yerel derlemeden alınır. Donanım paylaşımı ve dosya önbelleği süreleri değiştirebilir.</p>
${native && existsSync(".audit/smoke/benchmarks.md") ? '<p><a href="smoke/benchmarks.md">Yerel benchmark sonuçlarının tümü · Markdown</a></p>' : ""}
${native ? `<h2 style="margin-top:32px">Fotoğraf ağırlıklı yük</h2><p>Yerel release provası · 10.000 gönderi, 5.000 fotoğraf. Her tur öncesi uygulama yeniden başlatıldı ve küçük resim önbelleği temizlendi. Son iki satır grubundaki ziyaret senaryoları 10.000 eşzamanlı okur içerir. İki fotoğraflı ziyaret HTML ile iki 480 px fotoğrafı kapsar. İşletim sistemi dosya önbelleği korunur. Sunucu GOMAXPROCS=2, işlemci sabitlemesi ve cgroup kotası yok. İlk turdan sonra sekiz mobil örnek alındı. Farklı yüklerle elde edilen sonuçlar sürüm gerilemesi olarak yorumlanmamalı.</p>${native}` : ""}
</section>
<section id="kapsam"><h2>Yöntem ve kanıtlar</h2><p>${safe(base.cpu)} · ${safe(base.platform)} · ${safe(base.go)} · Node ${safe(base.node)} · Bun ${safe(base.bun)}. Uygulamanın repoda bulunan derlenmiş web dosyaları ve yerel geçici veriler kullanıldı. Temel commit <code>${safe(base.revision)}</code>. HTTP ölçümü için kullanılan uygulamanın SHA-256 özeti <code>${safe(http.binary)}</code>.</p>
<p>go test -race ile ${passed.filter((x) => !x.Test.includes("/")).length} üst düzey başarı kaydı, alt testler dahil ${passed.length} başarı ve ${skipped.length} atlama. Chromium ${perf.expected} başarılı, ${perf.unexpected} beklenmeyen sonuç. Go vet, modül bütünlüğü ve ${Object.keys(JSON.parse(readFileSync("server/locales/en.json", "utf8"))).length} çeviri anahtarı geçti. PostgreSQL, MySQL, MariaDB, MongoDB ve S3 bu yerel incelemede çalıştırılmadı.</p>
<details><summary>Atlanan Go testleri</summary>${table(
    ["Paket", "Test"],
    skipped.map((t) => [t.Package.split("/").pop(), t.Test]),
  )}</details>
<p>${["baseline.json", "ui.json", "browser.json", "go.jsonl", "headers.json", "mobile.json", "pages.json", "routes.json", "http.json", "editor.json", "long-feed.json", "search-scale.json"].map((n) => `<a href="raw/${n}">${n}</a>`).join(" · ")}</p>
<p class="small">Yerel ve çevrimdışı çalışır. Ekran görüntüleri özgün temayı gösterir. Yerel çalışma ağacı yukarıdaki commit üzerine değişiklikler içeriyor. P1 içerik kaybı, P2 erişim veya kullanım engeli ve dağıtım öncesi kontrol, P3 ölçümle karar verilecek iş anlamına gelir.</p></section>`,
  [
    ["ux", "Görevler"],
    ["ui", "Arayüz"],
    ["guvenlik", "Güvenlik"],
    ["hiz", "Performans"],
    ["kapsam", "Kanıtlar"],
  ],
);
