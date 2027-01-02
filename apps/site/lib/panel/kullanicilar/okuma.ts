import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { sinyalle } from '@/lib/panel/liste/sinyal'

import { PERSONEL_ROLLERI, personelRoluMu } from './gorunum'

/**
 * Panel › Kullanıcılar (personel) okuma katmanı (STS-126). Kalıp uyeler/okuma.ts: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, yazma yok.
 *  - Profiller `user_profiles` tablosundan, YALNIZ personel rolleriyle (`user` müşteri rolü çekilmez) ve AÇIK `.eq('tenant_id', kiraciId)` ile okunur (kural 12;
 *    RLS ikinci kat). Kiracı yoksa sorgu ATILMAZ ve `yetkisiz` döner. Kolon listesi açıktır; `select('*')` yok; telefon ve kurum seçilmez.
 *  - E-posta `user_profiles`'ta yoktur; YALNIZ `admin_list_all_users` işlevinden (SECURITY DEFINER, yönetici kapılı, kiracıyı belirteçten süzer) gelir.
 *    İşlev telefon da döndürür: burada yalnız `id` ve `email` okunur, gerisi atılır ve hiçbir yere kopyalanmaz. İşlev düşerse liste yine gelir
 *    (`epostaOkunamadi`), e-posta hücreleri boş kalır.
 * Kişisel veri ve hata ayrıntısı log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider.
 */

export const KULLANICI_SAYFA_SINIRI = 200

/** Seçilen kolonlar: yalnız ekranın gösterdikleri. Test bu dizgeyi sabitler. */
export const PROFIL_KOLONLARI = 'id, role, full_name, created_at'

export const EPOSTA_RPC = 'admin_list_all_users'

export interface KullaniciKaydi {
  id: string
  /** Ham rol kodu (gösterim); tanınmayan kod ham gösterilir. */
  rol: string
  /** Boş ya da yoksa `null`. */
  ad: string | null
  /** Yalnız RPC yanıtından; bulunamadıysa `null`. */
  eposta: string | null
  kayit: string
}

export type KullaniciOkuma =
  | { durum: 'tamam'; kullanicilar: readonly KullaniciKaydi[]; kesildi: boolean; epostaOkunamadi: boolean }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

export type ProfilRolleri = { durum: 'tamam'; roller: ReadonlyMap<string, string> } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const bosDegil = (x: unknown): x is string => typeof x === 'string' && x !== ''
const metinYaDaNull = (x: unknown): x is string | null => x === null || typeof x === 'string'
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

/** Bozuk satır bütün sonucu `null` yapar (yarım liste göstermeyiz). */
export function kullanicilariCoz(ham: unknown): readonly KullaniciKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: KullaniciKaydi[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    if (!bosDegil(r.id) || !bosDegil(r.role) || !bosDegil(r.created_at) || !metinYaDaNull(r.full_name)) return null
    const ad = r.full_name === null ? '' : r.full_name.trim()
    sonuc.push({ id: r.id, rol: r.role, ad: ad === '' ? null : ad, eposta: null, kayit: r.created_at })
  }
  return sonuc
}

/** RPC yanıtından yalnız `id → email` haritası; başka alan okunmaz. Bozuk yanıt `null`. */
export function epostalariCoz(ham: unknown): ReadonlyMap<string, string> | null {
  if (!Array.isArray(ham)) return null
  const harita = new Map<string, string>()
  for (const r of ham as unknown[]) {
    if (!nesneMi(r) || !bosDegil(r.id)) return null
    if (bosDegil(r.email)) harita.set(r.id, r.email)
  }
  return harita
}

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve sorguda AÇIKÇA `.eq('tenant_id', kiraciId)` ile süzülür.
 * Kiracı yoksa sorgu ATILMAZ ve `yetkisiz` döner.
 */
export async function kullanicilariOku(supabase: SupabaseClient<Database>, kiraciId: string | null, sinyal?: AbortSignal): Promise<KullaniciOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const [profil, eposta] = await Promise.all([
      sinyalle(supabase.from('user_profiles').select(PROFIL_KOLONLARI).eq('tenant_id', kiraciId).in('role', [...PERSONEL_ROLLERI]).order('created_at', { ascending: false }).limit(KULLANICI_SAYFA_SINIRI + 1), sinyal),
      // İşlev tablo döndürür: PostgREST süzgeci ve kolon seçimi çalışır. Yalnız personel rolleri ve yalnız id/e-posta istenir: satır tavanı müşterilerle
      // dolmaz (eski personel sessizce kesilmez) ve müşteri e-postası/telefonu site sunucusuna hiç gelmez.
      sinyalle(supabase.rpc(EPOSTA_RPC).select('id, email').in('role', [...PERSONEL_ROLLERI]), sinyal),
    ])
    if (yetkisizMi(profil.error)) return { durum: 'yetkisiz' }
    if (profil.error) return { durum: 'olculemedi' }
    const cozulen = kullanicilariCoz(profil.data)
    if (cozulen === null) return { durum: 'olculemedi' }
    // Savunma katmanı: sorgu zaten personel rolleriyle süzülür; yine de müşteri (`user`) ya da tanınmayan rol bu ekrana HİÇBİR yoldan giremez.
    const tum = cozulen.filter((k) => personelRoluMu(k.rol))
    const harita = eposta.error ? null : epostalariCoz(eposta.data)
    const kullanicilar = tum.slice(0, KULLANICI_SAYFA_SINIRI).map((k) => ({ ...k, eposta: harita?.get(k.id) ?? null }))
    // Listelenen bir personelin e-postası haritada yoksa (tavan, bozuk yanıt) liste "tam" sayılmaz: ekran uyarır, CSV verilmez.
    const epostaOkunamadi = harita === null || kullanicilar.some((k) => k.eposta === null)
    return { durum: 'tamam', kesildi: tum.length > KULLANICI_SAYFA_SINIRI, kullanicilar, epostaOkunamadi }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Verilen kimliklerin bu kiracıdaki rolleri (`id → rol`); profili olmayan kimlik haritada YOKTUR. Yazma ön kapısı kullanır. */
export async function profilRolleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, kimlikler: readonly string[]): Promise<ProfilRolleri> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  if (kimlikler.length === 0) return { durum: 'tamam', roller: new Map() }
  try {
    const yanit = await supabase.from('user_profiles').select('id, role').eq('tenant_id', kiraciId).in('id', [...kimlikler])
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error || !Array.isArray(yanit.data)) return { durum: 'olculemedi' }
    const roller = new Map<string, string>()
    for (const r of yanit.data as unknown[]) {
      if (!nesneMi(r) || !bosDegil(r.id) || !bosDegil(r.role)) return { durum: 'olculemedi' }
      roller.set(r.id, r.role)
    }
    return { durum: 'tamam', roller }
  } catch {
    return { durum: 'olculemedi' }
  }
}
