import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Site › Site kullanıcıları okuma katmanı (şartname UY-1..UY-5, UM-1..UM-6; prototip PanelSite.dc.html 133-142). Kalıp kuponlar/okuma.ts:
 * ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, yazma yok. Okuma RLS ile kiracı + (kendi satırı ya da yönetici) sınırlıdır.
 *
 * Canlı şema (25 Aralık 2026, has_column_privilege): `authenticated` rolü için `user_profiles` kolonlarının hepsi okunabilir. Yine de `select('*')`
 * YASAK, kolon listesi açıktır ve yalnız ekranın gösterdiğini içerir; telefon, kurum ve kiracı kimliği, güncelleme zamanı SEÇİLMEZ.
 * E-posta ve hesap durumu bu tabloda yoktur; ekranda çizilmez.
 *
 * `role` alanı burada yalnız GÖSTERİM içindir; hiçbir yetki kararı bu değerden verilmez.
 * Kişisel veri ve hata ayrıntısı log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider.
 */

export const UYE_SAYFA_SINIRI = 200

/** Seçilen kolonlar: yalnız ekranın gösterdikleri. Test bu dizgeyi sabitler. */
export const UYE_KOLONLARI = 'id, role, full_name, created_at'

export interface UyeKaydi {
  id: string
  /** Ham rol kodu (gösterim); tanınmayan kod ham gösterilir. */
  rol: string
  /** Boş ya da yoksa `null`. */
  ad: string | null
  kayit: string
}

export type UyeOkuma = { durum: 'tamam'; uyeler: readonly UyeKaydi[]; kesildi: boolean } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const bosDegil = (x: unknown): x is string => typeof x === 'string' && x !== ''
const metinYaDaNull = (x: unknown): x is string | null => x === null || typeof x === 'string'
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

/** Bozuk satır bütün sonucu `null` yapar (yarım liste göstermeyiz). */
export function uyeleriCoz(ham: unknown): readonly UyeKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: UyeKaydi[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    if (!bosDegil(r.id) || !bosDegil(r.role) || !bosDegil(r.created_at) || !metinYaDaNull(r.full_name)) return null
    const ad = r.full_name === null ? '' : r.full_name.trim()
    sonuc.push({ id: r.id, rol: r.role, ad: ad === '' ? null : ad, kayit: r.created_at })
  }
  return sonuc
}

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve sorguda AÇIKÇA `.eq('tenant_id', kiraciId)` ile süzülür (STS-124; RLS ikinci kat, tek kat değil).
 * Kiracı yoksa sorgu ATILMAZ ve `yetkisiz` döner.
 */
export async function uyeleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<UyeOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const yanit = await supabase.from('user_profiles').select(UYE_KOLONLARI).eq('tenant_id', kiraciId).order('created_at', { ascending: false }).limit(UYE_SAYFA_SINIRI + 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error) return { durum: 'olculemedi' }
    const tum = uyeleriCoz(yanit.data)
    if (tum === null) return { durum: 'olculemedi' }
    return { durum: 'tamam', kesildi: tum.length > UYE_SAYFA_SINIRI, uyeler: tum.slice(0, UYE_SAYFA_SINIRI) }
  } catch {
    return { durum: 'olculemedi' }
  }
}
