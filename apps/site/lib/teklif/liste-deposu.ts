/**
 * Tarayıcıda tutulan teklif listesi (STS-40). Prototipteki `vh-liste` satırı `{sku, adet}`dir; burada ürün adı iki dilde
 * ve fotoğraf da yazılır, çünkü panel ürünü her sayfada gösterir ve dil değişince ad eski dilde kalmaz.
 * Gönderme yoktur (ayrı parça); bu modül ağa çıkmaz, fiyat tutmaz (quote-standard Q3/R5).
 */
import type { Dil } from '@/lib/dil'

import { depoHucresi, tarayiciDepolamasi, type Depolama } from './tarayici-deposu'

export const LISTE_ANAHTARI = 'vh-liste'
const EN_COK_ADET = 9999

export interface UrunAdlari {
  tr: string | null
  en: string | null
}

export interface ListeUrunu {
  sku: string
  adlar: UrunAdlari
  foto?: string
}

export interface ListeKalemi {
  sku: string
  adet: number
  ad_tr: string | null
  ad_en: string | null
  foto?: string
}

/** O dilde ad yoksa diğer dilin adı ödünç alınmaz (kural 7): ürün kodu yazılır. */
export function kalemAdi(kalem: Pick<ListeKalemi, 'sku' | 'ad_tr' | 'ad_en'>, dil: Dil): string {
  return (dil === 'en' ? kalem.ad_en : kalem.ad_tr) ?? kalem.sku
}

const metinYaDaNull = (deger: unknown): string | null => (typeof deger === 'string' && deger.trim() ? deger : null)

const adetKirp = (adet: unknown): number =>
  typeof adet === 'number' && Number.isFinite(adet) ? Math.min(EN_COK_ADET, Math.max(1, Math.floor(adet))) : 1

/** Depodaki metin güvenilmez girdidir: biçimi bozuk satır atılır, tekrarlanan kod bir kez sayılır. */
function coz(ham: string | null): ListeKalemi[] {
  if (!ham) return []
  let veri: unknown
  try {
    veri = JSON.parse(ham)
  } catch {
    return []
  }
  if (!Array.isArray(veri)) return []
  const kalemler = new Map<string, ListeKalemi>()
  for (const satir of veri as unknown[]) {
    if (typeof satir !== 'object' || satir === null) continue
    const { sku, adet, ad_tr, ad_en, foto } = satir as Record<string, unknown>
    if (typeof sku !== 'string' || !sku || kalemler.has(sku)) continue
    kalemler.set(sku, {
      sku,
      adet: adetKirp(adet),
      ad_tr: metinYaDaNull(ad_tr),
      ad_en: metinYaDaNull(ad_en),
      ...(typeof foto === 'string' && foto ? { foto } : {}),
    })
  }
  return [...kalemler.values()]
}

export function listeDeposu(depolama: () => Depolama | null = tarayiciDepolamasi) {
  const hucre = depoHucresi(LISTE_ANAHTARI, depolama)
  /* Paneldeki "Geri al" yalnız sku ve adet verir; silinen satırın adı ve fotoğrafı burada bekler. */
  const silinenler = new Map<string, ListeKalemi>()
  const al = (): ListeKalemi[] => coz(hucre.oku())
  const yaz = (kalemler: ListeKalemi[]) => hucre.yaz(JSON.stringify(kalemler))

  return {
    al,
    abone: hucre.abone,
    adet: (sku: string): number => al().find((kalem) => kalem.sku === sku)?.adet ?? 0,
    /** Listede varsa adedini bir artırır, yoksa 1 adetle ekler (prototip davranışı). */
    ekle(urun: ListeUrunu) {
      const kalemler = al()
      const var_ = kalemler.find((kalem) => kalem.sku === urun.sku)
      const yeni: ListeKalemi = {
        sku: urun.sku,
        adet: adetKirp((var_?.adet ?? 0) + 1),
        ad_tr: urun.adlar.tr,
        ad_en: urun.adlar.en,
        ...(urun.foto ? { foto: urun.foto } : {}),
      }
      yaz(var_ ? kalemler.map((kalem) => (kalem.sku === urun.sku ? yeni : kalem)) : [...kalemler, yeni])
    },
    adetYaz(sku: string, adet: number) {
      yaz(al().map((kalem) => (kalem.sku === sku ? { ...kalem, adet: adetKirp(adet) } : kalem)))
    },
    sil(sku: string) {
      const kalemler = al()
      const giden = kalemler.find((kalem) => kalem.sku === sku)
      if (!giden) return
      silinenler.set(sku, giden)
      yaz(kalemler.filter((kalem) => kalem.sku !== sku))
    },
    geriKoy(sku: string, adet: number) {
      const kalemler = al()
      const eski = silinenler.get(sku)
      if (!eski || kalemler.some((kalem) => kalem.sku === sku)) return
      yaz([...kalemler, { ...eski, adet: adetKirp(adet) }])
    },
    temizle() {
      al().forEach((kalem) => silinenler.set(kalem.sku, kalem))
      yaz([])
    },
  }
}
