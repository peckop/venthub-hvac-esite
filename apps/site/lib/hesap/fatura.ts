/**
 * Hesabım fatura belgesi OKUMA servisi (STS-7 PR-2, sözleşme 9; eski karşılığı src/lib/services/orderInvoice.service.ts,
 * yalnız okuma işlevi).
 *
 * NE YAPAR: bir siparişe kesilmiş fatura kayıtlarını (`order_invoices`) listeler. YALNIZ OKUMA: fatura kesme, ödenmemiş sipariş
 * listesi ve tüm defter sayfalaması yönetici işidir (eski servisin yönetici işlevleri bu modüle ALINMADI). Fatura bilgi profilleri
 * (bireysel/kurumsal) ayrı tablodur: `fatura-profili.ts`. DI (kural 2): ilk parametre `supabase`.
 *
 * SÖZLEŞME: seçilen kolonlar ortak şemanın (src/lib/sozlesme/edgeSozlesmeleri.ts, (4) HESABIM) listesidir ve burada ayrıca
 * yazılıdır (üretim kodu kök src'yi import ETMEZ); bağ testtedir (fatura.sozlesme.test.ts). Yönetici ve iç kolonlar (issued_by,
 * note, created_at) seçilmez; `select('*')` yok.
 *
 * ⚠ ÖLÇÜLEN DURUM: `order_invoices` tablosunda müşteri SELECT politikası bugün YOKTUR (yalnız yönetici okur;
 * 20260820090000_order_invoices.sql). Müşteri oturumuyla bu servis RLS yüzünden her zaman BOŞ liste görür ve bunu "yetki yok"tan
 * ayırt EDEMEZ (PostgREST satırı gizler, hata vermez). Ekran faturaları göstermeden önce politika kararı (URUN/Recep, migration)
 * gerekir; politika gelince servis değişmez. Tabloda kullanıcı kolonu da yoktur: sahiplik sipariş üzerinden, politikayla kurulur.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables } from '@db/database.types'
import { hata, oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const FATURA_OKUNAN_KOLONLAR = ['id', 'order_id', 'invoice_no', 'invoice_date', 'invoice_type'] as const

export type HesapFatura = Pick<Tables<'order_invoices'>, (typeof FATURA_OKUNAN_KOLONLAR)[number]>

const SECIM = secim(FATURA_OKUNAN_KOLONLAR)

/** Bir siparişin faturaları, en yeni önce. Fatura yoksa `faturalar` boş dizidir (hata değil). */
export async function siparisFaturalariniListele(supabase: SupabaseClient<Database>, siparisId: string): Promise<HesapSonucu<{ faturalar: HesapFatura[] }>> {
  if (siparisId.trim() === '') return hata('gecersiz_girdi')
  // Oturumsuz çağrı sessiz boş liste görmesin: önce kimlik.
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(supabase.from('order_invoices').select(SECIM).eq('order_id', siparisId).order('created_at', { ascending: false }))
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', faturalar: yanit.data ?? [] }
}
