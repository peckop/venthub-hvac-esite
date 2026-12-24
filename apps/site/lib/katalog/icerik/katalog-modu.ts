/**
 * Katalog modu verisi (KTL-213, SR-30): seri sayfasının tam ekran katalog görüntüleyicisi için üretici katalog sayfaları. Veri dosyaları
 * `katalog-modu/<katalog>.<dil>.json` (Katalog departmanı üretir, sürümlüdür; TR ve EN katmanı ayrı dosya, TR'ye düşülmez).
 *
 * İSTEK ÜZERİNE YÜKLENİR: dosyalar ~220 KB'dır; statik içe aktarma sayfa paketine girer. `katalogModuSayfalari` dinamik içe aktarma yapar, bu
 * yüzden görüntüleyici açılana kadar bu veri hiçbir sayfa paketinde yoktur. SAF: DB okuması yok.
 *
 * Görüntüleyici yazısız zemin görseline (`zemin`, https) bağlıdır: her sayfada zemin yoksa kip açılmaz (`katalogModuHazirMi`), düğme devre dışı
 * kalır; eksik zemini yazıyla doldurmak ya da sayfayı sessizce atlamak yok.
 */
import type { Dil } from '@/lib/dil'

/** [x%, y% (taban çizgisi), boy cqw, yazı, kalın 0|1, renk, açı°, model anahtarı (dizi = çok kodlu hücre)] */
export type KatalogKatmanOgesi = [number, number, number, string, number, string, number, (string | string[])?]

export interface KatalogModuSayfasi {
  no: number
  /** Yazısız katalog sayfası görseli (https). */
  zemin?: string
  alt?: string
  /** Konumlu metin katmanı (dile göre ayrı). */
  katman: KatalogKatmanOgesi[]
}

export interface KatalogModuVerisi {
  surum: string
  dil: Dil
  kaynak: string
  sayfalar: KatalogModuSayfasi[]
}

/** Katalog adı (veri dosyası `katalog-modu/<ad>.<dil>.json`); DB'deki `katalogModu.katalog` değeridir. Yalnız küçük harf, rakam ve tire. */
export type KatalogModuKatalogu = string

export const KATALOG_ADI = /^[a-z0-9]+(-[a-z0-9]+)*$/

const kayit = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Ham JSON'dan sayfa listesi: sayfa numarası artan ve tekil olmayan, ya da katman dizisi olmayan dosya KABUL EDİLMEZ (`null`); bozuk veri
 * yarım çizilmez. Katman öğesinin ilk yedi alanı sayı/yazı tipini taşımıyorsa o öğe atılır.
 */
export function katalogModuCoz(ham: unknown, dil: Dil): KatalogModuVerisi | null {
  if (!kayit(ham) || ham.dil !== dil || !Array.isArray(ham.sayfalar) || ham.sayfalar.length === 0) return null
  const sayfalar: KatalogModuSayfasi[] = []
  let onceki = 0
  for (const s of ham.sayfalar) {
    if (!kayit(s) || typeof s.no !== 'number' || !Number.isInteger(s.no) || s.no <= onceki || !Array.isArray(s.katman)) return null
    onceki = s.no
    const katman: KatalogKatmanOgesi[] = []
    for (const o of s.katman) {
      if (!Array.isArray(o) || o.length < 7) continue
      const [x, y, boy, yazi, kalin, renk, aci, anahtar] = o as unknown[]
      if (typeof x !== 'number' || typeof y !== 'number' || typeof boy !== 'number' || typeof yazi !== 'string') continue
      if (typeof kalin !== 'number' || typeof renk !== 'string' || typeof aci !== 'number') continue
      const oge: KatalogKatmanOgesi = [x, y, boy, yazi, kalin, renk, aci]
      if (typeof anahtar === 'string' || (Array.isArray(anahtar) && anahtar.every((a) => typeof a === 'string'))) oge.push(anahtar as string | string[])
      katman.push(oge)
    }
    const zemin = typeof s.zemin === 'string' ? s.zemin.trim() : ''
    sayfalar.push({
      no: s.no,
      katman,
      ...(zemin.startsWith('https://') ? { zemin } : {}),
      ...(typeof s.alt === 'string' && s.alt.trim() !== '' ? { alt: s.alt.trim() } : {}),
    })
  }
  return { surum: typeof ham.surum === 'string' ? ham.surum : '', dil, kaynak: typeof ham.kaynak === 'string' ? ham.kaynak : '', sayfalar }
}

/** İstek üzerine yükler (dinamik içe aktarma, sayfa paketine girmez). Dosya yok ya da bozuksa `null`. */
export async function katalogModuSayfalari(katalog: KatalogModuKatalogu, dil: Dil): Promise<KatalogModuVerisi | null> {
  if (!KATALOG_ADI.test(katalog)) return null
  try {
    // Şablonlu içe aktarma: her `<ad>.<dil>.json` ayrı tembel parça olur (görüntüleyici açılana kadar hiçbir sayfa paketinde yok).
    const modul: { default: unknown } = await import(`./katalog-modu/${katalog}.${dil}.json`)
    return katalogModuCoz(modul.default, dil)
  } catch {
    return null
  }
}

/** Görüntüleyici yalnız her sayfanın zemin görseli varken açılır (K7: veri yokken giriş çipi çizilmez). */
export function katalogModuHazirMi(veri: KatalogModuVerisi | null): veri is KatalogModuVerisi {
  return veri !== null && veri.sayfalar.length > 0 && veri.sayfalar.every((s) => s.zemin !== undefined)
}
