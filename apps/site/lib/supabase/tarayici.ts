import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { CEREZ_SECENEKLERI } from './cerez-secenekleri'
import { ortamiOku } from './ortam'

/**
 * Tarayıcı Supabase istemcisi (istemci bileşenleri). Fabrikadır; modül düzeyinde istemci yok (kural 2).
 * Yalnız halka açık anahtar (`NEXT_PUBLIC_*` pakete girer); `service_role` yeni sitede YOK. Ortam eksikse açık hata.
 * Aynı sayfada tekrar çağrı aynı örneği döndürür (`createBrowserClient` tarayıcıda tekildir).
 */
export function supabaseTarayiciIstemcisi(): SupabaseClient<Database> {
  const ortam = ortamiOku({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  })
  // Yenileme proxy'dedir (`lib/yetki/oturum-yenile.ts`): tarayıcı SDK'sı kendi başına yenilemez ve adresten oturum almaz
  // (aksi halde `getSession` ağa çıkıp proxy ile yarışır, ALT-371 plan §3.3). Çerez bayrakları sunucuyla aynı nesne.
  return createBrowserClient<Database>(ortam.url, ortam.anahtar, {
    cookieOptions: { ...CEREZ_SECENEKLERI },
    auth: { autoRefreshToken: false, detectSessionInUrl: false },
  })
}
