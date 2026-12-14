---
name: th0ughts-audit
description: th0ughts için yerel UI/UX, erişilebilirlik, güvenlik ve performans analizi yapar. Kapsamlı ürün incelemesi, güvenlik araştırma raporu, benchmark değerlendirmesi veya önceki analizden sonra öncelikli iyileştirme planı istendiğinde kullan. Sıradan özellik geliştirmelerinde otomatik olarak tam analiz başlatma.
---

# th0ughts yerel ürün analizi

Komutları `th0ughts` repo kökünden çalıştır. Tam incelemede önce bulguları, sonra bunlara bağlı iyileştirme planını iki ayrı Türkçe, koyu temalı HTML raporu olarak üret. Dar kapsamlı isteklerde yalnızca ilgili ölçümleri ve teslimatları seç.

## Çalışmayı hazırla

- [Analiz kılavuzunu](../../../scripts/audit/README.md), `scripts/audit/run.ts` ve ilgili ölçüm kodunu oku. `git status --short`, `git rev-parse HEAD`, `updates/VERSION` ve derlenen uygulamanın sürümünü kaydet. Yerel değişiklikleri ve gömülü web dosyalarının güncelliğini kontrol et. Aynı commit ve sürüm farklı çalışma ağaçlarına ait olabilir.
- Mevcut TypeScript araçlarını kullan. Yeni analiz kodunu kökteki `scripts/audit/{checks,ui,performance,security,reports}/` veya `scripts/benchmarks/` altında konuya göre düzenle. Skill klasörüne kopyalama.
- `.audit/` dizininin hem Git hem Docker kapsamı dışında olduğunu doğrula. Ham verileri `raw/`, ekran görüntülerini `screens/`, geçici verileri `tmp/`, çalıştırılabilir dosyaları `bin/` altında tut. Önceki raporları ve bağlı kanıtları ezmeden önce gerekliyse `.audit/history/` altında benzersiz bir çalıştırma dizinine kopyala. Eski ölçümleri ve isteğe bağlı karşılaştırma dosyalarını yeni sonuçlarla karıştırma.
- Varsayılan çalışma yereldir. Yalnızca sentetik veriler, geçici kullanıcılar, loopback ve atılabilir depolar kullan. Gerçek hesaplara veya canlı kurulumlara bağlanma. Kimlik bilgilerini, özel içeriği ve çerezleri çıktılara yazma. Analiz isteği uygulama düzeltmesi, sürüm değişikliği, commit, push, uzak iş akışı veya yayın izni vermez.

## Ölçüm yolunu seç

Linux, Node 24+, Go, Bun, Playwright Chromium ve yerel bağımlılık önbelleklerini kontrol et. Çevrimdışı çalışma için aşağıdaki ortamı kullan. Eksik araç veya önbellek varsa yapılabilen kontrolleri tamamla ve kapsam açığını bildir.

```sh
umask 077
mkdir -p .audit/tmp
export TMPDIR="$PWD/.audit/tmp" GOPROXY=off GOTOOLCHAIN=local CARGO_NET_OFFLINE=true
```

Go derlemesi diskteki web varlıklarını gömer. Web kaynakları değiştiyse ölçümlerden önce `server/assets/` içindeki yerel düzenlemeleri koruyarak `bun install --offline --frozen-lockfile` ve `bun run build` çalıştır.

- **Tam ürün incelemesi** için `node scripts/audit/run.ts` çalıştır. Bu komut çevrimdışı kurulum, derleme, Go yarış denetimi, tarayıcı testleri, arayüz ve hız ölçümlerini çalıştırır. Başarısız aşamanın nedenini incele ve ilgili alt komutu yeniden çalıştır. Eksik verileri tamamlamadan sonuçları güncel sayma.
- **Yerleşik tema testleri** için `bun run test:themes` çalıştır. Uygulama kataloğu ile `themes/*/index.html` eşleşmesini, tema başına sonuçları ve elle incelenecek kontrast kontrollerini `.audit/builtin-themes.html` ve `.audit/raw/builtin-themes.json` üzerinden kontrol et. Karşılaştırma için bu iki dosyayla birlikte `.audit/screens/builtins/` dizinini koru. Düzenlemelerden sonra aynı komutu tekrarla.
- **Koyu akış temalarını** incelerken `go build -o .audit/bin/themes ./cmd/th0ughts` ve `node scripts/audit/ui/social.ts` çalıştır. Masaüstü, mobil ve yazar görünümlerini `.audit/temalar.html` üzerinden karşılaştır.
- **Güvenlik araştırması** istendiğinde veya tam incelemenin güvenlik kanıtını derinleştirirken `bash scripts/build-native.sh` ve ardından `node scripts/audit/security/run.ts` çalıştır. Rust, Cargo ve objcopy gerekir. Yerel Docker servisleri de kapsama dahilse bunun yerine ikinci komutu `node scripts/audit/security/run.ts services` olarak çalıştır. Yalnızca önbellekteki imajlar kullanılır. Sonuçlar `.audit/guvenlik.html` ve `.audit/raw/security.json` içindedir. Canlı TLS, harici servisler ve güncel bağımlılık bültenleri için doğrulanmamış sınırları açıkça belirt.
- **Sürüm benchmark provası** ayrıca istendiğinde [benchmark kılavuzunu](../../../scripts/benchmarks/README.md) oku. Tam analizden sonra disk, bellek ve soket kapasitesini kontrol edip `node scripts/audit/run.ts smoke` çalıştır. Kısa prova da 10.000 okuyuculu yük içerir. `.audit/smoke/benchmarks.md` dosyasını yerel prova olarak etiketle. Tam sürüm matrisiyle kapsam farklarını belirt. Yerel analiz için GitHub Actions tetikleme ve `scripts/audit/security/release.ts` çalıştırma.

## Bulguları değerlendir

- **UI ve erişilebilirlik** kapsamında görüntüleri aç. TR/EN, mobil ve masaüstü, açık/koyu sistem tercihi, yerleşik temalar, kontrast, klavye odağı, dokunma hedefleri ve taşmaları incele. Otomatik axe sonuçlarını görsel gözlemlerle birlikte değerlendir.
- **UX** kapsamında okur ve yazar akışlarını izle. Giriş, taslak koruma, gönderiler arası geçiş, arama ve etiketler, boş ve hatalı durumlar, yorum, medya, ayarlar ve uzun akışta kullanıcının hedefe ulaşıp ulaşamadığını kaydet.
- **Güvenlik** kapsamında oturum ve çerezler, yetki ve iptal, API/MCP, özel çeviriler, medya, tema kısıtları, yorum ve webhook gizliliği, HTTP başlıkları, yedekler ve sürüm bütünlüğünü kod ve yerel test kanıtıyla eşleştir. Atlanan, başarısız ve doğrulanamayan kontrolleri ayrı göster.
- **Performans** kapsamında HTTP gecikme yüzdelikleri, hata oranı, aktarım boyutu, LCP/CLS/INP, editörün hazır olma süresi, kaydırma, bellek ve 10 bin/100 bin gönderilik arama sonuçlarını incele. Örneklem, birim, cihaz profili, veri hacmi ve soğuk/sıcak önbelleği belirt. Yalnızca eşdeğer koşullarda önce/sonra farkı hesapla.

## Raporları tamamla

1. `scripts/audit/reports/analysis.ts` ve `plan.ts` geçmiş incelemeye ait sabit yorumlar içerebilir. Güvenlik için de `scripts/audit/security/controls.ts` ve `decisions.ts` dosyalarını denetle. Sayıları, bulgu durumlarını, kaynak satırlarını ve tarihleri güncel kanıtla uzlaştır. Kapanmış maddeleri yeni sorun olarak sunma.
2. `.audit/analiz.html` içinde her bulguya kararlı bir kimlik, öncelik, kullanıcı etkisi, yeniden üretim koşulu, kanıt bağlantısı ve belirsizlik ekle. `.audit/iyilestirmeler.html` içinde aynı kimlikle değişikliği, ilgili dosyaları, eforu, bağımlılıkları, yan etkileri ve ölçülebilir kabul testini belirt. İki raporu karşılıklı bağla.
3. Metin güncellemesinden sonra `node scripts/audit/run.ts reports` ile iki raporu, güvenlik için `node scripts/audit/security/run.ts report` ile ayrı raporu yeniden üret ve doğrula. Bu kipler kayıtlı kanıtı kullanır. Yeni ölçüm sayılmaz. 320, 390 ve 1440 pikselde koyu görünümü, taşmayı, görselleri ve bağlantıları kontrol et.
4. Son yanıtta raporların mutlak yerel bağlantılarını, önemli sonuçları ve kapsanmayan alanları paylaş. Düzeltmeler de istendiyse ilk kanıtı sakla, değişiklikleri yerelde uygula ve ilgili ölçümleri aynı koşullarda tekrarla. Açık, kapanmış ve engellenmiş maddeleri kanıtlarıyla ayır.
