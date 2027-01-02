import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Ürünler alt durum şeridi sayıları (URN-392; prototip `pu.ozet-model`: "{n} model · {g} gizli · süzgeçte {b}"). Servis kalıbı: ilk parametre oturumlu istemci (kural 2),
 * yönetici anahtarı yok, YALNIZ GET: `katalog_model` üzerinde iki `head` sayımı (`count: exact`, satır gövdesi dönmez), ikisi de `tenant_id` süzgeçli.
 * Yeni veritabanı işlevi yoktur ve model satırları okunmaz (tüm model okuması yok). "Gizli", sitede görünmeyen `taslak` modeldir (ekranda "Gizli" rozeti).
 * Hata ya da eksik sayı: `null` (ekran yalnız `{n} kayıt` yazar); hata ayrıntısı log'a ve çağırana sızmaz. Kiracı yoksa sorgu atılmaz.
 */

export interface ModelSayilari {
  /** Kiracının bütün modelleri. */
  toplam: number
  /** Durumu `taslak` olan (sitede gizli) modeller. */
  gizli: number
}

const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0

async function say(supabase: SupabaseClient<Database>, kiraciId: string, yalnizTaslak: boolean): Promise<number | null> {
  const temel = supabase.from('katalog_model').select('id', { count: 'exact', head: true }).eq('tenant_id', kiraciId)
  const { count, error } = await (yalnizTaslak ? temel.eq('durum', 'taslak') : temel)
  if (error !== null || !sayiMi(count)) return null
  return count
}

export async function modelSayilariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<ModelSayilari | null> {
  if (kiraciId === null) return null
  try {
    const [toplam, gizli] = await Promise.all([say(supabase, kiraciId, false), say(supabase, kiraciId, true)])
    return toplam === null || gizli === null || gizli > toplam ? null : { toplam, gizli }
  } catch {
    return null
  }
}
