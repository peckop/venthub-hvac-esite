import type { Database } from '@db/database.types'
import { createClient } from '@supabase/supabase-js'

/**
 * Kullanıcılar testlerinin ortak sahte istemcisi (yalnız test dosyaları içe alır). Gerçek Supabase istemcisi, `fetch` sahte PostgREST yanıtına yönlenmiş
 * olarak kurulur; ağ yok. Yanıt tablo ya da işlev adına göre verilir (yol sonu). Dizi = satırlar, `{ kod }` = o PostgREST hata koduyla 403,
 * işlev (`(govde) => yanit`) çağrı sırasıyla çalışır ve gövdeyi görür. Her istek `istekler` listesine yazılır.
 */
export type SahteYanit = unknown[] | boolean | { kod: string; ileti?: string; durum?: number }
export type YanitUretici = SahteYanit | ((govde: unknown, sira: number) => SahteYanit)

export interface KayitliIstek {
  readonly yontem: string
  readonly yol: string
  readonly sorgu: URL
  readonly govde: unknown
}

/** Eşzamanlılık ölçer: aynı anda uçuşta olan en çok istek sayısı (sıralı yazma sınaması). */
export interface Eszamanlilik {
  acik: number
  enFazla: number
}

export function sahteIstemci(yanitlar: Readonly<Record<string, YanitUretici>>, istekler: KayitliIstek[] = [], firlat = false, olcer?: Eszamanlilik) {
  const sayac: Record<string, number> = {}
  const sahteFetch = async (girdi: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (firlat) throw new Error('ag yok')
    if (olcer !== undefined) {
      olcer.acik += 1
      olcer.enFazla = Math.max(olcer.enFazla, olcer.acik)
      await new Promise((coz) => setTimeout(coz, 2))
      olcer.acik -= 1
    }
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const ad = adres.pathname.split('/').pop() ?? ''
    const govde: unknown = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined
    istekler.push({ yontem: init?.method ?? 'GET', yol: ad, sorgu: adres, govde })
    const sira = (sayac[ad] = (sayac[ad] ?? 0) + 1) - 1
    const ham = yanitlar[ad] ?? []
    const yanit = typeof ham === 'function' ? ham(govde, sira) : ham
    if (typeof yanit === 'object' && !Array.isArray(yanit)) {
      return new Response(JSON.stringify({ code: yanit.kod, message: yanit.ileti ?? 'x', details: null, hint: null }), { status: yanit.durum ?? 403, headers: { 'content-type': 'application/json' } })
    }
    if (adres.pathname.includes('/rest/v1/') && init?.method === 'POST' && ad === 'admin_audit_log') return new Response(null, { status: 201 })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false }, db: { retry: false } })
}
