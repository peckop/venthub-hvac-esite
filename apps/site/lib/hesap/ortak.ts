/**
 * Hesabım servislerinin ortak parçaları (STS-7 PR-2, sözleşme 9): hata birleşimi, oturum çözümü, veritabanı hatası sınıflaması.
 *
 * İLKELER:
 *  - DI (kural 2): hiçbir işlev modül düzeyinde istemci tutmaz; ilk parametre `supabase`.
 *  - Kimlik oturumdan gelir (`auth.getUser`, sunucuda doğrulanan), çağıranın verdiği dizeden DEĞİL. RLS asıl kapıdır;
 *    servis kullanıcı süzgecini yine açıkça koyar (ek savunma: politika bir gün gevşerse başkasının satırı sızmaz).
 *  - Hatalar sonuç birleşimiyle döner (`{ tur: 'hata', kod, sozlukAnahtari }`), fırlatılmaz; "veri yok" (`tamam`, boş) ile
 *    "okuyamadım" (`hata`) ayrı durumlardır. Hata MESAJI, ayrıntısı ve ham kodu sonuca ASLA girmez (KVKK: mesajda e-posta ya
 *    da kimlik olabilir) ve hiçbir yolda konsola ya da günlüğe yazılmaz.
 *  - Kullanıcı metni burada yok: hata makine kodu ve sözlük ANAHTARI taşır (metin Dalga 3 / I18N).
 *  - Bu dosya kök src'yi import ETMEZ; bağ testtedir (mimari-bekci.test.ts, *.sozlesme.test.ts).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'

export type HesapHataKodu = 'oturum_yok' | 'yetki_yok' | 'ag_hatasi' | 'veri_hatasi' | 'gecersiz_girdi' | 'bulunamadi' | 'sinir_asildi'

/** Hata kodu → kullanıcıya gösterilecek metnin SÖZLÜK ANAHTARI. Metin burada yazılmaz (Dalga 3 / I18N ekler). */
export const HESAP_HATA_ANAHTARLARI: Record<HesapHataKodu, string> = {
  oturum_yok: 'hesap.hata.oturum_yok',
  yetki_yok: 'hesap.hata.yetki_yok',
  ag_hatasi: 'hesap.hata.ag',
  veri_hatasi: 'hesap.hata.genel',
  gecersiz_girdi: 'hesap.hata.gecersiz_girdi',
  bulunamadi: 'hesap.hata.bulunamadi',
  sinir_asildi: 'hesap.hata.sinir_asildi',
}

export type HesapHatasi = { tur: 'hata'; kod: HesapHataKodu; sozlukAnahtari: string }
export type HesapSonucu<T extends object> = ({ tur: 'tamam' } & T) | HesapHatasi

/** Postgrest hatasının kullandığımız kesiti (mesaj ve ayrıntı OKUNMAZ; yalnız kod). */
export interface HamHata {
  message?: string
  code?: string
}

/** supabase-js sorgu yanıtının kullandığımız kesiti. */
export interface Yanit<T> {
  data: T | null
  error: HamHata | null
  status?: number
}

export function hata(kod: HesapHataKodu): HesapHatasi {
  return { tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] }
}

/**
 * Kullanıcı başına üst sınır tetiklerinin SQLSTATE'i (STS-28; migration `hesap_sinir_ve_hiz`: adres 50, fatura profili 20).
 * Neden P0001 değil: genel `raise exception` kodudur, migration zincirinde 28 yerde kullanılır ve tek başına sınırı ayırt etmez; mesaj önekine
 * bakmak kırılgandır. Neden PT422: özel kod, hiçbir mevcut anlamla çakışmaz ve PostgREST HTTP 422 verir (eşleme yine de YALNIZ koda
 * bakar). Kod DB'de tetik fonksiyonlarında `using errcode = 'PT422'` olarak yazılıdır; ikisi birlikte değişir.
 */
export const SINIR_ASILDI_SQLSTATE = 'PT422'

/**
 * RLS reddi (42501), geçersiz ya da anonim JWT (PGRST301/302) = yetki; durum 0 = istek yanıt almadı = ağ; kullanıcı başına üst
 * sınır tetiği (PT422, STS-28) = sınır aşıldı; kalan = veri hatası.
 */
export function veritabaniHatasi(ham: HamHata, durum?: number): HesapHatasi {
  if (durum === 0) return hata('ag_hatasi')
  if (ham.code === '42501' || ham.code === 'PGRST301' || ham.code === 'PGRST302') return hata('yetki_yok')
  if (ham.code === SINIR_ASILDI_SQLSTATE) return hata('sinir_asildi')
  return hata('veri_hatasi')
}

type Birlestir<K extends readonly string[]> = K extends readonly [infer Ilk extends string, ...infer Kalan extends readonly string[]]
  ? Kalan extends readonly []
    ? Ilk
    : `${Ilk},${Birlestir<Kalan>}`
  : string

/**
 * Kolon dizisini PostgREST select dizgisine çevirir. `select('*')` kullanılmaz: tenant_id, user_id ve yönetici alanları
 * istemciye gitmesin (REC-140 dersi: tip gizlemek veri gizlemek değildir). Dizgi tam yazım tipiyle döner (`'id,ad'`), böylece
 * supabase-js sonuç tipini kolonlardan türetir.
 */
export function secim<const K extends readonly string[]>(kolonlar: K): Birlestir<K> {
  return kolonlar.join(',') as Birlestir<K>
}

/** Bekleyen sorguyu sonuç birleşimine çevirir. Fırlatılan istisna (ağ koptu) ve durum 0 `ag_hatasi` olur; mesaj sızmaz. */
export async function sorgula<T>(sorgu: PromiseLike<Yanit<T>>): Promise<{ tur: 'tamam'; data: T | null } | HesapHatasi> {
  let yanit: Yanit<T>
  try {
    yanit = await sorgu
  } catch {
    return hata('ag_hatasi')
  }
  if (yanit.error !== null) return veritabaniHatasi(yanit.error, yanit.status)
  return { tur: 'tamam', data: yanit.data }
}

/**
 * Oturumdaki kullanıcı (sunucuda doğrulanan `getUser`). Oturum yoksa `oturum_yok`; oturum sunucusuna ulaşılamazsa
 * (AuthRetryableFetchError ya da istisna) `ag_hatasi`: ağ kopukluğu "tekrar giriş yap" diye gösterilmez.
 */
export async function oturumKullanicisi(
  supabase: SupabaseClient<Database>,
): Promise<{ tur: 'tamam'; kullaniciId: string; eposta: string | null } | HesapHatasi> {
  try {
    const { data, error } = await supabase.auth.getUser()
    if (error) return hata(error.name === 'AuthRetryableFetchError' ? 'ag_hatasi' : 'oturum_yok')
    const kullanici = data.user
    if (!kullanici) return hata('oturum_yok')
    return { tur: 'tamam', kullaniciId: kullanici.id, eposta: kullanici.email ?? null }
  } catch {
    return hata('ag_hatasi')
  }
}
