/**
 * Kiracının sosyal hesap bağlantıları (URN-200, KTL-151 `vitrin_ayari.sosyal`): DB'deki jsonb dizisini (`[{ad, url}]`) vitrin alt bilgisinin
 * kullandığı biçime çevirir. DB kısıtı zaten https ve en çok 12 öğe ister; burada İKİNCİ savunma vardır (kolon başka yoldan bozulursa alt bilgi
 * tehlikeli adres çizmesin): dizi değilse, öğe nesne değilse, ad ya da adres metin değilse, adres https değilse ya da kullanıcı bilgisi
 * (`https://kullanici:parola@sunucu`) taşıyorsa o öğe ATLANIR. Hiç geçerli öğe yoksa `[]`: alt bilgi hiçbir şey çizmez.
 */

export interface SosyalBaglanti {
  /** Kısa anahtar (`data-sosyal`): görünen adın küçük harfli, çizgili kökü. */
  k: string
  ad: string
  href: string
}

const EN_COK = 12
/** https, sunucu kısmında `@` (kullanıcı bilgisi), boşluk ya da denetim karakteri yok. */
const HTTPS = /^https:\/\/[^/@?#\s\u0000-\u001f]+([/?#]\S*)?$/

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

function anahtar(ad: string): string {
  const k = ad
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return k === '' ? 'sosyal' : k
}

export function sosyalBaglantilari(ham: unknown): SosyalBaglanti[] {
  if (!Array.isArray(ham)) return []
  const sonuc: SosyalBaglanti[] = []
  for (const oge of ham.slice(0, EN_COK)) {
    if (!nesneMi(oge) || typeof oge.ad !== 'string' || typeof oge.url !== 'string') continue
    const ad = oge.ad.trim()
    const href = oge.url.trim()
    if (ad === '' || !HTTPS.test(href)) continue
    sonuc.push({ k: anahtar(ad), ad, href })
  }
  return sonuc
}
