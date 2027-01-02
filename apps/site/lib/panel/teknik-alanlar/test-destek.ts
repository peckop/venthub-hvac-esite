import type { Database } from '@db/database.types'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * URN-378 test desteği: GERÇEK Supabase istemcisi, `fetch` sahte bir PostgREST'e yönlenmiş olarak kurulur (ağ yok).
 * Yanıt kaynağa göre verilir; `{ kod }` verilen kaynak o PostgREST hata koduyla döner (42501 → 403). Her istek kaydedilir.
 * Kaynak anahtarları: `ozellik` (katalog_ozellik), `grup` (katalog_ozellik_grup), `kategori` (katalog_kategori).
 */
export type SahteYanit = { veri: unknown } | { kod: string }
export type KaynakAdi = 'ozellik' | 'grup' | 'kategori'
export type SahteYanitlar = Partial<Record<KaynakAdi, SahteYanit>>

export interface KayitliIstek {
  kaynak: KaynakAdi | 'bilinmeyen'
  yontem: string
  adres: URL
  apikey: string | null
  authorization: string | null
}

export const ANON_ANAHTAR = 'anon-test-anahtari'

function kaynakBul(adres: URL): KaynakAdi | 'bilinmeyen' {
  const yol = adres.pathname
  if (yol.endsWith('/katalog_ozellik_grup')) return 'grup'
  if (yol.endsWith('/katalog_ozellik')) return 'ozellik'
  if (yol.endsWith('/katalog_kategori')) return 'kategori'
  return 'bilinmeyen'
}

export function sahteIstemci(yanitlar: SahteYanitlar, istekler: KayitliIstek[] = [], oturumBelirteci: string | null = null): SupabaseClient<Database> {
  const sahteFetch = async (girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const kaynak = kaynakBul(adres)
    const basliklar = new Headers(ayar?.headers)
    istekler.push({ kaynak, yontem: ayar?.method ?? 'GET', adres, apikey: basliklar.get('apikey'), authorization: basliklar.get('authorization') })
    const yanit = kaynak === 'bilinmeyen' ? undefined : yanitlar[kaynak]
    if (yanit === undefined) return new Response(JSON.stringify({ code: 'PGRST000', message: 'yanıt tanımlı değil', details: null, hint: null }), { status: 500, headers: { 'content-type': 'application/json' } })
    if ('kod' in yanit) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: yanit.kod === '42501' ? 403 : 500, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit.veri), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', ANON_ANAHTAR, {
    global: { fetch: sahteFetch, headers: oturumBelirteci === null ? {} : { Authorization: `Bearer ${oturumBelirteci}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** `katalog_ozellik` satırı. */
export const ozellikSatiri = (anahtar: string, grup: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  anahtar, etiket_tr: `Alan ${anahtar}`, etiket_en: `Field ${anahtar}`, grup, birim: null, sira: 0, durum: 'yayinda', ...ek,
})

/** `katalog_ozellik_grup` satırı. */
export const grupSatiri = (kod: string, sira: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  kod, etiket_tr: `Grup ${kod}`, etiket_en: `Group ${kod}`, sira, durum: 'yayinda', ...ek,
})

/** `katalog_kategori` satırı. */
export const kategoriSatiri = (kod: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  kod, ad_tr: `Tür ${kod}`, ad_en: `Type ${kod}`, baslik: false, durum: 'yayinda', kart_kolonlari: [], ...ek,
})
