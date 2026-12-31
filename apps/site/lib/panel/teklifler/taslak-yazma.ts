import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'

/**
 * Panel › Satış › Teklifler "Yeni teklif" yazma çekirdeği (STS-130 PR-C, SAYFADAN BAĞIMSIZ KISIM; ekran ve rota TASARIM şartnamesi + kabulü ile).
 * DI'lı ve çerezsiz: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok. Yazma YALNIZ canlı işlevledir: `quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb) returns uuid`
 * (kapı işlevin içinde: `erp_yetki_alan_k('teklif','ekle')`, kiracı canlı profilden, ürün aynı kiracıda ve silinmemiş, açan YALNIZ denetim satırında aktör olarak durur (sorumlu ataması yazılmaz; atamayı yalnız quote_sorumlu_ata yapar), denetim aynı işlemde). Burada ek yetki KARARI yoktur;
 * bu çekirdek girdiyi işlevle AYNI sınırlarda doğrular (geçersiz girdi RPC'ye gitmez) ve yanıtı sabit koda çevirir.
 *
 * SIZINTI KURALI: istemciye yalnız `kod` (ve başarıda teklif kimliği) gider; RPC iletisi ve SQL ayrıntısı gitmez. Hata eşlemesi:
 *  - 42501 'yetkisiz'        → `yetkisiz` (teklif alanında 'ekle' yok ya da oturumda kiracı yok)
 *  - 22023                   → `dogrulama` (işlev girdiyi reddetti: ürün bu kiracıda yok/silinmiş/arşivli, sınır aşıldı; kullanıcı düzeltebilir)
 *  - ağ, zaman aşımı, kodsuz → `ag`; başka → `kayit-yapilamadi`.
 * Taslak numarasızdır ve müşteriye ileti GİTMEZ (tetik/işlev/Edge süzgeci, PR-B). Kalem tutarı (`line_total`) işlevce NULL bırakılır; belge hesabı PR-C ekranında.
 */

export const TASLAK_EN_COK_KALEM = 50
/** İşlevin sınırları TEK yerde: ekran formu da (alan hataları) buradan okur, ikinci kopya yazılmaz. */
export const TASLAK_SINIRLARI = { adEnCok: 200, epostaEnCok: 254, telefonEnCok: 40, adetEnCok: 9999, fiyatEnCok: 9999999999.99, kdvEnCok: 100, notEnCok: 500 } as const
export const TASLAK_EPOSTA = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EPOSTA = TASLAK_EPOSTA

export type TaslakHataKodu = 'yetkisiz' | 'dogrulama' | 'ag' | 'kayit-yapilamadi'
export type TaslakSonucu = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly kod: TaslakHataKodu }

export interface TaslakKalemi {
  readonly product_id: string
  readonly qty: number
  readonly unit_price?: number | null
  readonly tax_rate?: number | null
  readonly note?: string | null
}

export interface TaslakIstegi {
  readonly contact_name: string
  readonly contact_email: string
  readonly contact_phone: string
  readonly currency?: string | null
  readonly kalemler: readonly TaslakKalemi[]
}

type Baslik = { [anahtar: string]: string }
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

/** Denetim karakteri (C0, DEL, C1) içeriyor mu: işlevdeki `[[:cntrl:]]` reddinin karşılığı (kod noktası taraması). */
const denetimVar = (s: string): boolean => {
  for (let i = 0; i < s.length; i += 1) {
    const k = s.charCodeAt(i)
    if (k <= 0x1f || (k >= 0x7f && k <= 0x9f)) return true
  }
  return false
}
const metin = (v: unknown, en: number): v is string => typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= en && !denetimVar(v.trim())
const sayi = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export const ikiOndalik = (v: number): boolean => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6

type Dogrulanmis = { p_baslik: Baslik; p_kalemler: Kalem[] }

/** İşlevle AYNI sınırlar: ad 1..200, e-posta ≤254, telefon 1..40, para 3 büyük harf, kalem 1..50, qty 1..9999 tamsayı, fiyat 0..9999999999.99 (≤2 ondalık), KDV 0..100, not ≤500; iskonto bu çekirdekte YOK (işlev yalnız 0 kabul eder). */
export function taslakIsteginiDogrula(girdi: unknown): Dogrulanmis | null {
  if (typeof girdi !== 'object' || girdi === null) return null
  const g = girdi as Record<string, unknown>
  if (!metin(g.contact_name, TASLAK_SINIRLARI.adEnCok) || !metin(g.contact_phone, TASLAK_SINIRLARI.telefonEnCok)) return null
  if (typeof g.contact_email !== 'string' || g.contact_email.trim().length > TASLAK_SINIRLARI.epostaEnCok || !EPOSTA.test(g.contact_email.trim())) return null
  const baslik: Baslik = { contact_name: g.contact_name.trim(), contact_email: g.contact_email.trim(), contact_phone: g.contact_phone.trim() }
  if (g.currency !== undefined && g.currency !== null) {
    if (typeof g.currency !== 'string' || !/^[A-Z]{3}$/.test(g.currency)) return null
    baslik.currency = g.currency
  }
  if (!Array.isArray(g.kalemler) || g.kalemler.length < 1 || g.kalemler.length > TASLAK_EN_COK_KALEM) return null
  const kalemler: Kalem[] = []
  for (const k of g.kalemler as unknown[]) {
    if (typeof k !== 'object' || k === null) return null
    const x = k as Record<string, unknown>
    if (typeof x.product_id !== 'string' || !UUID.test(x.product_id)) return null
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
    if (x.note !== undefined && x.note !== null) {
      if (typeof x.note !== 'string' || x.note.length > TASLAK_SINIRLARI.notEnCok) return null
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
    if (typeof yanit.data !== 'string' || !UUID.test(yanit.data)) return { ok: false, kod: 'kayit-yapilamadi' }
    return { ok: true, id: yanit.data }
  } catch {
    // postgrest-js ağ kopmasında fırlatmaz; yine de fırlarsa geçici hata sayılır (ayrıntı gösterilmez).
    return { ok: false, kod: 'ag' }
  }
}
