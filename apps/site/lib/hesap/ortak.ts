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
import { adiTemizle } from '@/lib/kimlik/gorunen-ad'

export type HesapHataKodu = 'oturum_yok' | 'yetki_yok' | 'ag_hatasi' | 'veri_hatasi' | 'gecersiz_girdi' | 'bulunamadi'

/** Hata kodu → kullanıcıya gösterilecek metnin SÖZLÜK ANAHTARI. Metin burada yazılmaz (Dalga 3 / I18N ekler). */
export const HESAP_HATA_ANAHTARLARI: Record<HesapHataKodu, string> = {
  oturum_yok: 'hesap.hata.oturum_yok',
  yetki_yok: 'hesap.hata.yetki_yok',
  ag_hatasi: 'hesap.hata.ag',
  veri_hatasi: 'hesap.hata.genel',
  gecersiz_girdi: 'hesap.hata.gecersiz_girdi',
  bulunamadi: 'hesap.hata.bulunamadi',
}

/**
 * Liste okumalarının ÜST SINIRI (güvenlik incelemesi #2970, savunma amaçlı): kullanıcı başına satır sayısı kaynaksız büyürse bir
 * okuma tüm tabloyu çekmesin. 100, STS-28'in ekleme tavanının (50 adres, 20 fatura profili) ÜSTÜNDEDİR: tavan çalıştığında bu sınır
 * hiçbir meşru satırı kesmez; yalnız tavanı aşmış (kötüye kullanılmış) hesapta devreye girer. İş kuralı değildir, hız sınırı da değildir.
 */
export const LISTE_UST_SINIRI = 100

/**
 * Bilinen CHECK kısıtları (ALLOWLIST). Sonuca ham ileti girmez; yalnız bu sabitlerden biri girer. Fatura profilinde tür ile ad
 * alanlarının tutarlılığı (ALT-289, #2967): bireyselde firma adı boş ad ve soyad dolu, kurumsalda tersi.
 */
export const TUR_AD_KISITI = 'user_invoice_profiles_tur_ad_tutarliligi_check'
const BILINEN_KISITLAR = [TUR_AD_KISITI] as const
export type KisitAdi = (typeof BILINEN_KISITLAR)[number]

/** `kisit` yalnız CHECK ihlalinde (23514) ve ad allowlist'teyse vardır; arayüz hangi alanı işaretleyeceğini bundan bilir. */
export type HesapHatasi = { tur: 'hata'; kod: HesapHataKodu; sozlukAnahtari: string; kisit?: KisitAdi }
export type HesapSonucu<T extends object> = ({ tur: 'tamam' } & T) | HesapHatasi

/** Postgrest hatasının kullandığımız kesiti (yalnız kod; `message` YALNIZ 23514'te kısıt adı için, `details` HİÇ okunmaz). */
export interface HamHata {
  message?: string
  code?: string
  details?: string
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
 * Kısıt adı kalıbı: PostgreSQL check_violation iletisi `... violates check constraint "<ad>"` (ad en çok 63 karakter, küçük harf,
 * rakam, alt çizgi). Dar tutulur: yalnız bu biçim ve allowlist'teki tam ad kabul edilir.
 */
const KISIT_KALIBI = /violates check constraint "([a-z0-9_]{1,63})"/

/**
 * `message` içindeki kısıt adı allowlist'teyse o sabit, değilse undefined. YALNIZ `message` okunur: check_violation iletisi
 * tablo ve kısıt adından başka bir şey taşımaz, oysa `details` ("Failing row contains (...)") KULLANICI VERİSİ taşır (hem kişisel
 * veri sızar hem de yazılan metin iletiyi taklit edebilir). Sonuca ham ileti ASLA girmez, yalnız dönen sabit girer.
 */
function bilinenKisit(ham: HamHata): KisitAdi | undefined {
  const ad = KISIT_KALIBI.exec(ham.message ?? '')?.[1]
  return BILINEN_KISITLAR.find((kisit) => kisit === ad)
}

/**
 * RLS reddi (42501), geçersiz ya da anonim JWT (PGRST301/302) = yetki; durum 0 = istek yanıt almadı = ağ; CHECK kısıtı
 * ihlali (23514) = kullanıcının düzeltebileceği girdi hatası, kısıt allowlist'teyse adıyla (alan eşlemesi için); kalan = veri hatası.
 */
export function veritabaniHatasi(ham: HamHata, durum?: number): HesapHatasi {
  if (durum === 0) return hata('ag_hatasi')
  if (ham.code === '42501' || ham.code === 'PGRST301' || ham.code === 'PGRST302') return hata('yetki_yok')
  if (ham.code === '23514') {
    const kisit = bilinenKisit(ham)
    return kisit === undefined ? hata('gecersiz_girdi') : { ...hata('gecersiz_girdi'), kisit }
  }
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

/** `{ count: 'exact' }` isteyen sorgunun yanıtı: `sorgula` + toplam satır sayısı (`count`; sunucu vermediyse `null`, "okunamadı"). */
export async function sorgulaSayimli<T>(
  sorgu: PromiseLike<Yanit<T> & { count?: number | null }>,
): Promise<{ tur: 'tamam'; data: T | null; count: number | null } | HesapHatasi> {
  let yanit: Yanit<T> & { count?: number | null }
  try {
    yanit = await sorgu
  } catch {
    return hata('ag_hatasi')
  }
  if (yanit.error !== null) return veritabaniHatasi(yanit.error, yanit.status)
  return { tur: 'tamam', data: yanit.data, count: typeof yanit.count === 'number' ? yanit.count : null }
}

/**
 * Görünen ad: `user_metadata.full_name`, yoksa `name`. YALNIZ GÖSTERİM içindir (panel avatarı ve menü başlığı): kullanıcının kendi yazabildiği
 * alandır, bu yüzden yetki ve kiracı kararına GİRMEZ (kural 12: karar `app_metadata`dan, `lib/yetki`). Denetim, yön ve görünmez karakterler atılır;
 * çıktı düz metindir (React metni olarak basılır). Kullanılabilir ad yoksa `null`.
 */
function gorunenAdOku(meta: unknown): string | null {
  if (typeof meta !== 'object' || meta === null) return null
  const tamAd: unknown = Reflect.get(meta, 'full_name')
  const ad: unknown = Reflect.get(meta, 'name')
  return adiTemizle(tamAd) ?? adiTemizle(ad)
}

/**
 * Oturumdaki kullanıcı (sunucuda doğrulanan `getUser`). Oturum yoksa `oturum_yok`; oturum sunucusuna ulaşılamazsa
 * (AuthRetryableFetchError ya da istisna) `ag_hatasi`: ağ kopukluğu "tekrar giriş yap" diye gösterilmez.
 */
export async function oturumKullanicisi(
  supabase: SupabaseClient<Database>,
): Promise<{ tur: 'tamam'; kullaniciId: string; eposta: string | null; ad: string | null } | HesapHatasi> {
  try {
    const { data, error } = await supabase.auth.getUser()
    if (error) return hata(error.name === 'AuthRetryableFetchError' ? 'ag_hatasi' : 'oturum_yok')
    const kullanici = data.user
    if (!kullanici) return hata('oturum_yok')
    return { tur: 'tamam', kullaniciId: kullanici.id, eposta: kullanici.email ?? null, ad: gorunenAdOku(kullanici.user_metadata) }
  } catch {
    return hata('ag_hatasi')
  }
}
