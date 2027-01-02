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

/**
 * Çerez deposunu SARAR: yazımlar uygulanır, SİLMELER (boş değer ya da `maxAge: 0`; SDK'nın hata hâlinde PKCE doğrulayıcı çerezini silmesi)
 * yok sayılır. Şifremi unuttum eyleminde yanıtın `Set-Cookie` kümesi Auth sonucundan (hesap var/yok, 429) bağımsız olsun diye kullanılır.
 */
export function silmesiz(depo: CerezDeposu): CerezDeposu {
  const yazilan = new Set<string>()
  return {
    getAll: () => depo.getAll(),
    setAll: (liste) => {
      // Her çerez adının yalnız İLK yazımı geçer: SDK hata hâlinde bekleyen akış dizinini KALANLA yeniden yazar; önceden akış içeren
      // kavanozla (ikinci istek) bu ikinci yazım 429'u (yalnız var olan hesapta) yanıta sızdırırdı.
      const yazimlar = liste.filter((c) => c.value !== '' && c.options.maxAge !== 0 && !yazilan.has(c.name))
      for (const c of yazimlar) yazilan.add(c.name)
      if (yazimlar.length > 0) depo.setAll(yazimlar)
    },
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
