import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { derlemeYenidenDeneyenFetch } from './yeniden-dene'
import type { Database } from '@db/database.types'
import { ortamiOku } from './ortam'

/**
 * Çerezsiz, oturumsuz anon OKUMA istemcisi (ALT-280). Yalnız katalog okuma yükleyicileri içindir.
 *
 * ⭐NİÇİN AYRI FABRİKA: `supabaseSunucuIstemcisi()` oturumu `cookies()` ile okur. Next'te `cookies()` çağrısı sayfayı
 * istek anına bağlar, yani statik ya da ISR vitrin sayfası dinamik olur. rendering-cache-standard.md vitrini statik ister ve
 * tazelemeyi webhook etiketine bırakır. Bu fabrika `next/headers`'a hiç dokunmaz, oturum saklamaz ve yenilemez. Her istek
 * anon rolüyle gider, yani RLS'in anon'a açtığından fazlasını okuyamaz.
 *
 * ⛔KULLANMA: oturuma bağlı veri (kademeli fiyat `vitrin_fiyat`, sepet, hesap, panel). Oturumsuz istemci bu verilerde sessizce
 * anon sonucunu döndürür (ör. bayi fiyatı yerine standart fiyat). Onlar `supabaseSunucuIstemcisi()` ile kalır.
 *
 * Fabrikadır, modül düzeyinde istemci yok (kural 2); her çağrı yeni istemci verir. Yalnız halka açık anahtar; ortam eksikse
 * ya da anahtar gizliyse açık hata (`ortamiOku`).
 */
export function supabaseOkumaIstemcisi(): SupabaseClient<Database> {
  const ortam = ortamiOku({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  })
  return createClient<Database>(ortam.url, ortam.anahtar, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { fetch: derlemeYenidenDeneyenFetch() },
  })
}
