import { readFileSync, writeFileSync } from "node:fs";
import "../common.ts";
import { safe, styles } from "./shared.ts";
export { safe, table, bar, stats, shot } from "./shared.ts";
export function read(file: string) {
  return JSON.parse(readFileSync(".audit/" + file + ".json", "utf8"));
}
export const base = read("raw/baseline");
export function render(
  plan: boolean,
  title: string,
  lead: string,
  content: string,
  nav: string[][],
) {
  const other = plan ? "analiz" : "iyilestirmeler";
  const date = new Date(base.date).toLocaleDateString("tr-TR", {
    dateStyle: "long",
    timeZone: "Europe/Istanbul",
  });
  const html = `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>th0ughts · ${title}</title><style>${styles(plan)}</style><body id="top"><header><b>◒ th0ughts</b><a href="${other}.html">${plan ? "01 · Analiz" : "02 · İyileştirme planı"} ↗</a></header><main><section class="hero"><div class="eyebrow">${plan ? "02 / 02　 UYGULAMA PLANI" : "01 / 02　 ÜRÜN İNCELEMESİ"}　 ·　 ${date}　 ·　 ${safe(base.version)} · yerel · ${base.revision.slice(0, 7)}</div><h1>${title}</h1><p>${lead}</p></section><nav>${nav.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}</nav>${content}</main><footer><a href="#top">Başlangıca dön ↑</a><a href="${other}.html">${plan ? "Bulgulara dön" : "İyileştirme planını aç"} →</a></footer></body></html>`;
  writeFileSync(
    ".audit/" + (plan ? "iyilestirmeler" : "analiz") + ".html",
    html,
  );
}
