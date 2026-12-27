import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'

import { hesapListesiKur, type HesapSatiri } from './hesap-listesi'
import { panelKarari } from './kapi'

/**
 * Giriş sonrası hesap listesinin GERÇEK okuması (ALT-471; şartname §2a, §3): `hesapListesiKur` (saf karar) ile Supabase'i bağlar.
 * DI (kural 2): ilk parametre istemcidir, modül düzeyinde istemci yoktur. Panel yetkisi yalnız `panelKarari`'ndan okunur (kapi.ts; bu dosya
 * `rolOku` ya da `panelErisimi` çağırmaz, test kilitler). Kimlik `getUser()` ile Auth sunucusunda doğrulanır; rol belirteçten (`panelKarari`).
 *
 * Kişisel kayıt okuması: sipariş, iade ve adres tablolarında doğrulanmış kimliğin kimliğiyle, salt okuma ve en çok 1 satır (`limit(1)`).
 * RLS asıl kapıdır (kiracı kapsamı politikadadır; Hesabım okumalarıyla aynı kalıp, `lib/hesap/*`); kimlik süzgeci ek savunmadır.
 * Üç okumadan biri bile hata verirse "kayıt yok" sayılmaz: liste `hata` döner (varsayılan Hesabım'a düşme yok).
 *
 * Sınır (bilinen): `panelKarari` kapalı karardır, yani belirteç okunamazsa ya da ağ koparsa `reddet` döner; geçici bir Auth kesintisinde panel yetkili
 * kişi bu okumada yalnız kişisel hesap satırı alabilir. Karar paylaşılan işlevdir; hata ayrımı o işlevin kapsamındadır, burada ikinci bir okuma yazılmadı.
 */

export type HesapOkumaSonucu =
  | { readonly tur: 'tamam'; readonly kimlikId: string; readonly eposta: string | null; readonly hesaplar: readonly HesapSatiri[] }
  | { readonly tur: 'oturumsuz' }
  | { readonly tur: 'hata' }

/** Kişisel kayıt var mı: üç tablodan biri en az bir satır dönerse `true`; herhangi bir okuma hatası FIRLATIR. */
export async function kisiselKayitVarMi(supabase: SupabaseClient<Database>, kimlikId: string): Promise<boolean> {
  const sonuclar = await Promise.all([
    supabase.from('venthub_orders').select('id').eq('user_id', kimlikId).limit(1),
    supabase.from('venthub_returns').select('id').eq('user_id', kimlikId).limit(1),
    supabase.from('user_addresses').select('id').eq('user_id', kimlikId).limit(1),
  ])
  let varMi = false
  for (const { data, error } of sonuclar) {
    if (error !== null || !Array.isArray(data)) throw new Error('kayit-okunamadi')
    if (data.length > 0) varMi = true
  }
  return varMi
}

export async function girisHesapListesi(supabase: SupabaseClient<Database>): Promise<HesapOkumaSonucu> {
  let kimlikId: string
  let eposta: string | null
  let panel: Awaited<ReturnType<typeof panelKarari>>
  try {
    const [karar, kullanici] = await Promise.all([panelKarari(supabase), supabase.auth.getUser()])
    panel = karar
    const kayit = kullanici.data.user
    if (kullanici.error !== null) return kullanici.error.name === 'AuthSessionMissingError' ? { tur: 'oturumsuz' } : { tur: 'hata' }
    if (kayit === null) return { tur: 'oturumsuz' }
    kimlikId = kayit.id
    eposta = typeof kayit.email === 'string' && kayit.email !== '' ? kayit.email : null
  } catch {
    return { tur: 'hata' }
  }
  const liste = await hesapListesiKur({ kimlikId, panel, kisiselKayitVarMi: (id) => kisiselKayitVarMi(supabase, id) })
  return liste.tur === 'tamam' ? { tur: 'tamam', kimlikId, eposta, hesaplar: liste.hesaplar } : { tur: 'hata' }
}
