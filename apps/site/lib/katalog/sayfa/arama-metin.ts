import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * Arama sonuç sayfasının istemci uçlarına giden sözlük parçaları (URN-203). SUNUCU tarafıdır; `'use client'` dosyası bunu içe almaz
 * (INV-YENI-SITE-SOZLUK-3): tam sözlük (~1 MB) istemciye taşınmaz, yalnız bileşenin okuduğu anahtarlar gider (kural 4).
 */

/** `ModelRow` (+ `AdetHap`, `QuoteRequestButton`, `CompareButton`, `bicim.kdvEtiket`) kaynağındaki `M('...')` çağrıları. */
export const MODEL_SATIRI_ANAHTARLARI = [
  'ds.fiyat-icin-teklif',
  'ds.kaydir-kiyasla',
  'ds.kaydir-kiyastan-cikar',
  'ds.kaydir-listeden-cikar',
  'ds.kaydir-sepetten-cikar',
  'ds.kaydir-teklife',
  'ds.seri-gorseli',
  'ds.teklif-ekle',
  'ds.teklif-listede',
  'ds.tost-cikarildi',
  'ds.tost-eklendi',
  'ds.tost-kiyasa-eklendi',
  'ds.tost-kiyastan-cikti',
  'ds.tost-sepete-eklendi',
  'ds.tost-sepetten-cikarildi',
  'ds.veri-yok',
  't.sepete-ekle',
  't.sinirda-2',
  't.yeter-2',
  't.yetmez-2',
  'ds.teklif-adet-et',
  't.adedi-artir',
  't.adedi-azalt',
  't.listeden-cikar',
  't.sepetten-cikar',
  'ds.sepette',
  'ds.teklif-listesinde',
  't.teklif-listesine-ekle',
  'ds.karsilastirmadan-cikar',
  't.karsilastir-2',
  'ds.kdv-n',
] as const satisfies readonly SozlukAnahtari[]

/** Süzgeç panelinin yazıları (AR-10..13). */
export const FILTRE_ANAHTARLARI = ['ds.filtrele', 'ds.urun-turu', 't.marka', 't.temizle', 't.kapat', 't.sonuclari-goster'] as const satisfies readonly SozlukAnahtari[]

function parca<const K extends readonly SozlukAnahtari[]>(dil: Dil, anahtarlar: K): Record<string, string> {
  const kaynak = sozluk(dil)
  return Object.fromEntries(anahtarlar.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

export const modelSatiriMetniDilden = (dil: Dil): Record<string, string> => parca(dil, MODEL_SATIRI_ANAHTARLARI)
export const filtreMetniDilden = (dil: Dil): Record<string, string> => parca(dil, FILTRE_ANAHTARLARI)
