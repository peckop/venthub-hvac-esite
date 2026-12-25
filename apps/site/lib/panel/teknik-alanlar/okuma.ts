import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import type { GrupSatiri, OzellikSatiri, TeknikOkuma, TurSatiri } from './tipler'

/**
 * Panel › Teknik alanlar okuma katmanı (URN-378). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, YAZMA YOK.
 * Okuma yetkisi `katalog_ozellik_okuma_yonetici` ve `katalog_ozellik_grup_okuma_yonetici` politikalarındadır (20261224220000_panel_okuma_yetkisi.sql;
 * taslak/arşiv dahil, kiracı canlı profilden: panel_yonetici_kiracisi()); `katalog_kategori` yalnız yayında satırları verir (M1 politikası). Kiracı süzgeci politikada olduğu gibi sorguda da açıktır (URN-382).
 * Seçilen kolonlar M1'deki tablo SELECT grant'inin alt kümesidir (okuma.test.ts migration'dan ölçer; tablo grant'i genişletilmedi).
 * Tür → alan eşlemesi canlıda yok: `birlestir.ts`'te 23 Aralık 2026 anlık görüntüsünden gelir; bu dosya yalnız üç tabloyu okur.
 * Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider: "kayıt yok" ile "okunamadı" ayrıdır.
 */

/** PostgREST tek yanıtta en çok bu kadar satır döner; sınıra ulaşan okuma kesilmiş olabilir ve okunamadı sayılır (sessiz kesme yok). */
export const TEKNIK_SAYFA_SINIRI = 1000

export const OZELLIK_KOLONLARI = ['anahtar', 'etiket_tr', 'etiket_en', 'grup', 'birim', 'sira', 'durum'] as const
export const GRUP_KOLONLARI = ['kod', 'etiket_tr', 'etiket_en', 'sira', 'durum'] as const
export const KATEGORI_KOLONLARI = ['kod', 'ad_tr', 'ad_en', 'baslik', 'durum', 'kart_kolonlari'] as const

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const doluMetinMi = (x: unknown): x is string => typeof x === 'string' && x !== ''
const metinVeyaNull = (x: unknown): string | null => (doluMetinMi(x) ? x : null)
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

/** Ayrıştırılamayan satır bütün okumayı `olculemedi` yapar (yarım liste göstermeyiz). */
export function ozellikleriCoz(ham: unknown): readonly OzellikSatiri[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: OzellikSatiri[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h) || !doluMetinMi(h.anahtar) || !doluMetinMi(h.etiket_tr) || !doluMetinMi(h.grup) || !metinMi(h.durum)) return null
    if (typeof h.sira !== 'number' || !Number.isFinite(h.sira)) return null
    sonuc.push({ anahtar: h.anahtar, etiketTr: h.etiket_tr, etiketEn: metinVeyaNull(h.etiket_en), grup: h.grup, birim: metinVeyaNull(h.birim), sira: h.sira, yayinda: h.durum === 'yayinda' })
  }
  return sonuc
}

export function gruplariCoz(ham: unknown): readonly GrupSatiri[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: GrupSatiri[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h) || !doluMetinMi(h.kod) || !doluMetinMi(h.etiket_tr) || !metinMi(h.durum)) return null
    if (typeof h.sira !== 'number' || !Number.isFinite(h.sira)) return null
    sonuc.push({ kod: h.kod, etiketTr: h.etiket_tr, etiketEn: metinVeyaNull(h.etiket_en), sira: h.sira, yayinda: h.durum === 'yayinda' })
  }
  return sonuc
}

/** Başlık düğümleri (`baslik = true`, sayfasız) ve yayında olmayan kategoriler tür sayılmaz. */
export function turleriCoz(ham: unknown): readonly TurSatiri[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: TurSatiri[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h) || !doluMetinMi(h.kod) || !doluMetinMi(h.ad_tr) || typeof h.baslik !== 'boolean' || !metinMi(h.durum)) return null
    if (!Array.isArray(h.kart_kolonlari) || !(h.kart_kolonlari as unknown[]).every(metinMi)) return null
    if (h.baslik || h.durum !== 'yayinda') continue
    sonuc.push({ kod: h.kod, adTr: h.ad_tr, adEn: metinVeyaNull(h.ad_en), kartKolonlari: h.kart_kolonlari as string[] })
  }
  return sonuc
}

/**
 * `kiraciId` doğrulanmış belirteçten gelir (`kiraciKimligiOku`); null ise (belirteçte kiracı yok) hiçbir sorgu atılmaz ve `yetkisiz` döner,
 * varsayılan kiracıya düşülmez (URN-382). Üç sorgu da `tenant_id` süzgeciyle gider: RLS'in yanında açık ikinci kapı.
 */
export async function teknikAlanlariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<TeknikOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const [ozellik, grup, kategori] = await Promise.all([
      supabase.from('katalog_ozellik').select(OZELLIK_KOLONLARI.join(', ')).eq('tenant_id', kiraciId).order('sira', { ascending: true }).order('anahtar', { ascending: true }).limit(TEKNIK_SAYFA_SINIRI),
      supabase.from('katalog_ozellik_grup').select(GRUP_KOLONLARI.join(', ')).eq('tenant_id', kiraciId).order('sira', { ascending: true }).order('kod', { ascending: true }).limit(TEKNIK_SAYFA_SINIRI),
      supabase.from('katalog_kategori').select(KATEGORI_KOLONLARI.join(', ')).eq('tenant_id', kiraciId).order('kod', { ascending: true }).limit(TEKNIK_SAYFA_SINIRI),
    ])
    if (yetkisizMi(ozellik.error) || yetkisizMi(grup.error) || yetkisizMi(kategori.error)) return { durum: 'yetkisiz' }
    if (ozellik.error || grup.error || kategori.error) return { durum: 'olculemedi' }
    const ozellikler = ozellikleriCoz(ozellik.data)
    const gruplar = gruplariCoz(grup.data)
    const turler = turleriCoz(kategori.data)
    if (ozellikler === null || gruplar === null || turler === null) return { durum: 'olculemedi' }
    if (ozellikler.length >= TEKNIK_SAYFA_SINIRI || gruplar.length >= TEKNIK_SAYFA_SINIRI || (Array.isArray(kategori.data) && kategori.data.length >= TEKNIK_SAYFA_SINIRI)) return { durum: 'olculemedi' }
    return { durum: 'tamam', veri: { ozellikler, gruplar, turler } }
  } catch {
    return { durum: 'olculemedi' }
  }
}
