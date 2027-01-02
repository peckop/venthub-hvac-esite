import type { Database } from '@db/database.types'
import { createClient } from '@supabase/supabase-js'

/**
 * Teklifler testlerinin ortak sahte istemcisi (yalnız test dosyaları içe alır). Gerçek Supabase istemcisi, `fetch` sahte PostgREST yanıtına yönlenmiş olarak
 * kurulur; ağ yok. Yanıt tablo adına göre verilir (yol sonu). Dizi = satırlar, `{ kod }` = o PostgREST hata koduyla 403. Her istek `istekler` listesine yazılır
 * (yöntem, tablo, sorgu parametreleri, gövde): sıra ve süzgeç kanıtı buradan okunur.
 */
export type SahteYanit = unknown[] | boolean | { kod: string; durum?: number }

export interface KayitliIstek {
  readonly yontem: string
  readonly yol: string
  readonly sorgu: URL
  readonly govde: unknown
}

export function sahteIstemci(yanitlar: Readonly<Record<string, SahteYanit>>, istekler: KayitliIstek[] = [], firlat = false) {
  const sahteFetch = async (girdi: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (firlat) throw new Error('ag yok')
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const ad = adres.pathname.split('/').pop() ?? ''
    const govde: unknown = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined
    istekler.push({ yontem: init?.method ?? 'GET', yol: ad, sorgu: adres, govde })
    const yanit = yanitlar[ad] ?? []
    if (typeof yanit === 'boolean') return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
    if (!Array.isArray(yanit)) {
      return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: yanit.durum ?? 403, headers: { 'content-type': 'application/json' } })
    }
    if (init?.method === 'POST') return new Response(null, { status: 201 })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false }, db: { retry: false } })
}
