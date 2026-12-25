import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Ayarlar › Firma bilgileri okuma katmanı (TSR-256 PR1; şartname MagazaAyar sekme 1: MA-3..MA-8, MM-1, MM-4, MM-5).
 * Servis kalıbı: ilk parametre oturumlu istemci (kural 2); yönetici anahtarı ve yazma yolu YOK. Veri `firma_ayar` tablosundadır
 * (kiracı kapsamlı, `alan` + `deger jsonb`): `firma` (kimlik, iletişim, yasal künye, e-belge, banka seçimi, mali yıl), `genel` (para birimi)
 * ve `gorunum` (logo yolu). Okuma politikası (migration 20261224170000): panel kapısı + `erp_eylem_k('gor')`; kiracı yalnız oturum belirtecinden gelir
 * (çağıran `kiraciKimligiOku` ile verir) ve sorguya ayrıca yazılır.
 *
 * Boş başlar (MM-1): kayıt ya da anahtar yoksa varsayılan OKUYUCUDA uygulanır, veritabanında değil. Bilinmeyen anahtar atılır; tipi ya da sınırı
 * tutmayan değer varsayılana düşer (veritabanı kısıtı bunu zaten engeller; ekran yine de kırılmaz). "Kayıt yok" ≠ "okunamadı" ≠ "yetkisiz":
 * ilki varsayılanlarla normal çizilir, ikisi ayrı durumdur ve boş kayıt gibi gösterilmez. Hata ayrıntısı (mesaj) log'a YAZILMAZ.
 */

export const FIRMA_TURLERI = ['sirket', 'sahis'] as const
export type FirmaTuru = (typeof FIRMA_TURLERI)[number]

export const E_BELGE_TURLERI = ['efatura', 'earsiv', 'kagit'] as const
export type EBelgeTuru = (typeof E_BELGE_TURLERI)[number]

export const PARA_BIRIMLERI = ['TRY', 'USD', 'EUR'] as const
export type ParaBirimi = (typeof PARA_BIRIMLERI)[number]

export interface FirmaAyari {
  /** Kimlik (MA-3). Logo `gorunum.logo_yolu`'ndadır; yol yoksa `null`. */
  firmaAdi: string
  logoYolu: string | null
  /** İletişim (MA-4). */
  telefon: string
  whatsapp: string
  eposta: string
  calismaSaatleri: string
  adres: string
  instagram: string
  linkedin: string
  /** Yasal bilgiler (MA-5). VKN tüzelde, T.C. kimlik no şahısta anlamlıdır; ikisi ayrı kayıtlıdır. */
  firmaTuru: FirmaTuru
  ticaretUnvani: string
  vkn: string
  tckn: string
  vergiDairesi: string
  mersisNo: string
  ticaretSicilNo: string
  /** e-Belge (MA-6). Varsayılan boş (seçilmemiş). */
  eBelgeMukellefiyet: EBelgeTuru | null
  ozelEntegrator: string
  gbEtiketi: string
  pkEtiketi: string
  /** Belgede basılacak banka hesabı kimlikleri (MM-5). Hesapların kendisi muhasebe tablosundadır (henüz yok). */
  belgeBankaHesaplari: readonly string[]
  /** Para ve dönem (MA-8): para birimi `genel.para_birimi`, mali yıl başı 1-12. */
  paraBirimi: ParaBirimi
  maliYilBasi: number
}

/** MM-1 varsayılanları. Firma adı kiracı kaydından gelecekti; kiracı kaydı bu PR'da okunmaz, ad boş başlar. */
export const FIRMA_VARSAYILAN: FirmaAyari = {
  firmaAdi: '',
  logoYolu: null,
  telefon: '',
  whatsapp: '',
  eposta: '',
  calismaSaatleri: '',
  adres: '',
  instagram: '',
  linkedin: '',
  firmaTuru: 'sirket',
  ticaretUnvani: '',
  vkn: '',
  tckn: '',
  vergiDairesi: '',
  mersisNo: '',
  ticaretSicilNo: '',
  eBelgeMukellefiyet: null,
  ozelEntegrator: '',
  gbEtiketi: '',
  pkEtiketi: '',
  belgeBankaHesaplari: [],
  paraBirimi: 'TRY',
  maliYilBasi: 1,
}

export type FirmaOkuma =
  | { durum: 'tamam'; ayar: FirmaAyari; /** false: üç alanda da kayıt yok, her değer varsayılan. */ kayitVar: boolean; /** `firma` satırının `updated_at` HAM metni (iyimser kilit); satır yoksa null. */ damga: string | null }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

const OKUNAN_ALANLAR = ['firma', 'genel', 'gorunum'] as const

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'

function metinAlani(ham: Record<string, unknown>, anahtar: string, varsayilan: string): string {
  const deger = ham[anahtar]
  return metinMi(deger) ? deger : varsayilan
}

function secenekAlani<T extends string>(ham: Record<string, unknown>, anahtar: string, secenekler: readonly T[], varsayilan: T): T {
  const deger = ham[anahtar]
  return secenekler.find((s) => s === deger) ?? varsayilan
}

function bankaAlani(ham: Record<string, unknown>): readonly string[] {
  const deger = ham.belge_banka_hesaplari
  if (!Array.isArray(deger)) return []
  const kimlikler: string[] = []
  for (const eleman of deger) {
    if (!metinMi(eleman)) return []
    if (eleman !== '') kimlikler.push(eleman)
  }
  return kimlikler
}

function maliYilAlani(ham: Record<string, unknown>): number {
  const deger = ham.mali_yil_basi
  return typeof deger === 'number' && Number.isInteger(deger) && deger >= 1 && deger <= 12 ? deger : FIRMA_VARSAYILAN.maliYilBasi
}

/**
 * Ham `firma_ayar` satırları → kayıtlı değerler. Satır şekli bozuksa (nesne değil) o satır yok sayılır; yinelenen alan varsa ilki geçerlidir.
 * Dönen `kayitVar`, üç alandan en az birinde geçerli nesne satırı bulunup bulunmadığıdır.
 */
export function firmaAyariniCoz(satirlar: readonly unknown[]): { ayar: FirmaAyari; kayitVar: boolean; damga: string | null } {
  const alanlar = new Map<string, Record<string, unknown>>()
  let damga: string | null = null
  for (const satir of satirlar) {
    if (!nesneMi(satir) || !metinMi(satir.alan) || !nesneMi(satir.deger)) continue
    if (alanlar.has(satir.alan)) continue
    alanlar.set(satir.alan, satir.deger)
    if (satir.alan === 'firma' && metinMi(satir.updated_at) && satir.updated_at !== '') damga = satir.updated_at
  }
  const firma = alanlar.get('firma') ?? {}
  const genel = alanlar.get('genel') ?? {}
  const gorunum = alanlar.get('gorunum') ?? {}
  const v = FIRMA_VARSAYILAN
  const logo = gorunum.logo_yolu
  const eBelge = firma.e_belge_mukellefiyet
  const ayar: FirmaAyari = {
    firmaAdi: metinAlani(firma, 'firma_adi', v.firmaAdi),
    logoYolu: metinMi(logo) && logo.trim() !== '' ? logo : null,
    telefon: metinAlani(firma, 'telefon', v.telefon),
    whatsapp: metinAlani(firma, 'whatsapp', v.whatsapp),
    eposta: metinAlani(firma, 'eposta', v.eposta),
    calismaSaatleri: metinAlani(firma, 'calisma_saatleri', v.calismaSaatleri),
    adres: metinAlani(firma, 'adres', v.adres),
    instagram: metinAlani(firma, 'instagram', v.instagram),
    linkedin: metinAlani(firma, 'linkedin', v.linkedin),
    firmaTuru: secenekAlani(firma, 'firma_turu', FIRMA_TURLERI, v.firmaTuru),
    ticaretUnvani: metinAlani(firma, 'ticaret_unvani', v.ticaretUnvani),
    vkn: metinAlani(firma, 'vkn', v.vkn),
    tckn: metinAlani(firma, 'tckn', v.tckn),
    vergiDairesi: metinAlani(firma, 'vergi_dairesi', v.vergiDairesi),
    mersisNo: metinAlani(firma, 'mersis_no', v.mersisNo),
    ticaretSicilNo: metinAlani(firma, 'ticaret_sicil_no', v.ticaretSicilNo),
    eBelgeMukellefiyet: E_BELGE_TURLERI.find((t) => t === eBelge) ?? null,
    ozelEntegrator: metinAlani(firma, 'ozel_entegrator', v.ozelEntegrator),
    gbEtiketi: metinAlani(firma, 'gb_etiketi', v.gbEtiketi),
    pkEtiketi: metinAlani(firma, 'pk_etiketi', v.pkEtiketi),
    belgeBankaHesaplari: bankaAlani(firma),
    paraBirimi: secenekAlani(genel, 'para_birimi', PARA_BIRIMLERI, v.paraBirimi),
    maliYilBasi: maliYilAlani(firma),
  }
  return { ayar, kayitVar: alanlar.size > 0, damga }
}

export type KunyeEksigi = 'unvan' | 'adres' | 'vergiNo' | 'vergiDairesi' | 'mersis'

/**
 * MM-4: belge künyesi eksikleri. Unvan, adres, vergi no (tüzelde VKN, şahısta T.C. kimlik no) ve vergi dairesi HER ZAMAN zorunludur;
 * MERSİS yalnız ticaret sicil no da boşsa eksik sayılır (sicil no MERSİS'in yerine geçer). Boşluktan ibaret değer boş sayılır.
 * Kaydet'i engellemez (yalnız biçim hataları engeller); yalnız uyarı çıkarır. Sıra: ekranda uyarı metninde yazılış sırası.
 */
export function kunyeEksikleri(ayar: FirmaAyari): readonly KunyeEksigi[] {
  const bos = (x: string): boolean => x.trim() === ''
  const eksik: KunyeEksigi[] = []
  if (bos(ayar.ticaretUnvani)) eksik.push('unvan')
  if (bos(ayar.adres)) eksik.push('adres')
  if (bos(ayar.firmaTuru === 'sahis' ? ayar.tckn : ayar.vkn)) eksik.push('vergiNo')
  if (bos(ayar.vergiDairesi)) eksik.push('vergiDairesi')
  if (bos(ayar.mersisNo) && bos(ayar.ticaretSicilNo)) eksik.push('mersis')
  return eksik
}

/**
 * Oturumlu istemciyle `firma_ayar` okur. `kiraciId` null ise (belirteçte kiracı yok) sorgu atılmaz, `yetkisiz` döner. RLS reddi PostgREST'te
 * çoğu kez hata değil boş küme olarak görünür; bu durumda varsayılanlar çizilir (okuma yetkisi olmayanın zaten panel kapısından geçemeyeceği varsayımı).
 * Hata kodu 42501 ise `yetkisiz`; başka hata ya da fırlatma `olculemedi`.
 */
export async function firmaAyariniOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<FirmaOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const { data, error } = await supabase.from('firma_ayar').select('alan, deger, updated_at').eq('tenant_id', kiraciId).in('alan', [...OKUNAN_ALANLAR])
    if (error !== null) return error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    if (!Array.isArray(data)) return { durum: 'olculemedi' }
    const { ayar, kayitVar, damga } = firmaAyariniCoz(data)
    return { durum: 'tamam', ayar, kayitVar, damga }
  } catch {
    return { durum: 'olculemedi' }
  }
}
