---
name: th0ughts-docs
description: th0ughts proje belgelerini yerel kod, komutlar, API, yerleşik temalar ve iki dilli dokümantasyon sitesiyle karşılaştırır, günceller ve doğrular. Belge bakımı, kodla uyum incelemesi veya kullanıcıya görünen bir değişikliğin belgelenmesi istendiğinde kullan.
---

# th0ughts dokümantasyon bakımı

Repo kökünde çalış. Aktif çalışma ağacını esas al. `git status --short`, `git diff HEAD --stat` ve izlenmeyen dosyaları incele. Kullanıcı bir değişiklik aralığı verdiyse o farkı da incele. Mevcut yerel düzenlemeleri koru. Tam bakım istendiğinde temiz dosyalardaki eski yönergeleri de kontrol et.

## Kapsamı belirle

Önce `bun run check:docs` çalıştır. [Denetleyici](../../../scripts/docs/check.ts) dosya ve başlık bağlantılarını, çalıştırma komutlarını, sürüm kaynaklarını, galeri ve tema kapsamını denetler. Çıktıyı başlangıç listesi olarak kullan. Davranışla ilgili ifadeleri kaynak ve testlerden ayrıca doğrula.

| Değişiklik | Kanıt | Güncellenecek yerler |
| --- | --- | --- |
| Kurulum, sürücü, güncelleme | `cmd/th0ughts/`, `deploy/`, `Dockerfile`, `storage/`, `updates/` | README, deployment, Pages kurulum örnekleri |
| Gönderiler, yorumlar, kimlik ve yedekleme | `feed/`, `server/`, `web/`, iki dil kataloğu, tarayıcı testleri | README, interfaces, security, deployment, handbook |
| CLI, REST, MCP ve WebMCP | `server/api.go`, sunucu yönlendirmeleri, CLI bayrakları, protokol testleri | interfaces ve çağrı örnekleri |
| Tema ve arayüz | `themes/*/index.html`, tema derleyicisi, `server/page.go`, `server/social_layout.go`, `web/` | themes, README, ekran görüntüleri ve iki dildeki açıklamalar |
| Derleme, test, sürüm ve ölçüm | `package.json`, Go ve Rust sürüm dosyaları, `.github/workflows/`, `scripts/` | CONTRIBUTING, README, [benchmark rehberi](../../../scripts/benchmarks/README.md), Pages üzerindeki GitHub Actions rapor bağlantıları |

## Düzelt ve doğrula

- Proje Markdown belgelerini İngilizce tut. [Pages metinlerini](../../../pages/content.js) ve [kısa rehberleri](../../../pages/handbook.js) İngilizce ve Türkçe birlikte düzenle. Başlık değişince mevcut bağlantıları ve rehber anahtarlarını denetle. `docs/` makaleleri iki rotada da aynı İngilizce kaynaktan üretilir.
- Komutlarda çalışma dizini, bağımlılık, varsayılan değer ve çıktı yolunu doğrula. Örneklerde sentetik veri kullan. Geçmiş ölçümlerin sürüm, tarih ve koşullarını koru. Kod ile sürüm dosyaları çelişirse farkı bildir. Belgeleri eşitlemek için uygulama davranışını veya sürümünü değiştirme.
- Performans sonuçlarını repoya kopyalama. README, benchmark rehberi ve Pages üzerinde yalnızca GitHub Actions sürüm geçmişine bağlantı ver. Süresi dolan artifact’ler için doğrudan indirme bağlantısı ekleme.
- Görseller değiştiyse önce üretilmiş dosyalarda yerel düzenleme olup olmadığını kontrol et. [Katkı rehberindeki](../../../CONTRIBUTING.md#documentation-maintenance) çevrimdışı yakalama adımlarını kullan. `README.md` galeri işaretleri arasını, manifesti veya `pages/dist/` çıktısını elle düzenleme. Token, anahtar ve kodların maskeli olduğunu kontrol et.
- Sonunda `bun run check:docs`, `bun run check:i18n`, `bun run build:pages`, `bun scripts/test-pages.mjs` ve `git diff --check` çalıştır. Derleme `pages/dist/` dizinini yeniden oluşturur. Tarayıcı testi iki dili, dar ekranları ve JavaScript kapalı makaleleri kapsar. Gerekiyorsa değişen iddiayı sınayan yerel testleri ekle.
- Yerel deneme çıktılarını `.audit/` altında tut. Proje galerisinin kaynak görselleri `pages/public/screenshots/` içinde kalır. Kurulum, yayın, uzak iş akışı veya gerçek kimlik bilgisi gerektiren örnekleri çalıştırma. Son yanıtta değişen belgeleri, doğrulama sonuçlarını ve doğrulanamayan konuları belirt.
