import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Site › Kuponlar okuma katmanı (şartname KP-1..KP-7, prototip PanelSite.dc.html 101-114). Kalıp iadeler/okuma.ts:
 * ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, yazma yok. Okuma RLS ile kiracı + (yönetici hepsi VEYA etkin ve süresi dolmamış)
 * sınırlıdır: yönetici olmayan oturum yalnız etkin kuponları görür, "Durdurulmuş" süzgeci ona boş gelir (kayıt yok demek değil, görme sınırı).
 *
 * Canlı şema (25 Aralık 2026, has_column_privilege + has_table_privilege): `authenticated` rolünde `coupons` için tablo düzeyi SELECT vardır, bütün
 * kolonlar okunur. Yine de `select('*')` YASAK, kolon listesi açıktır; `created_by`, `tenant_id` ve `description` ekranda yoktur, SEÇİLMEZ.
 *
 * Hata ayrıntısı (mesaj, satır içeriği) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider.
 */

export const KUPON_SAYFA_SINIRI = 200

/** Seçilen kolonlar: yalnız ekranın gösterdikleri ve sıralama için `created_at`. Test bu dizgeyi sabitler. */
export const KUPON_KOLONLARI = 'id, code, discount_type, discount_value, minimum_order_amount, usage_limit, used_count, is_active, valid_from, valid_until, created_at'

export interface KuponKaydi {
  id: string
  kod: string
  /** Ham kod: canlıda `percentage` ya da `fixed_amount`; tanınmayan kod ham gösterilir. */
  tur: string
  deger: number
  enAzTutar: number | null
  kullanimSiniri: number | null
  kullanilan: number
  aktif: boolean
  baslangic: string | null
  bitis: string | null
  olusturma: string
}

export type KuponOkuma = { durum: 'tamam'; kuponlar: readonly KuponKaydi[]; kesildi: boolean } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const bosDegil = (x: unknown): x is string => metinMi(x) && x !== ''
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const sayiYaDaNull = (x: unknown): x is number | null => x === null || sayiMi(x)
const metinYaDaNull = (x: unknown): x is string | null => x === null || metinMi(x)
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'
const aday = (x: string | null): string | null => (x !== null && x.trim() !== '' ? x.trim() : null)

/** Bozuk satır bütün sonucu `null` yapar (yarım liste göstermeyiz). `used_count` boşsa 0 sayılır (sunucu `Number(used_count || 0)`). */
export function kuponlariCoz(ham: unknown): readonly KuponKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: KuponKaydi[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    if (!bosDegil(r.id) || !bosDegil(r.code) || !bosDegil(r.discount_type) || !bosDegil(r.created_at)) return null
    if (!sayiMi(r.discount_value) || !sayiYaDaNull(r.minimum_order_amount) || !sayiYaDaNull(r.usage_limit) || !sayiYaDaNull(r.used_count)) return null
    if (typeof r.is_active !== 'boolean' || !metinYaDaNull(r.valid_from) || !metinYaDaNull(r.valid_until)) return null
    sonuc.push({
      id: r.id,
      kod: r.code,
      tur: r.discount_type,
      deger: r.discount_value,
      enAzTutar: r.minimum_order_amount,
      kullanimSiniri: r.usage_limit,
      kullanilan: r.used_count ?? 0,
      aktif: r.is_active,
      baslangic: aday(r.valid_from),
      bitis: aday(r.valid_until),
      olusturma: r.created_at,
    })
  }
  return sonuc
}

export async function kuponlariOku(supabase: SupabaseClient<Database>): Promise<KuponOkuma> {
  try {
    const yanit = await supabase.from('coupons').select(KUPON_KOLONLARI).order('created_at', { ascending: false }).limit(KUPON_SAYFA_SINIRI + 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error) return { durum: 'olculemedi' }
    const tum = kuponlariCoz(yanit.data)
    if (tum === null) return { durum: 'olculemedi' }
    return { durum: 'tamam', kesildi: tum.length > KUPON_SAYFA_SINIRI, kuponlar: tum.slice(0, KUPON_SAYFA_SINIRI) }
  } catch {
    return { durum: 'olculemedi' }
  }
}
