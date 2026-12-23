/**
 * Hesabım iadeler, SERVİS ayağı (STS-7 PR-2, sözleşme 9; eski ekran: src/views/account/AccountReturnsPage.tsx).
 *
 * NE YAPAR: müşteri kendi iade kayıtlarını listeler ve yeni iade TALEBİ açar. İade DURUMU istemcide YAZILMAZ (kural 11: durum
 * monoton ve yönetici/Edge'den gelir): bu modülde güncelleme, silme ya da durum işlevi YOKTUR; talep yükü `status`, `refund_amount`,
 * `admin_notes` ve zaman damgalarını taşımaz. DB tarafı da kapalıdır: `iade_istemci_kayit_bekcisi` tetiği istemciden status ≠
 * 'requested', yönetici alanları ve her UPDATE'i reddeder (20260927162755_rec355_siparis_kolon_bekcisi.sql); INSERT politikası
 * `user_id = auth.uid()` ve siparişin kullanıcıya ait olmasını şart koşar. DI (kural 2): ilk parametre `supabase`.
 *
 * SÖZLEŞME: seçilen ve yazılan kolonlar ortak şemanın (src/lib/sozlesme/edgeSozlesmeleri.ts, (4) HESABIM) listeleridir ve burada
 * ayrıca yazılıdır (üretim kodu kök src'yi import ETMEZ); bağ testtedir (iade.sozlesme.test.ts). `select('*')` yok; `admin_notes`
 * ve `refund_amount` müşteriye okunmaz.
 *
 * KİMLİK (kural 12): `user_id` oturumdan gelir, listeleme açıkça `user_id` süzgeciyle yapılır. Sipariş seçici (iade açılacak sipariş
 * listesi) sipariş servisinin işidir; bu modül yalnız sipariş KİMLİĞİNİ alır.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesInsert } from '@db/database.types'
import { hata, LISTE_UST_SINIRI, oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const IADE_OKUNAN_KOLONLAR = ['id', 'order_id', 'reason', 'description', 'status', 'created_at'] as const
/** INSERT yükünün anahtarları (user_id oturumdan). Durum ve yönetici alanları YOK. */
export const IADE_YAZILAN_KOLONLAR = ['user_id', 'order_id', 'reason', 'description'] as const

export type HesapIade = Pick<Tables<'venthub_returns'>, (typeof IADE_OKUNAN_KOLONLAR)[number]>

export interface IadeTalebiGirdisi {
  order_id: string
  reason: string
  description?: string | null
}

const SECIM = secim(IADE_OKUNAN_KOLONLAR)

/** Kullanıcının iadeleri, en yeni önce. İade yoksa `iadeler` boş dizidir (hata değil). */
export async function iadeleriListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ iadeler: HesapIade[] }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase
      .from('venthub_returns')
      .select(SECIM)
      .eq('user_id', oturum.kullaniciId)
      .order('created_at', { ascending: false })
      .limit(LISTE_UST_SINIRI),
  )
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', iadeler: yanit.data ?? [] }
}

/** İade talebi açar (durum DB varsayılanı 'requested'). Sipariş kimliği ya da neden boşsa ağa ÇIKILMAZ. */
export async function iadeTalebiOlustur(supabase: SupabaseClient<Database>, girdi: IadeTalebiGirdisi): Promise<HesapSonucu<{ iade: HesapIade }>> {
  if (girdi.order_id.trim() === '' || girdi.reason.trim() === '') return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const aciklama = girdi.description !== undefined && girdi.description !== null && girdi.description.trim() !== '' ? girdi.description : null
  const yuk: TablesInsert<'venthub_returns'> = {
    user_id: oturum.kullaniciId,
    order_id: girdi.order_id,
    reason: girdi.reason,
    description: aciklama,
  }
  const eklendi = await sorgula(supabase.from('venthub_returns').insert(yuk).select(SECIM).single())
  if (eklendi.tur === 'hata') return eklendi
  if (eklendi.data === null) return hata('veri_hatasi')
  return { tur: 'tamam', iade: eklendi.data }
}
