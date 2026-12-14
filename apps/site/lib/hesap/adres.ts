/**
 * Hesabım adres defteri, SERVİS ayağı (STS-7 PR-2, sözleşme 9; eski karşılığı src/lib/services/address.service.ts).
 *
 * NE YAPAR: kullanıcının kendi adreslerini listeler, ekler, günceller, siler ve varsayılan teslimat/fatura adresini atar.
 * Her işlev ilk parametre olarak `supabase` alır (DI, kural 2); modül düzeyinde istemci yok. Hatalar sonuç birleşimiyle döner
 * (`ortak.ts`); kullanıcı metni burada yok.
 *
 * SÖZLEŞME: seçilen ve yazılan kolonlar ortak şemanın (src/lib/sozlesme/edgeSozlesmeleri.ts, (4) HESABIM) listeleridir ve
 * burada ayrıca yazılıdır (üretim kodu kök src'yi import ETMEZ). Bağ testtedir (adres.sozlesme.test.ts). Kolon adları tablodaki
 * gerçek adlardır ve ÇEVRİLMEZ; `select('*')` kullanılmaz (tenant_id, user_id istemciye gitmesin).
 *
 * KİMLİK VE KAPSAM (kural 12): `user_id` çağıranın verdiği değer DEĞİL, oturumdan gelir; her okuma/güncelleme/silme açıkça
 * `user_id` süzgeciyle yapılır (RLS asıl kapıdır, süzgeç ek savunmadır). Girdi nesnesinden yalnız bilinen alanlar kopyalanır:
 * fazladan gelen `user_id`, `tenant_id`, `id` yüke giremez.
 *
 * VARSAYILAN ADRES: tabloda kullanıcı başına tekil kısmi indeksler vardır (`user_addresses_one_default_shipping/billing`).
 * Bu yüzden bayrak ASLA INSERT/UPDATE yükünde `true` yazılmaz: önce kullanıcının başka satırlardaki bayrağı kaldırılır, sonra
 * hedef satıra atanır (sıra zorunlu; ters sırada 23505). Eski servis INSERT yükünde `true` yazıp sonra temizlerdi; mevcut bir
 * varsayılan varken indeks bunu reddederdi. İki adım atomik DEĞİLDİR: ikincisi düşerse kullanıcının varsayılanı kalmaz; bu
 * yüzden sahiplik doğrulaması bayrağı kaldırmadan ÖNCE yapılır (bulunamayan satır yüzünden varsayılan yitirilmez).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesInsert, TablesUpdate } from '@db/database.types'
import { hata, LISTE_UST_SINIRI, oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const ADRES_OKUNAN_KOLONLAR = [
  'id',
  'label',
  'full_name',
  'phone',
  'address_line',
  'city',
  'district',
  'postal_code',
  'country',
  'is_default_shipping',
  'is_default_billing',
] as const

/** INSERT yükünün anahtarları (user_id oturumdan, street_address address_line'dan, address_type türetilir). */
export const ADRES_YAZILAN_KOLONLAR = [
  'user_id',
  'address_type',
  'label',
  'full_name',
  'phone',
  'address_line',
  'street_address',
  'city',
  'district',
  'postal_code',
  'country',
  'is_default_shipping',
  'is_default_billing',
] as const

/** UPDATE yamasının anahtarları (user_id, tenant_id, id yamada YOK). */
export const ADRES_GUNCELLENEN_KOLONLAR = [
  'label',
  'full_name',
  'phone',
  'address_line',
  'street_address',
  'city',
  'district',
  'postal_code',
  'country',
  'is_default_shipping',
  'is_default_billing',
] as const

export type HesapAdresi = Pick<Tables<'user_addresses'>, (typeof ADRES_OKUNAN_KOLONLAR)[number]>
export type VarsayilanTuru = 'shipping' | 'billing'

export interface AdresGirdisi {
  label?: string | null
  full_name?: string | null
  phone?: string | null
  address_line: string
  city: string
  district: string
  postal_code?: string | null
  /** Verilmezse 'TR'. */
  country?: string
  /** `true` ise kayıttan sonra varsayılan teslimat adresi yapılır. */
  is_default_shipping?: boolean
  is_default_billing?: boolean
  /** Verilmezse: varsayılan teslimat istendiyse 'shipping', yoksa 'billing' (eski servis davranışı). */
  address_type?: VarsayilanTuru
}

export type AdresYamasi = Partial<Omit<AdresGirdisi, 'address_type'>>

const SECIM = secim(ADRES_OKUNAN_KOLONLAR)

function bosMu(deger: string | undefined): boolean {
  return deger !== undefined && deger.trim() === ''
}

/**
 * Bu kullanıcının başka satırlarındaki `tur` bayrağını kaldırır, sonra hedef satıra atar. Hedefin kullanıcıya ait olduğu
 * ÖNCEDEN doğrulanır (bulunamayan satır yüzünden mevcut varsayılan yitirilmesin); kaldırma düşerse atama yapılmaz.
 */
async function varsayilanAta(
  supabase: SupabaseClient<Database>,
  kullaniciId: string,
  tur: VarsayilanTuru,
  id: string,
): Promise<HesapSonucu<{ adres: HesapAdresi }>> {
  const sahiplik = await sorgula(supabase.from('user_addresses').select('id').eq('id', id).eq('user_id', kullaniciId).maybeSingle())
  if (sahiplik.tur === 'hata') return sahiplik
  if (sahiplik.data === null) return hata('bulunamadi')

  const bayrak = tur === 'shipping' ? 'is_default_shipping' : 'is_default_billing'
  const kaldir: TablesUpdate<'user_addresses'> = tur === 'shipping' ? { is_default_shipping: false } : { is_default_billing: false }
  const ata: TablesUpdate<'user_addresses'> = tur === 'shipping' ? { is_default_shipping: true } : { is_default_billing: true }

  const kaldirildi = await sorgula(supabase.from('user_addresses').update(kaldir).eq('user_id', kullaniciId).eq(bayrak, true).neq('id', id))
  if (kaldirildi.tur === 'hata') return kaldirildi

  const atandi = await sorgula(supabase.from('user_addresses').update(ata).eq('id', id).eq('user_id', kullaniciId).select(SECIM).maybeSingle())
  if (atandi.tur === 'hata') return atandi
  if (atandi.data === null) return hata('bulunamadi')
  return { tur: 'tamam', adres: atandi.data }
}

/** Kullanıcının adresleri: varsayılan teslimat önce, sonra en yeni. Adres yoksa `adresler` boş dizidir (hata değil). */
export async function adresleriListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ adresler: HesapAdresi[] }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase
      .from('user_addresses')
      .select(SECIM)
      .eq('user_id', oturum.kullaniciId)
      .order('is_default_shipping', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(LISTE_UST_SINIRI),
  )
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', adresler: yanit.data ?? [] }
}

/**
 * Adres ekler. Zorunlu alanlar (adres satırı, şehir, ilçe) boşsa ağa ÇIKILMAZ. Varsayılan istenirse satır önce bayraksız
 * yazılır, bayraklar ardından atanır; ikinci adım düşerse hata döner (satır yazılmış olabilir: çağıran listeyi tazeler).
 */
export async function adresOlustur(supabase: SupabaseClient<Database>, girdi: AdresGirdisi): Promise<HesapSonucu<{ adres: HesapAdresi }>> {
  if (girdi.address_line.trim() === '' || girdi.city.trim() === '' || girdi.district.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum

  const yuk: TablesInsert<'user_addresses'> = {
    user_id: oturum.kullaniciId,
    address_type: girdi.address_type ?? (girdi.is_default_shipping === true ? 'shipping' : 'billing'),
    label: girdi.label ?? null,
    full_name: girdi.full_name ?? null,
    phone: girdi.phone ?? null,
    address_line: girdi.address_line,
    street_address: girdi.address_line,
    city: girdi.city,
    district: girdi.district,
    postal_code: girdi.postal_code ?? null,
    country: girdi.country ?? 'TR',
    is_default_shipping: false,
    is_default_billing: false,
  }
  const eklendi = await sorgula(supabase.from('user_addresses').insert(yuk).select(SECIM).single())
  if (eklendi.tur === 'hata') return eklendi
  if (eklendi.data === null) return hata('veri_hatasi')

  let adres: HesapAdresi = eklendi.data
  const turler: VarsayilanTuru[] = []
  if (girdi.is_default_shipping === true) turler.push('shipping')
  if (girdi.is_default_billing === true) turler.push('billing')
  for (const tur of turler) {
    const atandi = await varsayilanAta(supabase, oturum.kullaniciId, tur, adres.id)
    if (atandi.tur === 'hata') return atandi
    adres = atandi.adres
  }
  return { tur: 'tamam', adres }
}

/**
 * Adresi günceller. Yama yalnız GUNCELLENEN kolonlardan oluşur (bilinmeyen alanlar yok sayılır); adres satırı değişirse
 * `street_address` eşlenir (eski davranış). `true` varsayılan bayrağı yamaya girmez, sıralı kaldır-ata ile işlenir. Satır
 * bulunamaz ya da RLS gizlerse `bulunamadi` döner (sessiz başarı yok).
 */
export async function adresGuncelle(
  supabase: SupabaseClient<Database>,
  id: string,
  yama: AdresYamasi,
): Promise<HesapSonucu<{ adres: HesapAdresi }>> {
  if (id.trim() === '' || bosMu(yama.address_line) || bosMu(yama.city) || bosMu(yama.district)) return hata('gecersiz_girdi')

  const patch: TablesUpdate<'user_addresses'> = {}
  if (yama.label !== undefined) patch.label = yama.label
  if (yama.full_name !== undefined) patch.full_name = yama.full_name
  if (yama.phone !== undefined) patch.phone = yama.phone
  if (yama.address_line !== undefined) {
    patch.address_line = yama.address_line
    patch.street_address = yama.address_line
  }
  if (yama.city !== undefined) patch.city = yama.city
  if (yama.district !== undefined) patch.district = yama.district
  if (yama.postal_code !== undefined) patch.postal_code = yama.postal_code
  if (yama.country !== undefined) patch.country = yama.country
  if (yama.is_default_shipping === false) patch.is_default_shipping = false
  if (yama.is_default_billing === false) patch.is_default_billing = false

  const turler: VarsayilanTuru[] = []
  if (yama.is_default_shipping === true) turler.push('shipping')
  if (yama.is_default_billing === true) turler.push('billing')
  const yamaVar = Object.keys(patch).length > 0
  if (!yamaVar && turler.length === 0) return hata('gecersiz_girdi')

  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum

  let adres: HesapAdresi | null = null
  if (yamaVar) {
    const guncellendi = await sorgula(
      supabase.from('user_addresses').update(patch).eq('id', id).eq('user_id', oturum.kullaniciId).select(SECIM).maybeSingle(),
    )
    if (guncellendi.tur === 'hata') return guncellendi
    if (guncellendi.data === null) return hata('bulunamadi')
    adres = guncellendi.data
  }
  for (const tur of turler) {
    const atandi = await varsayilanAta(supabase, oturum.kullaniciId, tur, id)
    if (atandi.tur === 'hata') return atandi
    adres = atandi.adres
  }
  return adres === null ? hata('veri_hatasi') : { tur: 'tamam', adres }
}

/** Adresi siler. Hiçbir satır silinmediyse (yok ya da RLS gizledi) `bulunamadi`. */
export async function adresSil(supabase: SupabaseClient<Database>, id: string): Promise<HesapSonucu<Record<never, never>>> {
  if (id.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const silindi = await sorgula(supabase.from('user_addresses').delete().eq('id', id).eq('user_id', oturum.kullaniciId).select('id'))
  if (silindi.tur === 'hata') return silindi
  if (silindi.data === null || silindi.data.length === 0) return hata('bulunamadi')
  return { tur: 'tamam' }
}

/** Adresi varsayılan teslimat ya da fatura adresi yapar (sıra ve sahiplik doğrulaması: dosya başı notu). */
export async function varsayilanAdresYap(
  supabase: SupabaseClient<Database>,
  tur: VarsayilanTuru,
  id: string,
): Promise<HesapSonucu<{ adres: HesapAdresi }>> {
  if (id.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  return varsayilanAta(supabase, oturum.kullaniciId, tur, id)
}
