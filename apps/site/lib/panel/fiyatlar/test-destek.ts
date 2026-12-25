import type { Database } from '@db/database.types'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * URN-376 test desteği: GERÇEK Supabase istemcisi, `fetch` sahte bir PostgREST'e yönlenmiş olarak kurulur (ağ yok, tip iddiası yok).
 * Yanıt kaynağa göre verilir; `{ kod }` verilen kaynak o PostgREST hata koduyla döner (42501 → 403). Her istek kaydedilir.
 * Kaynak anahtarları: `kur-USD`, `kur-EUR` (currency_rates, `quote_ccy` süzgecinden), `liste` (katalog_fiyat_listesi), `fiyat` (katalog_model_fiyat),
 * `seri` (katalog_aile), `rpc` (katalog_panel_model_liste; nesne döner).
 */
export type SahteYanit = { veri: unknown } | { kod: string }
export type KaynakAdi = 'kur-USD' | 'kur-EUR' | 'liste' | 'fiyat' | 'seri' | 'rpc'
export type SahteYanitlar = Partial<Record<KaynakAdi, SahteYanit>>

export interface KayitliIstek {
  kaynak: KaynakAdi | 'bilinmeyen'
  yontem: string
  adres: URL
  apikey: string | null
}

export const ANON_ANAHTAR = 'anon-test-anahtari'

function kaynakBul(adres: URL): KaynakAdi | 'bilinmeyen' {
  const yol = adres.pathname
  if (yol.endsWith('/rpc/katalog_panel_model_liste')) return 'rpc'
  if (yol.endsWith('/katalog_fiyat_listesi')) return 'liste'
  if (yol.endsWith('/katalog_model_fiyat')) return 'fiyat'
  if (yol.endsWith('/katalog_aile')) return 'seri'
  if (yol.endsWith('/currency_rates')) {
    const q = adres.searchParams.get('quote_ccy')
    return q === 'eq.USD' ? 'kur-USD' : q === 'eq.EUR' ? 'kur-EUR' : 'bilinmeyen'
  }
  return 'bilinmeyen'
}

export function sahteIstemci(yanitlar: SahteYanitlar, istekler: KayitliIstek[] = []): SupabaseClient<Database> {
  const sahteFetch = async (girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const kaynak = kaynakBul(adres)
    const basliklar = new Headers(ayar?.headers)
    istekler.push({ kaynak, yontem: ayar?.method ?? 'GET', adres, apikey: basliklar.get('apikey') })
    const yanit = kaynak === 'bilinmeyen' ? undefined : yanitlar[kaynak]
    if (yanit === undefined) return new Response(JSON.stringify({ code: 'PGRST000', message: 'yanıt tanımlı değil', details: null, hint: null }), { status: 500, headers: { 'content-type': 'application/json' } })
    if ('kod' in yanit) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: yanit.kod === '42501' ? 403 : 500, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit.veri), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', ANON_ANAHTAR, { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

/** `currency_rates` satırı. */
export const kurSatiri = (hedef: 'USD' | 'EUR', rate: number | string, gun: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  base_ccy: 'TRY', quote_ccy: hedef, rate, spread_pct: 0, source: 'tcmb', effective_date: gun, fetched_at: `${gun}T12:30:00Z`, ...ek,
})

/** `katalog_fiyat_listesi` satırı. */
export const listeSatiri = (id: string, kod: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, kod, segment: null, para_birimi: 'TRY', gecerli_bas: '2026-01-01', gecerli_bit: null, aktif: true, durum: 'yayinda', kaynak: 'unopim', ...ek,
})

/** `katalog_model_fiyat` satırı. */
export const fiyatSatiri = (id: string, modelId: string, listeId: string, para: string, net: number | string, kdv: number | string, brut: number | string | null, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, model_id: modelId, liste_id: listeId, para_birimi: para, net, kdv_orani: kdv, brut, gecerli_bas: '2026-01-01', gecerli_bit: null, turetilmis: false, durum: 'yayinda', kaynak: 'unopim', ...ek,
})
