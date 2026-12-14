// The observations below are scoped to the reviewed v0.1.2 working tree.
// Keep coverage references tied to the underlying assertions.
export type Control = {
  id: string;
  title: string;
  evidence: string;
  limit: string;
  sources: string[];
  tests: string[];
  browser?: string[];
};
export const controls: Control[] = [
  {
    id: "K01",
    title: "Parola ve ikinci faktör",
    evidence:
      "Parola özeti için Argon2id, 64 MiB bellek ve üç tur kullanılıyor. İkinci faktör etkin olduğunda kod gerekiyor. Test aynı zaman kodunun ve kullanılmış kurtarma kodunun tekrar kabul edilmediğini, hesap kurtarmadan sonra eski oturumun yetki vermediğini sınadı.",
    limit:
      "Bu mekanizmaların varlığı, belirli bir kurulumda ikinci faktörün etkin olduğunu göstermez. Kurtarma kodlarının nerede saklandığı işletmeciye bağlı.",
    sources: ["feed/auth.go:84–176", "feed/integration_test.go:93–154"],
    tests: ["TestTOTPAndRevocation"],
  },
  {
    id: "K02",
    title: "Geçiş anahtarı ve giriş formu",
    evidence:
      "WebAuthn yapılandırması site kökenini ve kullanıcı doğrulamasını esas alıyor. İngilizce masaüstü senaryosu sanal doğrulayıcıyla geçiş anahtarı kaydını ve girişi deniyor. Ayrı bir test kesilen giriş isteğinden sonra aynı formu tekrar kullanıyor ve parolanın localStorage ile sessionStorage içinde bulunmadığını kontrol ediyor.",
    limit:
      "Sanal doğrulayıcı kullanıldı. Gerçek telefon, donanım anahtarı ve parola yöneticisi davranışları ayrıca denenmeli.",
    sources: [
      "server/auth.go:146–219",
      "tests/browser/flow.spec.js:342–365",
      "tests/browser/review.spec.ts",
    ],
    tests: [],
    browser: [
      "Owner and anonymous publishing in en",
      "login remains usable after an interrupted request and keeps secrets out of storage",
    ],
  },
  {
    id: "K03",
    title: "HTTPS, oturum ve tarayıcı yazmaları",
    evidence:
      "Yerel TLS proxy testi güvenilen sertifika zincirini, bir yıllık HSTS ve alt alan kapsamını, no-store yanıtlarını ve 12 saatlik __Host-session çerezini kontrol ediyor. Çerez Secure, HttpOnly ve SameSite=Strict niteliklerini taşıyor. Özel çeviri oturum açıldığında görünüyor. Çıkıştan sonra aynı sayfa yalnızca yayımlanmış metni gösteriyor. Oturumla yapılan yazma isteğinde gerekli uygulama başlığı yoksa test 403 bekliyor.",
    limit:
      "Proxy ve sertifika bu test için üretildi. Canlı alan adı, sertifika yenilemesi, alt alanlar, CDN ve yönlendirme ayarları kapsam dışında.",
    sources: [
      "server/app.go:219–241",
      "server/operations_test.go:28–116",
      "server/server_test.go:52–99",
    ],
    tests: ["TestHTTPSProxySession", "TestPublicVisibility"],
    browser: [
      "site settings warn about HTTP and legacy ZIP requires confirmation",
    ],
  },
  {
    id: "K04",
    title: "API ve MCP erişim kapsamları",
    evidence:
      "Yeni anahtarlarda amaç ve sorumlu zorunlu. Hiçbir kapsam önceden seçili gelmiyor. posts:read yetkisi özel akışın açıkça istenmesine izin veriyor. MCP testinde mevcut bağlantı üzerinden okuma başarılı oluyor. Yetki geri alındıktan sonra aynı bağlantının sonraki özel okuması reddediliyor. CLI testinde yayıncıya sunulan araç listesinden site ayarları ayrılıyor.",
    limit:
      "Sadece yayımlanmış metinleri tüketen bir entegrasyona özel okuma yetkisi vermek gereksiz veri erişimi yaratır. Hangi anahtarların hâlen dağıtımda olduğu incelenmedi.",
    sources: [
      "docs/interfaces.md:3",
      "server/interop_test.go:20–128",
      "feed/auth.go:206–261",
      "feed/integration_test.go:262–300",
      "web/settings.jsx:878–1008",
    ],
    tests: [
      "TestCLIAndStdio",
      "TestMCPBearerRevocation",
      "TestTokenGrantBoundaries",
    ],
    browser: [
      "private access requires explicit selection and shows grant ownership",
    ],
  },
  {
    id: "K05",
    title: "Taslak, çeviri ve önbellek",
    evidence:
      "Özel çeviri yazarın önizlemesinde mevcut. Test herkese açık HTML, RSS, gönderi ve akış Markdown çıktıları, site haritası, arama ve liste API’sinde bu metnin görünmediğini kontrol ediyor. Yayına alma ve kaldırma sonrasında görünürlük yeniden sınanıyor. Sunucu genel sayfa önbelleğini oturum ve önizleme isteklerinden ayırıyor.",
    limit:
      "Tarayıcıdaki düzenleme kopyası sekmeye ait sessionStorage içinde tutuluyor. Çıkışta temizleniyor. Sunucu testleri paylaşılan cihaz politikalarını veya harici önbellekleri kapsamıyor.",
    sources: [
      "server/server_test.go:52–99",
      "server/cache.go:161–186",
      "web/owner.jsx:90–141",
      "web/settings.jsx:1056–1069",
    ],
    tests: [
      "TestPublicVisibility",
      "TestDraftTranslationAttachment",
      "TestColdPublicPageVariants",
    ],
  },
  {
    id: "K06",
    title: "Ekler ve küçük görseller",
    evidence:
      "Medya yükleme katmanında 32 MiB üst sınırı var. Fotoğraf testinde orijinal ve 480 px türev farklı doğrulayıcılar alıyor. Gönderi yayından çekildiğinde küçük görsel yazar için erişilebilir kalıyor. Anonim istek, koşullu istek dahil, 404 alıyor.",
    limit:
      "Yayımlanmışken üçüncü tarafların indirdiği dosyalar geri alınamaz. Nesne deposunun izinleri ve gerçek bir CDN’in geçersizleştirme davranışı sınanmadı.",
    sources: [
      "feed/media.go:98–130",
      "feed/media.go:219–253",
      "server/scale_test.go:84–133",
    ],
    tests: [
      "TestThumbnailRevalidationFollowsVisibility",
      "TestDraftTranslationAttachment",
    ],
  },
  {
    id: "K07",
    title: "Temalar ve içerik sunumu",
    evidence:
      "Tema derleyicisi şablon yapılarını doğruluyor. Kısıtlı tema testleri reddedilecek sözdizimlerini, katalog testleri paketlenmiş temaları kapsıyor. Yayın testi tema ile ayarların birlikte kaydedilmesini kontrol ediyor. Tarayıcıya gönderilen içerik güvenliği politikası ayrıca aşağıda ölçüldü.",
    limit:
      "Kontroller sabit sınama örnekleriyle sınırlı. Harici bir tema kataloğu veya kullanıcıların üretimde yüklediği içerik incelenmedi.",
    sources: [
      "themes/theme.go:64–268",
      "themes/theme_test.go:8–58",
      "feed/themes_test.go:26",
    ],
    tests: ["TestRestrictedTheme", "TestCatalog", "TestAtomicThemePublication"],
  },
  {
    id: "K08",
    title: "Misafir yorumları ve e-posta",
    evidence:
      "Testler yeni kurulumda alan adının posta rotası kontrolüyle başlıyor. Gelen kutusuna erişimi doğrulayan ayrı kod seçeneği var. Tek seferlik kodun gönderiye bağlılığı, süresi ve eşzamanlı kullanımı sınanıyor. Yerel DNS yanıtıyla çalışan tarayıcı testi TLS üzerinden deneme posta kutusuna gelen kodu kullanıyor. Yorum moderasyonu ve arşivden dönüş de test ediliyor.",
    limit:
      "Alan adının posta alabilmesi, yorumu gönderen kişinin posta kutusuna eriştiğini kanıtlamaz. Gerçek SMTP teslimatı bu çalışmaya dahil edilmedi.",
    sources: [
      "server/comment_dns_test.go:71–151",
      "server/comment_browser_test.go",
      "tests/browser/comments.spec.js",
      "server/comments_test.go:20–161",
      "docs/deployment.md",
    ],
    tests: [
      "TestGuestCommentEmailPolicies",
      "TestCodeOnlyWorksOnceForItsPost",
      "TestThreadLifecycleAcrossBackup",
      "TestThreadRoutesRejectInvalidEmailAndUnverifiedUploads",
    ],
    browser: ["guest email, image moderation and nested replies"],
  },
  {
    id: "K09",
    title: "Yorum webhook’u ve alıcı güveni",
    evidence:
      "Kaynakta HMAC-SHA256 imzası ve yönlendirmeyi takip etmeyen HTTP istemcisi var. Yerel TLS alıcısı, yeniden başlatma ve tekrar deneme sırasında olay bütünlüğünü kontrol ediyor. Yeni hedeflerde varsayılan olarak içerik, ad ve görseller kuyruktan önce çıkarılıyor. Hedef veya paylaşım modu değiştiğinde eski bildirim iletilmiyor. Örnek alıcı imzayı ve zamanı denetliyor, eş olay kimliklerini 24 saat ayıklıyor.",
    limit:
      "Yorum içeriği etkin entegrasyonun güven sınırına giriyor. Gerçek alıcının imzayı doğruladığı, tekrarlanan olayları ayıkladığı veya kayıtları ne zaman sildiği bilinmiyor.",
    sources: [
      "feed/comment_webhook.go:93–220",
      "scripts/fixtures/comment-receiver.ts",
      "tests/browser/comments.spec.js",
      "feed/comment_webhook_test.go:20–163",
    ],
    tests: ["TestWebhookRecoveryAndRetry", "TestWebhookConfiguration"],
    browser: ["guest email, image moderation and nested replies"],
  },
  {
    id: "K10",
    title: "Yedek, geri yükleme ve kayıt gizliliği",
    evidence:
      "Yedek ve geri yükleme yakın zamanda doğrulanmış sahip oturumu istiyor. Taşınabilir ZIP gönderiler, özel çeviriler, yorumlar ve medya içerebiliyor. Tarayıcı AES-GCM ile şifreli .tbackup dosyası üretiyor. Hatalı parola ve değişmiş dosya, yükleme başlamadan reddedildi. Doğru arşiv ikinci kuruluma aktarıldı. Ayrı Go testinde 1.000 gönderi şifreli saklama katmanından geri yüklendi. Temiz JSON dizinine dönüşte içerik ve dosya baytları kontrol ediliyor. Denetim olaylarında seçili özel metinler ve oturum değerleri aranıyor.",
    limit:
      "Şifreli indirme en çok 128 MiB kaynak ZIP kabul ediyor. API, aktarım için açık ZIP kullanıyor. Şifreleme tarayıcıda yapıldığı için HTTPS ve sunucudaki geçici dosyaların korunması gerekli. Gerçek yedek hacmi, disk kopyaları ve merkezi log saklama düzeni bilinmiyor.",
    sources: [
      "server/backup.go:12–81",
      "web/backup.ts",
      "web/settings.jsx:100–173",
      "tests/browser/review.spec.ts",
      "feed/backup.go:26–83",
      "server/operations_test.go:120–230",
      "server/audit.go:18–47",
    ],
    tests: [
      "TestEncryptedRecoveryDrill",
      "TestPortableMediaBackup",
      "TestRestartRollsBackInterruptedRestore",
    ],
    browser: [
      "encrypted backup rejects wrong passphrases and corruption before restoring to an empty site",
    ],
  },
  {
    id: "K11",
    title: "Sürüm bütünlüğü ve geri dönüş",
    evidence:
      "Güncelleme tarafı dosya boyutunu ve SHA-256 özetini sürüm bilgisindeki değerle karşılaştırıyor. Testler değişmiş içeriği, yetkisi olmayan güncelleme taleplerini ve başarısız açılışta önceki programa dönüşü kapsıyor. Tarayıcı testindeki sürüm servisi yerel bir taklit sunucu.",
    limit:
      "Dosya özeti beklenen baytları doğrular. Sürüm yayımlama yetkileri ve derleme kaynağının bağımsız doğrulaması ayrı kanıt gerektirir. Uygulama geri dönüşü veritabanı göçünü geri almaz.",
    sources: [
      ".github/workflows/release.yml",
      "scripts/audit/security/release.ts",
      "scripts/audit/security/services.ts",
      "updates/releases.go:160–210",
      "updates/releases_test.go:23–100",
      "server/updates_test.go:14",
      "tests/browser/updates.spec.js:21–55",
    ],
    tests: [
      "TestReleaseIntegrityAndSelection",
      "TestUpdateCommandsRequireOwner",
    ],
    browser: [
      "one-click release activation, persistence and failed-start fallback",
    ],
  },
];
