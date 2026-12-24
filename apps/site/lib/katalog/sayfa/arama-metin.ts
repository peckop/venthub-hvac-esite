import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { MODEL_SATIRI_ANAHTARLARI } from './model-satiri-metin'

/**
 * Arama sonuç sayfasının istemci uçlarına giden sözlük parçaları (URN-203). SUNUCU tarafıdır; `'use client'` dosyası bunu içe almaz
 * (INV-YENI-SITE-SOZLUK-3): tam sözlük (~1 MB) istemciye taşınmaz, yalnız bileşenin okuduğu anahtarlar gider (kural 4).
 */

export { MODEL_SATIRI_ANAHTARLARI }

/** Süzgeç panelinin yazıları (AR-10..13). */
export const FILTRE_ANAHTARLARI = ['ds.filtrele', 'ds.urun-turu', 't.marka', 't.temizle', 't.kapat', 't.vazgec', 't.sonuclari-goster'] as const satisfies readonly SozlukAnahtari[]

function parca<const K extends readonly SozlukAnahtari[]>(dil: Dil, anahtarlar: K): Record<string, string> {
  const kaynak = sozluk(dil)
  return Object.fromEntries(anahtarlar.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

export const modelSatiriMetniDilden = (dil: Dil): Record<string, string> => parca(dil, MODEL_SATIRI_ANAHTARLARI)
export const filtreMetniDilden = (dil: Dil): Record<string, string> => parca(dil, FILTRE_ANAHTARLARI)
