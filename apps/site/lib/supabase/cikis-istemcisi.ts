import { createServerClient } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { CEREZ_SECENEKLERI } from './cerez-secenekleri'
import { ortamiOku } from './ortam'
import { yenilemeyiEngelleyenFetch } from './yenileme-engeli'

/** Çıkışın tek Auth isteği için üst süre (ms): `AbortSignal.timeout` isteği gerçekten iptal eder (yalnız yarışı bırakmak bağlantıyı açık tutardı). */
export const CIKIS_ISTEK_ZAMAN_ASIMI_MS = 2_000

function zamanAsimliFetch(temel: typeof globalThis.fetch): typeof globalThis.fetch {
  return (girdi, init) => {
    const sinyal = AbortSignal.timeout(CIKIS_ISTEK_ZAMAN_ASIMI_MS)
    return temel(girdi, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, sinyal]) : sinyal })
  }
}

/**
 * Çıkış ucu için ÇEREZSİZ Supabase istemcisi (ALT-371 aşama 2, güvenlik incelemesi). Yalnız `auth.admin.signOut(jwt, kapsam)`
 * içindir: belirteç parametre olarak verilir, oturum depolaması KULLANILMAZ. Çerez adaptörü boştur (oturum yok, yazım yok):
 * bu yüzden SDK'nın kendi oturum yükleme/yenileme/silme zinciri (`SIGNED_OUT` → çerez silme) çıkışın sonucunu
 * etkileyemez; çerezleri silmek yalnız route'un kararıdır (`global` iptal edilemediyse çerezler KALMALI).
 */
export function supabaseCikisIstemcisi(): SupabaseClient<Database> {
  const ortam = ortamiOku({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  })
  return createServerClient<Database>(ortam.url, ortam.anahtar, {
    cookieOptions: { ...CEREZ_SECENEKLERI },
    global: { fetch: zamanAsimliFetch(yenilemeyiEngelleyenFetch()) },
    cookies: {
      getAll: () => [],
      setAll: () => undefined,
    },
  })
}

/**
 * Çıkışta süresi dolmuş erişim belirtecini yenileme belirteciyle TEK kez yeniler ve yeni erişim belirtecini döner (ALT-371 2b).
 * `supabaseCikisIstemcisi` yenilemeyi ağa çıkarmaz (proxy tek sahip); çıkış ucu proxy'den muaf olduğu için burada KASITLI olarak
 * ayrı, durumsuz bir istemci kullanılır: oturum saklanmaz, otomatik yenileme yok, istek zaman aşımlı. Sonuç çerezlere YAZILMAZ.
 * Çağıran uç, oran sınırından geçmiş istekte çağırır (`CIKIS_SINIRI`). Başarısızlık `null` döner, fırlatmaz.
 */
export async function cikisIcinYenile(yenilemeBelirteci: string): Promise<string | null> {
  try {
    const ortam = ortamiOku({
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    })
    // SDK ağ hatasında /token isteğini ~8 kez yeniden dener (her biri ayrı zaman aşımı): GERÇEK ağ çağrısı TEK, sonrakiler
    // yeniden denenmeyen 429 sınıfı yanıt alır (`oturum-yenile.ts` `sinirliFetch` ile aynı ilke).
    const zamanAsimli = zamanAsimliFetch(globalThis.fetch)
    let cagri = 0
    const tekCagri: typeof globalThis.fetch = (girdi, init) => {
      cagri += 1
      if (cagri > 1) {
        return Promise.resolve(Response.json({ code: 429, error_code: 'over_request_rate_limit', msg: 'Çıkışta tek yenileme' }, { status: 429 }))
      }
      return zamanAsimli(girdi, init)
    }
    const istemci = createClient<Database>(ortam.url, ortam.anahtar, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: tekCagri },
    })
    const { data, error } = await istemci.auth.refreshSession({ refresh_token: yenilemeBelirteci })
    if (error) return null
    return data.session?.access_token ?? null
  } catch {
    return null
  }
}
