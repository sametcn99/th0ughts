// Bilingual notebook, with enough public posts to exercise both paging modes.
const note = (tag, en, tr, extra = {}) => ({
  tag,
  en: [en, ""],
  tr: [tr, ""],
  ...extra,
});
export const posts = [
  note(
    "demo",
    "This is your copy of **th0ughts**. Write a post, or open **Settings → Appearance** to try a theme. Switch to Reader to leave a comment.",
    "Bu **th0ughts** kopyası senin. Bir gönderi yaz veya **Ayarlar → Görünüm** bölümünden tema dene. Yorum bırakmak için Okur’a geç.",
  ),
  note(
    "art",
    "Hokusai makes the mountain look like another wave. Cover it with your thumb and the scale changes completely.",
    "Hokusai dağı bir dalga gibi çizmiş. Başparmağınla dağı kapatınca bütün ölçek değişiyor.",
    { picture: true },
  ),
  note(
    "draft",
    "To finish tomorrow: a map of the best windows to draw from.",
    "Yarın tamamla: çizim yapmak için en iyi pencere kenarlarının haritası.",
    { draft: true },
  ),
  {
    tag: "notes",
    en: [
      "The ferry leaves at seven. I take a pencil, a notebook and a seat by the window.\n\n## Three rules\n\n- Draw until the next stop.\n- Leave the mistakes in.\n- Write down one sound.\n\nToday it was the clink of tea glasses, just as we pulled in.",
      "A sketchbook for the crossing",
    ],
    tr: [
      "Vapur yedide kalkıyor. Bir kalem ve defter alıp pencere kenarına oturuyorum.\n\n## Üç kural\n\n- Bir sonraki iskeleye kadar çiz.\n- Hataları silme.\n- Bir ses not et.\n\nBugünün sesi tam yanaşırken çınlayan çay bardaklarıydı.",
      "Vapurda bir eskiz defteri",
    ],
  },
  note(
    "code",
    "My publishing routine\n\n```mermaid\nflowchart LR\n  Sketch --> Draft --> Publish\n```",
    "Yazı düzenim\n\n```mermaid\nflowchart LR\n  Eskiz --> Taslak --> Yayın\n```",
  ),
  note(
    "links",
    "A source of inspiration for a rainy day: [The Met collection](https://www.metmuseum.org/art/collection).",
    "Yağmurlu bir gün için ilham kaynağı: [The Met koleksiyonu](https://www.metmuseum.org/art/collection).",
  ),
  ...[
    [
      "A gull followed our ferry all the way home.",
      "Bir martı eve kadar vapurumuzu takip etti.",
    ],
    [
      "The night sky looks closer after rain.",
      "Yağmurdan sonra gece göğü daha yakın görünüyor.",
    ],
    [
      "A tiny bookshop opened by the pier.",
      "İskelenin yanına küçük bir kitapçı açıldı.",
    ],
    [
      "Today’s palette: slate, copper and tea.",
      "Bugünün paleti: arduvaz, bakır ve çay.",
    ],
    [
      "Tried drawing with my other hand. The lines are much more interesting.",
      "Diğer elimle çizmeyi denedim. Çizgiler çok daha ilginç.",
    ],
    [
      "Five minutes of fog and the bridge was gone.",
      "Beş dakikalık siste köprü kayboldu.",
    ],
    [
      "I counted seven cats on the walk to the bakery.",
      "Fırına giderken yedi kedi saydım.",
    ],
    [
      "The blue pencil ran out first, as usual.",
      "Her zamanki gibi önce mavi kalem bitti.",
    ],
    ["An empty seat on the upper deck.", "Üst güvertede boş bir koltuk."],
    [
      "We missed the last boat by a minute.",
      "Son vapuru bir dakikayla kaçırdık.",
    ],
    [
      "The printer finally agrees with the screen.",
      "Yazıcıdaki renkler sonunda ekranla uyuşuyor.",
    ],
    [
      "A postcard from the islands arrived today.",
      "Bugün adalardan bir kartpostal geldi.",
    ],
    [
      "The light at six is worth waking up for.",
      "Saat altıdaki ışık erken kalkmaya değer.",
    ],
    [
      "Found a pressed leaf inside an old notebook.",
      "Eski bir defterin arasında kurumuş bir yaprak buldum.",
    ],
    ["The first page is always the hardest.", "En zor sayfa hep ilk sayfa."],
    [
      "A new notebook, sixty blank pages.",
      "Yeni bir defter, altmış boş sayfa.",
    ],
  ].map(([en, tr], i) => note(i % 2 ? "notes" : "istanbul", en, tr)),
];
