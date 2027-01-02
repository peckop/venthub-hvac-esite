import type { Database } from '@db/database.types'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * URN-380 test desteği: GERÇEK Supabase istemcisi, `fetch` sahte bir PostgREST'e yönlenmiş olarak kurulur (ağ yok; yeniden deneme kapalı).
 * Yanıtı bir sağlayıcı işlev verir (istek adresindeki `offset`/`limit`/süzgeç parametrelerine bakabilir); her istek kaydedilir.
 * `{ kod }` o PostgREST hata koduyla döner (42501 → 403, PGRST103 → 416), `{ ag: true }` fetch'in fırlatmasıdır, `toplam` Content-Range'e yazılır.
 */
export type SahteYanit = { veri: unknown; toplam?: number } | { kod: string } | { ag: true }
export type KaynakAdi = 'aile' | 'model' | 'marka' | 'kategori'

export interface KayitliIstek {
  kaynak: KaynakAdi | 'bilinmeyen'
  yontem: string
  adres: URL
  apikey: string | null
  authorization: string | null
}

export type YanitSaglayici = (istek: KayitliIstek) => SahteYanit | undefined

export const ANON_ANAHTAR = 'anon-test-anahtari'

function kaynakBul(adres: URL): KaynakAdi | 'bilinmeyen' {
  const yol = adres.pathname
  if (yol.endsWith('/katalog_aile')) return 'aile'
  if (yol.endsWith('/katalog_model')) return 'model'
  if (yol.endsWith('/katalog_marka')) return 'marka'
  if (yol.endsWith('/katalog_kategori')) return 'kategori'
  return 'bilinmeyen'
}

const DURUM_KODU: Readonly<Record<string, number>> = { '42501': 403, PGRST103: 416 }

export function sahteIstemci(saglayici: YanitSaglayici, istekler: KayitliIstek[] = [], oturumBelirteci: string | null = null): SupabaseClient<Database> {
  const sahteFetch = async (girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const basliklar = new Headers(ayar?.headers)
    const istek: KayitliIstek = { kaynak: kaynakBul(adres), yontem: ayar?.method ?? 'GET', adres, apikey: basliklar.get('apikey'), authorization: basliklar.get('authorization') }
    istekler.push(istek)
    const yanit = saglayici(istek)
    if (yanit === undefined) return new Response(JSON.stringify({ code: 'PGRST000', message: 'yanıt tanımlı değil', details: null, hint: null }), { status: 500, headers: { 'content-type': 'application/json' } })
    if ('ag' in yanit) throw new TypeError('fetch failed')
    if ('kod' in yanit) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: DURUM_KODU[yanit.kod] ?? 500, headers: { 'content-type': 'application/json' } })
    const bas = Number(adres.searchParams.get('offset') ?? '0')
    const n = Array.isArray(yanit.veri) ? yanit.veri.length : 0
    const aralik = yanit.toplam === undefined ? null : `${n === 0 ? '*' : `${bas}-${bas + n - 1}`}/${yanit.toplam}`
    return new Response(JSON.stringify(yanit.veri), { status: 200, headers: { 'content-type': 'application/json', ...(aralik === null ? {} : { 'content-range': aralik }) } })
  }
  return createClient<Database>('http://127.0.0.1:1', ANON_ANAHTAR, {
    global: { fetch: sahteFetch, headers: oturumBelirteci === null ? {} : { Authorization: `Bearer ${oturumBelirteci}` } },
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
  })
}

/** `katalog_aile` satırı. */
export const aileSatiri = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `a-${n}`, kod: `seri-${n}`, seri_kodu: `S${n}`, ad_tr: `Seri ${n}`, ad_en: `Series ${n}`, durum: 'yayinda', marka_id: 'm-1', kategori_id: 'k-1', ...ek,
})

/** `katalog_marka` satırı. */
export const markaSatiri = (id: string, ad: string): Record<string, unknown> => ({ id, ad })

/** `katalog_kategori` satırı. */
export const kategoriSatiri = (id: string, adTr: string, adEn: string | null = null): Record<string, unknown> => ({ id, ad_tr: adTr, ad_en: adEn })

/** İstek adresindeki `offset` ve `limit` (range). */
export const aralik = (istek: KayitliIstek): { bas: number; adet: number } => ({ bas: Number(istek.adres.searchParams.get('offset') ?? '0'), adet: Number(istek.adres.searchParams.get('limit') ?? '0') })
