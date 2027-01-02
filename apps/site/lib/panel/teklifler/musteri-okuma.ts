import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Teklifler › Yeni teklif: müşteri bağlamı okumaları (STS-169 parça A; karar OPS 12-31: müşteri = KAYITLI CARİ, serbest müşteri formu yok).
 * Cari, cari yetkilisi, proje, yer ve döviz kuru CANLI veriden RLS ile okunur. Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok; kiracı yalnız
 * doğrulanmış belirteçten gelir ve her okumada AÇIKÇA süzülür (kural 12). Seçilen sütunlar AÇIKTIR (`*` yok): cari mali alanları (vergi no, finans) bu yoldan çıkmaz.
 * Hata ya da SQL ayrıntısı istemciye gitmez: yalnız `durum` kodu (`yetkisiz` | `olculemedi`); kayıt yoksa `tamam` ve boş liste (ayrı durum).
 */
export const CARI_SINIRI = 500
export const PROJE_SINIRI = 200
export const YER_SINIRI = 200
export const YETKILI_SINIRI = 100

export type Okuma<T> = { readonly durum: 'tamam'; readonly veri: T } | { readonly durum: 'yetkisiz' } | { readonly durum: 'olculemedi' }

export interface CariOzeti {
  readonly id: string
  readonly kod: string
  readonly unvan: string
  readonly para: string
  /** Cari uyarısı (varsa); seçildiğinde ekranda gösterilir. */
  readonly uyari: string | null
}
export interface YetkiliOzeti {
  readonly id: string
  readonly ad: string
  readonly unvan: string
  readonly birincil: boolean
}
export interface ProjeOzeti {
  readonly id: string
  readonly kod: string
  readonly ad: string
}
export interface YerOzeti {
  readonly id: string
  readonly kod: string
  readonly ad: string
}
/** Kur: 1 birim yabancı paranın TL karşılığı (`currency_rates.rate`, base TRY; `spread_pct` OKUNMAZ, `pricing-standard.md` §2). Bulunamayan para `null`. */
export type KurTablosu = Readonly<Record<'USD' | 'EUR', number | null>>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const metinMi = (v: unknown): v is string => typeof v === 'string'
const hata = (kod: string | undefined): { readonly durum: 'yetkisiz' } | { readonly durum: 'olculemedi' } => (kod === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' })
const kiraciGecerli = (k: string | null): k is string => k !== null && UUID.test(k)

/** Etkin (pasif olmayan) cariler, ünvana göre; seçici bunlardan kurulur. */
export async function carileriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<Okuma<readonly CariOzeti[]>> {
  if (!kiraciGecerli(kiraciId)) return { durum: 'yetkisiz' }
  try {
    const { data, error } = await supabase.from('cari').select('id, kod, unvan, para, uyari').eq('tenant_id', kiraciId).eq('pasif', false).order('unvan', { ascending: true }).limit(CARI_SINIRI)
    if (error) return hata(error.code)
    const veri: CariOzeti[] = []
    for (const s of data ?? []) {
      if (!UUID.test(s.id) || !metinMi(s.unvan) || s.unvan.trim() === '') continue
      veri.push({ id: s.id, kod: metinMi(s.kod) ? s.kod : '', unvan: s.unvan.trim(), para: metinMi(s.para) && /^[A-Z]{3}$/.test(s.para) ? s.para : 'TRY', uyari: metinMi(s.uyari) && s.uyari.trim() !== '' ? s.uyari.trim() : null })
    }
    return { durum: 'tamam', veri }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Bir carinin yetkilileri (birincil önce). Geçersiz cari kimliği ağa çıkmaz. */
export async function yetkilileriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, cariId: unknown): Promise<Okuma<readonly YetkiliOzeti[]>> {
  if (!kiraciGecerli(kiraciId)) return { durum: 'yetkisiz' }
  if (typeof cariId !== 'string' || !UUID.test(cariId)) return { durum: 'tamam', veri: [] }
  try {
    const { data, error } = await supabase.from('cari_yetkili').select('id, ad, unvan, birincil').eq('tenant_id', kiraciId).eq('cari_id', cariId).order('birincil', { ascending: false }).order('ad', { ascending: true }).limit(YETKILI_SINIRI)
    if (error) return hata(error.code)
    const veri: YetkiliOzeti[] = []
    for (const s of data ?? []) {
      const ad = metinMi(s.ad) ? s.ad.trim() : ''
      if (!UUID.test(s.id) || ad === '') continue
      veri.push({ id: s.id, ad, unvan: metinMi(s.unvan) ? s.unvan.trim() : '', birincil: s.birincil === true })
    }
    return { durum: 'tamam', veri }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Projeler (yeniden eskiye kod sırası). Şemada proje–cari bağı YOKTUR: liste müşteriye göre süzülmez (rapor: veri tarafı eksik). */
export async function projeleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<Okuma<readonly ProjeOzeti[]>> {
  if (!kiraciGecerli(kiraciId)) return { durum: 'yetkisiz' }
  try {
    const { data, error } = await supabase.from('proje').select('id, kod, ad').eq('tenant_id', kiraciId).order('kod', { ascending: false }).limit(PROJE_SINIRI)
    if (error) return hata(error.code)
    const veri: ProjeOzeti[] = []
    for (const s of data ?? []) if (UUID.test(s.id) && metinMi(s.ad) && s.ad.trim() !== '') veri.push({ id: s.id, kod: metinMi(s.kod) ? s.kod : '', ad: s.ad.trim() })
    return { durum: 'tamam', veri }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Yerler: proje verilirse YALNIZ o projenin yerleri (`proje_yer`), verilmezse kiracının yerleri. */
export async function yerleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, projeId: unknown): Promise<Okuma<readonly YerOzeti[]>> {
  if (!kiraciGecerli(kiraciId)) return { durum: 'yetkisiz' }
  try {
    let kimlikler: string[] | null = null
    if (projeId !== undefined && projeId !== null && projeId !== '') {
      if (typeof projeId !== 'string' || !UUID.test(projeId)) return { durum: 'tamam', veri: [] }
      const bag = await supabase.from('proje_yer').select('yer_id').eq('tenant_id', kiraciId).eq('proje_id', projeId).limit(YER_SINIRI)
      if (bag.error) return hata(bag.error.code)
      kimlikler = (bag.data ?? []).map((b) => b.yer_id).filter((x) => UUID.test(x))
      if (kimlikler.length === 0) return { durum: 'tamam', veri: [] }
    }
    let sorgu = supabase.from('yer').select('id, kod, ad').eq('tenant_id', kiraciId)
    if (kimlikler !== null) sorgu = sorgu.in('id', kimlikler)
    const { data, error } = await sorgu.order('ad', { ascending: true }).limit(YER_SINIRI)
    if (error) return hata(error.code)
    const veri: YerOzeti[] = []
    for (const s of data ?? []) if (UUID.test(s.id) && metinMi(s.ad) && s.ad.trim() !== '') veri.push({ id: s.id, kod: metinMi(s.kod) ? s.kod : '', ad: s.ad.trim() })
    return { durum: 'tamam', veri }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Her yabancı para için bugüne kadarki EN SON kur (`resolveFxRate` ile aynı kural: base TRY, `effective_date <= bugün`, yeniden eskiye). `bugun`: YYYY-MM-DD. */
export async function kurlariOku(supabase: SupabaseClient<Database>, kiraciId: string | null, bugun: string): Promise<Okuma<KurTablosu>> {
  if (!kiraciGecerli(kiraciId)) return { durum: 'yetkisiz' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bugun)) return { durum: 'olculemedi' }
  try {
    const { data, error } = await supabase.from('currency_rates').select('quote_ccy, rate, effective_date, fetched_at').eq('tenant_id', kiraciId).eq('base_ccy', 'TRY').in('quote_ccy', ['USD', 'EUR']).lte('effective_date', bugun).order('effective_date', { ascending: false }).order('fetched_at', { ascending: false }).limit(20)
    if (error) return hata(error.code)
    const kur: { USD: number | null; EUR: number | null } = { USD: null, EUR: null }
    for (const s of data ?? []) {
      const para = typeof s.quote_ccy === 'string' ? s.quote_ccy.trim() : ''
      const oran = Number(s.rate)
      if ((para === 'USD' || para === 'EUR') && kur[para] === null && Number.isFinite(oran) && oran > 0) kur[para] = oran
    }
    return { durum: 'tamam', veri: kur }
  } catch {
    return { durum: 'olculemedi' }
  }
}
