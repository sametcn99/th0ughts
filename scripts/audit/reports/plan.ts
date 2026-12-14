import { render, stats, table } from "./layout.ts";
const tickets: [
  string,
  number,
  string,
  string,
  string,
  string,
  string,
  string,
][] = [
  [
    "UX1",
    1,
    "Düzenleme sırasında yazıyı koru",
    "Yazar arayüzü · 1–2 gün",
    "web/owner.jsx · Composer, web/settings.jsx · çıkış",
    "Düzenlemeye başlamadan önce ilk içeriğin anlık kopyasını tut. Değişiklik varsa yeni kaydı yüklemeden “Yazmaya devam et”, “Taslak kaydet ve geç” ve “Değişiklikleri sil” seçeneklerini sun. İptali varsayılan yap. Başarısız kayıt veya ağ yanıtında editörü olduğu gibi bırak. Sunucuya kaydederken mevcut yayını yanlışlıkla geri çekme.",
    "Yeni yazı ve yayımlanmış yazı için ayrı test oluştur. Metin, etiket, çeviri ve ek değişikliklerinde geçişi iptal et. Yenilemede metin ve aktif dil korunsun. İkinci gönderi yalnızca açık seçimden sonra açılsın. İki hızlı tıklama eski isteğin sonucunu yeni seçim üzerine yazmasın.",
    "İlk sürümde tek geçiş koruması yeterli. Birden fazla yerel taslak istenirse kullanıcı ve gönderi bazlı anahtarlar ekle. Çıkışta hepsini temizle. Özel içeriği kalıcı tarayıcı depolamasına taşımak gizlilik yükü getirir.",
  ],
  [
    "UI1",
    2,
    "Görsel ve etiket arasına yeterli alan koy",
    "Tema CSS · 2–4 saat",
    "server/assets/app.css · .tag, .attachment",
    "Etiketi satır içi esnek kutu yap. Her iki yönde en az 24 CSS px hedef ve dikey ortalama uygula. Görselin ardından boşluk bırak. Özellikle kısa etiketler ve sarılan satırları incele.",
    "320 ve 390 px genişliklerde aynı resimli makaleyi iki etiketle aç. axe target-size sonucu sıfır olsun. Görsele yakın etikete dokunulduğunda doğru liste açılsın. Klavye odak çizgisi kesilmesin.",
    "Akışın boyu artabilir. Tüm metin bağlantılarının satır yüksekliğini büyütmeden etiket satırını sınırla.",
  ],
  [
    "UI2",
    2,
    "Lagoon açıklamasını koyulaştır",
    "Tema CSS · 1–2 saat",
    "themes/lagoon/index.html · .quay .intro p",
    "Varsayılan zeminde yalnızca açıklama için daha koyu bir metin rengi dene. Örneğin mevcut --ink değerini kullan. Özel kenar çubuğu renklerinin etkisini tema önizlemesinde göster.",
    "Dolu site açıklamasıyla normal metin kontrastı en az 4,5∶1 olsun. Açık ve koyu tercih, TR ve EN ile 320 px ve masaüstünü dene. Diğer sekiz temada yeni ihlal çıkmasın.",
    "Tek bir ön plan her özel arka plana uymaz. Özel renklerde editöre uyarı ver ve varsayılana dönüş sun.",
  ],
  [
    "UX2",
    2,
    "Etikette arama davranışını görünür yap",
    "Sunucu ve çeviri · 0,5–1 gün",
    "server/page.go · filters ve pagination",
    "Etkin etiketi arama alanının yanında kaldırılabilir bir bağlantıyla göster. Formun gizli alanlarında lang ve tag kalsın. Sorgu değişince cursor sıfırlansın. Tüm akışta arama seçeneği etiketi açıkça kaldırsın.",
    "Gezi filtresinde “defterime” araması yalnızca ikisini de karşılayan kayıtları getirsin. Sayfa değişimi ve dil değiştirme filtreyi korusun. Etiket kaldırıldığında metin kalsın. JavaScript kapalıyken de aynı davranışı doğrula.",
    "Genel arama bekleyenler için kapsamı alan etiketinde belirt. Arka uçta etiket ve sorgu birleşimini tüm desteklenen sürücülerde kontrol et.",
  ],
  [
    "UX3",
    2,
    "Boş ekranı göreve göre açıkla",
    "Ürün metni · 2–4 saat",
    "server/page.go · empty, server/locales/",
    "Sorgu ve etiket yokken boş akış metnini koru. Filtre durumunda “Bu aramayla eşleşen gönderi yok” ve “Filtreleri temizle” bağlantısını sun. Etkin dil korunsun.",
    "İlk kurulum, geçersiz eşleşme, yalnız etiket ve ikili filtre için TR/EN kontrolleri ekle. Filtre temizlendikten sonra ilk sayfaya dönülsün.",
    "Kullanıcının girdiği aramayı tekrarlamak gerekmez. Böylece uzun metinlerde taşma ve gereksiz tekrar önlenir.",
  ],
  [
    "UX4",
    2,
    "Giriş alanı için bekleme ve hata durumu ekle",
    "Sunucu ve React · 0,5–1 gün",
    "server/page.go · login, web/login.ts · web/shared.jsx · SignIn",
    "Giriş yuvasına sunucudan gelen yükleme açıklaması ve noscript mesajı koy. Bileşen açılınca açıklamayı kaldır. Yükleme uzarsa yeniden deneme bağlantısı göster. Kod etiketine “İki adımlı doğrulama açıksa” ipucunu ekle.",
    "JavaScript devre dışı, modül yüklenemedi ve yavaş ağ senaryolarında boş alan kalmasın. Parola yöneticisi, geçiş anahtarı, TOTP ve ilk kurulum akışları çalışsın.",
    "Giriş ekranı hesap durumunu ifşa eden ayrıntılar vermesin. Parola veya kodu tarayıcı depolamasına yazma.",
  ],
  [
    "S1",
    2,
    "HTTPS ve oturum kabul testini dağıtım sürecine ekle",
    "İşletim · 0,5–1 gün",
    "docs/deployment.md · server/app.go · proxy ayarı",
    "Genel adres ve TLS sonlandırma noktasının tek sorumlusunu belirle. Önce yalıtılmış bir test ortamında normal gezinme ve oturumu doğrula. Çerez değerlerini kaydetmeden yalnızca nitelikler için sonuç üret.",
    "Beklenen HTTPS adresi, geçerli sertifika, güvenli oturum çerezi nitelikleri, HSTS kapsamı, giriş yanıtında no-store ve çıkış sonrası oturum kapanışı belgelenmiş olsun. Yerel HTTP geliştirme akışı çalışmaya devam etsin.",
    "Uygulama içi test daha ucuzdur ve gerçek proxy ayarlarını kapsamıyor. Proxy kabul testi bakım gerektirir. Alt alan kapsamını genişletmeden sertifika yenilemesini ve alt alanları doğrula.",
  ],
  [
    "S2",
    2,
    "Özel yedek için geri dönüş tatbikatı tanımla",
    "İşletim · 0,5–1 gün",
    "server/backup.go · docs/security.md",
    "Yedeği alan işletmeci şifreli saklama, saklama süresi, ayrı anahtar muhafazası ve silme adımlarını belgelemeli. Üretimden bağımsız kurulumda üretilen örnek içerikle geri yüklemeyi dene.",
    "Yayımlanmış gönderi, taslak, çeviri, yorum ve medya adetleri doğrulansın. Özel kayıtlar anonim listede görünmesin. Geri dönüş süresi ölçülsün. Erişim kayıtlarında içerik veya sır bulunmasın.",
    "Önce mevcut ZIP biçimini koruyup saklama katmanında şifrele. Uygulama içi şifreli format ancak taşınabilirlik ihtiyacı doğrulanırsa değerlendirilmeli. Ek format anahtar kurtarma ve sürüm uyumluluğu gerektirir.",
  ],
  [
    "P1",
    3,
    "Giriş paketini ayırmanın getirisini ölç",
    "Web derleme · 1 gün deney",
    "web/owner.jsx · web/shared.jsx · package.json · server/page.go",
    "Önce yalnızca giriş için gerekli çeviri kümesini dene. Ardından SignIn için ayrı bir giriş noktasıyla aynı ölçümü tekrarla. Ana uygulamaya geçiş dahil toplam baytı ölç.",
    "Aynı altı mobil turda parola alanı p75 ve toplam aktarımı karşılaştır. Önerilen eşik ilk girişte en az %15 aktarım azalması ve girişten editöre kadar ek gecikme olmaması.",
    "React tekrar paketlenirse toplam maliyet artabilir. Fark küçükse mevcut yapıyı koru. Derleme, gömülü dosya listesi ve Docker kopyalama adımları birlikte değişir.",
  ],
  [
    "P2",
    3,
    "Uzun akışın maliyetini cihazda doğrula",
    "Okuyucu · 0,5–1 gün deney",
    "server/assets/reader.js · enableFeedScroll",
    "20, 200 ve 1.000 gönderide geri kaydırma, odak hareketi, tarayıcı içi arama, bellek ve uzun görevleri karşılaştır. Gerçek düşük bellekli cihazı örnekle.",
    "Öğe sayısıyla birlikte p95 kare süresi ve bellek kaydı al. Uzun görevler tekrar ediyorsa sayfa sınırında kullanıcı kontrollü devam seçeneğini karşılaştır. Klasik bağlantı çalışsın.",
    "Pencereleme metinde aramayı ve odağı bozabilir. Sorun ölçülmezse mevcut content-visibility çözümünü sürdür.",
  ],
  [
    "P3",
    3,
    "Aramayı önbellek durumuna göre kıyasla",
    "Sunucu · 1 gün deney",
    "feed/search.go · server/cache.go · scripts/audit/performance",
    "Aynı veri kümesinde ilk indeks oluşturma, sabit sorgu, benzersiz sorgu ve sonuçsuz aramayı ayır. HIT, MISS ve BYPASS sayılarını ayrıca yaz. 10 bin ve 100 bin kayıtta p95 ile bellek kullanımını karşılaştır.",
    "Her grubu üç kez ölç. Sorgu ve yayın değişikliği sonrasında doğruluk testleri geçsin. Referans sürekli testinde arama p95 sınırı 400 ms. Aynı makinede tekrarlanan sapma varsa profil çıkar.",
    "Daha büyük önbellek bellek tüketir ve yayın değişince geçersizleşir. İndeks yapısını ancak ölçümle darboğaz doğrulanırsa değiştir.",
  ],
];
const implemented: Record<string, string> = {
  UX1: "Geçiş onayı, güvenli varsayılan odak, taslak kaydı ve kayıt hatasında geri dönüş eklendi. Başka bir tıklama bekleyen geçişi değiştiremiyor.",
  UI1: "Etiketler için iki yönde en az 24 CSS px ve resimden sonra ek boşluk uygulandı.",
  UI2: "Lagoon açıklaması mürekkep rengine geçti. Özel arka plan düşük kontrast verdiğinde ayarlardan tek adımda sıfırlanıyor.",
  UX2: "Arama formu kapsamı koruyor. Etiketi kaldıran bağlantı, metin ile dili koruyarak yeni bir liste açıyor.",
  UX3: "İlk kurulum ve eşleşmesiz arama ayrıldı. Filtreleri temizleme bağlantısı seçili dilde çalışıyor.",
  UX4: "Bekleme, yeniden deneme, JavaScript gereksinimi ve iki adımlı doğrulama açıklamaları eklendi.",
  S1: "Yerel TLS proxy kabul testi release öncesi Go testlerine dahil. İşletmeci kontrolleri dağıtım belgesinde.",
  S2: "Şifreli saklama ve bağımsız hedefe geri yükleme testi eklendi. Saklama ve imha adımları güvenlik belgesinde.",
  P1: "Giriş, düzenleyiciden ayrıldı. İlk ekran ile başarılı giriş sonrası editörün maliyeti ayrı ve birlikte ölçülüyor.",
  P2: "Otomatik yüklemeyi kapatmak mümkün. İki kipte de 1.000 gönderiye kadar ölçüm yapılıyor.",
  P3: "İndeks oluşturulurken aynı dil dönüştürücüsü tekrar kullanılıyor. Beş sorgu grubunda bellek, önbellek durumu ve gecikme kaydediliyor.",
};
const tasks = (ids: string[]) =>
  tickets
    .filter((t) => ids.includes(t[0]))
    .map(
      ([id, p, title, cost, path, action, check, risk]) => `
<article class="task" id="${id}"><div class="row"><a class="pill p${p}" href="analiz.html#${id}">P${p} · ${id} · Kanıt ↗</a><span class="small">${cost}</span></div><h3>${title}</h3><span class="mono">${path}</span><p>${implemented[id]}</p><details><summary>İlk öneri</summary><p>${action}</p></details><div class="grid"><div><b>Kabul testi</b><p>${check}</p></div><div><b>Karar ve yan etki</b><p>${risk}</p></div></div></article>`,
    )
    .join("");
render(
  true,
  "Uygulanan iyileştirmeler",
  "11 bulgu için yapılan değişiklikleri ve ilk kabul ölçütlerini burada bulabilirsin. Her maddenin kanıt bağlantısı, yerel testleri ve kalan sınırları gösterir.",
  `
${stats([
  ["1", "P1 · içerik kaybı"],
  ["7", "P2 · arayüz ve işletim"],
  ["3", "P3 · ölçüm deneyi"],
  ["11", "Kanıta bağlı iş"],
])}
<section id="sira"><h2>Uygulama sırası</h2>${table(
    ["Aşama", "Kapsam", "Çıkış koşulu"],
    [
      ["01 · Öncelikli", "UX1", "Metin yalnızca açık seçimle değişiyor."],
      [
        "02 · Okur ve yazar",
        "UI1, UI2, UX2–4",
        "Axe bulguları kapanıyor, arama kapsamı ve giriş durumu görünür.",
      ],
      [
        "03 · Yayın öncesi",
        "S1, S2",
        "HTTPS ve geri dönüş tatbikatı belgeleniyor.",
      ],
      [
        "04 · Deneyler",
        "P1–3",
        "Karşılaştırmalı veri varsa değişiklik kararı alınıyor.",
      ],
    ],
  )}
<p>Aşağıdaki görev metinleri ve süreler ilk değerlendirmedeki kapsamı ve tahminleri koruyor. Uygulama yerelde yapıldı. Yayımlanmış içerikte taslak olarak kaydetme seçeneği gizlendi. Böylece başka bir yazıya geçiş yayını yanlışlıkla geri çekmiyor.</p>
<div class="callout"><b>Dağıtıma bağlı kontroller</b><p>Alan adı ve sertifika yenilemesi, işletmecinin gerçek yedek deposu ve düşük bellekli fiziksel telefon bu çalışmanın dışında. Performans ölçümleri Chromium ve yerel SQLite üzerinde alındı. Girişte ilk ekran ve editöre geçiş maliyetlerini ayrı değerlendir.</p></div></section>
<section id="ilk"><h2>Yazı kaybını önle</h2>${tasks(["UX1"])}</section><section id="deneyim"><h2>Okuma ve gezinme</h2>${tasks(["UI1", "UI2", "UX2", "UX3", "UX4"])}</section>
<section id="isletim"><h2>Dağıtım ve veri koruma</h2><p>Yerel TLS proxy ve şifreli saklama katmanı testleri server/operations_test.go içinde. İşletim adımları docs/deployment.md ve docs/security.md içinde.</p>${tasks(["S1", "S2"])}</section>
<section id="deney"><h2>Ölçüm gerektiren kararlar</h2>${tasks(["P1", "P2", "P3"])}</section>
<section id="kabul"><h2>Değişiklik sonrası doğrulama</h2><p>Kalıcı senaryolar tests/browser/review.spec.ts içinde. Yerel test, ekran görüntüsü ve performans kayıtları için <a href="analiz.html#kapsam">kanıtları aç</a>. Yeni sonuç üretmek için proje kökünde <code>node scripts/audit/run.ts</code> çalıştır.</p>
<p>Release benchmark iş akışı ayrıca yerelde hazırlandı. HTTP ve depolama sonuçları ürün akışlarındaki erişilebilirlik kontrollerini kapsamaz. CI performansını karşılaştırırken işlemci farklarını ve eksik matris satırlarını kontrol et. Yalnızca aynı profilin tamamlanmış turlarını karşılaştır.</p></section>`,
  [
    ["sira", "Sıra"],
    ["ilk", "Yazı kaybı"],
    ["deneyim", "Arayüz"],
    ["isletim", "Güvenlik"],
    ["deney", "Performans"],
    ["kabul", "Kabul"],
  ],
);
