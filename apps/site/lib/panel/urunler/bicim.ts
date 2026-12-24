import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { UrunFiyati } from './tipler'

/** Hücre biçimleri (UL-15, UL-16, UL-21). Saf; tr-TR / en-GB `Intl`, en çok 2 ondalık. */

const yerel = (dil: ListeDili): string => (dil === 'en' ? 'en-GB' : 'tr-TR')

const PARA_BIRIMI_SIMGESI: Readonly<Record<string, string>> = { TRY: '₺', TL: '₺', USD: '$', EUR: '€' }

function tutarYaz(deger: number, birim: string, dil: ListeDili): string {
  const sayi = new Intl.NumberFormat(yerel(dil), { maximumFractionDigits: 2 }).format(deger)
  const simge = Object.hasOwn(PARA_BIRIMI_SIMGESI, birim) ? PARA_BIRIMI_SIMGESI[birim] : birim
  return `${simge}${sayi}`
}

/**
 * Fiyat hücresi: `min = max` ise tek tutar, değilse "min – max". `min`/`max` boşsa ya da para birimi karışıksa (RPC `para_birimi` null,
 * AS-6) `null`: çağıran tabloda "–", bakışta "Henüz açık değil" yazar.
 */
export function fiyatYaz(fiyat: UrunFiyati | null, dil: ListeDili): string | null {
  if (fiyat === null || fiyat.min === null || fiyat.max === null || fiyat.paraBirimi === null || fiyat.paraBirimi === '') return null
  const a = tutarYaz(fiyat.min, fiyat.paraBirimi, dil)
  return fiyat.min === fiyat.max ? a : `${a} – ${tutarYaz(fiyat.max, fiyat.paraBirimi, dil)}`
}

/** Stok adedi; stok satırı yoksa (`null`) `null` (tabloda "–", UL-16). */
export function stokYaz(stok: number | null, dil: ListeDili): string | null {
  return stok === null ? null : new Intl.NumberFormat(yerel(dil), { maximumFractionDigits: 0 }).format(stok)
}

/** "%20,5" (EN: "%20.5"); 20 → "%20". */
export function kdvYaz(oran: number | null, dil: ListeDili): string | null {
  if (oran === null) return null
  const ayrac = dil === 'en' ? '.' : ','
  return `%${String(oran).replace('.', ayrac)}`
}
