import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'

/**
 * Panel › Satış › Teklifler "Sorumlu değiştir" yazma çekirdeği (STS-154 kalan bölüm; prototip `teklifler-mantik.js` 166 toplu işlem + 170-172 atama paneli).
 * DI'lı ve çerezsiz: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok. Yazma YALNIZ canlı işlevledir: `quote_sorumlu_ata(p_quote uuid, p_user uuid)`
 * (venthub_quote_assignments tablosu istemciye yalnız SELECT; kapı işlevin içinde: `erp_yetki_alan_k('teklif','degistir')`, kiracı canlı profilden, hedef personel olmalı,
 * denetim satırı aynı işlemde). Burada ek yetki KARARI yoktur: düğmenin gizli olması yetki değildir, asıl kapı veritabanıdır; sunucu eylemi yalnız girdiyi doğrular.
 *
 * SIZINTI KURALI: istemciye yalnız `kod` gider; RPC iletisi ve SQL ayrıntısı gitmez. Hata eşlemesi (işlev kodları):
 *  - 42501 'yetkisiz'            → `yetkisiz` (teklif alanında 'degistir' yok ya da oturumda kiracı yok)
 *  - P0002 'teklif bulunamadi'   → `teklif-yok` (silinmiş ya da başka kiracının teklifi)
 *  - P0422 'hedef kullanici ...' → `hedef-gecersiz` (kullanıcı silinmiş, pasif ya da bu kiracının personeli değil)
 *  - 22023 / başka               → `kayit-yapilamadi`; ağ, zaman aşımı ve kodsuz hata → `ag`.
 * Toplu atamada her teklif ayrı çağrılır (işlev tek teklif alır); kısmi başarısızlıkta atananlar korunur, hatalılar `hatali` listesinde döner.
 */

export const SORUMLU_EN_COK_TEKLIF = 100

/** Personel rolleri: işlevin hedef denetimiyle AYNI küme (`quote_sorumlu_ata`: super_admin, admin, moderator, warehouse, sales, viewer). */
export const SORUMLU_ADAY_ROLLERI: readonly string[] = ['super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer']

export type SorumluHataKodu = 'yetkisiz' | 'teklif-yok' | 'hedef-gecersiz' | 'dogrulama' | 'ag' | 'kayit-yapilamadi'

export interface SorumluHatali {
  readonly id: string
  readonly kod: SorumluHataKodu
}

/** Eylem dönüşü: SABİT şekil. `atanan`: işlevin başarıyla döndüğü teklif sayısı (değişmeyen idempotent çağrı da sayılır). */
export type SorumluSonucu =
  | { readonly ok: true; readonly atanan: number }
  | { readonly ok: false; readonly atanan: number; readonly hatali: readonly SorumluHatali[]; readonly kod: SorumluHataKodu }

export interface SorumluAday {
  readonly id: string
  readonly ad: string
}

export type AdayOkumasi = { readonly durum: 'tamam'; readonly adaylar: readonly SorumluAday[] } | { readonly durum: 'olculemedi' }

/** Çekirdeğin ihtiyacı yalnız bu tek `rpc` çağrısıdır (`SupabaseClient<Database>` bunu karşılar; testte tipli sahte verilir). */
export interface SorumluIstemcisi {
  rpc(
    ad: 'quote_sorumlu_ata',
    bagimsiz: { p_quote: string; p_user: string | null },
  ): PromiseLike<{ data: unknown; error: { code?: string | null; message?: string | null } | null }>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** RPC hatasını istemciye giden koda çevirir; `message` bilerek okunmaz. */
export function sorumluHatasiniEsle(hata: { code?: string | null; message?: string | null } | null): SorumluHataKodu {
  switch (hata?.code ?? '') {
    case '42501':
      return 'yetkisiz'
    case 'P0002':
      return 'teklif-yok'
    case 'P0422':
      return 'hedef-gecersiz'
  }
  const e = rpcHatasiniEsle(hata)
  return e.kod === 'ag' ? 'ag' : 'kayit-yapilamadi'
}

/**
 * `teklifler`: seçili teklif kimlikleri (1..100, tekilleştirilir); `kullanici`: hedef kullanıcı kimliği (UUID) — boş ya da null "atamayı kaldır" DEĞİLDİR bu ekranda
 * (prototipte Ata düğmesi sorumlu seçilmeden kapalıdır): UUID değilse RPC'ye gidilmez. Sıralı çağrı: ilk `yetkisiz` kalan tekliflerde de aynı sonucu vereceğinden döngü orada KESİLİR; denenmeyen kalanlar aynı kodla `hatali` listesine eklenir (sessizce düşmez).
 */
export async function sorumluAta(supabase: SorumluIstemcisi, istek: { readonly teklifler: unknown; readonly kullanici: unknown }): Promise<SorumluSonucu> {
  const dogrulamaHatasi: SorumluSonucu = { ok: false, atanan: 0, hatali: [], kod: 'dogrulama' }
  if (typeof istek.kullanici !== 'string' || !UUID.test(istek.kullanici)) return dogrulamaHatasi
  if (!Array.isArray(istek.teklifler)) return dogrulamaHatasi
  const kimlikler: string[] = []
  for (const t of istek.teklifler as unknown[]) {
    if (typeof t !== 'string' || !UUID.test(t)) return dogrulamaHatasi
    if (!kimlikler.includes(t)) kimlikler.push(t)
  }
  if (kimlikler.length === 0 || kimlikler.length > SORUMLU_EN_COK_TEKLIF) return dogrulamaHatasi

  let atanan = 0
  const hatali: SorumluHatali[] = []
  for (const id of kimlikler) {
    let kod: SorumluHataKodu | null = null
    try {
      const yanit = await supabase.rpc('quote_sorumlu_ata', { p_quote: id, p_user: istek.kullanici })
      if (yanit.error) kod = sorumluHatasiniEsle(yanit.error)
      else if (typeof yanit.data !== 'object' || yanit.data === null) kod = 'kayit-yapilamadi'
    } catch {
      // postgrest-js ağ kopmasında fırlatmaz; yine de fırlarsa geçici hata sayılır (ayrıntı gösterilmez).
      kod = 'ag'
    }
    if (kod === null) {
      atanan += 1
      continue
    }
    hatali.push({ id, kod })
    if (kod === 'yetkisiz' || kod === 'hedef-gecersiz') {
      // Döngü kesildi: denenmeyen kalan teklifler de aynı kodla hatalıya girer (panel kalanı hatalı listesinden süzer; düşerlerse sayı eksik yazılır).
      for (const kalan of kimlikler.slice(kimlikler.indexOf(id) + 1)) hatali.push({ id: kalan, kod })
      break
    }
  }
  if (hatali.length === 0) return { ok: true, atanan }
  return { ok: false, atanan, hatali, kod: hatali[0]?.kod ?? 'kayit-yapilamadi' }
}

/**
 * Atanabilir personel (prototip 172: `kullanici.liste()` içinden pasif olmayanlar; canlı `user_profiles`'ta pasiflik alanı YOK, işlev de bakmaz: personel rolündekilerin hepsi; ad sırasıyla). Kaynak `user_profiles` (oturumlu istemci, RLS), açık kiracı süzgeci (kural 12),
 * yalnız `id` ve `full_name` okunur (e-posta okunmaz). Adsız profil listelenmez (adı olmayan kişiye atamak seçilemez). Hata ya da bozuk yanıt `olculemedi`: boş liste "kimse yok" demez.
 */
export async function sorumluAdaylariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<AdayOkumasi> {
  if (kiraciId === null) return { durum: 'olculemedi' }
  try {
    const yanit = await supabase.from('user_profiles').select('id, full_name, role').eq('tenant_id', kiraciId).in('role', [...SORUMLU_ADAY_ROLLERI])
    if (yanit.error || !Array.isArray(yanit.data)) return { durum: 'olculemedi' }
    const adaylar: SorumluAday[] = []
    for (const satir of yanit.data as unknown[]) {
      if (typeof satir !== 'object' || satir === null) return { durum: 'olculemedi' }
      const r = satir as Record<string, unknown>
      if (typeof r.id !== 'string' || !UUID.test(r.id)) return { durum: 'olculemedi' }
      const ad = typeof r.full_name === 'string' ? r.full_name.trim() : ''
      if (ad !== '') adaylar.push({ id: r.id, ad })
    }
    adaylar.sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))
    return { durum: 'tamam', adaylar }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Teklif alanında 'degistir' yetkisi (`erp_yetki_alan_k`); yetki sorusu düşerse ya da yanıt `true` değilse KAPALI (düğme çizilmez). */
export interface YetkiIstemcisi {
  rpc(
    ad: 'erp_yetki_alan_k',
    bagimsiz: { p_alan: string; p_eylem: string },
  ): PromiseLike<{ data: unknown; error: { code?: string | null; message?: string | null } | null }>
}

export async function sorumluDegistirebilirMi(supabase: YetkiIstemcisi): Promise<boolean> {
  try {
    const yanit = await supabase.rpc('erp_yetki_alan_k', { p_alan: 'teklif', p_eylem: 'degistir' })
    return !yanit.error && yanit.data === true
  } catch {
    return false
  }
}
