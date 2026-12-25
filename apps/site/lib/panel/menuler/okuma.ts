import { ALT_SUTUNLAR, type BantBaglantisi, type BantKimligi, IKINCI_SIRA } from '@/components/kabuk/bant-menu'

/**
 * Panel › Mağaza › Menüler öğe kaynağı (URN-385; şartname sartname-panelmenu MN-3..MN-6, MM-7, C bölümü). Canlıda menü KAYIT tablosu YOKTUR:
 * liste, sitenin bugün çizdiği menü tanımıdır (`components/kabuk/bant-menu.ts`: `IKINCI_SIRA` üst menü, `ALT_SUTUNLAR` altbilgi); ikinci kopya liste yazılmaz.
 * Altbilgide her sütun bir üst öğedir, bağlantıları alt öğelerdir. Adresler yalnız sitenin rota çözümünden (`bantAdresleriDilden`) gelir: çözülmeyen kimlik
 * adressiz (`null`) listelenir, adres uydurulmaz. Veri tabanına istek yoktur.
 */

export type MenuYeri = 'ust' | 'alt'

export const MENU_YERLERI: readonly MenuYeri[] = ['ust', 'alt']

/** Şartname MM-2 sınırları: üst menüde en çok 8 öğe, altbilgide 6 sütun, bir öğenin altında en çok 10 alt öğe. */
export const MENU_SINIRI = { ust: 8, alt: 6, altOge: 10 } as const

/** `?yer=` değeri: yalnız `ust` ya da `alt`; yok, boş ya da geçersizse üst menü (dizi gelirse ilk değer). */
export function menuYeriOku(ham: string | readonly string[] | undefined): MenuYeri {
  const ilk = typeof ham === 'string' ? ham : ham?.[0]
  return ilk === 'alt' ? 'alt' : 'ust'
}

/** Kabuğun anahtarı bağlantı metni olan öğeler için panelde gösterilecek ad anahtarı (şartname MM-7: "Ürün ağacı"; kabukta "Tüm ürün ağacı →"). */
const AD_YERINE: Readonly<Record<string, string>> = { 'tx.e_agac': 'mn.urun-agaci' }

/** Ekranda gösterilen ad anahtarı. */
function adAnahtari(anahtar: string): string {
  return AD_YERINE[anahtar] ?? anahtar
}

/** Menü tanımındaki bütün ad anahtarları (öğe ve sütun adları), tekrarsız: `metin-dilden.ts` yalnız bunları sözlükten seçer. */
export function menuAdAnahtarlari(): readonly string[] {
  const kume = new Set<string>()
  for (const b of IKINCI_SIRA) kume.add(adAnahtari(b.anahtar))
  for (const s of ALT_SUTUNLAR) {
    kume.add(s.baslik)
    for (const b of s.baglantilar) kume.add(adAnahtari(b.anahtar))
  }
  return [...kume]
}

export interface MenuOgesi {
  /** Anahtar için kararlı kimlik (bağlantı kimliği ya da sütun başlığı anahtarı). */
  kimlik: string
  /** Ad sözlük anahtarı (TR ve EN yer tutucusu için). */
  anahtar: string
  /** Etkin dildeki ad; sözlükte yoksa kimlik. */
  ad: string
  /** Etkin dilin adresi; çözülemediyse null (adressiz listelenir). */
  adres: string | null
  altOgeler: readonly MenuOgesi[]
}

export type MenuAdlari = Readonly<Record<string, string>>
export type MenuAdresleri = Partial<Readonly<Record<BantKimligi, string>>>

function baglantidanOge(b: BantBaglantisi, adlar: MenuAdlari, adresler: MenuAdresleri): MenuOgesi {
  const ad = adlar[adAnahtari(b.anahtar)] ?? ''
  return { kimlik: b.kimlik, anahtar: adAnahtari(b.anahtar), ad: ad === '' ? b.kimlik : ad, adres: adresler[b.kimlik] ?? null, altOgeler: [] }
}

/** Seçili yerin öğeleri: üst menü `IKINCI_SIRA`, altbilgi `ALT_SUTUNLAR` (sütun = üst öğe, bağlantılar = alt öğeler; sütunun kendi adresi yoktur). */
export function menuOgeleri(yer: MenuYeri, adlar: MenuAdlari, adresler: MenuAdresleri): readonly MenuOgesi[] {
  // Kabukla aynı kural (şartname MM-9): adresi çözülemeyen bağlantı çizilmez; ekran sitenin bugün çizdiği menüyü gösterir.
  const cozulen = (b: BantBaglantisi): boolean => adresler[b.kimlik] !== undefined
  if (yer === 'ust') return IKINCI_SIRA.filter(cozulen).map((b) => baglantidanOge(b, adlar, adresler))
  const sutunlar: MenuOgesi[] = []
  for (const s of ALT_SUTUNLAR) {
    const altOgeler = s.baglantilar.filter(cozulen).map((b) => baglantidanOge(b, adlar, adresler))
    if (altOgeler.length === 0) continue
    const ad = adlar[s.baslik] ?? ''
    sutunlar.push({ kimlik: s.baslik, anahtar: s.baslik, ad: ad === '' ? s.baslik : ad, adres: null, altOgeler })
  }
  return sutunlar
}

/** Seçili yerin üst öğe sınırı (sayaç "n / m"nin m'si). */
export function menuSiniri(yer: MenuYeri): number {
  return yer === 'ust' ? MENU_SINIRI.ust : MENU_SINIRI.alt
}
