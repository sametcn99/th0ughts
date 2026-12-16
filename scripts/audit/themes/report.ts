import { writeFileSync } from "node:fs";

export type Result = {
  id: string;
  name: string;
  test: string;
  errors: string[];
  width?: number;
  contrast?: number;
  lang?: string;
  scheme?: string;
  overflow?: number;
  image?: string;
  rules?: number;
  incomplete?: string[];
  review?: { rule: string; target: unknown; reason?: string }[];
};

function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const titles: Record<string, string> = {
  activate: "Katalog ve etkinleştirme",
  detail: "Makale ve yorum formu",
  login: "Giriş",
  media: "Medya görüntüleyici",
  owner: "Yazar",
  settings: "Görünüm ayarları",
  motion: "Animasyonlar, klavyeyle duraklatma ve azaltılmış hareket",
  pagination: "JavaScript olmadan sayfalama",
  filters: "Etiket, arama ve boş durum",
  spacing: "Metin ve paragraf aralıkları",
  "forced-colors": "Zorunlu renkler ve klavye odağı · 320 × 256",
  keyboard: "Klavyeyle içeriğe geçiş ve dil",
  "language-menu": "Dil menüsü",
  "load-more": "Manuel yükleme",
  "auto-load": "Kaydırırken otomatik yükleme",
  "edit-draft": "Taslağı düzenleme",
  options: "Tema seçenekleri",
  "long-login": "Uzun site adıyla giriş",
};
function label(test: string) {
  return (
    titles[test] ??
    test
      .replace("preview-", "Önizleme · ")
      .replace("long-", "Uzun profil · ")
      .replace("feed-", "Akış · ")
  );
}

function card(rows: Result[]) {
  const fail = rows.filter((r) => r.errors.length);
  const shots = rows.filter((r) => r.image);
  const checks = rows.map((r) => {
    const context = [
      r.width && r.width + " px",
      r.lang,
      r.scheme,
      r.rules && r.rules + " axe kuralı",
      r.contrast && "Seçili ayar " + r.contrast.toFixed(2) + ":1",
    ]
      .filter(Boolean)
      .join(" · ");
    const review = r.review?.length
      ? `<details><summary>Elle inceleme · ${r.review.length}</summary>${r.review.map((i) => `<p>${escape(i.rule)} · <code>${escape(JSON.stringify(i.target))}</code><br>${escape(i.reason ?? "")}</p>`).join("")}</details>`
      : "";
    return `<li class="${r.errors.length ? "fail" : ""}"><b>${escape(label(r.test))}</b> <small>${escape(context)}</small>
      ${r.image ? `<a href="${escape(r.image)}">Görsel ↗</a>` : ""}
      ${r.errors.map((e) => `<pre>${escape(e)}</pre>`).join("")}${review}</li>`;
  });
  return `<article class="${fail.length ? "issue" : ""}"><header><h2>${escape(rows[0].name)}</h2><strong>${rows.length - fail.length} / ${rows.length}</strong></header>
  <div class="shots">${["feed-1440", "feed-390", "owner"]
    .map((test) => {
      const r = shots.find((r) => r.test === test);
      return r?.image
        ? `<a href="${escape(r.image)}"><img src="${escape(r.image)}" alt="${escape(rows[0].name + " · " + label(test))}"></a>`
        : "";
    })
    .join("")}</div>
  <details ${fail.length ? "open" : ""}><summary>Senaryolar ve kanıtlar</summary><ul>${checks.join("")}</ul></details></article>`;
}

export function report(started: string, version: string, results: Result[]) {
  const groups = Object.values(Object.groupBy(results, (r) => r.id)).filter(
    (v): v is Result[] => !!v,
  );
  const failed = results.filter((r) => r.errors.length).length;
  const scans = results.filter((r) => r.rules).length;
  const review = [...new Set(results.flatMap((r) => r.incomplete ?? []))];
  const date = new Date(started).toLocaleString("tr-TR", {
    timeZone: "Europe/Istanbul",
  });
  const count = groups.filter((g) => g[0].id !== "setup").length;
  const html = `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>th0ughts · Yerleşik tema testleri</title><style>
  :root{color-scheme:dark;background:#0a1018;color:#f3f6fa;font:16px/1.5 system-ui,sans-serif}
  *{box-sizing:border-box}body{max-width:1320px;padding:clamp(14px,3vw,44px);margin:auto;overflow-wrap:anywhere}
  h1,h2,p{margin:0}h1{font-size:clamp(29px,4vw,50px);letter-spacing:-.04em;line-height:1.1;margin:18px 0}
  h2{font-size:20px}p,small{color:#bacadd}a,summary{color:#94d3ff;text-underline-offset:4px}
  nav,header{display:flex;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap}
  nav{font-size:14px;color:#a7c7e5}section{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}
  section b{padding:8px 14px;border:1px solid #35485d;border-radius:8px;background:#132033}
  main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,490px),1fr));gap:20px;align-items:start;margin:20px 0}
  article{background:#111c2b;border:1px solid #2c405a;border-radius:14px;min-width:0;padding:16px}
  article.issue{border-color:#d98569}strong{color:#87e1c5} .issue strong,.fail b,pre{color:#ffb396}
  .shots{display:grid;grid-template-columns:3fr 1.05fr 1fr;gap:6px;margin:14px 0}
  img{display:block;width:100%;height:clamp(110px,17vw,192px);object-fit:cover;object-position:top;border-radius:5px}
  summary{cursor:pointer;padding:6px 0}ul{list-style:none;margin:0;padding:0}li{border-top:1px solid #2c405a;padding:9px 0;font-size:14px}
  li small{display:block;font-size:13px}li details{font-size:13px}li p,pre{background:#0b1420;margin:5px 0;padding:10px;border-radius:7px;white-space:pre-wrap}
  input{accent-color:#8ccdfa}body:has(#filter:checked) article:not(.issue){display:none}
  </style>
  <nav>th0ughts / ${escape(version)} · ${date} TSİ <a href="raw/builtin-themes.json">Ham sonuçlar ↗</a></nav>
  <h1>Yerleşik tema testleri</h1>
  <section><b>${count} tema</b><b>${results.length - failed} / ${results.length} başarılı</b><b>${failed} başarısız</b><b>${scans} axe taraması</b></section>
  <p>Yerel Chromium · Sentetik gönderiler · Türkçe ve İngilizce · Açık ve koyu sistem tercihi. Görselleri tam boy açmak için seç.</p>
  <p>axe, WCAG 2.0, 2.1 ve 2.2 A/AA kurallarını seçili ekranlarda tarar. ${review.length ? "Otomatik karar verilemeyen kurallar senaryolarda ayrıca listelenir (" + escape(review.join(", ")) + ")." : ""} Bu tarama tam erişilebilirlik uygunluğunu kanıtlamaz.</p>
  ${failed ? '<label><input id="filter" type="checkbox"> Yalnızca hata bulunan temalar</label>' : ""}
  <main>${groups.map(card).join("")}</main></html>`;
  writeFileSync(".audit/builtin-themes.html", html);
  console.log(
    `${count} themes · ${results.length} scenarios · ${failed} failed · .audit/builtin-themes.html`,
  );
}
