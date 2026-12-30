import type { Database } from '@db/database.types'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Test desteği (URN-409): GERÇEK Supabase istemcisi, `fetch` sahte bir PostgREST'e yönlenmiş olarak kurulur (ağ yok; yeniden deneme kapalı). Tip iddiası (`as`) yoktur.
 * `rpc(...)` çağrıları kaydedilir: ad ve gövde (RPC argümanları, JSON'dan okunmuş). Yanıt bir sağlayıcı işlevdir; `{ ag: true }` fetch'in fırlatmasıdır,
 * `{ error }` PostgREST hata gövdesidir, aksi hâlde `{ data }` aynen JSON olarak döner.
 */

export type RpcYaniti = { data?: unknown } | { error: { code: string; message?: string } } | { ag: true }

export interface RpcCagrisi {
  ad: string
  arg: Record<string, unknown>
}

export type RpcSaglayici = (cagri: RpcCagrisi) => RpcYaniti | undefined

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

export function rpcIstemcisi(saglayici: RpcSaglayici, cagrilar: RpcCagrisi[] = []): { supabase: SupabaseClient<Database>; cagrilar: RpcCagrisi[] } {
  const sahteFetch = async (girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const ad = adres.pathname.split('/rpc/')[1] ?? ''
    const ham: unknown = typeof ayar?.body === 'string' && ayar.body !== '' ? JSON.parse(ayar.body) : {}
    const cagri: RpcCagrisi = { ad, arg: nesneMi(ham) ? ham : {} }
    cagrilar.push(cagri)
    const yanit = saglayici(cagri)
    if (yanit === undefined) return new Response(JSON.stringify({ code: 'PGRST202', message: 'yanıt tanımlı değil', details: null, hint: null }), { status: 404, headers: { 'content-type': 'application/json' } })
    if ('ag' in yanit) throw new TypeError('fetch failed')
    if ('error' in yanit) {
      return new Response(JSON.stringify({ code: yanit.error.code, message: yanit.error.message ?? 'x', details: null, hint: null }), { status: yanit.error.code === '42501' ? 403 : 400, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify(yanit.data ?? null), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const supabase = createClient<Database>('http://127.0.0.1:1', 'anon-test-anahtari', {
    global: { fetch: sahteFetch },
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
  })
  return { supabase, cagrilar }
}
