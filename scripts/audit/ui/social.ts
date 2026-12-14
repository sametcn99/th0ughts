import { execFileSync } from "node:child_process";
import { local, save } from "../common.ts";
import { pathToFileURL } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import AxeBuilder from "@axe-core/playwright";

const themes = {
  "twitter-classic": "Twitter Classic",
  "twitter-classic-minimal": "Twitter Classic Minimal",
  "x-dark": "X Dark",
  "x-dark-minimal": "X Dark Minimal",
};
const binary = resolve(".audit/bin/themes");
execFileSync("go", ["build", "-o", binary, "./cmd/th0ughts"], {
  env: { ...process.env, GOPROXY: "off", GOTOOLCHAIN: "local" },
  stdio: "inherit",
});
const browser = await chromium.launch();
try {
  await local(
    0,
    async (baseURL, master) => {
      const ctx = await browser.newContext({ baseURL });
      const guest = await browser.newContext({ baseURL, colorScheme: "light" });
      const page = await guest.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const headers = { "X-Th0ughts-Request": "1" };
      const post = async (path: string, data: object = {}) =>
        (
          await ctx.request.post(path, {
            data,
            headers,
            failOnStatusCode: true,
          })
        ).json();
      await post("/auth/bootstrap", { master });
      await post("/auth/setup", { password: randomBytes(24).toString("hex") });
      const site = {
        ...(await post("/api/v1/get_settings")),
        name: "Kıyı Defteri",
        author: "Deniz Kaya",
        description: "İstanbul, görsel kültür ve deniz üzerine kısa notlar.",
        comments: { mode: "open", markdown: true, images: 3 },
      };
      const photo = await post(
        "/api/v1/upload",
        readFileSync("scripts/fixtures/great-wave.jpg"),
      );
      const posts = [
        [
          "Bugün vapurda defterimi açtığımda geçen yazdan kalma bir bilet buldum. Aynı saatte, aynı iskelede. Sadece hava biraz daha soğuk.",
          "istanbul",
          "günlük",
        ],
        [
          "Hokusai’nin Büyük Dalga’sına her bakışımda başka bir ayrıntı görüyorum. Bu kez dalganın ucundaki köpükler.",
          "sanat",
          "japonya",
        ],
        [
          "Akşam ışığını yakalamak için on dakika erken çıktım. Gökyüzü çoktan pembeye dönmüştü.",
          "fotoğraf",
          "istanbul",
        ],
        [
          "Şehrin seslerini kaydetmeye başladım. İlk kayıt Karaköy’de sabahın altısı, kepenk sesleri ve kıyıya vuran su.",
          "istanbul",
          "ses",
        ],
        [
          "Bir fotoğrafı iyi yapan bazen karenin dışında kalanlar.",
          "fotoğraf",
          "sanat",
        ],
        ["Bugün okuma listeme iki yeni kitap ekledim.", "kitap", "günlük"],
      ];
      for (const [body, ...tags] of posts.reverse()) {
        const media = body.startsWith("Hokusai") ? [photo.id] : [];
        await post("/api/v1/save_post", {
          original: "tr",
          tags,
          media,
          text: {
            tr: {
              body,
              published: true,
              alt: media.length ? { [photo.id]: "Büyük Dalga" } : {},
            },
          },
        });
      }
      const results = [];
      const owner = await ctx.newPage();
      for (const theme of Object.keys(themes)) {
        await post("/api/v1/save_settings", { ...site, theme });
        await owner.setViewportSize({ width: 1440, height: 900 });
        await owner.goto("/?lang=tr");
        await owner.locator("#composer textarea").first().waitFor();
        await owner.screenshot({
          path: ".audit/screens/" + theme + "-owner.png",
        });
        for (const width of [
          1440, 1280, 1161, 1024, 992, 820, 791, 768, 620, 390, 360, 320,
        ]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto("/?lang=tr");
          await page.locator(".social-shell.ready").waitFor({ timeout: 4000 });
          assert.equal(
            await page.locator(".sa-link,.si-link,.sn-follow,.social-follow,.sa-like").count(),
            0,
            theme + " still shows obsolete social controls",
          );
          assert(await page.locator(".sa-favorite").first().isVisible());
          const layout = await page.evaluate(() => ({
            overflow: document.documentElement.scrollWidth - innerWidth,
            main: document.querySelector(".social-main")!.clientWidth,
            dark: getComputedStyle(document.documentElement).colorScheme,
          }));
          if ([1440, 390, 320, 791].includes(width))
            await page.screenshot({
              path: ".audit/screens/" + theme + "-" + width + ".png",
            });
          const violations = [1440, 390].includes(width)
            ? (
                await new AxeBuilder({ page })
                  .withRules(["color-contrast", "button-name", "link-name"])
                  .analyze()
              ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)])
            : [];
          results.push({ theme, width, ...layout, violations });
          if (layout.overflow || violations.length)
            console.log(
              theme,
              width,
              layout,
              JSON.stringify(violations).slice(0, 380),
            );
        }
      }
      save("social-themes", results);
      writeFileSync(".audit/temalar.html", gallery());
      await guest.setOffline(true);
      await page.goto(pathToFileURL(".audit/temalar.html").href);
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const mode of ["mobile", "owner", "reader"]) {
          await page.locator('label[for="' + mode + '"]').click();
          assert.equal(await page.locator("figure img:visible").count(), 4);
          assert(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth <= innerWidth &&
                Array.from(document.images).every((i) => i.naturalWidth > 0),
            ),
          );
        }
      }
      assert.deepEqual(errors, []);
      assert(
        results.every(
          (r) => !r.overflow && r.dark === "dark" && !r.violations.length,
        ),
      );
      console.log(results.length + " viewport checks passed");
    },
    { binary },
  );
} finally {
  await browser.close();
}

function gallery() {
  const panels = Object.entries(themes)
    .map(
      ([id, name]) => `<figure>
 <figcaption><b>${name}</b><a href="../themes/${id}/index.html" download="${id}.html">HTML ↓</a></figcaption>
 ${[
   ["reader", "1440"],
   ["mobile", "390"],
   ["owner", "owner"],
 ]
   .map(([mode, suffix]) => {
     const src = "screens/" + id + "-" + suffix + ".png";
     return `<a class="${mode}" href="${src}"><img alt="${name} · ${mode}" src="${src}"></a>`;
   })
   .join("")}
 </figure>`,
    )
    .join("");
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>th0ughts · Akış temaları</title><style>
 :root{color-scheme:dark;background:#090d12;color:#edf4fc;font:16px/1.55 system-ui,sans-serif}
 body{max-width:1750px;margin:0 auto;padding:clamp(12px,3vw,54px)}
 header{color:#6ecbff;letter-spacing:.14em;font-size:13px;font-weight:700}
 h1{font-size:clamp(30px,4vw,52px);letter-spacing:-.046em;line-height:1.05;margin:18px 0}
 p{color:#afc1d5;margin:0 0 24px}
 input{position:absolute;opacity:0;width:1px;height:1px}
 label{cursor:pointer;display:inline-block;padding:8px 14px;border-radius:25px;background:#15202b;color:#d3e3f4;margin-bottom:8px}
 input:focus-visible+label{outline:3px solid #9adaff;outline-offset:3px}
 input:checked+label{background:#84d3ff;color:#071625;font-weight:bold}
 main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin:12px 0 26px}
 figure{margin:0;background:#101720;border:1px solid #263547;border-radius:18px;overflow:hidden}
 figcaption{display:flex;justify-content:space-between;padding:14px;gap:8px;align-items:center}
 a{color:#84d3ff;text-underline-offset:4px}
 figcaption a{font-size:13px;white-space:nowrap}
 img{display:block;width:100%;height:auto}
 figure>a{display:none}
 #mobile:checked~main .mobile,#reader:checked~main .reader,#owner:checked~main .owner{display:block}
 #mobile:checked~main{grid-template-columns:repeat(4,minmax(0,1fr))}
 @media(max-width:1160px){main{grid-template-columns:1fr}#mobile:checked~main{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:650px){#mobile:checked~main{grid-template-columns:1fr}label{font-size:14px;padding:7px 10px}}
 </style>
 <header>◒ TH0UGHTS　 /　 ${readFileSync("updates/VERSION", "utf8").trim()}</header>
 <h1>Koyu akış temaları</h1>
 <p>Aynı örnek gönderileri dört yerleşik temada karşılaştır. Görseli tam boy açmak için üzerine tıkla.</p>
 <input type="radio" name="mode" id="reader" checked><label for="reader">Masaüstü</label>
 <input type="radio" name="mode" id="mobile"><label for="mobile">Mobil</label>
 <input type="radio" name="mode" id="owner"><label for="owner">Yazar</label>
 <main>${panels}</main>
 <p>Ayarlar → Görünüm → Etkin tema. Vurgu rengini, gönderi iç boşluğunu ve medya köşelerini değiştirebilirsin.</p>
 </html>`;
}
