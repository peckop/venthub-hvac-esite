/**
 * Tarayıcıda tutulan kıyas listesi (STS-40; prototip `vh-kiyas`): en çok 4 model, son değişiklikten 24 saat sonra
 * kendiliğinden boşalır. Kayıt `{t, L, B}`: `L` kodlar (prototip biçimi), `B` alt tepside gösterilecek iki dilli ad ve fotoğraf.
 */
import type { Dil } from '@/lib/dil'

import type { ListeUrunu } from './liste-deposu'
import { depoHucresi, tarayiciDepolamasi, type Depolama } from './tarayici-deposu'

export const KIYAS_ANAHTARI = 'vh-kiyas'
export const KIYAS_SINIRI = 4
const SURE_MS = 24 * 60 * 60 * 1000

export interface KiyasKalemi {
  sku: string
  ad_tr: string | null
  ad_en: string | null
  foto?: string
}

export type KiyasBilgisi = Omit<ListeUrunu, 'sku'>

const metinYaDaNull = (deger: unknown): string | null => (typeof deger === 'string' && deger.trim() ? deger : null)

function coz(ham: string | null, simdi: number): KiyasKalemi[] {
  if (!ham) return []
  let veri: unknown
  try {
    veri = JSON.parse(ham)
  } catch {
    return []
  }
  if (typeof veri !== 'object' || veri === null) return []
  const { t, L, B } = veri as Record<string, unknown>
  if (!Array.isArray(L) || typeof t !== 'number' || simdi - t > SURE_MS) return []
  const bilgiler = (typeof B === 'object' && B !== null ? B : {}) as Record<string, unknown>
  const skular = [...new Set((L as unknown[]).filter((sku): sku is string => typeof sku === 'string' && !!sku))]
  return skular.slice(0, KIYAS_SINIRI).map((sku) => {
    const kayit = Object.prototype.hasOwnProperty.call(bilgiler, sku) ? bilgiler[sku] : undefined
    const { ad_tr, ad_en, foto } = (typeof kayit === 'object' && kayit !== null ? kayit : {}) as Record<string, unknown>
    return { sku, ad_tr: metinYaDaNull(ad_tr), ad_en: metinYaDaNull(ad_en), ...(typeof foto === 'string' && foto ? { foto } : {}) }
  })
}

export function kiyasDeposu(
  depolama: () => Depolama | null = tarayiciDepolamasi,
  simdi: () => number = Date.now,
) {
  const hucre = depoHucresi(KIYAS_ANAHTARI, depolama)
  const al = (): KiyasKalemi[] => coz(hucre.oku(), simdi())
  const yaz = (kalemler: KiyasKalemi[]) => {
    if (!kalemler.length) return hucre.yaz(null)
    hucre.yaz(
      JSON.stringify({
        t: simdi(),
        L: kalemler.map((kalem) => kalem.sku),
        B: Object.fromEntries(kalemler.map(({ sku, ...bilgi }) => [sku, bilgi])),
      }),
    )
  }

  return {
    al,
    abone: hucre.abone,
    /** Listede varsa çıkarır, yoksa ekler; sınır doluyken yeni ekleme yok sayılır (prototip davranışı). */
    cevir(sku: string, bilgi?: KiyasBilgisi) {
      const kalemler = al()
      if (kalemler.some((kalem) => kalem.sku === sku)) return yaz(kalemler.filter((kalem) => kalem.sku !== sku))
      if (kalemler.length >= KIYAS_SINIRI) return
      yaz([
        ...kalemler,
        { sku, ad_tr: bilgi?.adlar.tr ?? null, ad_en: bilgi?.adlar.en ?? null, ...(bilgi?.foto ? { foto: bilgi.foto } : {}) },
      ])
    },
    temizle: () => yaz([]),
    /** Alt tepsinin beklediği biçim. */
    goster: (dil: Dil) => al().map((kalem) => ({ sku: kalem.sku, ad: (dil === 'en' ? kalem.ad_en : kalem.ad_tr) ?? kalem.sku, ...(kalem.foto ? { foto: kalem.foto } : {}) })),
  }
}
