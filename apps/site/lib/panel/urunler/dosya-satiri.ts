import { modelListeAdlari } from '@/lib/katalog/sayfa/marka-on-eki'

import { turAdiYaz } from './hucre'
import type { TurAdi } from './tur-okuma'
import type { UrunSatiri } from './tipler'

/**
 * Seçili dışa aktarma satırı (URN-435): Ürünler listesinin Model ve Tür sütunları SAYFADAKİ serilerin sözlüğüne bağlıdır (`urunler-liste.tsx`: `aileKodlari` marka ön eki, `turAdlari`
 * yedek tür adı). Seçili satırlar başka sayfalardan da geldiğinden o sözlükler onları kapsamaz; bu işlev sütunların ekranda göstereceği DEĞERİ sunucuda satıra yazar ve `aileId`'yi
 * boşaltır, böylece listenin mevcut sütunları satırı yeniden çevirmeden AYNI metni üretir (çift marka ön eki yok). Kuralı `urunler-liste.tsx` `adiYaz` ve `turuYaz` ile birebirdir.
 * `turAdlari` yoksa (sözlük okunamadı) RPC alanı olduğu gibi kalır; `aileKodlari` yoksa ad ham kalır.
 */
export function dosyaSatiri(k: UrunSatiri, dil: 'tr' | 'en', turAdlari: Readonly<Record<string, TurAdi>> | undefined, aileKodlari: Readonly<Record<string, string>> | undefined): UrunSatiri {
  const ham = dil === 'en' ? (k.adEn ?? k.adTr) : k.adTr
  const kod = k.aileId === null ? undefined : aileKodlari?.[k.aileId]
  let ad = ham
  if (kod !== undefined) {
    const adlar = modelListeAdlari({ ad_tr: k.adTr, ad_en: k.adEn }, k.markaAd ?? undefined, kod)
    ad = (dil === 'en' ? (adlar.en ?? adlar.tr) : adlar.tr) ?? ham
  }
  const rpcTur = turAdiYaz(k, dil)
  let tur: string | null | undefined = rpcTur
  if (rpcTur === undefined || rpcTur === null) {
    if (turAdlari !== undefined) {
      const t = k.aileId !== null && Object.hasOwn(turAdlari, k.aileId) ? turAdlari[k.aileId] : undefined
      tur = t === undefined ? null : dil === 'en' ? (t.en ?? t.tr) : t.tr
    }
  }
  const sonuc: UrunSatiri = { ...k, adTr: ad, adEn: ad, aileId: null }
  return tur === undefined ? sonuc : { ...sonuc, turAdTr: tur, turAdEn: null }
}
