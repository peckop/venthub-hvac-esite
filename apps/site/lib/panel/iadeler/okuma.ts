import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Site › İadeler okuma katmanı (şartname sartname-panelsite-iade-kupon-uye-sepet IA-1..IA-7, prototip PanelSite.dc.html). Kalıp site-siparisleri/okuma.ts:
 * ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, yazma yok. Okuma RLS ile kiracı + (sahip VEYA yönetici) sınırlıdır.
 *
 * `authenticated` rolünde `venthub_returns` için TABLO düzeyi SELECT yoktur, yalnız KOLON düzeyi vardır ve iki kolon OKUNAMAZ
 * (canlı şemadan ölçüldü, has_column_privilege, 25 Aralık 2026): `refund_amount` ve `admin_notes`. Bu yüzden `select('*')` YASAK, kolon
 * listesi açıktır; iade tutarı ve iç not bu ekranda yoktur (kolon yetkisi ayrı, Recep onaylı bir iştir). `user_id` seçilmez ve gösterilmez.
 *
 * Hata ayrıntısı (mesaj, satır içeriği) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider. Sipariş (no, e-posta)
 * yardımcı kaynaktır: okunamazsa iade listesi yine gelir ve yalnız o iadelerin sipariş bilgisi `siparisOkunamadi` olur.
 */

export const IADE_SAYFA_SINIRI = 200
/** `.in()` adresi uzamasın diye sipariş kimlikleri bu boyda gruplanır. */
const GRUP = 50

/** Seçilen kolonlar: yalnız ekranın gösterdikleri; `refund_amount`/`admin_notes` okunamaz, `user_id` gösterilmez. Test bu dizgeyi sabitler. */
export const IADE_KOLONLARI = 'id, order_id, status, reason, description, requested_at, approved_at, processed_at, completed_at'
export const SIPARIS_KOLONLARI = 'id, order_number, customer_email'

export interface IadeKaydi {
  id: string
  siparisId: string
  durum: string
  neden: string
  aciklama: string | null
  talepTarihi: string
  onayTarihi: string | null
  islemTarihi: string | null
  tamamTarihi: string | null
  /** Siparişin numarası; sipariş okunamadıysa ya da bulunamadıysa `null`. */
  siparisNo: string | null
  eposta: string | null
  /** `true`: sipariş bilgisi okunamadı (RLS ya da hata). "Sipariş yok" ile ayrıdır. */
  siparisOkunamadi: boolean
}

export type IadeOkuma = { durum: 'tamam'; iadeler: readonly IadeKaydi[]; kesildi: boolean } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

type Cozulen = Omit<IadeKaydi, 'siparisNo' | 'eposta' | 'siparisOkunamadi'>

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const bosDegil = (x: unknown): x is string => metinMi(x) && x !== ''
const metinYaDaNull = (x: unknown): x is string | null | undefined => x === null || x === undefined || metinMi(x)
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'
const aday = (x: unknown): string | null => (metinMi(x) && x.trim() !== '' ? x.trim() : null)

/** Bozuk iade satırı bütün sonucu `null` yapar (yarım liste göstermeyiz). */
export function iadeleriCoz(ham: unknown): readonly Cozulen[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: Cozulen[] = []
  for (const r of ham as unknown[]) {
    if (!nesneMi(r)) return null
    if (!bosDegil(r.id) || !bosDegil(r.order_id) || !bosDegil(r.status) || !bosDegil(r.requested_at)) return null
    if (!metinMi(r.reason) || !metinYaDaNull(r.description)) return null
    if (!metinYaDaNull(r.approved_at) || !metinYaDaNull(r.processed_at) || !metinYaDaNull(r.completed_at)) return null
    sonuc.push({
      id: r.id,
      siparisId: r.order_id,
      durum: r.status,
      neden: r.reason.trim(),
      aciklama: aday(r.description),
      talepTarihi: r.requested_at,
      onayTarihi: aday(r.approved_at),
      islemTarihi: aday(r.processed_at),
      tamamTarihi: aday(r.completed_at),
    })
  }
  return sonuc
}

export interface SiparisBilgisi {
  no: string
  eposta: string | null
}

/** Sipariş satırı bozuksa `null` (yalnız bu yardımcı bölüm okunamadı olur; iade listesi düşmez). */
export function siparisleriCoz(ham: unknown): ReadonlyMap<string, SiparisBilgisi> | null {
  if (!Array.isArray(ham)) return null
  const harita = new Map<string, SiparisBilgisi>()
  for (const s of ham as unknown[]) {
    if (!nesneMi(s) || !bosDegil(s.id) || !bosDegil(s.order_number) || !metinYaDaNull(s.customer_email)) return null
    harita.set(s.id, { no: s.order_number, eposta: aday(s.customer_email) })
  }
  return harita
}

function gruplar(kimlikler: readonly string[]): string[][] {
  const sonuc: string[][] = []
  for (let i = 0; i < kimlikler.length; i += GRUP) sonuc.push(kimlikler.slice(i, i + GRUP))
  return sonuc
}

async function siparisleriOku(supabase: SupabaseClient<Database>, kimlikler: readonly string[]): Promise<ReadonlyMap<string, SiparisBilgisi> | null> {
  const yanitlar = await Promise.all(gruplar(kimlikler).map((g) => supabase.from('venthub_orders').select(SIPARIS_KOLONLARI).in('id', g)))
  const toplam: unknown[] = []
  for (const y of yanitlar) {
    if (y.error || !Array.isArray(y.data)) return null
    toplam.push(...(y.data as unknown[]))
  }
  return siparisleriCoz(toplam)
}

export async function iadeleriOku(supabase: SupabaseClient<Database>): Promise<IadeOkuma> {
  try {
    const ana = await supabase.from('venthub_returns').select(IADE_KOLONLARI).order('requested_at', { ascending: false }).limit(IADE_SAYFA_SINIRI + 1)
    if (yetkisizMi(ana.error)) return { durum: 'yetkisiz' }
    if (ana.error) return { durum: 'olculemedi' }
    const tum = iadeleriCoz(ana.data)
    if (tum === null) return { durum: 'olculemedi' }
    const kesildi = tum.length > IADE_SAYFA_SINIRI
    const iadeler = tum.slice(0, IADE_SAYFA_SINIRI)
    if (iadeler.length === 0) return { durum: 'tamam', iadeler: [], kesildi: false }

    const siparisler = await siparisleriOku(supabase, [...new Set(iadeler.map((i) => i.siparisId))])
    return {
      durum: 'tamam',
      kesildi,
      iadeler: iadeler.map((i) => {
        const s = siparisler?.get(i.siparisId)
        return { ...i, siparisNo: s?.no ?? null, eposta: s?.eposta ?? null, siparisOkunamadi: siparisler === null }
      }),
    }
  } catch {
    return { durum: 'olculemedi' }
  }
}
