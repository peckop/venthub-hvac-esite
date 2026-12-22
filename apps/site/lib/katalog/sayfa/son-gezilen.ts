import type { Dil } from '@/lib/dil'
import { depoHucresi, tarayiciDepolamasi, type Depolama } from '@/lib/teklif/tarayici-deposu'
import type { UrunKartiVerisi } from './anasayfa'

/**
 * "Son baktıklarınız" kaydı (URN-262 AN-38/39/81). Prototip: `localStorage['vh-son-gez']` (ana sayfa, kabuk araması ve menü AYNI kaydı okur).
 * Kayıt TARAYICIDADIR, sunucuya hiçbir şey gitmez: ana sayfa statik kalır, şerit tarayıcıda bu kayıttan çizilir. Teklif listesi deposuyla (`lib/teklif`)
 * aynı kalıp: ürün adı iki dilde ve adres iki dilde yazılır, çünkü kartı çizmek için katalog okunmaz (statik sayfada rastgele SKU'nun kartı yoktur);
 * dil değişince kart eski dilde kalmaz.
 *
 * Yazan taraf ürün (model) sayfasıdır: `urunKartindanSonGezilen` + `SON_GEZILENLER.ekle`. Bu dosya yalnız depo sözleşmesidir.
 * Sıra: en yeni başta (`son[0]` = son bakılan; prototip `sonG` onun grubunu şeridin başına alır), en çok `SON_GEZ_EN_COK`.
 */
export const SON_GEZ_ANAHTARI = 'vh-son-gez'
export const SON_GEZ_EN_COK = 10

export interface SonGezilenAdlari {
  tr: string | null
  en: string | null
}

export interface SonGezilenUrun {
  sku: string
  adlar: SonGezilenAdlari
  /** Model sayfasının yolu, her dilde (yalnız site içi yol). */
  adresler: SonGezilenAdlari
  marka?: string
  /** Serinin kodu (`seri → kök kategori` haritasıyla son bakılan grubu bulur). */
  seriSlug?: string
  /** Kartın tek görseli; seri görseliyse `seriGorseli`. */
  gorsel?: string
  seriGorseli?: boolean
}

/** Yalnız site içi yol (`/…`): depodaki metin güvenilmez girdidir, başka siteye ya da şemaya götürmez. */
const siteIciYol = (deger: unknown): string | null =>
  typeof deger === 'string' && /^\/(?![\\/])/.test(deger) && !/[\u0000-\u001f]/.test(deger) ? deger : null

const metinYaDaNull = (deger: unknown): string | null => (typeof deger === 'string' && deger.trim() !== '' ? deger : null)

/** Görsel adresi: https ya da site içi yol; başka şema (`javascript:`, `data:`) atılır. */
const gorselAdresi = (deger: unknown): string | undefined =>
  typeof deger === 'string' && (deger.startsWith('https://') || siteIciYol(deger) !== null) && !/[\u0000-\u001f]/.test(deger) ? deger : undefined

function ikiDil(ham: unknown, donustur: (deger: unknown) => string | null): SonGezilenAdlari {
  if (typeof ham !== 'object' || ham === null) return { tr: null, en: null }
  const { tr, en } = ham as Record<string, unknown>
  return { tr: donustur(tr), en: donustur(en) }
}

/** Depodaki metin güvenilmez girdidir: biçimi bozuk ya da tekrarlanan satır atılır, en çok `SON_GEZ_EN_COK` kalır, sıra korunur. */
export function sonGezilenleriCoz(ham: string | null): SonGezilenUrun[] {
  if (ham === null || ham === '') return []
  let veri: unknown
  try {
    veri = JSON.parse(ham)
  } catch {
    return []
  }
  if (!Array.isArray(veri)) return []
  const gorulen = new Set<string>()
  const liste: SonGezilenUrun[] = []
  for (const satir of veri as unknown[]) {
    if (liste.length >= SON_GEZ_EN_COK) break
    if (typeof satir !== 'object' || satir === null) continue
    const { sku, adlar, adresler, marka, seriSlug, gorsel, seriGorseli } = satir as Record<string, unknown>
    if (typeof sku !== 'string' || sku === '' || gorulen.has(sku)) continue
    const kayit: SonGezilenUrun = { sku, adlar: ikiDil(adlar, metinYaDaNull), adresler: ikiDil(adresler, siteIciYol) }
    const markaMetni = metinYaDaNull(marka)
    if (markaMetni !== null) kayit.marka = markaMetni
    const seriMetni = metinYaDaNull(seriSlug)
    if (seriMetni !== null) kayit.seriSlug = seriMetni
    const gorselYolu = gorselAdresi(gorsel)
    if (gorselYolu !== undefined) kayit.gorsel = gorselYolu
    if (seriGorseli === true && gorselYolu !== undefined) kayit.seriGorseli = true
    gorulen.add(sku)
    liste.push(kayit)
  }
  return liste
}

/** Model sayfasının kartından kayıt (yazan taraf): kartın görseli, iki dilde ad ve adres, marka, seri kodu. */
export function urunKartindanSonGezilen(kart: UrunKartiVerisi): SonGezilenUrun {
  const { urun } = kart
  const kayit: SonGezilenUrun = { sku: urun.sku, adlar: { ...urun.adlar }, adresler: { ...urun.adresler } }
  if (urun.marka !== undefined) kayit.marka = urun.marka
  if (urun.seriSlug !== undefined) kayit.seriSlug = urun.seriSlug
  const gorsel = urun.gorseller?.[0]
  if (gorsel !== undefined) kayit.gorsel = gorsel
  if (urun.seriGorseli === true) kayit.seriGorseli = true
  return kayit
}

/**
 * Kaydı şerit kartına çevirir. O dilde ad yoksa başka dilin adı ÖDÜNÇ ALINMAZ (kural 7): ürün kodu yazılır. Adres o dilde yoksa öbür dilin
 * adresi (ürün yine açılsın). Seri adı ve özellik satırları kayıtta yoktur (tek dilli oldukları için yazılmaz); kart onlarsız da çizilir.
 */
export function sonGezilenKarti(kayit: SonGezilenUrun, dil: Dil): UrunKartiVerisi {
  const ad = (dil === 'en' ? kayit.adlar.en : kayit.adlar.tr) ?? kayit.sku
  const href = (dil === 'en' ? (kayit.adresler.en ?? kayit.adresler.tr) : (kayit.adresler.tr ?? kayit.adresler.en)) ?? undefined
  const urun: UrunKartiVerisi['urun'] = { sku: kayit.sku, ad, adlar: kayit.adlar, adresler: kayit.adresler, gorseller: kayit.gorsel === undefined ? [] : [kayit.gorsel] }
  if (kayit.marka !== undefined) urun.marka = kayit.marka
  if (kayit.seriSlug !== undefined) urun.seriSlug = kayit.seriSlug
  if (kayit.seriGorseli === true) urun.seriGorseli = true
  return href === undefined ? { urun } : { urun, href }
}

export function sonGezilenDeposu(depolama: () => Depolama | null = tarayiciDepolamasi) {
  const hucre = depoHucresi(SON_GEZ_ANAHTARI, depolama)
  return {
    /** `useSyncExternalStore` anlığı: ham metin (kararlı ilkel); çözmek `sonGezilenleriCoz` işidir. */
    oku: hucre.oku,
    abone: hucre.abone,
    al: (): SonGezilenUrun[] => sonGezilenleriCoz(hucre.oku()),
    /** Ürüne bakıldı: kayıt başa alınır (varsa eski yeri silinir), en çok `SON_GEZ_EN_COK` kalır. */
    ekle(urun: SonGezilenUrun): void {
      const onceki = sonGezilenleriCoz(hucre.oku()).filter((kayit) => kayit.sku !== urun.sku)
      hucre.yaz(JSON.stringify([urun, ...onceki].slice(0, SON_GEZ_EN_COK)))
    },
    /** "Temizle": prototip depoyu `'[]'` yapar (anahtar durur, liste boştur). */
    temizle(): void {
      hucre.yaz('[]')
    },
  }
}

/** Sayfa genelinde tek depo (tarayıcı deposu üzerinde). */
export const SON_GEZILENLER = sonGezilenDeposu()
