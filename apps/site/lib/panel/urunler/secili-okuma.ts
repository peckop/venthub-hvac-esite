import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { parcala, type SeciliOkuma } from '@/lib/panel/liste/secili-disa-aktar'

import { dosyaSatiri } from './dosya-satiri'
import { seciliUrunleriOku } from './okuma'
import type { UrunSatiri } from './tipler'
import { type TurAdi, turAdlariOku } from './tur-okuma'

/**
 * Seçili Ürünler dışa aktarma okuması (URN-435): `seciliUrunleriOku` (listenin RPC'si, kimlikle seçim) + seçili satırların serilerinin tür adı ve aile kodu (`turAdlariOku`, 100'lük
 * parçalarla, kiracı süzgeçli) → `dosyaSatiri` (Model ve Tür sütunlarının ekranda göstereceği değer satıra yazılır). Sözlük okunamazsa dosya YANLIŞ adla verilmez: `olculemedi`.
 */
export async function seciliUrunDosyaSatirlari(supabase: SupabaseClient<Database>, kiraciId: string, kimlikler: readonly string[], dil: 'tr' | 'en', sinyal?: AbortSignal): Promise<SeciliOkuma<UrunSatiri>> {
  const okuma = await seciliUrunleriOku(supabase, kiraciId, kimlikler, sinyal)
  if (okuma.durum !== 'tamam') return okuma
  const aileler = [...new Set(okuma.kayitlar.map((k) => k.aileId).filter((a): a is string => a !== null))]
  const adlar: Record<string, TurAdi> = {}
  const kodlar: Record<string, string> = {}
  for (const parca of parcala(aileler)) {
    const tur = await turAdlariOku(supabase, kiraciId, parca, sinyal)
    if (tur.durum !== 'tamam') return { durum: 'olculemedi' }
    Object.assign(adlar, tur.adlar)
    Object.assign(kodlar, tur.kodlar)
  }
  return { durum: 'tamam', kayitlar: okuma.kayitlar.map((k) => dosyaSatiri(k, dil, adlar, kodlar)) }
}
