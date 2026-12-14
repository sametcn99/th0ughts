export const decisions = [
  {
    links: ["K10"],
    title: "Yedek kopyalarının sorumluluğunu belirle",
    owner: "Depolama sorumlusu",
    when: "İlk gerçek yedekten önce",
    risk: "İndirilmiş ZIP, özel gönderileri ve medyayı uygulamanın oturum sınırının dışına taşıyor. Hesabı kapatmak veya oturumu iptal etmek mevcut arşivleri silmez.",
    choice:
      "Depolama paneli şifreli .tbackup indiriyor. Parola tarayıcıda kalıyor. Eski ZIP işlemleri ayrı uyarıyla korunuyor. Yanlış parola, dosya bütünlüğü, temiz hedefe geri dönüş ve geçici kopyaların silinmesi sınandı.",
    accept:
      "Temsili boyutta geri yükleme tutanağı, son başarılı kopyanın yaşı, hedeflenen en uzun kesinti ve veri kaybı süreleri, silme kaydı. Özel içerik ve anahtarlar tutanağa girmez.",
  },
  {
    links: ["K02", "K03", "K05"],
    title: "HTTPS kabulünü gerçek dağıtımda tekrarla",
    owner: "Dağıtım sorumlusu",
    when: "Trafiğe açmadan önce",
    risk: "Yerel uygulama doğru yanıt üretse de kullanıcının gördüğü son yanıtı proxy ve varsa CDN belirler. HSTS kapsamındaki alt alanlar ile geçiş anahtarının bağlı olduğu adres aynı plan içinde ele alınmalı.",
    choice:
      "Panel HTTP adresini işaretliyor. Yerel TLS proxy üzerinden giriş, özel önizleme, no-store, HSTS, çerez nitelikleri ve çıkıştan sonra anonim görünüm doğrulandı.",
    accept:
      "Sertifika zinciri ve yenileme sorumlusu, alt alan kapsamı, çerez nitelikleri, özel yanıtlarda no-store ve çıkış sonrası oturum kapanışı. Çerez değeri veya oturum kaydı saklanmaz.",
  },
  {
    links: ["K01", "K04", "K05"],
    title: "Özel okuma yetkisini ayrı değerlendir",
    owner: "Site sahibi",
    when: "Her entegrasyonda",
    risk: "posts:read kapsamı, istemci istediğinde özel kayıtları da açar. Herkese açık akışı göstermek için verilen geniş bir izin, özel taslakları da entegrasyonun veri sınırına taşır.",
    choice:
      "Panel genel içerik için anahtarsız erişimi öneriyor. Yeni anahtarlarda kapsam, sorumlu, amaç ve bitiş tarihi gerekiyor. Özel okumaya ilişkin uyarı, yetkinin iptali ve açık MCP oturumunun erişimi sınandı. Eski anahtarlar geçerlilik sürelerini koruyor.",
    accept:
      "Her istemcinin işlevi, kapsamı, sorumlusu ve sona erme tarihi kayıtlı. Deneme anahtarı iptal edildikten sonra açık MCP oturumunda özel erişim sona eriyor.",
  },
  {
    links: ["K08", "K09", "K10"],
    title: "Yorumların hangi hizmetlere gittiğini belgele",
    owner: "Moderasyon sorumlusu",
    when: "Yorumları etkinleştirirken",
    risk: "DNS denetimi ve posta kutusuna gönderilen kod farklı güvenceler verir. Webhook ile iletilen yorum, uygulamanın kendi silme ve saklama işlemlerinden bağımsız bir kopya oluşturabilir.",
    choice:
      "Yeni webhook hedefi varsayılan olarak yalnızca üst veri alıyor. Yerel posta teslimatı, imza, gecikmiş veya değiştirilmiş iletinin reddi, aynı olayın tekrar ayıklanması ve silme olayının içeriği test edildi. Örnek alıcı işlenen olayın yalnızca kimliğini ve son kullanma zamanını tutuyor.",
    accept:
      "Örnek doğrulama iletisi teslim edilmiş, yinelenen olay tek kez işlenmiş ve silme sonrasında alıcıdaki saklama kararı kayda alınmış.",
  },
  {
    links: ["K06", "K11"],
    title: "Sürüm kanıtını ve servis matrisini tamamla",
    owner: "Sürüm sorumlusu",
    when: "Her sürümde",
    risk: "Yerel dosya sürücüleri ağ üzerinden çalışan veritabanlarının ve nesne deposunun davranışını temsil etmez. SHA-256 doğrulaması da tek başına sürümün hangi yetkili süreç tarafından üretildiğini açıklamaz.",
    choice:
      "Yerel çalıştırıcı önbellekteki Docker imajlarıyla geçici servisler kurup siliyor. Sürüm iş akışı tüm sürücüleri, S3, bağımlılık bültenlerini, dosya özetlerini ve geri dönüşü yayın öncesinde zorunlu kılıyor. Başarılı koşunun Markdown kaydı aynı revizyona bağlanıyor. İş akışı GitHub üzerinde çalıştırılmadı.",
    accept:
      "Kullanılacak sürücülerin başarılı testleri, güncel bağımlılık kontrol tarihi ve sonucu, doğrulanmış dosya özeti ile geri dönüş provası aynı sürüm kaydında.",
  },
];
