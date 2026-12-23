/**
 * Hesabım siparişler, SERVİS ayağı (ALT-392 PR3, K1; eski ekran: src/views/account/AccountOrdersPage.tsx).
 *
 * NE YAPAR: müşteri KENDİ siparişlerini ve kalemlerini okur (Siparişlerim sekmesi, Genel bakıştaki sipariş sayısı ve "Son siparişiniz").
 * YALNIZ OKUMA: bu modülde ekleme, güncelleme, silme ya da durum işlevi YOKTUR (kural 11: sipariş durumu monotondur ve yalnız
 * Edge/yönetici yazar; `20261103120000_venthub_orders_monoton_durum.sql`). DI (kural 2): ilk parametre `supabase`; yalnız oturum
 * istemcisi, service_role yok.
 *
 * KİMLİK (kural 12): `user_id` oturumdan gelir (`oturumKullanicisi`), çağıranın verdiği dizeden DEĞİL. RLS asıl kapıdır
 * (`orders_select_policy`: tenant + user_id = auth.uid(); kalemlerde order_id kendi siparişleri); servis süzgeci yine açıkça koyar
 * (ek savunma: politika bir gün gevşerse başkasının siparişi sızmaz). Kalem sorgusu YALNIZ az önce okunan kendi sipariş kimlikleriyle
 * (`order_id IN ...`) yapılır; çağıranın verdiği kimlik listesi yoktur.
 *
 * SÖZLEŞME: seçilen kolonlar burada TEK TEK yazılıdır (`select('*')` yok: müşteri adı, e-posta, telefon, fatura bilgisi, ödeme belirteci,
 * ödeme hata ayrıntısı, yasal onaylar ve iç alanlar istemciye gitmesin; REC-140 dersi) ve her ad `database.types.ts` satırında vardır
 * (bağ testtedir: siparis.sozlesme.test.ts). `shipping_address` teslimat adresidir (müşterinin kendi siparişinin adresi, ekranda
 * "adres" satırı); faturaya yazılan `billing_address` ve `invoice_info` OKUNMAZ.
 *
 * OKUNAMADI ≠ KAYIT YOK: veri yoksa `siparisler` boş dizidir (`tamam`); sorgu hatası, ağ hatası ya da kalem okuması başarısızsa `hata`
 * döner (kalemsiz sipariş kartı "boş sipariş" gibi görünüp yanıltmasın diye kalem hatası da bütün sonucu hataya çevirir).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json, Tables } from '@db/database.types'
import { LISTE_UST_SINIRI, oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const SIPARIS_OKUNAN_KOLONLAR = [
  'id',
  'order_number',
  'status',
  'payment_status',
  'total_amount',
  'currency',
  'tracking_number',
  'tracking_url',
  'shipping_carrier',
  'shipped_at',
  'delivered_at',
  'invoice_type',
  'shipping_address',
  'created_at',
] as const

export const SIPARIS_KALEM_OKUNAN_KOLONLAR = ['id', 'order_id', 'product_name', 'product_sku', 'quantity', 'unit_price', 'created_at'] as const

/**
 * Kalem okumasının üst sınırı (savunma amaçlı, `LISTE_UST_SINIRI` ile aynı gerekçe): en çok 100 sipariş × sipariş başına en çok 10 kalem
 * ortalama payı. Meşru bir siparişi kesmesi beklenmez; yalnız kötüye kullanılmış (kaynaksız büyümüş) hesapta devreye girer.
 */
export const KALEM_UST_SINIRI = LISTE_UST_SINIRI * 10

export type HesapSiparisKalemi = Pick<Tables<'venthub_order_items'>, Exclude<(typeof SIPARIS_KALEM_OKUNAN_KOLONLAR)[number], 'created_at'>>

export type HesapSiparisi = Pick<Tables<'venthub_orders'>, (typeof SIPARIS_OKUNAN_KOLONLAR)[number]> & { kalemler: HesapSiparisKalemi[] }

const SIPARIS_SECIM = secim(SIPARIS_OKUNAN_KOLONLAR)
const KALEM_SECIM = secim(SIPARIS_KALEM_OKUNAN_KOLONLAR)

/** Teslimat adresi (ödeme isteğinin `shippingAddress` gövdesi: `fullAddress`, `district`, `city`; `lib/odeme/odeme-istegi.ts`). */
export interface SiparisAdresi {
  adres: string
  ilce: string
  il: string
}

/**
 * `shipping_address` JSON'undan görünen adres. Biçim güvenilmez girdidir (eski siparişler ve Edge yazımı): yalnız dize alanlar alınır,
 * boşlar atılır; hiçbiri yoksa `null` (ekran adres satırını ÇİZMEZ, prototip: adres yoksa satır yok).
 */
export function siparisAdresi(ham: Json): SiparisAdresi | null {
  if (ham === null || typeof ham !== 'object' || Array.isArray(ham)) return null
  const al = (anahtar: string): string => {
    const deger = ham[anahtar]
    return typeof deger === 'string' ? deger.trim() : ''
  }
  const adres = { adres: al('fullAddress'), ilce: al('district'), il: al('city') }
  return adres.adres === '' && adres.ilce === '' && adres.il === '' ? null : adres
}

/** Kargo izleme bağlantısı yalnız mutlak https adresiyse güvenilir: `javascript:`, `data:`, göreli ya da bozuk değer `null` (bağlantı çizilmez). */
export function guvenliIzlemeAdresi(ham: string | null): string | null {
  if (ham === null) return null
  const metin = ham.trim()
  if (metin === '' || /[\u0000-\u001f\s]/.test(metin)) return null
  try {
    const adres = new URL(metin)
    return adres.protocol === 'https:' && adres.hostname !== '' ? adres.href : null
  } catch {
    return null
  }
}

/** Kullanıcının siparişleri (kalemleriyle), en yeni önce. Sipariş yoksa `siparisler` boş dizidir (hata değil). */
export async function siparisleriListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ siparisler: HesapSiparisi[] }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase
      .from('venthub_orders')
      .select(SIPARIS_SECIM)
      .eq('user_id', oturum.kullaniciId)
      .order('created_at', { ascending: false })
      .limit(LISTE_UST_SINIRI),
  )
  if (yanit.tur === 'hata') return yanit
  const satirlar = yanit.data ?? []
  if (satirlar.length === 0) return { tur: 'tamam', siparisler: [] }
  const kimlikler = satirlar.map((s) => s.id)
  const kalemYaniti = await sorgula(
    supabase.from('venthub_order_items').select(KALEM_SECIM).in('order_id', kimlikler).order('created_at', { ascending: true }).limit(KALEM_UST_SINIRI),
  )
  if (kalemYaniti.tur === 'hata') return kalemYaniti
  const kalemler = kalemYaniti.data ?? []
  // Her satır YALNIZ kendi siparişine bağlanır; okunan sipariş kimlikleri dışındaki bir order_id (politika gevşerse sızan satır) hiçbir kartta görünmez.
  // Alan alan kurulur (yayılım yok): sorgu bir gün fazla kolon döndürse bile sonuç nesnesine yalnız sözleşmedeki alanlar girer.
  const siparisler: HesapSiparisi[] = satirlar.map((s) => ({
    id: s.id,
    order_number: s.order_number,
    status: s.status,
    payment_status: s.payment_status,
    total_amount: s.total_amount,
    currency: s.currency,
    tracking_number: s.tracking_number,
    tracking_url: s.tracking_url,
    shipping_carrier: s.shipping_carrier,
    shipped_at: s.shipped_at,
    delivered_at: s.delivered_at,
    invoice_type: s.invoice_type,
    shipping_address: s.shipping_address,
    created_at: s.created_at,
    kalemler: kalemler
      .filter((k) => k.order_id === s.id)
      .map((k) => ({ id: k.id, order_id: k.order_id, product_name: k.product_name, product_sku: k.product_sku, quantity: k.quantity, unit_price: k.unit_price })),
  }))
  return { tur: 'tamam', siparisler }
}
