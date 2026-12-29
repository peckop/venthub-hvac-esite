import type { ListeDili } from '@/lib/panel/liste/sayi'

import type { UrunSatiri } from './tipler'

/**
 * Liste hücreleri: Tür (UL-12), Barkod (UL-19), Kritik stok (UL-20), küçük resim (UL-10). Saf eşleme; React ve sözlük yok.
 * Üç durum ayrıdır:
 *  - `undefined`: RPC yanıtında alan hiç yok (bugünkü canlı imza) → çağıran bugünkü "Henüz açık değil" hücresini çizer;
 *  - `null`: alan var ama boş (modelin türü, barkodu, eşiği yok) → çağıran "—" (tanımsız) çizer, "Henüz açık değil" yazmaz (veri vardır, değer yoktur);
 *  - metin: yazılacak değer.
 */

const yerel = (dil: ListeDili): string => (dil === 'en' ? 'en-GB' : 'tr-TR')

/** Tür adı: EN'de `tur_ad_en`, yoksa TR. */
export function turAdiYaz(k: UrunSatiri, dil: ListeDili): string | null | undefined {
  if (k.turAdTr === undefined) return undefined
  if (dil === 'en' && k.turAdEn !== undefined && k.turAdEn !== null) return k.turAdEn
  return k.turAdTr
}

export function barkodYaz(k: UrunSatiri): string | null | undefined {
  return k.barkod
}

/** Kritik stok eşiği (adet; en çok 0 ondalık, stok sütunuyla aynı biçim). */
export function kritikStokYaz(k: UrunSatiri, dil: ListeDili): string | null | undefined {
  if (k.dusukStokEsigi === undefined) return undefined
  return k.dusukStokEsigi === null ? null : new Intl.NumberFormat(yerel(dil), { maximumFractionDigits: 0 }).format(k.dusukStokEsigi)
}

/** Teslim günü (URN-409): okunmadıysa `undefined` ("Henüz açık değil"), boşsa `null`, değerse sayı metni (0 da değerdir; birim sütun başlığındadır). */
export function teslimYaz(k: UrunSatiri): string | null | undefined {
  if (k.teslimGun === undefined) return undefined
  return k.teslimGun === null ? null : String(k.teslimGun)
}

/** Küçük resim adresi: yalnız dolu tam https adresi; yoksa `null` (çağıran boş kutu çizer). */
export function gorselAdresiYaz(k: UrunSatiri): string | null {
  return k.gorselUrl ?? null
}

/** Satırlardan en az biri A2 alanlarını taşıyorsa RPC yenidir: kartta ve CSV'de verisiz sütunlar gizlenmez (UL-25 yalnız verisiz sütunu gizler). */
export const yeniAlanVarMi = (satirlar: readonly UrunSatiri[]): boolean => satirlar.some((k) => k.turAdTr !== undefined || k.barkod !== undefined || k.dusukStokEsigi !== undefined || k.teslimGun !== undefined)
