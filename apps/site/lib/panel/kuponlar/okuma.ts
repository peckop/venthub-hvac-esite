import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Site › Kuponlar okuma katmanı (şartname KP-1..KP-7, prototip PanelSite.dc.html 101-114). Kalıp iadeler/okuma.ts:
 * ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, yazma yok. Okuma RLS ile kiracı + (yönetici hepsi VEYA etkin ve süresi dolmamış)
 * sınırlıdır: yönetici olmayan oturum yalnız etkin kuponları görür, "Durdurulmuş" süzgeci ona boş gelir (kayıt yok demek değil, görme sınırı).
 *
 * Canlı şema (25 Aralık 2026, has_column_privilege + has_table_privilege): `authenticated` rolünde `coupons` için tablo düzeyi SELECT vardır, bütün
 * kolonlar okunur. Yine de `select('*')` YASAK, kolon listesi açıktır; `created_by`, `tenant_id` ve `description` ekranda yoktur, SEÇİLMEZ.
 *
 * Hata ayrıntısı (mesaj, satır içeriği) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider.
 */

export const KUPON_SAYFA_SINIRI = 200

/** Seçilen kolonlar: yalnız ekranın gösterdikleri ve sıralama için `created_at`. Test bu dizgeyi sabitler. */
export const KUPON_KOLONLARI = 'id, code, discount_type, discount_value, minimum_order_amount, usage_limit, used_count, is_active, valid_from, valid_until, created_at, updated_at'

export interface KuponKaydi {
  id: string
  kod: string
  /** Ham kod: canlıda `percentage` ya da `fixed_amount`; tanınmayan kod ham gösterilir. */
  tur: string
  deger: number
  enAzTutar: number | null
  kullanimSiniri: number | null
  kullanilan: number
  aktif: boolean
  baslangic: string | null
  bitis: string | null
  olusturma: string
  /** `updated_at` HAM metni (yazmada `p_beklenen_guncelleme` olarak aynen gider: iyimser kilit). Okunamadıysa `null` ve yazma düğmeleri çizilir ama devre dışıdır. */
  guncelleme: string | null
}

export type KuponOkuma = { durum: 'tamam'; kuponlar: readonly KuponKaydi[]; kesildi: boolean } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const bosDegil = (x: unknown): x is string => metinMi(x) && x !== ''
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const sayiYaDaNull = (x: unknown): x is number | null => x === null || sayiMi(x)
const metinYaDaNull = (x: unknown): x is string | null => x === null || metinMi(x)
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'
const aday = (x: string | null): string | null => (x !== null && x.trim() !== '' ? x.trim() : null)

/** Bozuk satır bütün sonucu `null` yapar (yarım liste göstermeyiz). `used_count` boşsa 0 sayılır (sunucu `Number(used_count || 0)`). */
export function kuponlariCoz(ham: unknown): readonly KuponKaydi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: KuponKaydi[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    if (!bosDegil(r.id) || !bosDegil(r.code) || !bosDegil(r.discount_type) || !bosDegil(r.created_at)) return null
    if (!sayiMi(r.discount_value) || !sayiYaDaNull(r.minimum_order_amount) || !sayiYaDaNull(r.usage_limit) || !sayiYaDaNull(r.used_count)) return null
    if (typeof r.is_active !== 'boolean' || !metinYaDaNull(r.valid_from) || !metinYaDaNull(r.valid_until)) return null
    if (r.updated_at !== undefined && r.updated_at !== null && typeof r.updated_at !== 'string') return null
    sonuc.push({
      id: r.id,
      kod: r.code,
      tur: r.discount_type,
      deger: r.discount_value,
      enAzTutar: r.minimum_order_amount,
      kullanimSiniri: r.usage_limit,
      kullanilan: r.used_count ?? 0,
      aktif: r.is_active,
      baslangic: aday(r.valid_from),
      bitis: aday(r.valid_until),
      olusturma: r.created_at,
      guncelleme: typeof r.updated_at === 'string' && r.updated_at.trim() !== '' ? r.updated_at : null,
    })
  }
  return sonuc
}

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve sorguda AÇIKÇA `.eq('tenant_id', kiraciId)` ile süzülür (STS-124; RLS ikinci kat, tek kat değil).
 * Kiracı yoksa sorgu ATILMAZ ve `yetkisiz` döner.
 */
export async function kuponlariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<KuponOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const yanit = await supabase.from('coupons').select(KUPON_KOLONLARI).eq('tenant_id', kiraciId).order('created_at', { ascending: false }).limit(KUPON_SAYFA_SINIRI + 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error) return { durum: 'olculemedi' }
    const tum = kuponlariCoz(yanit.data)
    if (tum === null) return { durum: 'olculemedi' }
    return { durum: 'tamam', kesildi: tum.length > KUPON_SAYFA_SINIRI, kuponlar: tum.slice(0, KUPON_SAYFA_SINIRI) }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/**
 * Kupon işlem geçmişi (şartname E-4): yönetici okuma işlevi `admin_kupon_gecmisi` (SECURITY DEFINER; kiracıyı canlı profilden alır, yönetici değilse 42501;
 * yalnız `coupons` denetim satırları). İşlev `before`/`after` içinden yalnız beş anahtar bırakır (code, type, value, is_active, ids); bu katman ayrıca
 * kendi beyaz listesini uygular (savunma katmanı): kod, kimlik listesi ve tanınmayan anahtarlar ELENİR. `actor` (kişi kimliği) işlevden gelir ama
 * çözülürken ATILIR: ad çözümü yok, kişisel veri, ekrana ve istemciye gitmez. `row_pk` ve `toplam` da atılır. Her alanın DEĞER türü ayrıca denetlenir
 * (tür tutmazsa o alan satırı çizilmez). `comment` yalnız yönetici tarafından yazılan serbest metindir; beyaz liste onu KAPSAMAZ, 500 karakterle kırpılır.
 */
export const GECMIS_SINIRI = 20
export const GECMIS_RPC = 'admin_kupon_gecmisi'

/** Ekranın gösterebileceği alanlar (kanonik ad). `code` ve `ids` bilerek yoktur. */
export const GECMIS_ALANLARI = ['is_active', 'discount_type', 'discount_value', 'usage_limit', 'minimum_order_amount', 'valid_from', 'valid_until'] as const
export type GecmisAlani = (typeof GECMIS_ALANLARI)[number]
/** Denetim satırında kullanılan adlar kanonik alana eşlenir (panel oluştururken `type`/`value` yazar). */
const ALAN_ESLEME: Readonly<Record<string, GecmisAlani>> = {
  is_active: 'is_active',
  discount_type: 'discount_type',
  type: 'discount_type',
  discount_value: 'discount_value',
  value: 'discount_value',
  usage_limit: 'usage_limit',
  minimum_order_amount: 'minimum_order_amount',
  valid_from: 'valid_from',
  valid_until: 'valid_until',
}

export type GecmisDegeri = string | number | boolean | null

export interface GecmisDegisikligi {
  alan: GecmisAlani
  /** Önceki değer; satırda `before` yoksa ya da bu anahtar yoksa `undefined` (yeni kayıt). */
  once: GecmisDegeri | undefined
  sonra: GecmisDegeri | undefined
}

export interface GecmisSatiri {
  id: string
  tarih: string
  /** Ham işlem kodu (INSERT, UPDATE, DELETE...); etiket çağıranda, tanınmayan kod ham gösterilmez. */
  islem: string
  degisiklikler: readonly GecmisDegisikligi[]
  neden: string | null
}

export type GecmisOkuma = { durum: 'tamam'; satirlar: readonly GecmisSatiri[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const TUR_ESLEME: Readonly<Record<string, string>> = { percentage: 'percentage', percent: 'percentage', fixed_amount: 'fixed_amount', fixed: 'fixed_amount' }

/** Sayı ya da sayıya çevrilebilir metin; olmazsa `undefined`. */
function sayiyaCevir(x: unknown): number | undefined {
  if (sayiMi(x)) return x
  if (metinMi(x) && x.trim() !== '' && Number.isFinite(Number(x))) return Number(x)
  return undefined
}

/**
 * Alan başına DEĞER türü denetimi. Tür tutmazsa `undefined` döner ve o alan satırı çizilmez (ham değer ekrana çıkmaz).
 * `null` yalnız anlamlı olduğu yerde geçerlidir: sınırsız kullanım, en az tutar yok, tarih yok.
 * Eski panel denetim satırı `type` için `percent` / `fixed` yazar: `percentage` / `fixed_amount` olarak eşlenir.
 */
function degerNormalle(alan: GecmisAlani, x: unknown): GecmisDegeri | undefined {
  switch (alan) {
    case 'is_active':
      return typeof x === 'boolean' ? x : undefined
    case 'discount_type':
      return metinMi(x) && Object.hasOwn(TUR_ESLEME, x) ? TUR_ESLEME[x] : undefined
    case 'discount_value':
      return sayiyaCevir(x)
    case 'usage_limit':
    case 'minimum_order_amount':
      return x === null ? null : sayiyaCevir(x)
    case 'valid_from':
    case 'valid_until':
      return x === null ? null : metinMi(x) && !Number.isNaN(Date.parse(x)) ? x : undefined
  }
}

/** `before`/`after` nesnesini beyaz listeye süzer: tanınan alan → değer (ilkel olmayan değer atılır). Nesne değilse boş. */
function guvenliAlanlar(ham: unknown): Map<GecmisAlani, GecmisDegeri> {
  const sonuc = new Map<GecmisAlani, GecmisDegeri>()
  if (!nesneMi(ham)) return sonuc
  for (const [anahtar, deger] of Object.entries(ham)) {
    const alan = Object.hasOwn(ALAN_ESLEME, anahtar) ? ALAN_ESLEME[anahtar] : undefined
    if (alan === undefined || sonuc.has(alan)) continue
    const temiz = degerNormalle(alan, deger)
    if (temiz !== undefined) sonuc.set(alan, temiz)
  }
  return sonuc
}

/** Yalnız değişen alanlar (iki yanda da aynıysa atlanır), `GECMIS_ALANLARI` sırasıyla. */
export function degisenAlanlar(once: unknown, sonra: unknown): readonly GecmisDegisikligi[] {
  const o = guvenliAlanlar(once)
  const s = guvenliAlanlar(sonra)
  const sonuc: GecmisDegisikligi[] = []
  for (const alan of GECMIS_ALANLARI) {
    if (!o.has(alan) && !s.has(alan)) continue
    if (o.has(alan) && s.has(alan) && o.get(alan) === s.get(alan)) continue
    sonuc.push({ alan, once: o.get(alan), sonra: s.get(alan) })
  }
  return sonuc
}

export const NEDEN_EN_COK = 500
const nedenKirp = (x: string | null): string | null => (x === null ? null : [...x].slice(0, NEDEN_EN_COK).join(''))

/** Bozuk satır bütün sonucu `null` yapar (yarım geçmiş göstermeyiz). `comment` yalnız yönetici tarafından yazılan SERBEST metindir; beyaz liste onu kapsamaz, 500 karakterle kırpılır. */
export function gecmisiCoz(ham: unknown): readonly GecmisSatiri[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: GecmisSatiri[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    const neden = r.comment === undefined ? null : r.comment
    if (!bosDegil(r.id) || !bosDegil(r.at) || !bosDegil(r.action) || !metinYaDaNull(neden)) return null
    sonuc.push({ id: r.id, tarih: r.at, islem: r.action, degisiklikler: degisenAlanlar(r.before, r.after), neden: nedenKirp(aday(neden)) })
  }
  return sonuc
}

export async function kuponGecmisiOku(supabase: SupabaseClient<Database>, kuponKodu: string): Promise<GecmisOkuma> {
  try {
    const yanit = await supabase.rpc(GECMIS_RPC, { p_kupon_kodu: kuponKodu, p_limit: GECMIS_SINIRI, p_offset: 0 })
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error) return { durum: 'olculemedi' }
    const satirlar = gecmisiCoz(yanit.data)
    return satirlar === null ? { durum: 'olculemedi' } : { durum: 'tamam', satirlar }
  } catch {
    return { durum: 'olculemedi' }
  }
}
