/**
 * Hesabım form işlemleri (STS-27): sunucu eyleminin DI'lı çekirdeği. Eylem dosyası (`'use server'`) yalnız istemciyi kurar
 * ve buraya devreder; bu modül Next'e ve çerezlere bağlı değildir, böylece DB'siz test edilir (kural 2: ilk parametre `supabase`).
 *
 * İLKELER:
 *  - Girdi AĞDAN gelir: `unknown` alınır ve zod ile doğrulanır (fazladan alan, yanlış tip, UUID olmayan kimlik, alan sınırını
 *    aşan metin = `gecersiz_girdi`). Katı nesne: istemci `user_id` ya da `tenant_id` yollayamaz (servis zaten bilinen alanları
 *    kopyalar; bu ikinci savunma). Alan sınırları `ALAN_SINIRLARI`'nda (gerekçesiyle), istemci doğrulamasıyla tek kaynaktır.
 *  - Alan doğrulaması (`form-dogrulama.ts`) sunucuda yeniden koşar; geçmezse ağa ÇIKILMAZ, oturum bile sorulmaz.
 *  - Servise yalnız kırpılmış değer gider; isteğe bağlı boşlar null olur (boş dizge değil).
 *  - Sonuç serileştirilebilir ve satır VERİSİ taşımaz (`{ tur: 'tamam' }`): kişisel veri eylem yanıtına girmez, istemci
 *    listeyi yeniden okur. Hatalar servisin sonuç birleşimiyle aynen döner (ham mesaj sızmaz, `ortak.ts`).
 *  - Fatura profili: DB CHECK ihlali (23514) `veri_hatasi` değil `gecersiz_girdi` olur (`ortak.ts`). Tür-ad kısıtı
 *    (`user_invoice_profiles_tur_ad_tutarliligi_check`, ALT-289) KISIT ADIYLA tanınırsa tür-ad ALAN hatasına eşlenir: kullanıcı
 *    hangi alanları düzelteceğini görür. Adı eşleşmeyen ya da okunamayan 23514 `gecersiz_girdi` kalır, hiçbir alana bağlanmaz.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '@db/database.types'
import { adresGuncelle, adresOlustur, adresSil, varsayilanAdresYap } from './adres'
import { faturaProfiliGuncelle, faturaProfiliOlustur, faturaProfiliSil, varsayilanFaturaProfiliYap } from './fatura-profili'
import { ALAN_SINIRLARI, FORM_HATA_ANAHTARLARI, adresDogrula, faturaProfiliDogrula, turunAdAlanlari } from './form-dogrulama'
import { TUR_AD_KISITI, hata, type HesapHatasi } from './ortak'

/** Form eyleminin sonucu: tamam, alan düzeyinde hata (alan → sözlük anahtarı) ya da servisin hata birleşimi. */
export type FormSonucu = { tur: 'tamam' } | { tur: 'alan_hatasi'; alanlar: Readonly<Record<string, string>> } | HesapHatasi

/** Kimlik UUID olmak ZORUNDA (güvenlik incelemesi #2970 c): kayıt kimlikleri `gen_random_uuid()`; dizge kimlik ağa çıkmadan reddedilir. */
const KIMLIK = z.uuid()

/**
 * Metin alanı: önce kırpılır, sonra alan sınırı (`ALAN_SINIRLARI`, gerekçesi orada) uygulanır. İstemci doğrulaması da kırpılmış
 * uzunluğa bakar, bu yüzden meşru girdi sunucuda sınır yüzünden düşmez; sınırı aşan ham istek `gecersiz_girdi` alır.
 */
const sinirli = (alan: keyof typeof ALAN_SINIRLARI) => z.string().trim().max(ALAN_SINIRLARI[alan])

const ADRES_ALANLARI = z.strictObject({
  label: sinirli('label'),
  full_name: sinirli('full_name'),
  phone: sinirli('phone'),
  address_line: sinirli('address_line'),
  city: sinirli('city'),
  district: sinirli('district'),
  is_default_shipping: z.boolean(),
  is_default_billing: z.boolean(),
})

const ADRES_GIRDISI = z.strictObject({ id: KIMLIK.optional(), alanlar: ADRES_ALANLARI })

const FATURA_PROFILI_ALANLARI = z.strictObject({
  profile_type: z.enum(['individual', 'corporate']),
  first_name: sinirli('first_name'),
  last_name: sinirli('last_name'),
  company_name: sinirli('company_name'),
  tax_number: sinirli('tax_number'),
  tax_office: sinirli('tax_office'),
})

const FATURA_PROFILI_GIRDISI = z.strictObject({ id: KIMLIK.optional(), alanlar: FATURA_PROFILI_ALANLARI })

const VARSAYILAN_TURU = z.enum(['shipping', 'billing'])

/** Kırpılmış değer; yalnız boşluktan oluşuyorsa null (isteğe bağlı alanlar boş dizge olarak yazılmaz). */
function bosIseNull(deger: string): string | null {
  const kirpilmis = deger.trim()
  return kirpilmis === '' ? null : kirpilmis
}

export async function adresFormuKaydet(supabase: SupabaseClient<Database>, girdi: unknown): Promise<FormSonucu> {
  const okunan = ADRES_GIRDISI.safeParse(girdi)
  if (!okunan.success) return hata('gecersiz_girdi')
  const { id, alanlar } = okunan.data

  const hatalar = adresDogrula(alanlar)
  if (Object.keys(hatalar).length > 0) return { tur: 'alan_hatasi', alanlar: hatalar }

  const yuk = {
    label: bosIseNull(alanlar.label),
    full_name: bosIseNull(alanlar.full_name),
    phone: bosIseNull(alanlar.phone),
    address_line: alanlar.address_line.trim(),
    city: alanlar.city.trim(),
    district: alanlar.district.trim(),
    is_default_shipping: alanlar.is_default_shipping,
    is_default_billing: alanlar.is_default_billing,
  }
  const sonuc = id === undefined ? await adresOlustur(supabase, yuk) : await adresGuncelle(supabase, id, yuk)
  return sonuc.tur === 'tamam' ? { tur: 'tamam' } : sonuc
}

export async function adresKaldir(supabase: SupabaseClient<Database>, id: unknown): Promise<FormSonucu> {
  const kimlik = KIMLIK.safeParse(id)
  if (!kimlik.success) return hata('gecersiz_girdi')
  return adresSil(supabase, kimlik.data)
}

export async function adresVarsayilanYap(supabase: SupabaseClient<Database>, tur: unknown, id: unknown): Promise<FormSonucu> {
  const turu = VARSAYILAN_TURU.safeParse(tur)
  const kimlik = KIMLIK.safeParse(id)
  if (!turu.success || !kimlik.success) return hata('gecersiz_girdi')
  const sonuc = await varsayilanAdresYap(supabase, turu.data, kimlik.data)
  return sonuc.tur === 'tamam' ? { tur: 'tamam' } : sonuc
}

export async function faturaProfiliFormuKaydet(supabase: SupabaseClient<Database>, girdi: unknown): Promise<FormSonucu> {
  const okunan = FATURA_PROFILI_GIRDISI.safeParse(girdi)
  if (!okunan.success) return hata('gecersiz_girdi')
  const { id, alanlar } = okunan.data

  const hatalar = faturaProfiliDogrula(alanlar)
  if (Object.keys(hatalar).length > 0) return { tur: 'alan_hatasi', alanlar: hatalar }

  // Fatura bilgisi tek formdur (STS-82, prototip): adres alanları ve ülke formdan gelmez. Adres null yazılır (oluşturmada; güncellemede
  // hiç verilmez, kayıtlı adres korunur), ülkeyi servis oluştururken 'TR' yazar ve güncellemede dokunmaz. Yeni kayıt varsayılan olur
  // (tek profil gösterilir); güncellemede bayrağa dokunulmaz.
  const ortak = {
    profile_type: alanlar.profile_type,
    first_name: bosIseNull(alanlar.first_name),
    last_name: bosIseNull(alanlar.last_name),
    company_name: bosIseNull(alanlar.company_name),
    tax_number: bosIseNull(alanlar.tax_number),
    // Vergi dairesi yalnız firmada vardır: bireysel yükte sunucuda da null (istemci gizli alanı göndermese bile doğrudan çağrı satırı tutarsız yazamaz).
    tax_office: alanlar.profile_type === 'individual' ? null : bosIseNull(alanlar.tax_office),
  }
  const yuk = id === undefined ? { ...ortak, city: null, district: null, address_line: null, is_default: true } : ortak
  const sonuc = id === undefined ? await faturaProfiliOlustur(supabase, yuk) : await faturaProfiliGuncelle(supabase, id, yuk)
  if (sonuc.tur === 'tamam') return { tur: 'tamam' }
  // YALNIZ bilinen tür-ad kısıtı (ad iletiden dar kalıpla çıkarılan allowlist sabiti, `ortak.ts`) alana bağlanır. Başka bir 23514
  // (ya da adı okunamayan) `gecersiz_girdi` olarak kalır: hangi alanın hatalı olduğu bilinmeden alan işaretlenmez.
  if (sonuc.kod === 'gecersiz_girdi' && sonuc.kisit === TUR_AD_KISITI) {
    return { tur: 'alan_hatasi', alanlar: Object.fromEntries(turunAdAlanlari(alanlar.profile_type).map((alan) => [alan, FORM_HATA_ANAHTARLARI.turAd])) }
  }
  return sonuc
}

export async function faturaProfiliKaldir(supabase: SupabaseClient<Database>, id: unknown): Promise<FormSonucu> {
  const kimlik = KIMLIK.safeParse(id)
  if (!kimlik.success) return hata('gecersiz_girdi')
  return faturaProfiliSil(supabase, kimlik.data)
}

export async function faturaProfiliVarsayilanYap(supabase: SupabaseClient<Database>, id: unknown): Promise<FormSonucu> {
  const kimlik = KIMLIK.safeParse(id)
  if (!kimlik.success) return hata('gecersiz_girdi')
  const sonuc = await varsayilanFaturaProfiliYap(supabase, kimlik.data)
  return sonuc.tur === 'tamam' ? { tur: 'tamam' } : sonuc
}
