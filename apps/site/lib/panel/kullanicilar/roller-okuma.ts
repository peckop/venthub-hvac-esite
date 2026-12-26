import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Kullanıcılar › Roller ve yetki matrisi okuma katmanı (STS-135 PR-B). SALT OKUMA: yazma yolu, RPC ve yönetici anahtarı yok. Kalıp okuma.ts:
 * ilk parametre oturumlu istemci (kural 2), her sorgu AÇIK `.eq('tenant_id', kiraciId)` (kural 12; RLS ikinci kat), kolon listesi açık, `select('*')` yok.
 *
 * Üç tablo, ÜÇÜNÜN OKUMA POLİTİKASI AYNI KOŞULU TAŞIR (baseline 2026-12-27): `tenant_id = erp_kiracim() AND erp_eylem_k('kullanici')`
 * (`kullanici_rol` ek olarak "kendi satırın" kolunu taşır). `erp_eylem_k('kullanici')` süper yönetici (firma sahibi) için true döner: tohum
 * (20261214083243_erp1a_yetki_ayar.sql) `super_admin` sistem rolüne `kullanici` eylemini verir; firma rolüne hiç verilmez.
 *
 * ⚠ RLS reddi HATA DEĞİL, SESSİZ BOŞ SONUÇTUR (42501 yok). Bu yüzden boş sonuç tek başına "veri yok" demek değildir:
 *  - `tenant_roles` her kiracıda en az sekiz sistem rolü taşır (tohum). Boş dönerse politika satırı elemiş demektir: `yetkisiz` (BOŞ DEĞİL).
 *  - Rol listesi okunduysa koşul geçmiştir; `role_permissions` ve `kullanici_rol` için boş sonuç gerçek boştur (firma rolü / atama yok).
 * `role_permissions` yalnız FİRMA rollerinin satırını taşır (`role_permissions_firma_ck`: rol_sistem = false); sistem rollerinin yetkisi
 * `tenant_roles.moduller/eylemler` içindedir. Ek bir TS matrisi tutulmaz (tek kaynak DB).
 *
 * Kişisel veri ve hata ayrıntısı log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501 ya da sessiz boş) ya da `olculemedi` gider.
 */

/** DB `role_permissions_alan_ck` değerleri (14). Sıra: matris satır sırası. */
export const YETKI_ALANLARI = ['siparis', 'lojistik', 'iade', 'servis', 'teklif', 'kupon', 'urun', 'kategori', 'stok', 'stok-ayar', 'fiyat', 'satinalma', 'fatura', 'site-ayar'] as const

export const ROL_KOLONLARI = 'id, kod, ad, sistem, moduller, eylemler'
export const ATAMA_KOLONLARI = 'kullanici_id, rol_id'
export const IZIN_KOLONLARI = 'rol_id, alan, g, e, d, s'

/** PostgREST varsayılan satır tavanı 1000: bu boyu AŞAN yanıt eksik sayılır ve ilgili bölüm "okunamadı" olur (yarım sayı gösterilmez). */
export const ROL_TAVANI = 1000
const ROL_SINIRI = 200

export interface RolKaydi {
  id: string
  kod: string
  ad: string
  sistem: boolean
  moduller: readonly string[]
  eylemler: readonly string[]
}

export interface IzinKaydi {
  rolId: string
  alan: string
  g: boolean
  e: boolean
  d: boolean
  s: boolean
}

export type RolVerisi =
  | {
      durum: 'tamam'
      roller: readonly RolKaydi[]
      /** kullanıcı kimliği → atanmış rol kimliği. Atama yoksa kullanıcının profil rolü kodlu SİSTEM rolü geçerlidir (`erp_yetki_ic`). */
      atamalar: ReadonlyMap<string, string>
      atamaOkunamadi: boolean
      izinler: readonly IzinKaydi[]
      izinOkunamadi: boolean
    }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const bosDegil = (x: unknown): x is string => typeof x === 'string' && x !== ''
const metinDizisi = (x: unknown): x is string[] => Array.isArray(x) && x.every((e) => typeof e === 'string')
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

/** Bozuk satır bütün sonucu `null` yapar (yarım liste göstermeyiz). */
export function rolleriCoz(ham: unknown): readonly RolKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: RolKaydi[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r) || !bosDegil(r.id) || !bosDegil(r.kod) || typeof r.ad !== 'string' || typeof r.sistem !== 'boolean' || !metinDizisi(r.moduller) || !metinDizisi(r.eylemler)) return null
    sonuc.push({ id: r.id, kod: r.kod, ad: r.ad, sistem: r.sistem, moduller: r.moduller, eylemler: r.eylemler })
  }
  return sonuc
}

export function atamalariCoz(ham: unknown): ReadonlyMap<string, string> | null {
  if (!Array.isArray(ham)) return null
  const harita = new Map<string, string>()
  for (const r of ham as unknown[]) {
    if (!nesneMi(r) || !bosDegil(r.kullanici_id) || !bosDegil(r.rol_id)) return null
    harita.set(r.kullanici_id, r.rol_id)
  }
  return harita
}

export function izinleriCoz(ham: unknown): readonly IzinKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: IzinKaydi[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r) || !bosDegil(r.rol_id) || !bosDegil(r.alan)) return null
    if (typeof r.g !== 'boolean' || typeof r.e !== 'boolean' || typeof r.d !== 'boolean' || typeof r.s !== 'boolean') return null
    sonuc.push({ rolId: r.rol_id, alan: r.alan, g: r.g, e: r.e, d: r.d, s: r.s })
  }
  return sonuc
}

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`). Kiracı yoksa sorgu ATILMAZ ve `yetkisiz` döner.
 * Rol listesi okunamazsa ya da boşsa bölümler çizilmez (aşağıdaki gerekçe); atama ve izin okumaları yardımcıdır: düşerse yalnız ilgili parça "okunamadı" olur.
 */
export async function rolVerisiniOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<RolVerisi> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const [rol, atama, izin] = await Promise.all([
      supabase.from('tenant_roles').select(ROL_KOLONLARI).eq('tenant_id', kiraciId).order('sistem', { ascending: false }).order('kod', { ascending: true }).limit(ROL_SINIRI),
      supabase.from('kullanici_rol').select(ATAMA_KOLONLARI).eq('tenant_id', kiraciId).limit(ROL_TAVANI + 1),
      supabase.from('role_permissions').select(IZIN_KOLONLARI).eq('tenant_id', kiraciId).limit(ROL_TAVANI + 1),
    ])
    if (yetkisizMi(rol.error)) return { durum: 'yetkisiz' }
    if (rol.error) return { durum: 'olculemedi' }
    const roller = rolleriCoz(rol.data)
    if (roller === null) return { durum: 'olculemedi' }
    // Sessiz RLS reddi: sistem rolleri tohumludur, gerçek boş olamaz.
    if (roller.length === 0) return { durum: 'yetkisiz' }
    const atamalar = atama.error ? null : Array.isArray(atama.data) && atama.data.length > ROL_TAVANI ? null : atamalariCoz(atama.data)
    const izinler = izin.error ? null : Array.isArray(izin.data) && izin.data.length > ROL_TAVANI ? null : izinleriCoz(izin.data)
    return {
      durum: 'tamam',
      roller,
      atamalar: atamalar ?? new Map(),
      atamaOkunamadi: atamalar === null,
      izinler: izinler ?? [],
      izinOkunamadi: izinler === null,
    }
  } catch {
    return { durum: 'olculemedi' }
  }
}
