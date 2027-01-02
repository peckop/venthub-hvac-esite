/**
 * Hesabım fatura bilgi profilleri, SERVİS ayağı (STS-7 PR-2, sözleşme 9; eski karşılığı src/lib/services/invoice.service.ts).
 *
 * NE YAPAR: kullanıcının bireysel/kurumsal fatura bilgi profillerini listeler, ekler, günceller, siler ve varsayılanı atar.
 * Profil GERÇEK FATURA BELGESİ DEĞİLDİR (o `order_invoices` defteridir, `fatura.ts`). DI (kural 2): ilk parametre `supabase`.
 *
 * SÖZLEŞME: seçilen ve yazılan kolonlar ortak şemanın (src/lib/sozlesme/edgeSozlesmeleri.ts, (4) HESABIM) listeleridir ve burada
 * ayrıca yazılıdır (üretim kodu kök src'yi import ETMEZ); bağ testtedir (fatura-profili.sozlesme.test.ts). `select('*')` yok.
 *
 * KİMLİK VE KAPSAM (kural 12): `user_id` oturumdan gelir; her okuma/güncelleme/silme açıkça `user_id` süzgeciyle yapılır; girdi
 * nesnesinden yalnız bilinen alanlar kopyalanır (fazladan `user_id`, `tenant_id`, `id` yüke giremez).
 *
 * TUTARLI PROFİL: bireysel profilde firma adı, kurumsalda ad ve soyad HER ZAMAN null yazılır (ekran yalnız türe uygun alanı
 * gösterir; tutarsız satır "null null" başlığı üretirdi). Eski sayfa bunu kendi yapıyordu; kural servise taşındı. "Her zaman" =
 * ad alanlarını yazan üç yol: oluşturma, tür yamada olan güncelleme ve tür yamada olmayan güncelleme (satırın türü okunur;
 * STS-23, `fatura-profili.sozlesme.test.ts` "TUTARLI PROFİL" bloğu). Ad alanı hiç yamada değilse ad alanlarına dokunulmaz.
 *
 * VARSAYILAN: bayrak INSERT/UPDATE yükünde ASLA `true` yazılmaz; önce kullanıcının başka satırlardaki bayrağı kaldırılır, sonra
 * hedefe atanır (tek varsayılan tetiği ve olası tekil indeks için güvenli sıra). Sahiplik bayrak kaldırılmadan ÖNCE doğrulanır;
 * iki adım atomik değildir (adres.ts başındaki not). Eski servis `PGRST205` (tablo yok) hatasını sessizce boş listeye çevirirdi;
 * burada `veri_hatasi` döner: "okuyamadım" ile "kayıt yok" ayrı durumlardır.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesInsert, TablesUpdate } from '@db/database.types'
import { hata, LISTE_UST_SINIRI, oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const FATURA_PROFILI_OKUNAN_KOLONLAR = [
  'id',
  'profile_type',
  'first_name',
  'last_name',
  'company_name',
  'tax_number',
  'tax_office',
  'city',
  'district',
  'address_line',
  'is_default',
  // STS-27 güvenlik incelemesi (b): düzenleme formu kayıtlı ülkeyi göstermeli, sessizce 'TR' yazmamalı.
  'country',
] as const

/** INSERT yükünün anahtarları (user_id oturumdan). */
export const FATURA_PROFILI_YAZILAN_KOLONLAR = [
  'user_id',
  'profile_type',
  'first_name',
  'last_name',
  'company_name',
  'tax_number',
  'tax_office',
  'city',
  'district',
  'address_line',
  'is_default',
  'country',
] as const

/** UPDATE yamasının anahtarları (user_id, tenant_id, id yamada YOK). */
export const FATURA_PROFILI_GUNCELLENEN_KOLONLAR = [
  'profile_type',
  'first_name',
  'last_name',
  'company_name',
  'tax_number',
  'tax_office',
  'city',
  'district',
  'address_line',
  'is_default',
  'country',
] as const

export type HesapFaturaProfili = Pick<Tables<'user_invoice_profiles'>, (typeof FATURA_PROFILI_OKUNAN_KOLONLAR)[number]>
export type FaturaProfiliTuru = 'individual' | 'corporate'

export interface FaturaProfiliGirdisi {
  profile_type: FaturaProfiliTuru
  /** Bireysel: zorunlu. Kurumsalda yok sayılır (null yazılır). */
  first_name?: string | null
  last_name?: string | null
  /** Kurumsal: zorunlu. Bireyselde yok sayılır (null yazılır). */
  company_name?: string | null
  /** Kurumsal: zorunlu. Bireysel: T.C. kimlik no isteğe bağlıdır (HB-44); boş ya da null verilirse null yazılır. */
  tax_number: string | null
  tax_office?: string | null
  /** Adres alanları İSTEĞE BAĞLIDIR (STS-82, prototip: fatura bilgisinde adres yok; canlı kolonlar nullable). Boş ya da verilmeyen = null yazılır. */
  city?: string | null
  district?: string | null
  address_line?: string | null
  /** Verilmezse 'TR'. */
  country?: string
  /** `true` ise kayıttan sonra varsayılan profil yapılır. */
  is_default?: boolean
}

export type FaturaProfiliYamasi = Partial<FaturaProfiliGirdisi>

const SECIM = secim(FATURA_PROFILI_OKUNAN_KOLONLAR)

function bosMu(deger: string | null | undefined): boolean {
  return deger === undefined || deger === null || deger.trim() === ''
}

/** Kırpılmış değer; verilmemiş, null ya da yalnız boşluksa null (isteğe bağlı adres alanları boş dizge olarak yazılmaz). */
function bosaNull(deger: string | null | undefined): string | null {
  return bosMu(deger) ? null : (deger?.trim() ?? null)
}

/** Verilmiş ama boş bırakılmış mı (yamada: alan hiç verilmediyse boş sayılmaz). */
function bosVerildi(deger: string | undefined): boolean {
  return deger !== undefined && deger.trim() === ''
}

/** Bu kullanıcının başka profillerindeki varsayılanı kaldırır, sonra hedefi atar (sahiplik önce doğrulanır). */
async function varsayilanAta(
  supabase: SupabaseClient<Database>,
  kullaniciId: string,
  id: string,
): Promise<HesapSonucu<{ profil: HesapFaturaProfili }>> {
  const sahiplik = await sorgula(supabase.from('user_invoice_profiles').select('id').eq('id', id).eq('user_id', kullaniciId).maybeSingle())
  if (sahiplik.tur === 'hata') return sahiplik
  if (sahiplik.data === null) return hata('bulunamadi')

  const kaldirildi = await sorgula(
    supabase.from('user_invoice_profiles').update({ is_default: false }).eq('user_id', kullaniciId).eq('is_default', true).neq('id', id),
  )
  if (kaldirildi.tur === 'hata') return kaldirildi

  const atandi = await sorgula(
    supabase.from('user_invoice_profiles').update({ is_default: true }).eq('id', id).eq('user_id', kullaniciId).select(SECIM).maybeSingle(),
  )
  if (atandi.tur === 'hata') return atandi
  if (atandi.data === null) return hata('bulunamadi')
  return { tur: 'tamam', profil: atandi.data }
}

/** Kullanıcının profilleri: varsayılan önce, sonra en yeni. Profil yoksa `profiller` boş dizidir (hata değil). */
export async function faturaProfilleriniListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ profiller: HesapFaturaProfili[] }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase
      .from('user_invoice_profiles')
      .select(SECIM)
      .eq('user_id', oturum.kullaniciId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(LISTE_UST_SINIRI),
  )
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', profiller: yanit.data ?? [] }
}

/** Varsayılan profil (en son güncellenen tek satır); yoksa `profil` null (hata değil). */
export async function varsayilanFaturaProfiliniGetir(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ profil: HesapFaturaProfili | null }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase
      .from('user_invoice_profiles')
      .select(SECIM)
      .eq('user_id', oturum.kullaniciId)
      .eq('is_default', true)
      .order('updated_at', { ascending: false })
      .limit(1),
  )
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', profil: yanit.data?.[0] ?? null }
}

/** Profil ekler. Zorunlu alanlar boşsa ağa ÇIKILMAZ. Varsayılan istenirse satır önce bayraksız yazılır, sonra atanır. */
export async function faturaProfiliOlustur(
  supabase: SupabaseClient<Database>,
  girdi: FaturaProfiliGirdisi,
): Promise<HesapSonucu<{ profil: HesapFaturaProfili }>> {
  const bireysel = girdi.profile_type === 'individual'
  const adEksik = bireysel ? bosMu(girdi.first_name) || bosMu(girdi.last_name) : bosMu(girdi.company_name)
  if (adEksik || (!bireysel && bosMu(girdi.tax_number))) {
    return hata('gecersiz_girdi')
  }
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum

  const yuk: TablesInsert<'user_invoice_profiles'> = {
    user_id: oturum.kullaniciId,
    profile_type: girdi.profile_type,
    first_name: bireysel ? (girdi.first_name ?? null) : null,
    last_name: bireysel ? (girdi.last_name ?? null) : null,
    company_name: bireysel ? null : (girdi.company_name ?? null),
    tax_number: bosMu(girdi.tax_number) ? null : (girdi.tax_number?.trim() ?? null),
    tax_office: girdi.tax_office ?? null,
    city: bosaNull(girdi.city),
    district: bosaNull(girdi.district),
    address_line: bosaNull(girdi.address_line),
    is_default: false,
    country: girdi.country ?? 'TR',
  }
  // Tür açıkça verilir: tek satır kurucusunun birleşik yanıt tipinden çıkarım `never` veriyordu (CI tsc TS2339).
  const eklendi = await sorgula<HesapFaturaProfili>(supabase.from('user_invoice_profiles').insert(yuk).select(SECIM).single())
  if (eklendi.tur === 'hata') return eklendi
  if (eklendi.data === null) return hata('veri_hatasi')
  if (girdi.is_default !== true) return { tur: 'tamam', profil: eklendi.data }
  return varsayilanAta(supabase, oturum.kullaniciId, eklendi.data.id)
}

/**
 * Profili günceller. Yama yalnız GUNCELLENEN kolonlardan oluşur; tür verilirse türe aykırı alanlar null yazılır; tür verilmeyip
 * bir ad alanı (`first_name`, `last_name`, `company_name`) yamadaysa satırın mevcut türü okunur ve aynı kural ona göre uygulanır
 * (okuma başarısızsa hata döner, yazılmaz); `true` varsayılan bayrağı yamaya girmez (sıralı kaldır-ata). Satır bulunamaz ya da
 * RLS gizlerse `bulunamadi`.
 */
export async function faturaProfiliGuncelle(
  supabase: SupabaseClient<Database>,
  id: string,
  yama: FaturaProfiliYamasi,
): Promise<HesapSonucu<{ profil: HesapFaturaProfili }>> {
  // Boş vergi no yalnız bireysel tür AÇIKÇA verilmişse geçer (null yazılır); türü bilinmeyen ya da kurumsal yamada reddedilir.
  const vergiNoBosVerildi = yama.tax_number === null || bosVerildi(yama.tax_number ?? undefined)
  // Tür değişimi satırdaki eski numarayı yeni türde bırakmasın: tür verilen yama vergi no'yu da verir ve biçim türe uyar
  // (bireysel boş ya da 11 hane; kurumsal 10 ya da 11 hane). Biçim güvencesi formdakiyle aynıdır, sunucuda yinelenir.
  const turVarVergiYok = yama.profile_type !== undefined && yama.tax_number === undefined
  const vergiBicimiKotu =
    yama.profile_type !== undefined &&
    !bosMu(yama.tax_number) &&
    !(yama.profile_type === 'individual' ? /^\d{11}$/ : /^\d{10,11}$/).test(yama.tax_number?.trim() ?? '')
  if (turVarVergiYok || vergiBicimiKotu) return hata('gecersiz_girdi')
  if (id.trim() === '' || (vergiNoBosVerildi && yama.profile_type !== 'individual')) {
    return hata('gecersiz_girdi')
  }

  const patch: TablesUpdate<'user_invoice_profiles'> = {}
  if (yama.profile_type !== undefined) patch.profile_type = yama.profile_type
  if (yama.first_name !== undefined) patch.first_name = yama.first_name
  if (yama.last_name !== undefined) patch.last_name = yama.last_name
  if (yama.company_name !== undefined) patch.company_name = yama.company_name
  // Tür verildiyse türe aykırı alanlar boşaltılır (tutarlı profil).
  if (yama.profile_type === 'individual') patch.company_name = null
  if (yama.profile_type === 'corporate') {
    patch.first_name = null
    patch.last_name = null
  }
  if (yama.tax_number !== undefined) patch.tax_number = bosMu(yama.tax_number) ? null : yama.tax_number
  if (yama.tax_office !== undefined) patch.tax_office = yama.tax_office
  // Adres alanları isteğe bağlı: verilmediyse (undefined) satırdaki değere dokunulmaz, boş ya da null verilirse null yazılır.
  if (yama.city !== undefined) patch.city = bosaNull(yama.city)
  if (yama.district !== undefined) patch.district = bosaNull(yama.district)
  if (yama.address_line !== undefined) patch.address_line = bosaNull(yama.address_line)
  if (yama.country !== undefined) patch.country = yama.country
  if (yama.is_default === false) patch.is_default = false

  const varsayilanIstendi = yama.is_default === true
  const yamaVar = Object.keys(patch).length > 0
  if (!yamaVar && !varsayilanIstendi) return hata('gecersiz_girdi')

  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum

  // Tür yamada yoksa ama bir ad alanı yamadaysa tür satırdan okunur: bireysel satıra firma adı, kurumsal satıra ad/soyad yazılamaz.
  // Okuma başarısızsa yazmaya geçilmez ("okuyamadım" hatası döner). Okuma ile yazma arasında tür değişirse (başka sekme) kural
  // eski türe göre uygulanır: iki adım atomik değildir (dosya başı notu).
  if (yama.profile_type === undefined && (yama.first_name !== undefined || yama.last_name !== undefined || yama.company_name !== undefined)) {
    const mevcut = await sorgula<Pick<HesapFaturaProfili, 'profile_type'>>(
      supabase.from('user_invoice_profiles').select('profile_type').eq('id', id).eq('user_id', oturum.kullaniciId).maybeSingle(),
    )
    if (mevcut.tur === 'hata') return mevcut
    if (mevcut.data === null) return hata('bulunamadi')
    if (mevcut.data.profile_type === 'individual') {
      patch.company_name = null
    } else if (mevcut.data.profile_type === 'corporate') {
      patch.first_name = null
      patch.last_name = null
    } else {
      return hata('veri_hatasi')
    }
  }

  let profil: HesapFaturaProfili | null = null
  if (yamaVar) {
    const guncellendi = await sorgula(
      supabase.from('user_invoice_profiles').update(patch).eq('id', id).eq('user_id', oturum.kullaniciId).select(SECIM).maybeSingle(),
    )
    if (guncellendi.tur === 'hata') return guncellendi
    if (guncellendi.data === null) return hata('bulunamadi')
    profil = guncellendi.data
  }
  if (varsayilanIstendi) {
    const atandi = await varsayilanAta(supabase, oturum.kullaniciId, id)
    if (atandi.tur === 'hata') return atandi
    profil = atandi.profil
  }
  return profil === null ? hata('veri_hatasi') : { tur: 'tamam', profil }
}

/** Profili siler. Hiçbir satır silinmediyse (yok ya da RLS gizledi) `bulunamadi`. */
export async function faturaProfiliSil(supabase: SupabaseClient<Database>, id: string): Promise<HesapSonucu<Record<never, never>>> {
  if (id.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const silindi = await sorgula(supabase.from('user_invoice_profiles').delete().eq('id', id).eq('user_id', oturum.kullaniciId).select('id'))
  if (silindi.tur === 'hata') return silindi
  if (silindi.data === null || silindi.data.length === 0) return hata('bulunamadi')
  return { tur: 'tamam' }
}

/** Profili varsayılan yapar (sıra ve sahiplik doğrulaması: dosya başı notu). */
export async function varsayilanFaturaProfiliYap(supabase: SupabaseClient<Database>, id: string): Promise<HesapSonucu<{ profil: HesapFaturaProfili }>> {
  if (id.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  return varsayilanAta(supabase, oturum.kullaniciId, id)
}
