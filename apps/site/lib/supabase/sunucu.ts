import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import type { Database } from '@db/database.types'
import { ortamiOku } from './ortam'

/**
 * Sunucu tarafı Supabase istemcisi (RSC, route handler, server action): oturum çerezden okunur.
 * Fabrikadır; modül düzeyinde istemci yok (kural 2). Her çağrı yeni istemci verir (istek başına).
 * Yalnız halka açık anahtar; `service_role` yeni sitede YOK. Ortam eksikse açık hata.
 *
 * Çerez yazımı: Server Component çerez yazamaz, `setAll` orada atılan hatayı yutar. Oturum yenilemesinin çerezi
 * yazabilmesi için `proxy.ts` yenileme adımı gerekir (iskelette geçirgen; ALT-261 raporunda açık madde).
 */
export async function supabaseSunucuIstemcisi(): Promise<SupabaseClient<Database>> {
  const ortam = ortamiOku({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  })
  const cerezler = await cookies()

  return createServerClient<Database>(ortam.url, ortam.anahtar, {
    cookies: {
      getAll() {
        return cerezler.getAll()
      },
      setAll(yazilacaklar) {
        try {
          for (const { name, value, options } of yazilacaklar) cerezler.set(name, value, options)
        } catch {
          // Server Component bağlamı: çerez yazılamaz; yenilemeyi proxy üstlenir.
        }
      },
    },
  })
}
