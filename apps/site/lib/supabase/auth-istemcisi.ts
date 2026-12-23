import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { CEREZ_SECENEKLERI } from './cerez-secenekleri'
import { ortamiOku } from './ortam'
import { yenilemeyiEngelleyenFetch } from './yenileme-engeli'

/**
 * Giriş uçlarının (sunucu eylemleri ve `/auth/callback`) Supabase istemcisi (ALT-371 aşama 2b). `sunucu.ts`'ten iki farkı vardır:
 * (1) çerez deposunu ÇAĞIRAN verir (callback yazımları tamponlayıp yanıta kendisi ekler; eylemler `cookies()` deposunu verir),
 * (2) her Auth isteği zaman aşımlıdır (`AbortSignal.timeout`): Auth sunucusu asılırsa eylem/route sonsuza dek beklemez.
 * Yenileme burada da engellidir (`yenilemeyiEngelleyenFetch`: tek yenileme sahibi proxy). Yalnız halka açık anahtar; fabrikadır.
 */
export const AUTH_ISTEK_ZAMAN_ASIMI_MS = 8_000

export interface CerezDeposu {
  getAll(): { name: string; value: string }[]
  setAll(yazilacaklar: { name: string; value: string; options: Record<string, unknown> }[]): void
}

function zamanAsimliFetch(temel: typeof globalThis.fetch): typeof globalThis.fetch {
  return (girdi, init) => {
    const sinyal = AbortSignal.timeout(AUTH_ISTEK_ZAMAN_ASIMI_MS)
    return temel(girdi, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, sinyal]) : sinyal })
  }
}

export function supabaseAuthIstemcisi(cerezler: CerezDeposu): SupabaseClient<Database> {
  const ortam = ortamiOku({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  })
  return createServerClient<Database>(ortam.url, ortam.anahtar, {
    cookieOptions: { ...CEREZ_SECENEKLERI },
    global: { fetch: zamanAsimliFetch(yenilemeyiEngelleyenFetch()) },
    cookies: {
      getAll: () => cerezler.getAll(),
      setAll: (liste) => cerezler.setAll(liste.map((c) => ({ name: c.name, value: c.value, options: { ...c.options } }))),
    },
  })
}
