import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@db/database.types'

/**
 * Tazeleme ucunun Supabase istemcisi: yalnız `webhook_olay_tuket` RPC'si için (anon EXECUTE; RPC imzayı Vault sırrıyla
 * yeniden doğrular, imzasız kimlik yazamaz). DI (kural 2): modül düzeyinde istemci yok, her çağrıda fabrika.
 *
 * Eski uçtaki `lib/supabase/static.ts` ortam değişkeni eksikse `placeholder.supabase.co` ve `placeholder-key`'e
 * düşüyordu. Burada düşüş YOK (INV-CONFIG-1): eksik yapılandırma `null` döner, çağıran 503 verir ve neden günlüğe yazılır.
 */
export function webhookIstemcisi(
  ortam: Readonly<Record<string, string | undefined>>,
): SupabaseClient<Database> | null {
  const url = ortam.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = ortam.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (url === undefined || url === '' || anahtar === undefined || anahtar === '') return null
  return createClient<Database>(url, anahtar, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
