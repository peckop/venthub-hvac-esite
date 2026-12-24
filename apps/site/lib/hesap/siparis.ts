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
import { hata, LISTE_UST_SINIRI, oturumKullanicisi, secim, sorgula, sorgulaSayimli, type HesapSonucu } from './ortak'

export const SIPARIS_OKUNAN_KOLONLAR = [
  'id',
  'order_number',
  'status',
  'payment_status',
  'total_amount',
  'currency',
  'tracking_number',
  'tracking_url',
  'carrier',
  'shipping_carrier',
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

/**
 * Ekranın gördüğü sipariş. Ham `carrier`, `shipping_carrier` ve `shipping_address` alanları sonuca GİRMEZ: kargo firması tek değer
 * (`kargo_firmasi`: yazan kod `carrier`'ı doldurur, `shipping_carrier` yalnız yedek) ve adres ayrıştırılmış (`adres`).
 */
export type HesapSiparisi = Pick<
  Tables<'venthub_orders'>,
  Exclude<(typeof SIPARIS_OKUNAN_KOLONLAR)[number], 'carrier' | 'shipping_carrier' | 'shipping_address'>
> & { kargo_firmasi: string | null; adres: SiparisAdresi | null; kalemler: HesapSiparisKalemi[] }

/**
 * Kargo firması: `carrier` (admin-update-shipping ve shipping-webhook bunu yazar), boşsa yedek `shipping_carrier`. Boş ve yalnız boşluk `null`.
 */
export function kargoFirmasi(carrier: string | null, yedek: string | null): string | null {
  const ilk = carrier?.trim() ?? ''
  if (ilk !== '') return ilk
  const ikinci = yedek?.trim() ?? ''
  return ikinci !== '' ? ikinci : null
}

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

/**
 * Kargo izleme bağlantısı yalnız mutlak https adresiyse güvenilir: `javascript:`, `data:`, göreli ya da bozuk değer `null` (bağlantı çizilmez).
 * Kullanıcı adı, parola ya da port taşıyan adres de reddedilir (kimlik bilgisi sızdırır, `host:port` yönlendirmesi kargo firmasının değildir).
 * Not: `https://host:443/x` açık yazılsa da `URL.port` boştur (varsayılan port), bu biçim KABUL edilir (testle sabit).
 */
export function guvenliIzlemeAdresi(ham: string | null): string | null {
  if (ham === null) return null
  const metin = ham.trim()
  if (metin === '' || /[\u0000-\u001f\s]/.test(metin)) return null
  try {
    const adres = new URL(metin)
    if (adres.protocol !== 'https:' || adres.hostname === '') return null
    if (adres.username !== '' || adres.password !== '' || adres.port !== '') return null
    return adres.href
  } catch {
    return null
  }
}

/**
 * Kullanıcının siparişleri (kalemleriyle), en yeni önce, en çok `LISTE_UST_SINIRI` satır; `toplam` kullanıcının GERÇEK sipariş sayısıdır
 * (`count: 'exact'`; listeden büyük olabilir). Sayı sunucudan gelmediyse `toplam` null (ekran – der, 0 yazmaz). Sipariş yoksa
 * `siparisler` boş dizidir (hata değil). Kalem okuması sınıra (`KALEM_UST_SINIRI`) değerse sessiz kesme YOK: hata döner.
 */
export async function siparisleriListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ siparisler: HesapSiparisi[]; toplam: number | null }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgulaSayimli(
    supabase
      .from('venthub_orders')
      .select(SIPARIS_SECIM, { count: 'exact' })
      .eq('user_id', oturum.kullaniciId)
      .order('created_at', { ascending: false })
      .limit(LISTE_UST_SINIRI),
  )
  if (yanit.tur === 'hata') return yanit
  const satirlar = yanit.data ?? []
  if (satirlar.length === 0) return { tur: 'tamam', siparisler: [], toplam: yanit.count }
  const kimlikler = satirlar.map((s) => s.id)
  // En yeni kalem önce: sınır bir gün aşılsa bile en yeni siparişin kalemi düşmez; yine de sınıra değmek HATADIR (sessiz kesme yok).
  const kalemYaniti = await sorgula(
    supabase.from('venthub_order_items').select(KALEM_SECIM).in('order_id', kimlikler).order('created_at', { ascending: false }).limit(KALEM_UST_SINIRI),
  )
  if (kalemYaniti.tur === 'hata') return kalemYaniti
  const kalemler = kalemYaniti.data ?? []
  if (kalemler.length >= KALEM_UST_SINIRI) return hata('veri_hatasi')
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
    kargo_firmasi: kargoFirmasi(s.carrier, s.shipping_carrier),
    adres: siparisAdresi(s.shipping_address),
    created_at: s.created_at,
    kalemler: kalemler
      .filter((k) => k.order_id === s.id)
      .sort((x, y) => (x.created_at < y.created_at ? -1 : x.created_at > y.created_at ? 1 : 0))
      .map((k) => ({ id: k.id, order_id: k.order_id, product_name: k.product_name, product_sku: k.product_sku, quantity: k.quantity, unit_price: k.unit_price })),
  }))
  return { tur: 'tamam', siparisler, toplam: yanit.count }
}
