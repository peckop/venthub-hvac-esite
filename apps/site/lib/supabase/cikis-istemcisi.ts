import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { CEREZ_SECENEKLERI } from './cerez-secenekleri'
import { ortamiOku } from './ortam'
import { yenilemeyiEngelleyenFetch } from './yenileme-engeli'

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
    global: { fetch: yenilemeyiEngelleyenFetch() },
    cookies: {
      getAll: () => [],
      setAll: () => undefined,
    },
  })
}
