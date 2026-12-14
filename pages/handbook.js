// Detailed guides stay readable on the static site with JavaScript disabled.
export const handbook = {
  "README.md#publishing": {
    en: [
      "Sign in at /login and write directly in the timeline. Use Post options to add media, tags or an article title. Longer posts open in full from their timeline preview. Save draft keeps it private. Publish makes the original visible to readers.",
      "Use the other language tab to add a translation and publish it separately. Share the post's date link for a permanent URL. Readers see the original if their translation is still a draft.",
      "Open Settings → Site → External links · UTM to tag outbound links in posts and RSS. This starts off. Edit the suggested source, medium and campaign, add custom keys or switch individual rows off. Check the example before saving. Existing query values are preserved.",
      "In the search box, try #travel since:2026-03-01 until:2026-04-01 sort:oldest to read March posts from the start of the month. Dates use UTC. Add filter:media for attachments or -rain to exclude a word.",
    ],
    tr: [
      "/login adresinden giriş yapıp doğrudan akışa yaz. Gönderi seçeneklerinden medya, etiket veya yazı başlığı ekleyebilirsin. Uzun yazıların tamamı akıştaki önizlemeden açılır. Taslak kaydet ile gönderiyi gizli tutabilir, Yayımla ile özgün gönderiyi okurlara açabilirsin.",
      "Diğer dil sekmesinde bir çeviri ekleyip bağımsız olarak yayımla. Kalıcı adresi paylaşmak için gönderinin tarih bağlantısını kullan. Çeviri taslaksa okur özgün gönderiyi görür.",
      "Gönderilerde ve RSS akışında dış bağlantılara parametre eklemek için Ayarlar → Site → Dış bağlantılar · UTM bölümünü aç. Bu özellik başlangıçta kapalıdır. Hazır değerleri düzenleyebilir, özel parametre ekleyebilir ve her birini ayrı ayrı kapatabilirsin. Kaydetmeden önce örnek bağlantıyı kontrol et. Bağlantıda zaten bulunan değerler korunur.",
      "Mart ayındaki gezi gönderilerini en eskiden başlayarak okumak için arama kutusuna #gezi since:2026-03-01 until:2026-04-01 sort:oldest yaz. Tarihler UTC üzerinden hesaplanır. Ekli medya için filter:media ekle. Yağmur geçen gönderileri elemek için -yağmur yaz.",
    ],
  },
  "docs/themes.md": {
    en: [
      "Choose a built-in theme under Settings → Appearance → Active theme. Twitter Classic and X Dark each have a Minimal edition with a single column. All four stay dark regardless of the system setting.",
      "Built-in themes use the search box for filters and sorting. In a custom feed template, add search-chips for removable terms or search-sort for ordering links. Both slots are optional.",
      "Save the complete example below as violet.html. Include feed, post, item and login. Uploads are checked for missing components, unsafe markup and layout problems at three widths. In Settings → Appearance, upload the file, open Preview, and switch between sample content and the real timeline. Save when you are ready to publish.",
      "Use the same theme ID to replace a version. Restore previous theme version rolls it back. To contribute a theme, add the same file to the repository’s themes directory.",
    ],
    tr: [
      "Ayarlar → Görünüm → Etkin tema bölümünden yerleşik bir tema seç. Twitter Classic ve X Dark temalarının tek sütunlu Minimal sürümleri de var. Dördü de sistem tercihinden bağımsız olarak koyu kalır.",
      "Yerleşik temalarda arama kutusundan filtreleyip sıralayabilirsin. Özel temanın feed şablonunda terimleri tek tek kaldırmak için search-chips, sıralama bağlantıları için search-sort yuvasını ekleyebilirsin. İkisi de isteğe bağlı.",
      "Aşağıdaki örneği eksiksiz olarak violet.html adıyla kaydet. feed, post, item ve login şablonları zorunlu. Yükleme sırasında eksik bileşenler, güvenli olmayan HTML ve üç genişlikte yerleşim sorunları denetlenir. Ayarlar → Görünüm bölümünde dosyayı yükle. Önizlemede örnek içerik ve gerçek akış arasında geçiş yap. Yeni görünümü yayımlamaya hazır olduğunda kaydet.",
      "Yeni sürümde aynı tema kimliğini kullan. Önceki tema sürümünü geri yükleyebilirsin. Temayı projeye katmak için aynı dosyayı reponun themes dizinine ekle.",
    ],
    code: "<meta name=\"theme\" content=\"violet\" title=\"Violet\">\n<style>.entry { border-color: #7666a1; border-radius: 2px; }</style>\n<template id=\"feed\">\n  <slot name=\"header\"></slot>\n  <slot name=\"filters\"></slot>\n  <slot name=\"posts\"></slot>\n  <slot name=\"composer\"></slot>\n  <slot name=\"settings\"></slot>\n  <slot name=\"pagination\"></slot>\n</template>\n<template id=\"post\">\n  <slot name=\"header\"></slot>\n  <slot name=\"posts\"></slot>\n  <slot name=\"comments\"></slot>\n  <slot name=\"composer\"></slot>\n  <slot name=\"settings\"></slot>\n  <slot name=\"pagination\"></slot>\n</template>\n<template id=\"login\">\n  <slot name=\"header\"></slot>\n  <slot name=\"login\"></slot>\n</template>\n<template id=\"item\">\n  <slot name=\"byline\"></slot>\n  <slot name=\"title\"></slot>\n  <slot name=\"body\"></slot>\n  <slot name=\"readmore\"></slot>\n  <slot name=\"media\"></slot>\n  <slot name=\"tags\"></slot>\n  <slot name=\"actions\"></slot>\n</template>",
  },
  "docs/interfaces.md": {
    en: [
      "Read the public timeline at /feed.md or /api/v1/posts. Get the API specification from /api/v1/openapi.json. To publish remotely, create a token with posts:write and store it in a private file.",
      "An MCP client can connect to /mcp over HTTP or launch th0ughts mcp over stdio. Browser agents discover the available tools on the page when the browser supports WebMCP.",
    ],
    tr: [
      "Herkese açık akışı /feed.md veya /api/v1/posts adresinden oku. API tanımı /api/v1/openapi.json adresindedir. Uzaktan yayınlamak için posts:write yetkili bir token oluştur ve özel bir dosyada sakla.",
      "MCP istemcisi /mcp adresine HTTP ile bağlanabilir veya stdio üzerinden th0ughts mcp çalıştırabilir. WebMCP destekleyen tarayıcılardaki ajanlar kullanılabilir araçları sayfadan keşfeder.",
    ],
    code: 'curl -H "Accept: text/markdown" "http://localhost:8080/?lang=en"',
  },
  "docs/deployment.md#backup-migration-and-recovery": {
    en: [
      "After verifying your identity, open Settings → Storage over HTTPS or localhost. Enter a unique passphrase of at least 16 characters twice and select Download encrypted backup. Keep the passphrase separate from the .tbackup file. The browser can encrypt ZIP archives up to 128 MiB. For larger archives use the unencrypted ZIP option on encrypted storage.",
      "To move between drivers, initialize an empty instance with the target database, choose its media storage, then restore the archive. To preserve credentials and sessions too, keep an infrastructure backup of the database, master key, volumes and S3 objects.",
    ],
    tr: [
      "Kimliğini doğruladıktan sonra HTTPS veya localhost üzerinden Ayarlar → Depolama bölümünü aç. En az 16 karakterlik benzersiz bir parolayı iki kez gir ve Şifreli yedek indir seçeneğini kullan. Parolayı .tbackup dosyasından ayrı sakla. Tarayıcı 128 MiB’a kadar ZIP arşivlerini şifreleyebilir. Daha büyük arşivler için şifresiz ZIP seçeneğini şifreli bir depolama alanında kullan.",
      "Veritabanını değiştirmek için yeni sürücüyle boş bir kurulum başlat, medya deposunu seç ve arşivi içe aktar. Kimlik bilgileri ile oturumları da korumak için veritabanının, ana anahtarın, birimlerin ve S3 nesnelerinin altyapı yedeğini al.",
    ],
  },
  "docs/security.md": {
    en: [
      "Set your public HTTPS origin in Settings → Site before registering a passkey. Settings → Security also lets you enable authenticator codes. Store the one-time recovery codes offline.",
      "In Access tokens, enter a name, purpose and responsible person or team. Set a lifetime of 1–365 days and select only the permissions you need. Store the issued value in a private file and revoke the token here when access is no longer needed.",
    ],
    tr: [
      "Geçiş anahtarı kaydetmeden önce Ayarlar → Site bölümünde herkese açık HTTPS adresini tanımla. Ayarlar → Güvenlik bölümünden doğrulayıcı kodlarını da açabilirsin. Tek kullanımlık kurtarma kodlarını çevrimdışı sakla.",
      "Erişim tokenları bölümünde token adını, kullanım amacını ve sorumlu kişi veya ekibi gir. Geçerlilik süresini 1–365 gün arasında belirle ve yalnızca gereken yetkileri seç. Üretilen değeri özel bir dosyada sakla. Gerek kalmadığında tokenı aynı bölümden iptal et.",
    ],
  },
  "docs/performance.md": {
    en: [
      "The earlier SQLite and PostgreSQL comparison used 10,000 posts and 200 images. Each deployment had two CPU cores and 2 GiB of memory. After two minutes of warmup the client measured 15 minutes at 50 reads per second, with a write every five seconds.",
      "SQLite and PostgreSQL each completed 45,000 measured reads and 180 writes. Timeline p95 was 0.95 ms for SQLite and 1.18 ms for PostgreSQL on loopback. The linked report includes cold search, cache hits and memory samples.",
    ],
    tr: [
      "Önceki SQLite ve PostgreSQL karşılaştırmasında 10.000 gönderi ve 200 görsel kullanıldı. Her kuruluma iki çekirdek ve 2 GiB bellek ayrıldı. İstemci iki dakika ısındıktan sonra 15 dakika boyunca saniyede 50 okuma, beş saniyede bir yazma işlemi gerçekleştirdi.",
      "SQLite ve PostgreSQL ayrı ayrı 45.000 okuma ve 180 yazmayı tamamladı. Yerel bağlantıda akışın p95 yanıt süresi SQLite için 0,95 ms, PostgreSQL için 1,18 ms oldu. Ayrıntılı raporda soğuk arama, önbellek ve bellek örnekleri yer alır.",
    ],
  },
};
