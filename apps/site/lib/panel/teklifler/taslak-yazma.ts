import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'

/**
 * Panel › Satış › Teklifler "Yeni teklif" yazma çekirdeği (STS-130 PR-C, STS-169 parça A; SAYFADAN BAĞIMSIZ KISIM).
 * DI'lı ve çerezsiz: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok. Yazma YALNIZ canlı işlevledir: `quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb) returns uuid`
 * (kapı işlevin içinde: `erp_yetki_alan_k('teklif','ekle')`, kiracı canlı profilden, cari/ürün aynı kiracıda, denetim aynı işlemde). Burada ek yetki KARARI yoktur;
 * bu çekirdek girdiyi işlevle AYNI sınırlarda doğrular (geçersiz girdi RPC'ye gitmez) ve yanıtı sabit koda çevirir.
 *
 * MÜŞTERİ = KAYITLI CARİ (karar OPS 12-31): başlıkta `cari_id` ZORUNLU; serbest ad/e-posta/telefon (`contact_*`) GİTMEZ. Başlık alanları:
 * `cari_id`, `yetkili_id`, `proje_id`, `yer_id`, `teklif_turu`, `gecerlilik_gun` (1..365), `currency`, `sorumlu_id` (hepsi parça B işlevinde; kiracı ve açan istemciden GELMEZ).
 * Kalem: `product_id`, `qty`, `unit_price`, `tax_rate`, `note`; `discount_rate` YALNIZ 0'dır (0'dan büyük iskonto işlevce reddedilir: çekirdek de RPC'ye göndermez, `dogrulama`; 0 ise hiç yollanmaz).
 *
 * SIZINTI KURALI: istemciye yalnız `kod` (ve başarıda teklif kimliği) gider; RPC iletisi ve SQL ayrıntısı gitmez. Hata eşlemesi:
 *  - 42501 'yetkisiz'        → `yetkisiz` (teklif alanında 'ekle' yok ya da oturumda kiracı yok)
 *  - 22023                   → `dogrulama` (işlev girdiyi reddetti: cari/ürün bu kiracıda yok, sınır aşıldı; kullanıcı düzeltebilir)
 *  - ağ, zaman aşımı, kodsuz → `ag`; başka → `kayit-yapilamadi`.
 * Taslak numarasızdır ve müşteriye ileti GİTMEZ (tetik/işlev/Edge süzgeci, PR-B). Kalem tutarı (`line_total`) işlevce NULL bırakılır; belge hesabı ekranda.
 */

export const TASLAK_EN_COK_KALEM = 50
/** İşlevin sınırları TEK yerde: ekran formu da (alan hataları) buradan okur, ikinci kopya yazılmaz. */
export const TASLAK_SINIRLARI = { adetEnCok: 9999, fiyatEnCok: 9999999999.99, kdvEnCok: 100, notEnCok: 500, gecerlilikEnAz: 1, gecerlilikEnCok: 365 } as const
/** İşlevin kabul ettiği teklif türleri ve para birimleri (ekran seçicileri de bunlardan çizilir). */
export const TEKLIF_TURLERI = ['satis', 'servis', 'bakim', 'kesif'] as const
export type TeklifTuru = (typeof TEKLIF_TURLERI)[number]
export const TASLAK_PARALARI = ['TRY', 'USD', 'EUR'] as const
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const uuidMi = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

/** Postgres metni NUL kabul etmez, jsonb eşsiz (yarım) vekil kod birimini reddeder: ikisi de RPC'de 22P05/22P02 ile patlardı, burada RPC'den ÖNCE reddedilir. */
export function metinTemizMi(v: string): boolean {
  for (let i = 0; i < v.length; i++) {
    const k = v.charCodeAt(i)
    if (k === 0) return false
    if (k >= 0xd800 && k <= 0xdbff) {
      const s = v.charCodeAt(i + 1)
      if (!(s >= 0xdc00 && s <= 0xdfff)) return false
      i += 1
    } else if (k >= 0xdc00 && k <= 0xdfff) return false
  }
  return true
}

export type TaslakHataKodu = 'yetkisiz' | 'dogrulama' | 'ag' | 'kayit-yapilamadi'
export type TaslakSonucu = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly kod: TaslakHataKodu }

export interface TaslakKalemi {
  readonly product_id: string
  readonly qty: number
  readonly unit_price?: number | null
  readonly tax_rate?: number | null
  readonly note?: string | null
  /** Yalnız 0 (ya da yok) geçerlidir. */
  readonly discount_rate?: number | null
}

export interface TaslakIstegi {
  readonly cari_id: string
  readonly yetkili_id?: string | null
  readonly proje_id?: string | null
  readonly yer_id?: string | null
  readonly teklif_turu: TeklifTuru
  readonly gecerlilik_gun: number
  readonly currency: string
  readonly sorumlu_id?: string | null
  readonly kalemler: readonly TaslakKalemi[]
}

type Baslik = { [anahtar: string]: string | number }
type Kalem = { [anahtar: string]: string | number }

/** Çekirdeğin ihtiyacı yalnız bu tek `rpc` çağrısıdır (`SupabaseClient<Database>` bunu karşılar; testte tipli sahte verilir). */
export interface TaslakIstemcisi {
  rpc(
    ad: 'quote_manual_taslak_olustur',
    bagimsiz: { p_baslik: Baslik; p_kalemler: Kalem[] },
  ): PromiseLike<{ data: unknown; error: { code?: string | null; message?: string | null } | null }>
}

/** RPC hatasını istemciye giden koda çevirir; `message` bilerek okunmaz. */
export function taslakHatasiniEsle(hata: { code?: string | null; message?: string | null } | null): TaslakHataKodu {
  if (hata?.code === '42501') return 'yetkisiz'
  if (hata?.code === '22023') return 'dogrulama'
  const e = rpcHatasiniEsle(hata)
  return e.kod === 'ag' ? 'ag' : 'kayit-yapilamadi'
}

const sayi = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export const ikiOndalik = (v: number): boolean => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6

type Dogrulanmis = { p_baslik: Baslik; p_kalemler: Kalem[] }

/** İsteğe bağlı kimlik alanı: yok/null/boş yazı → atlanır; UUID değilse geçersiz (false). */
function istegeBagliKimlik(g: Record<string, unknown>, alan: string, baslik: Baslik): boolean {
  const v = g[alan]
  if (v === undefined || v === null || v === '') return true
  if (!uuidMi(v)) return false
  baslik[alan] = v
  return true
}

/**
 * İşlevle AYNI sınırlar: cari UUID (zorunlu), yetkili/proje/yer/sorumlu UUID (isteğe bağlı), tür dört değerden biri, geçerlilik 1..365 tamsayı gün, para üç değerden biri,
 * kalem 1..50, qty 1..9999 tamsayı, fiyat 0..9999999999.99 (≤2 ondalık), KDV 0..100, not ≤500, iskonto yalnız 0.
 */
export function taslakIsteginiDogrula(girdi: unknown): Dogrulanmis | null {
  if (typeof girdi !== 'object' || girdi === null) return null
  const g = girdi as Record<string, unknown>
  if (!uuidMi(g.cari_id)) return null
  const baslik: Baslik = { cari_id: g.cari_id }
  for (const alan of ['yetkili_id', 'proje_id', 'yer_id', 'sorumlu_id']) if (!istegeBagliKimlik(g, alan, baslik)) return null
  if (typeof g.teklif_turu !== 'string' || !(TEKLIF_TURLERI as readonly string[]).includes(g.teklif_turu)) return null
  baslik.teklif_turu = g.teklif_turu
  if (!sayi(g.gecerlilik_gun) || !Number.isInteger(g.gecerlilik_gun) || g.gecerlilik_gun < TASLAK_SINIRLARI.gecerlilikEnAz || g.gecerlilik_gun > TASLAK_SINIRLARI.gecerlilikEnCok) return null
  baslik.gecerlilik_gun = g.gecerlilik_gun
  if (typeof g.currency !== 'string' || !(TASLAK_PARALARI as readonly string[]).includes(g.currency)) return null
  baslik.currency = g.currency
  if (!Array.isArray(g.kalemler) || g.kalemler.length < 1 || g.kalemler.length > TASLAK_EN_COK_KALEM) return null
  const kalemler: Kalem[] = []
  for (const k of g.kalemler as unknown[]) {
    if (typeof k !== 'object' || k === null) return null
    const x = k as Record<string, unknown>
    if (!uuidMi(x.product_id)) return null
    if (!sayi(x.qty) || !Number.isInteger(x.qty) || x.qty < 1 || x.qty > TASLAK_SINIRLARI.adetEnCok) return null
    const kalem: Kalem = { product_id: x.product_id, qty: x.qty }
    if (x.unit_price !== undefined && x.unit_price !== null) {
      if (!sayi(x.unit_price) || x.unit_price < 0 || x.unit_price > TASLAK_SINIRLARI.fiyatEnCok || !ikiOndalik(x.unit_price)) return null
      kalem.unit_price = x.unit_price
    }
    if (x.tax_rate !== undefined && x.tax_rate !== null) {
      if (!sayi(x.tax_rate) || x.tax_rate < 0 || x.tax_rate > TASLAK_SINIRLARI.kdvEnCok || !ikiOndalik(x.tax_rate)) return null
      kalem.tax_rate = x.tax_rate
    }
    if (x.discount_rate !== undefined && x.discount_rate !== null && x.discount_rate !== 0) return null
    if (x.note !== undefined && x.note !== null) {
      if (typeof x.note !== 'string' || x.note.length > TASLAK_SINIRLARI.notEnCok || !metinTemizMi(x.note)) return null
      const n = x.note.trim()
      if (n !== '') kalem.note = n
    }
    kalemler.push(kalem)
  }
  return { p_baslik: baslik, p_kalemler: kalemler }
}

/** Elle teklif taslağı açar. Geçersiz girdi RPC'ye GİTMEZ (`dogrulama`); dönüş sabit şekil. */
export async function manuelTaslakAc(supabase: TaslakIstemcisi, girdi: unknown): Promise<TaslakSonucu> {
  const d = taslakIsteginiDogrula(girdi)
  if (d === null) return { ok: false, kod: 'dogrulama' }
  try {
    const yanit = await supabase.rpc('quote_manual_taslak_olustur', d)
    if (yanit.error) return { ok: false, kod: taslakHatasiniEsle(yanit.error) }
    if (!uuidMi(yanit.data)) return { ok: false, kod: 'kayit-yapilamadi' }
    return { ok: true, id: yanit.data }
  } catch {
    // postgrest-js ağ kopmasında fırlatmaz; yine de fırlarsa geçici hata sayılır (ayrıntı gösterilmez).
    return { ok: false, kod: 'ag' }
  }
}
