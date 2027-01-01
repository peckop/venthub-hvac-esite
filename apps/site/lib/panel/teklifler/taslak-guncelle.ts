import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'
import { ikiOndalik, metinTemizMi, TASLAK_EN_COK_KALEM, TASLAK_PARALARI, TASLAK_SINIRLARI, TEKLIF_TURLERI, uuidMi } from './taslak-yazma'

/**
 * Panel › Satış › Teklifler "teklif taslağını güncelle" çekirdeği (STS-177 dilim A; SAYFADAN BAĞIMSIZ). DI'lı ve çerezsiz: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok.
 * Yazma YALNIZ `quote_manual_taslak_guncelle(p_teklif, p_baslik, p_kalemler, p_beklenen_surum, p_istek_kimligi) returns jsonb {teklif_id, surum}` ile yapılır
 * (kapı işlevin içinde: `erp_yetki_alan_k('teklif','degistir')`, kiracı canlı profilden, yalnız taslak, sahiplik, denetim aynı işlemde; sözleşme:
 * supabase/migrations/20270101115500_teklif_taslak_guncelle_teslim_resim.sql başlığı). Burada ek yetki KARARI yoktur: çekirdek girdiyi işlevle AYNI sınırlarda doğrular
 * (geçersiz girdi RPC'ye GİTMEZ) ve yanıtı sabit koda çevirir. Ham RPC iletisi ve SQL ayrıntısı istemciye ASLA gitmez.
 *
 * SÜRÜM = METİN: `venthub_quotes.updated_at` mikrosaniyelidir; JS `Date` milisaniyede keser ve sahte PT409 üretir. Bu yüzden sürüm yalnız METİN olarak okunur ve AYNEN geri yollanır
 * (PostgREST'in ISO metni ya da dönen jsonb `surum`); çekirdek onu ayrıştırmaz, kırpmaz, biçimlemez. `Date`/sayı reddedilir.
 *
 * BAŞLIK: açık liste (`currency`, `teslim_tarihi`, `resimleri_gizle`, `yetkili_id`, `proje_id`, `yer_id`, `teklif_turu`, `gecerlilik_gun`); başka anahtar reddedilir. `cari_id`, `sorumlu_id` ve
 * `contact_*` istemciden KABUL EDİLMEZ (cari değişmez, sorumlu `quote_sorumlu_ata` yolundadır, iletişim sunucuda çözülür). `null` anlamı işlevdekiyle aynıdır: teslim_tarihi/resimleri_gizle/yetkili/proje/yer
 * null = temizle (gövdede null gider); currency ve gecerlilik_gun null = "değişmez" (hiç yollanmaz). KALEMLER: `null`/yok = değişmez (gövdede null gider), dizi = TAM liste 1..50;
 * `discount_rate` YALNIZ 0'dır (hiç yollanmaz), `group_label` ≤100 karakter ve denetim karakteri yok (boş = yollanmaz).
 *
 * HATA EŞLEMESİ (HTTP koduna değil `error.code`'a bakılır):
 *  - 42501 → `yetkisiz` · 22023 ve 22007 (geçersiz tarih metni) → `dogrulama` · P0002 → `bulunamadi` · 55000 (taslak değil ya da teklif_kilitli) → `kilitli` · PT409 → `surum-eski` ("teklif bu arada değişti, yenileyin") · PT422 → `iskonto`
 *  - 40P01 (deadlock; hiçbir şey yazılmadı) → çekirdek AYNI sürümle EN ÇOK BİR KEZ yeniden dener; ikinci deneme PT409 ya da 40P01 verirse `surum-eski` (40P01 ikinci kez ise `ag` DEĞİL)
 *  - ağ, zaman aşımı, kodsuz → `ag`; başka → `kayit-yapilamadi`. PT409'da yeniden DENEME YOKTUR (ekran teklifi yeniden okur).
 */

export type TaslakGuncelleHataKodu = 'yetkisiz' | 'dogrulama' | 'bulunamadi' | 'kilitli' | 'surum-eski' | 'iskonto' | 'ag' | 'kayit-yapilamadi'
export type TaslakGuncelleSonucu = { readonly ok: true; readonly id: string; readonly surum: string } | { readonly ok: false; readonly kod: TaslakGuncelleHataKodu }

/** İstemcinin değiştirebildiği başlık alanları (açık liste; işlevle aynı). */
export const GUNCELLENEBILIR_BASLIK_ALANLARI = ['currency', 'teslim_tarihi', 'resimleri_gizle', 'yetkili_id', 'proje_id', 'yer_id', 'teklif_turu', 'gecerlilik_gun'] as const
export const GRUP_ETIKETI_EN_COK = 100
/** Sürüm metni için makul üst sınır (mikrosaniyeli ISO ~32 karakter); yalnız kötü niyetli uzun girdiyi keser, biçim ayrıştırılmaz. */
const SURUM_EN_COK = 64

type Baslik = { [anahtar: string]: string | number | boolean | null }
type Kalem = { [anahtar: string]: string | number }

export interface TaslakGuncelleGirdisi {
  readonly teklif_id: string
  readonly beklenen_surum: string
  readonly baslik?: { readonly [anahtar: string]: unknown } | null
  readonly kalemler?: readonly unknown[] | null
  readonly istek_kimligi?: string | null
}

/** Çekirdeğin ihtiyacı yalnız bu tek `rpc` çağrısıdır (`SupabaseClient<Database>` bunu karşılar; testte tipli sahte verilir). */
export interface TaslakGuncelleIstemcisi {
  rpc(
    ad: 'quote_manual_taslak_guncelle',
    bagimsiz: { p_teklif: string; p_baslik: Baslik; p_kalemler: Kalem[] | null; p_beklenen_surum: string; p_istek_kimligi?: string },
  ): PromiseLike<{ data: unknown; error: { code?: string | null; message?: string | null } | null }>
}

const sayi = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const nesne = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Denetim karakteri (C0, DEL, C1) var mı: işlevin group_label kuralıyla aynı. Düzenli ifade yerine kod noktası denetimi (no-control-regex). */
function denetimKarakteriVar(v: string): boolean {
  for (let i = 0; i < v.length; i++) {
    const k = v.charCodeAt(i)
    if (k <= 0x1f || (k >= 0x7f && k <= 0x9f)) return true
  }
  return false
}

/** 'YYYY-MM-DD' gerçek bir takvim günü ve >= 2000-01-01 (işlevdeki kısıtla aynı). */
function tarihMi(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '2000-01-01') return false
  const t = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === v
}

/** Sürüm: boş olmayan METİN; olduğu gibi (kırpılmadan) geri gider. */
function surumMu(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '' && v.length <= SURUM_EN_COK
}

function baslikDogrula(ham: unknown): Baslik | null {
  if (ham === undefined || ham === null) return {}
  if (!nesne(ham)) return null
  const izinli: readonly string[] = GUNCELLENEBILIR_BASLIK_ALANLARI
  for (const anahtar of Object.keys(ham)) if (!izinli.includes(anahtar)) return null
  const cikti: Baslik = {}
  if (ham.currency !== undefined && ham.currency !== null) {
    if (typeof ham.currency !== 'string' || !(TASLAK_PARALARI as readonly string[]).includes(ham.currency)) return null
    cikti.currency = ham.currency
  }
  if (ham.gecerlilik_gun !== undefined && ham.gecerlilik_gun !== null) {
    const g = ham.gecerlilik_gun
    if (!sayi(g) || !Number.isInteger(g) || g < TASLAK_SINIRLARI.gecerlilikEnAz || g > TASLAK_SINIRLARI.gecerlilikEnCok) return null
    cikti.gecerlilik_gun = g
  }
  if (ham.teklif_turu !== undefined) {
    if (typeof ham.teklif_turu !== 'string' || !(TEKLIF_TURLERI as readonly string[]).includes(ham.teklif_turu)) return null
    cikti.teklif_turu = ham.teklif_turu
  }
  if (ham.teslim_tarihi !== undefined) {
    if (ham.teslim_tarihi !== null && !tarihMi(ham.teslim_tarihi)) return null
    cikti.teslim_tarihi = ham.teslim_tarihi
  }
  if (ham.resimleri_gizle !== undefined) {
    if (ham.resimleri_gizle !== null && typeof ham.resimleri_gizle !== 'boolean') return null
    cikti.resimleri_gizle = ham.resimleri_gizle
  }
  for (const alan of ['yetkili_id', 'proje_id', 'yer_id'] as const) {
    const v = ham[alan]
    if (v === undefined) continue
    if (v !== null && !uuidMi(v)) return null
    cikti[alan] = v
  }
  return cikti
}

function kalemlerDogrula(ham: unknown): Kalem[] | null | 'gecersiz' {
  if (ham === undefined || ham === null) return null
  if (!Array.isArray(ham) || ham.length < 1 || ham.length > TASLAK_EN_COK_KALEM) return 'gecersiz'
  const kalemler: Kalem[] = []
  for (const k of ham as unknown[]) {
    if (!nesne(k)) return 'gecersiz'
    if (!uuidMi(k.product_id)) return 'gecersiz'
    if (!sayi(k.qty) || !Number.isInteger(k.qty) || k.qty < 1 || k.qty > TASLAK_SINIRLARI.adetEnCok) return 'gecersiz'
    const kalem: Kalem = { product_id: k.product_id, qty: k.qty }
    if (k.unit_price !== undefined && k.unit_price !== null) {
      if (!sayi(k.unit_price) || k.unit_price < 0 || k.unit_price > TASLAK_SINIRLARI.fiyatEnCok || !ikiOndalik(k.unit_price)) return 'gecersiz'
      kalem.unit_price = k.unit_price
    }
    if (k.tax_rate !== undefined && k.tax_rate !== null) {
      if (!sayi(k.tax_rate) || k.tax_rate < 0 || k.tax_rate > TASLAK_SINIRLARI.kdvEnCok || !ikiOndalik(k.tax_rate)) return 'gecersiz'
      kalem.tax_rate = k.tax_rate
    }
    if (k.discount_rate !== undefined && k.discount_rate !== null && k.discount_rate !== 0) return 'gecersiz'
    if (k.note !== undefined && k.note !== null) {
      if (typeof k.note !== 'string' || k.note.length > TASLAK_SINIRLARI.notEnCok || !metinTemizMi(k.note)) return 'gecersiz'
      const n = k.note.trim()
      if (n !== '') kalem.note = n
    }
    if (k.teslim_tarihi !== undefined && k.teslim_tarihi !== null) {
      if (!tarihMi(k.teslim_tarihi)) return 'gecersiz'
      kalem.teslim_tarihi = k.teslim_tarihi
    }
    if (k.group_label !== undefined && k.group_label !== null) {
      if (typeof k.group_label !== 'string' || k.group_label.length > GRUP_ETIKETI_EN_COK || denetimKarakteriVar(k.group_label) || !metinTemizMi(k.group_label)) return 'gecersiz'
      const e = k.group_label.trim()
      if (e !== '') kalem.group_label = e
    }
    kalemler.push(kalem)
  }
  return kalemler
}

type Dogrulanmis = { p_teklif: string; p_baslik: Baslik; p_kalemler: Kalem[] | null; p_beklenen_surum: string; p_istek_kimligi?: string }

/** İşlevle AYNI sınırlar; geçersizse `null` (RPC'ye gitmez). */
export function taslakGuncelleGirdisiniDogrula(girdi: unknown): Dogrulanmis | null {
  if (!nesne(girdi)) return null
  if (!uuidMi(girdi.teklif_id)) return null
  if (!surumMu(girdi.beklenen_surum)) return null
  const baslik = baslikDogrula(girdi.baslik)
  if (baslik === null) return null
  const kalemler = kalemlerDogrula(girdi.kalemler)
  if (kalemler === 'gecersiz') return null
  const d: Dogrulanmis = { p_teklif: girdi.teklif_id, p_baslik: baslik, p_kalemler: kalemler, p_beklenen_surum: girdi.beklenen_surum }
  if (girdi.istek_kimligi !== undefined && girdi.istek_kimligi !== null) {
    if (!uuidMi(girdi.istek_kimligi)) return null
    d.p_istek_kimligi = girdi.istek_kimligi
  }
  return d
}

/** RPC hatasını istemciye giden koda çevirir; `message` bilerek okunmaz. 40P01 burada (yeniden deneme bittikten sonra) `surum-eski` sayılır. */
export function taslakGuncelleHatasiniEsle(hata: { code?: string | null; message?: string | null } | null): TaslakGuncelleHataKodu {
  switch (hata?.code ?? '') {
    case '42501':
      return 'yetkisiz'
    case '22023':
    case '22007': // geçersiz tarih metni (ör. teslim_tarihi): kullanıcı girdisi, yeniden deneme anlamsız
      return 'dogrulama'
    case 'P0002':
      return 'bulunamadi'
    case '55000':
      return 'kilitli'
    case 'PT409':
    case '40P01':
      return 'surum-eski'
    case 'PT422':
      return 'iskonto'
    default:
      return rpcHatasiniEsle(hata).kod === 'ag' ? 'ag' : 'kayit-yapilamadi'
  }
}

/**
 * Mevcut taslağı günceller. Geçersiz girdi RPC'ye GİTMEZ (`dogrulama`); dönüş sabit şekil. Başarıda `surum` dönen jsonb'den METİN olarak alınır (yoksa/boşsa `kayit-yapilamadi`).
 * 40P01'de aynı argümanlarla en çok BİR yeniden deneme; PT409'da deneme yok.
 */
export async function taslakGuncelle(supabase: TaslakGuncelleIstemcisi, girdi: unknown): Promise<TaslakGuncelleSonucu> {
  const d = taslakGuncelleGirdisiniDogrula(girdi)
  if (d === null) return { ok: false, kod: 'dogrulama' }
  try {
    let yanit = await supabase.rpc('quote_manual_taslak_guncelle', d)
    if (yanit.error?.code === '40P01') yanit = await supabase.rpc('quote_manual_taslak_guncelle', d)
    if (yanit.error) return { ok: false, kod: taslakGuncelleHatasiniEsle(yanit.error) }
    const veri = yanit.data
    if (!nesne(veri) || !surumMu(veri.surum)) return { ok: false, kod: 'kayit-yapilamadi' }
    return { ok: true, id: uuidMi(veri.teklif_id) ? veri.teklif_id : d.p_teklif, surum: veri.surum }
  } catch {
    // postgrest-js ağ kopmasında fırlatmaz; yine de fırlarsa geçici hata sayılır (ayrıntı gösterilmez).
    return { ok: false, kod: 'ag' }
  }
}

export type TaslakSurumSonucu =
  | { readonly ok: true; readonly surum: string }
  | { readonly ok: false; readonly kod: 'yetkisiz' | 'dogrulama' | 'bulunamadi' | 'ag' | 'okunamadi' }

/**
 * Teklifin güncel sürümünü (`updated_at`) METİN olarak okur; kayıt ekranı bunu `beklenen_surum` olarak geri yollar. PostgREST'in verdiği ISO metni DEĞİŞTİRİLMEZ (Date yok, kırpma yok, biçimleme yok).
 * Kiracı yalnız doğrulanmış belirteçten gelir ve AÇIKÇA süzülür (kural 12; başka kiracının teklifi `bulunamadi`). Sütun listesi dardır: yalnız `updated_at` (maliyet/gizli alan yok).
 */
export async function taslakSurumuOku(supabase: SupabaseClient<Database>, kiraciId: string | null, teklifId: unknown): Promise<TaslakSurumSonucu> {
  if (kiraciId === null || !uuidMi(kiraciId)) return { ok: false, kod: 'yetkisiz' }
  if (!uuidMi(teklifId)) return { ok: false, kod: 'dogrulama' }
  try {
    const { data, error } = await supabase.from('venthub_quotes').select('updated_at').eq('tenant_id', kiraciId).eq('id', teklifId).limit(2)
    if (error) return { ok: false, kod: error.code === '42501' ? 'yetkisiz' : rpcHatasiniEsle(error).kod === 'ag' ? 'ag' : 'okunamadi' }
    if (!Array.isArray(data) || data.length === 0) return { ok: false, kod: 'bulunamadi' }
    if (data.length !== 1) return { ok: false, kod: 'okunamadi' }
    const surum: unknown = data[0]?.updated_at
    if (!surumMu(surum)) return { ok: false, kod: 'okunamadi' }
    return { ok: true, surum }
  } catch {
    return { ok: false, kod: 'ag' }
  }
}
