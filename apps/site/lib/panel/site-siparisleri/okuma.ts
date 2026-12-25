import type { Database, Json } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { kargoFirmasi, siparisAdresi } from '@/lib/hesap/siparis'

/**
 * Panel › Site siparişleri okuma katmanı (STS-107; şartname sartname-panelsite-siparisler A6-A11, prototip PanelSite.dc.html). Servis kalıbı:
 * ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, yazma yok. Okuma yetkisi yalnız admin/super_admin'dedir (RLS, kiracı
 * politikada); `authenticated` rolünde `venthub_orders` için TABLO düzeyi SELECT yoktur, yalnız KOLON düzeyi vardır: bu yüzden `select('*')`
 * YASAK, kolon listesi açıktır ve ekranın göstermediği kolon (telefon, fatura, rıza, ödeme belirteci, ad) hiç seçilmez.
 *
 * Hata ayrıntısı (mesaj, satır içeriği) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider.
 * İşlem geçmişi yardımcı kaynaktır (admin_audit_log + order_refund_events): okunamazsa sipariş listesi yine gelir, geçmiş `null` olur
 * ("okunamadı" ile "geçmiş yok" ayrıdır).
 */

export const SIPARIS_SAYFA_SINIRI = 200
/** `.in()` adresi uzamasın diye kimlikler bu boyda gruplanır. */
const GRUP = 50
const GECMIS_SINIRI = 8

/** Seçilen kolonlar: yalnız ekranın gösterdikleri. Test bu dizgeyi sabitler. */
export const SIPARIS_KOLONLARI =
  'id, order_number, status, payment_status, payment_method, total_amount, currency, created_at, customer_email, carrier, shipping_carrier, tracking_number, shipping_tracking_number, coupon_code, coupon_discount, shipping_address, shipping_method, updated_at'
export const KALEM_KOLONLARI = 'order_id, product_name, quantity, unit_price'
export const NOT_KOLONLARI = 'order_id, note, is_internal, created_at'
export const IADE_KOLONLARI = 'order_id, amount, reason, created_at'
/** Denetim satırının `before`/`after` JSON'u TÜM sipariş kaydını (e-posta, adres...) taşır: yalnız durum alanı JSON yoluyla seçilir (veri azaltma). */
export const DENETIM_KOLONLARI = 'row_pk, at, comment, onceki:before->>status, sonra:after->>status, onceki_odeme:before->>payment_status, sonra_odeme:after->>payment_status'

export interface SiparisKalemi {
  ad: string
  adet: number
  fiyat: number
}
export interface SiparisNotu {
  tarih: string
  metin: string
}
export interface SiparisGecmisi {
  tarih: string
  once: string | null
  sonra: string | null
  /** Ödeme durumu bu kayıtta DEĞİŞTİYSE yeni değer (kısmi iade gibi sipariş durumu aynı kalan işlemler); yoksa `null`. */
  odeme: string | null
  neden: string | null
  tutar: number | null
}
export interface SiparisKaydi {
  id: string
  no: string
  durum: string
  odemeDurumu: string | null
  odemeYontemi: string | null
  toplam: number
  paraBirimi: string
  tarih: string
  eposta: string | null
  tasiyici: string | null
  takipNo: string | null
  kuponKodu: string | null
  kuponIndirimi: number | null
  adres: string | null
  teslim: string | null
  /** `updated_at` HAM metni (yazmada `p_beklenen_guncelleme` olarak aynen gider: iyimser kilit). Okunamadıysa `null` ve geçiş düğmeleri çizilir ama devre dışıdır. */
  guncelleme: string | null
  kalemler: readonly SiparisKalemi[]
  /** `null`: notlar okunamadı (sipariş yine görünür); `[]`: not yok. */
  notlar: readonly SiparisNotu[] | null
  /** `null`: geçmiş okunamadı; `[]`: geçmiş yok. En yeni üstte, en çok 8. */
  gecmis: readonly SiparisGecmisi[] | null
}

export type SiparisOkuma =
  | { durum: 'tamam'; siparisler: readonly SiparisKaydi[]; kesildi: boolean }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const bosDegil = (x: unknown): x is string => metinMi(x) && x !== ''
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'
const aday = (x: unknown): string | null => (metinMi(x) && x.trim() !== '' ? x.trim() : null)
/** Alan yoksa `undefined`/`null` olabilir; var ama tipi yanlışsa ayrıştırma bozuktur. */
const metinYaDaNull = (x: unknown): x is string | null | undefined => x === null || x === undefined || metinMi(x)
const sayiYaDaNull = (x: unknown): x is number | null | undefined => x === null || x === undefined || sayiMi(x)

/** Bozuk sipariş satırı bütün sonucu `null` yapar (yarım liste göstermeyiz). */
export function siparisleriCoz(ham: unknown): readonly Omit<SiparisKaydi, 'kalemler' | 'notlar' | 'gecmis'>[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: Omit<SiparisKaydi, 'kalemler' | 'notlar' | 'gecmis'>[] = []
  for (const s of ham as unknown[]) {
    if (!nesneMi(s)) return null
    if (!bosDegil(s.id) || !bosDegil(s.order_number) || !bosDegil(s.status) || !bosDegil(s.created_at) || !bosDegil(s.currency)) return null
    if (!sayiMi(s.total_amount)) return null
    if (!metinYaDaNull(s.payment_status) || !metinYaDaNull(s.payment_method) || !metinYaDaNull(s.customer_email)) return null
    if (!metinYaDaNull(s.carrier) || !metinYaDaNull(s.shipping_carrier) || !metinYaDaNull(s.tracking_number) || !metinYaDaNull(s.shipping_tracking_number)) return null
    if (!metinYaDaNull(s.coupon_code) || !sayiYaDaNull(s.coupon_discount) || !metinYaDaNull(s.shipping_method) || !metinYaDaNull(s.updated_at)) return null
    const a = siparisAdresi((s.shipping_address ?? null) as Json)
    sonuc.push({
      id: s.id,
      no: s.order_number,
      durum: s.status,
      odemeDurumu: aday(s.payment_status),
      odemeYontemi: aday(s.payment_method),
      toplam: s.total_amount,
      paraBirimi: s.currency,
      tarih: s.created_at,
      eposta: aday(s.customer_email),
      tasiyici: kargoFirmasi(s.carrier ?? null, s.shipping_carrier ?? null),
      takipNo: aday(s.shipping_tracking_number) ?? aday(s.tracking_number),
      kuponKodu: aday(s.coupon_code),
      kuponIndirimi: s.coupon_discount ?? null,
      adres: a === null ? null : [a.adres, a.ilce, a.il].filter((p) => p !== '').join(', '),
      teslim: aday(s.shipping_method),
      guncelleme: aday(s.updated_at),
    })
  }
  return sonuc
}

export function kalemleriCoz(ham: unknown): ReadonlyMap<string, SiparisKalemi[]> | null {
  if (!Array.isArray(ham)) return null
  const harita = new Map<string, SiparisKalemi[]>()
  for (const k of ham as unknown[]) {
    if (!nesneMi(k) || !bosDegil(k.order_id) || !bosDegil(k.product_name) || !sayiMi(k.quantity) || !sayiMi(k.unit_price)) return null
    harita.set(k.order_id, [...(harita.get(k.order_id) ?? []), { ad: k.product_name, adet: k.quantity, fiyat: k.unit_price }])
  }
  return harita
}

/** İç notlar: `is_internal === false` müşteriye görünen nottur ve burada gösterilmez. En yeni üstte. */
export function notlariCoz(ham: unknown): ReadonlyMap<string, SiparisNotu[]> | null {
  if (!Array.isArray(ham)) return null
  const sirali: { id: string; tarih: string; metin: string }[] = []
  for (const n of ham as unknown[]) {
    if (!nesneMi(n) || !bosDegil(n.order_id) || !metinMi(n.note) || !bosDegil(n.created_at)) return null
    if (n.is_internal !== null && n.is_internal !== undefined && typeof n.is_internal !== 'boolean') return null
    if (n.is_internal === false) continue
    sirali.push({ id: n.order_id, tarih: n.created_at, metin: n.note })
  }
  sirali.sort((a, b) => (a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : 0))
  const harita = new Map<string, SiparisNotu[]>()
  for (const n of sirali) harita.set(n.id, [...(harita.get(n.id) ?? []), { tarih: n.tarih, metin: n.metin }])
  return harita
}

const durumDegeri = (x: unknown): string | null => (metinMi(x) && x !== '' ? x : null)

/** Geçmiş: durum değişimi (denetim kaydı, `after.status` olanlar) + iade olayı; en yeni üstte, en çok 8. Bozuk satır `null` verir. */
export function gecmisiCoz(denetimHam: unknown, iadeHam: unknown): ReadonlyMap<string, SiparisGecmisi[]> | null {
  if (!Array.isArray(denetimHam) || !Array.isArray(iadeHam)) return null
  const hepsi: { id: string; kayit: SiparisGecmisi }[] = []
  for (const d of denetimHam as unknown[]) {
    if (!nesneMi(d) || !bosDegil(d.row_pk) || !bosDegil(d.at)) return null
    const durumSonra = durumDegeri(d.sonra)
    const durumOnce = durumDegeri(d.onceki)
    const odemeSonra = durumDegeri(d.sonra_odeme)
    const odemeDegisti = odemeSonra !== null && odemeSonra !== durumDegeri(d.onceki_odeme)
    const durumDegisti = durumSonra !== null && durumSonra !== durumOnce
    if (!durumDegisti && !odemeDegisti) continue
    const neden = aday(d.comment)
    hepsi.push({
      id: d.row_pk,
      kayit: {
        tarih: d.at,
        once: durumDegisti ? durumOnce : null,
        sonra: durumDegisti ? durumSonra : null,
        odeme: odemeDegisti ? odemeSonra : null,
        neden: neden === `status → ${durumSonra}` ? null : neden,
        tutar: null,
      },
    })
  }
  for (const i of iadeHam as unknown[]) {
    if (!nesneMi(i) || !bosDegil(i.order_id) || !bosDegil(i.created_at) || !sayiMi(i.amount) || !metinYaDaNull(i.reason)) return null
    hepsi.push({ id: i.order_id, kayit: { tarih: i.created_at, once: null, sonra: null, odeme: null, neden: aday(i.reason), tutar: i.amount } })
  }
  hepsi.sort((a, b) => (a.kayit.tarih < b.kayit.tarih ? 1 : a.kayit.tarih > b.kayit.tarih ? -1 : 0))
  const harita = new Map<string, SiparisGecmisi[]>()
  for (const h of hepsi) {
    const liste = harita.get(h.id) ?? []
    if (liste.length < GECMIS_SINIRI) harita.set(h.id, [...liste, h.kayit])
  }
  return harita
}

function gruplar(kimlikler: readonly string[]): string[][] {
  const sonuc: string[][] = []
  for (let i = 0; i < kimlikler.length; i += GRUP) sonuc.push(kimlikler.slice(i, i + GRUP))
  return sonuc
}

interface Yanit {
  data: unknown
  error: unknown
}

/** PostgREST tek yanıtta en çok bu kadar satır verir; tam bu kadar gelirse yanıt KESİLMİŞ olabilir. */
export const YANIT_SATIR_SINIRI = 1000

/**
 * Bir grubun yanıtı sınıra dayandıysa grup ikiye bölünüp yeniden okunur (sessiz kesilme olmasın). Tek kimlikte de sınıra dayanırsa
 * eksik veriyi tam gibi göstermemek için hata döner (`olculemedi`/`null`).
 */
async function grubuOku(grup: string[], oku: (grup: string[]) => PromiseLike<Yanit>): Promise<{ data: unknown[] } | { error: unknown }> {
  const y = await oku(grup)
  if (y.error) return { error: y.error }
  if (!Array.isArray(y.data)) return { error: new Error('biçim') }
  if (y.data.length < YANIT_SATIR_SINIRI) return { data: y.data as unknown[] }
  if (grup.length <= 1) return { error: new Error('kesildi') }
  const orta = Math.ceil(grup.length / 2)
  const [sol, sag] = await Promise.all([grubuOku(grup.slice(0, orta), oku), grubuOku(grup.slice(orta), oku)])
  if ('error' in sol) return sol
  if ('error' in sag) return sag
  return { data: [...sol.data, ...sag.data] }
}

async function grupluOku(kimlikler: readonly string[], oku: (grup: string[]) => PromiseLike<Yanit>): Promise<{ data: unknown[] } | { error: unknown }> {
  const yanitlar = await Promise.all(gruplar(kimlikler).map((g) => grubuOku(g, oku)))
  const toplam: unknown[] = []
  for (const y of yanitlar) {
    if ('error' in y) return y
    toplam.push(...y.data)
  }
  return { data: toplam }
}

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`). Beş tablonun HEPSİNDE `tenant_id` kolonu vardır (şema tipi, 25 Aralık 2026); her sorguda AÇIKÇA
 * `.eq('tenant_id', kiraciId)` bulunur (STS-124; RLS ikinci kat, tek kat değil). Alt kayıtlar ayrıca süzülmüş sipariş kimliklerine (`.in`) bağlıdır. Kiracı yoksa sorgu ATILMAZ, `yetkisiz` döner.
 */
export async function siparisleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<SiparisOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const ana = await supabase.from('venthub_orders').select(SIPARIS_KOLONLARI).eq('tenant_id', kiraciId).order('created_at', { ascending: false }).limit(SIPARIS_SAYFA_SINIRI + 1)
    if (yetkisizMi(ana.error)) return { durum: 'yetkisiz' }
    if (ana.error) return { durum: 'olculemedi' }
    const tum = siparisleriCoz(ana.data)
    if (tum === null) return { durum: 'olculemedi' }
    const kesildi = tum.length > SIPARIS_SAYFA_SINIRI
    const siparisler = tum.slice(0, SIPARIS_SAYFA_SINIRI)
    if (siparisler.length === 0) return { durum: 'tamam', siparisler: [], kesildi: false }
    const kimlikler = siparisler.map((s) => s.id)

    const [kalem, not, iade, denetim] = await Promise.all([
      grupluOku(kimlikler, (g) => supabase.from('venthub_order_items').select(KALEM_KOLONLARI).eq('tenant_id', kiraciId).in('order_id', g)),
      grupluOku(kimlikler, (g) => supabase.from('order_notes').select(NOT_KOLONLARI).eq('tenant_id', kiraciId).in('order_id', g)),
      grupluOku(kimlikler, (g) => supabase.from('order_refund_events').select(IADE_KOLONLARI).eq('tenant_id', kiraciId).in('order_id', g)),
      grupluOku(kimlikler, (g) => supabase.from('admin_audit_log').select(DENETIM_KOLONLARI).eq('tenant_id', kiraciId).eq('table_name', 'venthub_orders').in('row_pk', g)),
    ])
    for (const k of [kalem, not]) if ('error' in k && yetkisizMi(k.error)) return { durum: 'yetkisiz' }
    if ('error' in kalem) return { durum: 'olculemedi' }
    const kalemler = kalemleriCoz(kalem.data)
    if (kalemler === null) return { durum: 'olculemedi' }
    // Notlar yardımcı bölümdür: okunamaz ya da bozuk satır içerirse yalnız o bölüm "okunamadı" olur, sipariş listesi kapanmaz.
    const notlar = 'error' in not ? null : notlariCoz(not.data)
    const gecmis = 'error' in iade || 'error' in denetim ? null : gecmisiCoz(denetim.data, iade.data)

    return {
      durum: 'tamam',
      kesildi,
      siparisler: siparisler.map((s) => ({
        ...s,
        kalemler: kalemler.get(s.id) ?? [],
        notlar: notlar === null ? null : (notlar.get(s.id) ?? []),
        gecmis: gecmis === null ? null : (gecmis.get(s.id) ?? []),
      })),
    }
  } catch {
    return { durum: 'olculemedi' }
  }
}
