// Detailed guides stay readable on the static site with JavaScript disabled.
export const handbook = {
  "README.md#publishing": {
    en: [
      "Sign in at /login and write directly in the timeline. Use Post options to add media, tags or an article title. Longer posts open in full from their timeline preview. Save draft keeps it private. Publish makes the original visible to readers.",
      "Use the other language tab to add a translation and publish it separately. Share the post's date link for a permanent URL. Readers see the original if their translation is still a draft.",
      "If someone saves first, compare the server and local versions in each language. Save as new draft copies both translations and attachments privately. Choosing either version applies to the entire post after confirmation.",
      "Open Settings → Analytics to add a provider. For Umami, enter the website ID and optionally your server URL. For Google Analytics 4, enter the measurement ID. Save and test in a private window. Readers are asked for permission by default.",
      "Open Settings → Site → External links · UTM to tag outbound links in posts and RSS. This starts off. Edit the suggested source, medium and campaign, add custom keys or switch individual rows off. Check the example before saving. Existing query values are preserved.",
      "In the search box, try #travel since:2026-03-01 until:2026-04-01 sort:oldest to read March posts from the start of the month. Dates use UTC. Add filter:media for attachments or -rain to exclude a word.",
    ],
    tr: [
      "/login adresinden giriş yapıp doğrudan akışa yaz. Gönderi seçeneklerinden medya, etiket veya yazı başlığı ekleyebilirsin. Uzun yazıların tamamı akıştaki önizlemeden açılır. Taslak kaydet ile gönderiyi gizli tutabilir, Yayımla ile özgün gönderiyi okurlara açabilirsin.",
      "Diğer dil sekmesinde bir çeviri ekleyip bağımsız olarak yayımla. Kalıcı adresi paylaşmak için gönderinin tarih bağlantısını kullan. Çeviri taslaksa okur özgün gönderiyi görür.",
      "Başka bir cihazdan daha önce kayıt yapıldıysa yerel sürümle sunucu sürümünü her dilde karşılaştır. Yeni taslak olarak kaydet seçeneği iki dildeki metinleri ve ekleri gizli bir taslağa kopyalar. Sürüm seçimin onayladıktan sonra yazının tamamı için geçerli olur.",
      "Ayarlar → Analytics bölümünden sağlayıcı ekle. Umami için web sitesi kimliğini ve kendi sunucunu kullanıyorsan adresini gir. Google Analytics 4 için ölçüm kimliğini gir. Kaydet ve gizli pencerede dene. Varsayılan ayarda okurdan izin istenir.",
      "Gönderilerde ve RSS akışında dış bağlantılara parametre eklemek için Ayarlar → Site → Dış bağlantılar · UTM bölümünü aç. Bu özellik başlangıçta kapalıdır. Hazır değerleri düzenleyebilir, özel parametre ekleyebilir ve her birini ayrı ayrı kapatabilirsin. Kaydetmeden önce örnek bağlantıyı kontrol et. Bağlantıda zaten bulunan değerler korunur.",
      "Mart ayındaki gezi gönderilerini en eskiden başlayarak okumak için arama kutusuna #gezi since:2026-03-01 until:2026-04-01 sort:oldest yaz. Tarihler UTC üzerinden hesaplanır. Ekli medya için filter:media ekle. Yağmur geçen gönderileri elemek için -yağmur yaz.",
    ],
  },
  "docs/themes.md": {
    en: [
      "Choose a built-in theme under Settings → Appearance → Active theme. Twitter Classic and X Dark each have a Minimal edition with a single column. All four stay dark regardless of the system setting.",
      "Vaporwave frames the timeline in pastel windows above a neon ocean. Adjust the sun and horizon colors and the wave cycle in Appearance. Pause animations freezes the scene.",
      "Press Tab at the top of a page to skip to the content. Escape closes the language menu or dialog. The browser remembers Pause animations when local storage is available. Forced colors mode hides decorative animation.",
      "Choose Plain HTML to use the browser’s default styles for the timeline, posts and sign-in page. The editor and settings keep their own controls.",
      "For a 1990s personal homepage, try GeoCities Starport for a star field, GeoCities Desktop 98 for classic windows or GeoCities Cherry Diary for lined paper. Each theme includes its own pixel art.",
      "For a wilder homepage, try Alien Hotline’s flying saucer, Doom Disco’s neon speakers, Dragon Keep’s castle, Pizza Panic’s menu or Shark Tank’s underwater log.",
      "GeoCities Detention FM looks like a pop-punk gig poster. Pick colors for the guitarist and stickers, then set the animation tempo between 80 and 200 BPM. The theme plays no audio.",
      "GeoCities Cyberpunk puts a cat DJ above a neon city. Change the neon colors and air taxi speed in Appearance. GeoCities Matrix has a blinking eye and falling code. Pick the iris and code colors and set the rain cycle in seconds.",
      "Watch the frog chorus in Toad FM, flying toast in Toast Patrol, the race in Turbo Snail, a haunted wash cycle in Ghost Laundry, orbiting fruit in Banana Eclipse or a zombie peeking out of a coffin in Mansion Outbreak. Select Pause animations to freeze the scene. Reduced motion keeps it still automatically.",
      "By default, readers select Older posts or More results to continue. In Settings → Appearance, choose Automatically on scroll and save to enable it for all readers and themes.",
      "Built-in themes use the search box for filters and sorting. In a custom feed template, add search-chips for removable terms or search-sort for ordering links. Both slots are optional.",
      "Save the complete example below as violet.html. Include feed, post, item and login. Uploads are checked for missing components, unsafe markup and layout problems at three widths. In Settings → Appearance, upload the file, open Preview, and switch between sample content and the real timeline. Save when you are ready to publish.",
      "Use the same theme ID to replace a version. Restore previous theme version rolls it back. To contribute a theme, add the same file to the repository’s themes directory.",
    ],
    tr: [
      "Ayarlar → Görünüm → Etkin tema bölümünden yerleşik bir tema seç. Twitter Classic ve X Dark temalarının tek sütunlu Minimal sürümleri de var. Dördü de sistem tercihinden bağımsız olarak koyu kalır.",
      "Vaporwave, gönderileri neon renkli bir denizin üzerinde pastel pencerelerde gösterir. Görünüm bölümünden güneş ve ufuk renklerini ve dalga süresini ayarlayabilirsin. Hareketi durdurmak için Animasyonları duraklat seçeneğini kullan.",
      "Sayfanın başında Tab ile içeriğe atlama bağlantısına ulaşabilirsin. Esc dil menüsünü veya iletişim kutusunu kapatır. Tarayıcı yerel depolamaya izin veriyorsa animasyonları duraklatma tercihini hatırlar. Zorunlu renkler modunda hareketli süslemeler gizlenir.",
      "Plain HTML temasında akış, yazılar ve giriş sayfası tarayıcının varsayılan görünümünü kullanır. Düzenleyici ve ayarlar kendi görünümünü korur.",
      "90’ların kişisel siteleri için yıldızlı GeoCities Starport, klasik pencereli GeoCities Desktop 98 veya çizgili defter görünümlü GeoCities Cherry Diary temalarını deneyebilirsin. Piksel çizimleri tema dosyalarına gömülüdür.",
      "Daha çılgın bir ana sayfa için Alien Hotline’ın uçan dairesini, Doom Disco’nun neon hoparlörlerini, Dragon Keep’in kalesini, Pizza Panic’in menüsünü veya Shark Tank’in su altı günlüğünü dene.",
      "GeoCities Detention FM bir pop punk konser afişini andırır. Gitaristin ve çıkartmaların renklerini seçip animasyon temposunu 80–200 BPM arasında ayarlayabilirsin. Tema ses çalmaz.",
      "GeoCities Cyberpunk’ta neon şehrin üzerinde bir kedi DJ var. Görünüm ayarlarından neon renklerini ve uçan taksinin hızını değiştirebilirsin. GeoCities Matrix’te göz kırpan bir göz ve kod yağmuru var. İris ve kod renklerini seçip yağmur döngüsünü saniye cinsinden ayarlayabilirsin.",
      "Toad FM’de kurbağalar zıplıyor, Toast Patrol’de ekmekler uçuyor, Turbo Snail’de bir salyangoz yarışıyor. Ghost Laundry’de hayaletler çamaşır yıkıyor, Banana Eclipse’te muzlar güneşin etrafında dönüyor. Mansion Outbreak’te bir zombi tabuttan kafasını uzatıyor. Animasyonları duraklat seçeneği hareketi durdurur. Cihazında hareketi azaltmayı açtıysan çizimler sabit kalır.",
      "Varsayılan olarak okurlar Önceki gönderiler veya Diğer sonuçlar bağlantısıyla devam eder. Tüm temalarda otomatik yükleme için Ayarlar → Görünüm bölümünde Kaydırırken otomatik seçeneğini seçip kaydet.",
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
};
