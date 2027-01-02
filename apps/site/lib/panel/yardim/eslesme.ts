/**
 * Menü kimliği → prototip yardım sayfası (TSR-279). Prototip yardımı şablon klasörüne (+ belge türü) bağlar (`katalog.js` "11-17 sayfa yardımı":
 * anahtar = `<klasör>` ya da `<klasör>:<tur>`; tür adres sorgusundaki `tur`, `bolum` ya da `yon` değeridir). Menü kimliğinin klasörü
 * `katalog.js` `rota` tablosundan okunur (`'urunler'`: `panel-urunler/PanelUrunler`; `site-bilgi`: `magaza-ayar/MagazaAyar` + `sekme`).
 * `sekme`, `kip`, `gor` gibi öteki sorgu adları yardım anahtarı DEĞİLDİR (prototip bakmaz), bu yüzden tabloda tür yoktur.
 *
 * Yalnız AÇIK (kurulu) ekranlar ve yardımı olanlar buradadır. Tabloda olmayan kimlik (Talepler, Seriler, Sayfalar, Yazılar, Görseller, Teknik
 * ilişkiler, Ölçü birimleri, Site siparişleri, Üyeler, Kuponlar, İadeler, Arama motoru, Yönlendirmeler, Firma bilgileri) ya prototipte `rota`
 * kaydı olmayan (yeni) ekrandır ya da klasörünün yardım kaydı yoktur: `yd.bos` görünür, eşleme uydurulmaz.
 */
export interface YardimEslesmesi {
  /** Prototip şablon klasörü (yardım sözlüğünün sayfa anahtarı). */
  readonly sablon: string
  /** Belge türü / bölüm; verilirse önce `<sablon>:<tur>`, yoksa `<sablon>`. */
  readonly tur?: string
}

export const YARDIM_ESLESMESI: Readonly<Record<string, YardimEslesmesi>> = {
  masa: { sablon: 'panel-masa' },
  urunler: { sablon: 'panel-urunler' },
  'site-urunler': { sablon: 'panel-urunler' },
  fiyatlar: { sablon: 'panel-fiyatlar' },
  teknik: { sablon: 'panel-teknik' },
  markalar: { sablon: 'katalog-icerik' },
  anasayfa: { sablon: 'katalog-icerik' },
  rehberler: { sablon: 'katalog-icerik' },
  'site-bilgi': { sablon: 'magaza-ayar' },
  'site-satis': { sablon: 'magaza-ayar' },
  'site-yasal': { sablon: 'magaza-ayar' },
}

/** Kimliğin yardım sayfası anahtarı adayları, öncelik sırasıyla (`<klasör>:<tur>` sonra `<klasör>`); eşleme yoksa boş. */
export function yardimAnahtarlari(kimlik: string): string[] {
  if (!Object.hasOwn(YARDIM_ESLESMESI, kimlik)) return []
  const { sablon, tur } = YARDIM_ESLESMESI[kimlik] as YardimEslesmesi
  return tur ? [`${sablon}:${tur}`, sablon] : [sablon]
}
