import type { SozlukAnahtari } from '@/i18n'
import type { RotaTuru } from '@/lib/rota'

/**
 * `[bolum]/[slug]` rotasının D0'da çizdiği rota türleri ve her birinin görünen etiketi (URN-189).
 *
 * `marka` URN-202'den beri listededir (marka sayfası: adı `katalog_marka`dan okunur, `markaYukle`). Çizilmeyenler: `rehber`, `sabit` ve `kok` (bunlar başka rotaların işidir ya da tek parçalı adreslerdir). Tür bu
 * listede değilse rota 404 verir. `aileSayfa` (üst aile, çok serili ürün hattı) URN-190'dan beri listededir: adı
 * `katalog_ust_aile`den okunur (`ustAileYukle`).
 */
export const SAYFA_TURLERI = ['kategori', 'aileSayfa', 'aile', 'urun', 'uygulama', 'marka'] as const satisfies readonly RotaTuru[]

export type SayfaTuru = (typeof SAYFA_TURLERI)[number]

export function sayfaTuruMu(tur: RotaTuru): tur is SayfaTuru {
  return (SAYFA_TURLERI as readonly RotaTuru[]).includes(tur)
}

/**
 * Tür etiketinin sözlük anahtarı (kural 7: görünen metin sözlükten gelir). Anahtarlar üretilmiş sözlükte VAR olan
 * karşılıklara bağlıdır (site-ek kuralı 3: prototipte karşılığı olan metin yinelenmez); anahtar sözlükten kalkarsa bu
 * tablo derlenmez. `aile` = seri (vitrin birimi, `katalog_aile`), `urun` = model (SKU), `aileSayfa` = üst aile (çok serili
 * ürün hattı, `katalog_ust_aile`); üst aile etiketi seri etiketinin kardeş anahtarıdır (`ds.duzey-aile`: "Ürün ailesi").
 */
export const TUR_ETIKETI = {
  kategori: 'ps.kategori',
  aileSayfa: 'ds.duzey-aile',
  aile: 'ds.duzey-seri',
  urun: 'pu.model',
  uygulama: 'ds.uygulama-alani-ust',
  // Marka sayfası kendi kapağını çizer (etiket önekli genel başlık kullanılmaz); anahtar bölüm adıdır, tür tablosunu tam tutar.
  marka: 'tx.markalarB',
} as const satisfies Record<SayfaTuru, SozlukAnahtari>

/**
 * Sayfa masaüstünde solda "Kategoriler" ağacıyla (`AgacliSayfa`) mı çizilir? Ürün grubu ve ürün türü (kategori) evet (URN-219/220);
 * seri, model ve diğerleri kendi diliminde. Tür tablosuyla aynı yerde durur: sayfa dosyasında sabit dize olmaz
 * (kaynak bekçisi, INV-YENI-SITE-KATALOG-SAYFA-1).
 */
export const AGACLI_SAYFA = {
  kategori: true,
  aileSayfa: false,
  aile: false,
  urun: false,
  uygulama: false,
  marka: false,
} as const satisfies Record<SayfaTuru, boolean>

/**
 * H1'in başında tür etiketi çizilir mi? Kategori (ürün grubu ve türü) başlığı prototipteki gibi yalnız addır (URN-219/220);
 * diğer türler kendi diliminde (seri URN-221, model URN-226/227, uygulama alanı URN-252) etiketten çıkar. Tür tablosuyla aynı yerde
 * durur: sayfa dosyasında sabit dize olmaz (kaynak bekçisi, INV-YENI-SITE-KATALOG-SAYFA-1).
 */
export const ETIKETLI_BASLIK = {
  kategori: false,
  aileSayfa: true,
  aile: true,
  urun: true,
  uygulama: true,
  marka: true,
} as const satisfies Record<SayfaTuru, boolean>
