import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import type { Database } from '@db/database.types'
import { CEREZ_SECENEKLERI } from './cerez-secenekleri'
import { ortamiOku } from './ortam'
import { yenilemeyiEngelleyenFetch } from './yenileme-engeli'

/**
 * Sunucu tarafı Supabase istemcisi (RSC, route handler, server action): oturum çerezden okunur.
 * Fabrikadır; modül düzeyinde istemci yok (kural 2). Her çağrı yeni istemci verir (istek başına).
 * Yalnız halka açık anahtar; `service_role` yeni sitede YOK. Ortam eksikse açık hata.
 *
 * Çerez yazımı: Server Component çerez yazamaz, `setAll` orada atılan hatayı yutar. Oturum yenilemesinin çerezi
 * yazabilmesi için yenileme `proxy.ts`'te yapılır (`lib/yetki/oturum-yenile.ts`, ALT-371 aşama 1): erişim belirteci süresi
 * dolmadan 120 sn önce yenilenir, SDK'nın kendi payı (90 sn) bundan küçüktür; bu yüzden Server Component yenilemeyi
 * kendisi başlatmaz.
 *
 * `basliklar` (isteğe bağlı): istemcinin her isteğine eklenen başlıklar. Denetim izi tetikleyicileri `x-degisiklik-yontemi`
 * ve `x-degisiklik-oturumu` başlıklarını okuyup değişiklik kaydının yorumuna yazar (istemci beyanıdır, yetki kararı için kullanılmaz).
 */
export async function supabaseSunucuIstemcisi(basliklar?: Readonly<Record<string, string>>): Promise<SupabaseClient<Database>> {
  const ortam = ortamiOku({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  })
  const cerezler = await cookies()

  return createServerClient<Database>(ortam.url, ortam.anahtar, {
    cookieOptions: { ...CEREZ_SECENEKLERI },
    // Yenilemenin tek sahibi proxy'dir; SDK burada yenilemeyi kendisi başlatamaz (yenileme-engeli.ts).
    global: { fetch: yenilemeyiEngelleyenFetch(), ...(basliklar === undefined ? {} : { headers: { ...basliklar } }) },
    cookies: {
      getAll() {
        return cerezler.getAll()
      },
      setAll(yazilacaklar) {
        try {
          for (const { name, value, options } of yazilacaklar) cerezler.set(name, value, options)
        } catch {
          // Server Component bağlamı: çerez yazılamaz; yenilemeyi proxy üstlenir (üst yorum).
        }
      },
    },
  })
}
