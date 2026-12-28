import { IADE_OLCUM_BOS_RPCLERI, IADE_OLCUM_RPCLERI } from '@/app/[lang]/(panel)/panel/iadeler/olcum-ornek'
import type { PanelOlcumVerisi, PanelSatir } from './sahte-istemci'
import { urunKartiRpcleri } from './ornek-urun-karti'

/**
 * Panel ÖLÇÜM YOLU örnek verisi (TSR-257 ikinci PR). Yalnız yerelde ve yalnız `panelOlcumKapisi` geçince okunur. Gerçek müşteri, firma, banka, e-posta, telefon
 * ve vergi bilgisi YOKTUR: adlar uydurmadır ("Örnek ..."), e-posta `.test` alan adındadır, IBAN sıfırlıdır. Her kayıt `tenant_id` taşır (okuma katmanları kiracıya göre süzer).
 * Dilim 1: tek tablolu ekranların okumaları (Markalar, Teknik alanlar, Katalog içeriği, Yazılar, Seriler, Firma ve Mağaza ayarı).
 */

export const OLCUM_KIRACI_ID = '00000000-0000-4000-8000-0000000000c1'

/** Bugünden `n` gün önceki tarih (YYYY-MM-DD, UTC): kur kayıtları "bayat" sayılmasın diye örnek veri her açılışta bugüne göre kurulur. */
function gunOnce(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)
}

const kurSatiri = (id: string, hedef: string, kur: number, gunFarki: number): PanelSatir => ({
  id,
  tenant_id: OLCUM_KIRACI_ID,
  base_ccy: 'TRY',
  quote_ccy: hedef,
  rate: kur,
  spread_pct: 0,
  source: 'tcmb',
  effective_date: gunOnce(gunFarki),
  fetched_at: `${gunOnce(gunFarki)}T08:00:00Z`,
})

const iliski = (id: string, kaynak: string, hedef: string, tur: string): PanelSatir => ({ id, tenant_id: OLCUM_KIRACI_ID, kaynak_model_id: kaynak, hedef_model_id: hedef, tur, sira: 0 })

const fiyatSatiri = (id: string, modelId: string, listeId: string, para: string, net: number): PanelSatir => ({
  id,
  tenant_id: OLCUM_KIRACI_ID,
  model_id: modelId,
  liste_id: listeId,
  para_birimi: para,
  net,
  kdv_orani: 20,
  brut: Math.round(net * 1.2 * 100) / 100,
  gecerli_bas: '2026-01-01',
  gecerli_bit: null,
  turetilmis: false,
  durum: 'yayinda',
})

/** Ürün listesi RPC'sinin (`katalog_panel_model_liste`) örnek satırları: şekil okuma katmanının doğruladığı şekildir (id, sku, ad, durum, teklif modu, görsel sayısı, fiyat aralığı). */
interface OrnekModel {
  id: string
  sku: string
  model_kodu: string
  ad_tr: string
  ad_en: string
  aile_id: string
  aile_ad_tr: string
  marka_ad: string
  durum: 'taslak' | 'yayinda' | 'arsiv'
  teklif_modu: boolean
  kdv_orani: number
  gorsel_sayisi: number
  stok_adedi: number | null
  fiyat: { min: number; max: number; para_birimi: string } | null
  /** Tür adı (liste RPC'sinin `tur_ad_tr/en` alanı): verilmeyen satırda tür serinin türünden okunur. */
  tur_ad_tr?: string
  tur_ad_en?: string
}

/**
 * Ürünler LİSTE ölçüm kayıtları: prototipin (`panel-urunler/PanelUrunler.dc.html`, veri `assets/veri/katalog-2026-10-04.json`) ilk açılış sayfasındaki ilk on dört model satırı,
 * adı sırasında (Türkçe, sayısal değil: "12 kW" … "3 kW" … "9 kW", sonra "ADH-…"): ad, kod, seri, tür aynen; prototipte bu satırların durum rozeti (yayında, fotoğraflı) ve fiyatı yoktur.
 * Ürün kartı ölçüm sayfaları ve testler `ORNEK_MODELLER`i (md-1…md-6) kullanır; o kayıtlar listede bu satırların ARDINDA (adı "Örnek …") durur.
 */
const proto = (n: number, sku: string, ad: string, adEn: string, aile: string, aileAd: string, marka: string, tur: string, turEn: string): OrnekModel => ({
  id: `pm-${n}`,
  sku,
  model_kodu: sku,
  ad_tr: ad,
  ad_en: adEn,
  aile_id: aile,
  aile_ad_tr: aileAd,
  marka_ad: marka,
  durum: 'yayinda',
  teklif_modu: false,
  kdv_orani: 20,
  gorsel_sayisi: 1,
  stok_adedi: null,
  fiyat: null,
  tur_ad_tr: tur,
  tur_ad_en: turEn,
})
const AVENS = ['pa-1', 'AVenS Elektrikli Kanal Isıtıcıları', 'AVenS', 'Elektrikli Kanal Isıtıcıları', 'Electric Duct Heaters'] as const
const NICOTRA = ['pa-2', 'Nicotra Gebhardt ADH Sık Kanatlı Radyal Fanlar', 'Nicotra Gebhardt', 'Radyal Fanlar', 'Centrifugal Fans'] as const
/** Prototip ilk sayfasının 15-50. satırları: "ad~kod~seri sırası~tür sırası~F (fotoğrafsız)". Sıra numaraları aşağıdaki tablolara bakar. */
const PROTOTIP_SERILER: readonly (readonly [string, string])[] = [
  ['AVenS Elektrikli Kanal Isıtıcıları', 'AVenS'],
  ['Nicotra Gebhardt ADH Sık Kanatlı Radyal Fanlar', 'Nicotra Gebhardt'],
  ['Nicotra Gebhardt AT Çift Emişli Radyal Fanlar', 'Nicotra Gebhardt'],
  ['AVenS Isı Geri Kazanım Cihazları', 'AVenS'],
  ['AVenS Dikdörtgen Kanal Tipi Radyal Fanlar', 'AVenS'],
  ['AVenS Hız Anahtarları', 'AVenS'],
  ['AVenS QE-B Kasa', 'AVenS'],
  ['AVenS Hücreli Aspiratörler HF/FW', 'AVenS'],
]
const PROTOTIP_TURLER: readonly (readonly [string, string])[] = [
  ['Elektrikli Kanal Isıtıcıları', 'Electric Duct Heaters'],
  ['Radyal Fanlar', 'Centrifugal Fans'],
  ['Merkezi Isı Geri Kazanım Cihazları', 'Central Heat Recovery Units'],
  ['Kanal Tipi Fanlar', 'Duct Fans'],
  ['Hız Anahtarları', 'Speed Controllers'],
  ['Banyo Fanları', 'Bathroom Fans'],
  ['Hücreli Aspiratörler', 'Cabinet Extractors'],
]
const protoSatir = (n: number, satir: string): OrnekModel => {
  const [ad = '', sku = '', si = '0', ti = '0', foto = ''] = satir.split('~')
  const [seriAd, markaAd] = PROTOTIP_SERILER[Number(si)] ?? ['', '']
  const [turTr, turEn] = PROTOTIP_TURLER[Number(ti)] ?? ['', '']
  return { ...proto(n, sku, ad, ad, `pa-${Number(si) + 1}`, seriAd, markaAd, turTr, turEn), gorsel_sayisi: foto === 'F' ? 0 : 1 }
}
const PROTOTIP_MODELLER: readonly OrnekModel[] = [
  proto(1, 'AVE-13034', '12 kW Elektrikli Isıtıcı', '12 kW Electric Duct Heater', ...AVENS),
  proto(2, 'AVE-13038', '15 kW Elektrikli Isıtıcı', '15 kW Electric Duct Heater', ...AVENS),
  proto(3, 'AVE-13039', '18 kW Elektrikli Isıtıcı', '18 kW Electric Duct Heater', ...AVENS),
  proto(4, 'AVE-13037', '3 kW Elektrikli Isıtıcı', '3 kW Electric Duct Heater', ...AVENS),
  proto(5, 'AVE-13032', '6 kW Elektrikli Isıtıcı', '6 kW Electric Duct Heater', ...AVENS),
  proto(6, 'AVE-13033', '9 kW Elektrikli Isıtıcı', '9 kW Electric Duct Heater', ...AVENS),
  proto(7, 'NIC-11956', 'ADH-1000-K', 'ADH-1000-K', ...NICOTRA),
  proto(8, 'NIC-11942', 'ADH-200 E2', 'ADH-200 E2', ...NICOTRA),
  proto(9, 'NIC-11943', 'ADH-225 E2', 'ADH-225 E2', ...NICOTRA),
  proto(10, 'NIC-11947', 'ADH-355 E2', 'ADH-355 E2', ...NICOTRA),
  proto(11, 'NIC-11948', 'ADH-400 E2', 'ADH-400 E2', ...NICOTRA),
  proto(12, 'NIC-11949', 'ADH-450 E2', 'ADH-450 E2', ...NICOTRA),
  proto(13, 'NIC-11950', 'ADH-500 E2', 'ADH-500 E2', ...NICOTRA),
  proto(14, 'NIC-11951', 'ADH-560 E2', 'ADH-560 E2', ...NICOTRA),
  ...[
    'AT 10/10~NIC-11934~2~1~', 'AT 10/8~NIC-11933~2~1~', 'AT 12/12~NIC-11936~2~1~F', 'AT 12/9~NIC-11935~2~1~', 'AT 15/11~NIC-11937~2~1~F', 'AT 15/15~NIC-11938~2~1~',
    'AT 18/13~NIC-11939~2~1~', 'AT 18/18~NIC-11940~2~1~F', 'AT 20/15~NIC-AT-20-15~2~1~F', 'AT 20/20~NIC-AT-20-20~2~1~F', 'AT 22/15~NIC-AT-22-15~2~1~F', 'AT 22/22~NIC-AT-22-22~2~1~F',
    'AT 25/20~NIC-AT-25-20~2~1~F', 'AT 25/25~NIC-AT-25-25~2~1~F', 'AT 28/20~NIC-AT-28-20~2~1~F', 'AT 28/28~NIC-AT-28-28~2~1~F', 'AT 30/20~NIC-AT-30-20~2~1~F', 'AT 30/28~NIC-AT-30-28~2~1~F',
    'AT 7/7~NIC-11930~2~1~', 'AT 9/7~NIC-11931~2~1~', 'AT 9/9~NIC-11932~2~1~', 'AVenS 1000 ISI GERİ KAZANIM CİHAZI~AVE-13011~3~2~', 'AVENS 100x50~AVE-1410~4~3~',
    'AVenS 2,5 A HIZ ANAHTARI~AVE-60006~5~4~', 'AVenS 2000 ISI GERİ KAZANIM CİHAZI~AVE-13013~3~2~', 'AVENS 40x20~AVE-1200~4~3~', 'AVenS 5 A HIZ ANAHTARI~AVE-01801~5~4~',
    'AVENS 50x25~AVE-1250~4~3~', 'AVENS 60x30~AVE-1316~4~3~', 'AVENS 60x35~AVE-1317~4~3~', 'AVENS 70x40~AVE-1355~4~3~', 'AVenS 750 ISI GERİ KAZANIM CİHAZI~AVE-13010~3~2~',
    'AVENS 80x50~AVE-1360~4~3~', 'AVenS QE-B I K90 S 2L~AVE-11569~6~5~', 'AVenS-HF/FW 10/10 2,2 kW~AVE-20120~7~6~', 'AVenS-HF/FW 12/12 3 kW~AVE-20130~7~6~',
  ].map((satir, i) => protoSatir(15 + i, satir)),
]

const ORNEK_MODELLER: readonly OrnekModel[] = [
  { id: 'md-1', sku: 'ORNEK-A1-100', model_kodu: 'A1-100', ad_tr: 'Örnek Kanal Fanı 100', ad_en: 'Example Duct Fan 100', aile_id: 'a-1', aile_ad_tr: 'Örnek Seri A1', marka_ad: 'Örnek Marka Bir', durum: 'yayinda', teklif_modu: false, kdv_orani: 20, gorsel_sayisi: 3, stok_adedi: 24, fiyat: { min: 10000, max: 10000, para_birimi: 'TRY' } },
  { id: 'md-2', sku: 'ORNEK-A1-125', model_kodu: 'A1-125', ad_tr: 'Örnek Kanal Fanı 125', ad_en: 'Example Duct Fan 125', aile_id: 'a-1', aile_ad_tr: 'Örnek Seri A1', marka_ad: 'Örnek Marka Bir', durum: 'yayinda', teklif_modu: false, kdv_orani: 20, gorsel_sayisi: 2, stok_adedi: 8, fiyat: { min: 12500, max: 12500, para_birimi: 'TRY' } },
  { id: 'md-3', sku: 'ORNEK-A2-160', model_kodu: 'A2-160', ad_tr: 'Örnek Kanal Fanı 160', ad_en: 'Example Duct Fan 160', aile_id: 'a-2', aile_ad_tr: 'Örnek Seri A2', marka_ad: 'Örnek Marka Bir', durum: 'yayinda', teklif_modu: true, kdv_orani: 20, gorsel_sayisi: 1, stok_adedi: null, fiyat: { min: 320, max: 320, para_birimi: 'EUR' } },
  { id: 'md-4', sku: 'ORNEK-A2-200', model_kodu: 'A2-200', ad_tr: 'Örnek Kanal Fanı 200', ad_en: 'Example Duct Fan 200', aile_id: 'a-2', aile_ad_tr: 'Örnek Seri A2', marka_ad: 'Örnek Marka Bir', durum: 'taslak', teklif_modu: false, kdv_orani: 20, gorsel_sayisi: 1, stok_adedi: null, fiyat: { min: 450, max: 450, para_birimi: 'EUR' } },
  { id: 'md-5', sku: 'ORNEK-B1-250', model_kodu: 'B1-250', ad_tr: 'Örnek Çatı Fanı 250', ad_en: 'Example Roof Fan 250', aile_id: 'a-3', aile_ad_tr: 'Örnek Seri B1', marka_ad: 'Örnek Marka İki', durum: 'taslak', teklif_modu: false, kdv_orani: 20, gorsel_sayisi: 1, stok_adedi: 0, fiyat: null },
  { id: 'md-6', sku: 'ORNEK-B1-315', model_kodu: 'B1-315', ad_tr: 'Örnek Çatı Fanı 315', ad_en: 'Example Roof Fan 315', aile_id: 'a-3', aile_ad_tr: 'Örnek Seri B1', marka_ad: 'Örnek Marka İki', durum: 'arsiv', teklif_modu: false, kdv_orani: 20, gorsel_sayisi: 2, stok_adedi: 3, fiyat: null },
]

/** Arama, süzgeç, sıralama ve sayfalama argümanlarını uygular (RPC'nin sözleşmesi: p_ara, p_durum, p_aile_id, p_fotosuz, p_sirala, p_yon, p_sayfa, p_boyut). */
function modelListesi(arg: Record<string, unknown>): unknown {
  const ara = typeof arg.p_ara === 'string' ? arg.p_ara.trim().toLowerCase() : ''
  const durum = typeof arg.p_durum === 'string' ? arg.p_durum : null
  const aile = typeof arg.p_aile_id === 'string' ? arg.p_aile_id : null
  const fotosuz = arg.p_fotosuz === true
  const boyut = typeof arg.p_boyut === 'number' && arg.p_boyut >= 1 ? Math.floor(arg.p_boyut) : 25
  const sayfa = typeof arg.p_sayfa === 'number' && arg.p_sayfa >= 1 ? Math.floor(arg.p_sayfa) : 1
  const azalan = arg.p_yon === 'desc'
  const suzulen = [...PROTOTIP_MODELLER, ...ORNEK_MODELLER].filter(
    (m) =>
      (ara === '' || [m.sku, m.model_kodu, m.ad_tr, m.ad_en].some((s) => s.toLowerCase().includes(ara))) &&
      (durum === null || m.durum === durum) &&
      (aile === null || m.aile_id === aile) &&
      (!fotosuz || m.gorsel_sayisi === 0),
  ).sort((a, b) => a.ad_tr.localeCompare(b.ad_tr, 'tr') * (azalan ? -1 : 1))
  return { toplam: suzulen.length, sayfa, boyut, satirlar: suzulen.slice((sayfa - 1) * boyut, sayfa * boyut) }
}
const KULLANICI_ID = '00000000-0000-4000-8000-0000000000c2'
const T = OLCUM_KIRACI_ID

const marka = (id: string, ad: string, durum: string, sira: number): PanelSatir => ({ id, tenant_id: T, ad, durum, sira })
const kategori = (id: string, kod: string, ad: string, adEn: string): PanelSatir => ({
  id,
  tenant_id: T,
  kod,
  ad_tr: ad,
  ad_en: adEn,
  baslik: false,
  durum: 'yayinda',
  kart_kolonlari: ['debi', 'basinc'],
})
const aile = (id: string, kod: string, ad: string, adEn: string, durum: string, markaId: string, kategoriId: string): PanelSatir => ({
  id,
  tenant_id: T,
  kod,
  seri_kodu: kod.toUpperCase(),
  ad_tr: ad,
  ad_en: adEn,
  durum,
  marka_id: markaId,
  kategori_id: kategoriId,
})
const gorsel = (id: string, modelId: string, tur: 'model' | 'seri', sira: number, altTr: string | null, altEn: string | null, durum: string): PanelSatir => ({
  id,
  tenant_id: T,
  model_id: modelId,
  // Tablo kısıtı (katalog_model_gorsel_yol_medya_ck) yolu medya adresiyle sınırlar; aynı şekil kullanılır ki önizleme adresi gerçekteki gibi çözülsün (dosya örnektir).
  yol: `https://medya.venthub.com.tr/katalog/ornek-${id}.jpg`,
  foto_turu: tur,
  sira,
  alt_tr: altTr,
  alt_en: altEn,
  durum,
  created_at: `2026-12-1${sira}T10:00:00Z`,
})
const talep = (id: string, tur: string, durum: string, ad: string, eposta: string, firma: string, il: string, gun: number, ihtiyac: string): PanelSatir => ({
  id: `00000000-0000-4000-8000-${id.replace(/\D/g, '').padStart(12, '0')}`,
  tenant_id: T,
  tur,
  kaynak: 'site',
  durum,
  ad,
  eposta,
  telefon: '+90 500 000 00 00',
  firma,
  rol: 'mekanik-muteahhit',
  donus_kanallari: ['eposta'],
  il,
  proje_durumu: 'var',
  zaman: 'hemen',
  proje_adi: null,
  ek_not: null,
  ihtiyac,
  teknik: null,
  red_nedeni: null,
  pazarlama_izni: false,
  created_at: `${gunOnce(gun)}T10:00:00Z`,
  urunler: [{ sku: 'ORNEK-FAN-1', ad: 'Örnek aksiyel fan', adet: 2 }],
})
const yazi = (id: string, kod: string, baslik: string, durum: string, raf: string, gun: number): PanelSatir => ({
  id,
  tenant_id: T,
  kod,
  tur: 'rehber',
  raf,
  baslik_tr: baslik,
  baslik_en: `${baslik} (EN)`,
  slug_en: kod,
  durum,
  guncelleme_tarihi: `2026-12-${String(gun).padStart(2, '0')}`,
  yayin_tarihi: durum === 'yayinda' ? `2026-12-${String(gun).padStart(2, '0')}` : null,
})

const SIPARIS_ID = (n: number): string => `00000000-0000-4000-8000-0000000005${String(n).padStart(2, '0')}`
const GUNCELLEME = '2026-12-20T09:00:00.123456+00:00'

/** Site siparişi örneği (STS-115): her durum birer geçişi gösterir. `updated_at` doludur (geçiş düğmeleri çizilir; ölçüm yolunda eylem yok, hiçbiri çalışmaz). */
const siparis = (n: number, ek: Record<string, string | number | null>): PanelSatir => ({
  id: SIPARIS_ID(n),
  tenant_id: OLCUM_KIRACI_ID,
  order_number: `ORNEK-2026-00${n}`,
  currency: 'TRY',
  payment_method: 'havale',
  customer_email: `ornek.musteri${n}@venthub.test`,
  carrier: null,
  shipping_carrier: null,
  tracking_number: null,
  shipping_tracking_number: null,
  coupon_code: null,
  coupon_discount: null,
  shipping_method: 'standart',
  created_at: `2026-12-1${n}T10:00:00Z`,
  updated_at: GUNCELLEME,
  ...ek,
})

const kalem = (siparisNo: number, ad: string, adet: number, fiyat: number): PanelSatir => ({ tenant_id: OLCUM_KIRACI_ID, order_id: SIPARIS_ID(siparisNo), product_name: ad, quantity: adet, unit_price: fiyat })

const kupon = (n: number, kod: string, ek: Record<string, string | number | boolean | null> = {}): PanelSatir => ({
  id: `00000000-0000-4000-8000-0000000007${String(n).padStart(2, '0')}`,
  tenant_id: OLCUM_KIRACI_ID,
  code: kod,
  discount_type: 'percentage',
  discount_value: 10,
  minimum_order_amount: null,
  usage_limit: null,
  used_count: 0,
  is_active: true,
  valid_from: null,
  valid_until: null,
  created_at: `2026-12-0${n}T10:00:00Z`,
  updated_at: GUNCELLEME,
  ...ek,
})

const uye = (n: number, rol: string, ad: string | null): PanelSatir => ({ id: `00000000-0000-4000-8000-0000000008${String(n).padStart(2, '0')}`, tenant_id: OLCUM_KIRACI_ID, role: rol, full_name: ad, created_at: `2026-11-0${n}T10:00:00Z` })

/** Ölçüm yolunda Kullanıcılar ekranının sabit oturumu: firma sahibi (super_admin), örnek kiracı, kimlik user_profiles örneğindeki ilk satır. Üretim kimlik koduna dokunulmaz (gövdeye parametre olarak verilir). */
export const OLCUM_FIRMA_SAHIBI_OTURUMU = { oturumRolu: 'super_admin', kiraciId: OLCUM_KIRACI_ID, benimId: '00000000-0000-4000-8000-000000000801' } as const

const KULLANICI_EPOSTALARI: readonly PanelSatir[] = [
  { id: '00000000-0000-4000-8000-000000000801', email: 'ornek.sahip@venthub.test', phone: '0000 000 00 01', role: 'super_admin' },
  { id: '00000000-0000-4000-8000-000000000802', email: 'ornek.satis@venthub.test', phone: '0000 000 00 02', role: 'sales' },
  { id: '00000000-0000-4000-8000-000000000803', email: 'ornek.musteri@venthub.test', phone: '0000 000 00 03', role: 'user' },
  { id: '00000000-0000-4000-8000-000000000805', email: 'ornek.icerik@venthub.test', phone: '0000 000 00 05', role: 'moderator' },
  { id: '00000000-0000-4000-8000-000000000806', email: 'ornek.izleyici@venthub.test', phone: '0000 000 00 06', role: 'viewer' },
]

export const PANEL_OLCUM_VERISI: PanelOlcumVerisi = {
  kullanici: { id: KULLANICI_ID, eposta: 'ornek.yonetici@venthub.test', kiraciId: T },
  tablolar: {
    katalog_marka: [
      marka('m-1', 'Örnek Marka A', 'yayinda', 1),
      marka('m-2', 'Örnek Marka B', 'yayinda', 2),
      marka('m-3', 'Örnek Marka C', 'taslak', 3),
    ],
    katalog_kategori: [
      kategori('k-1', 'kanal-fani', 'Örnek Kanal Fanları', 'Example Duct Fans'),
      kategori('k-2', 'cati-fani', 'Örnek Çatı Fanları', 'Example Roof Fans'),
    ],
    katalog_aile: [
      aile('a-1', 'ornek-a1', 'Örnek Seri A1', 'Example Series A1', 'yayinda', 'm-1', 'k-1'),
      aile('a-2', 'ornek-a2', 'Örnek Seri A2', 'Example Series A2', 'yayinda', 'm-1', 'k-1'),
      aile('a-3', 'ornek-b1', 'Örnek Seri B1', 'Example Series B1', 'taslak', 'm-2', 'k-2'),
    ],
    katalog_model: [
      { id: 'md-1', tenant_id: T, aile_id: 'a-1', sku: 'ORNEK-A1-100', ad_tr: 'Örnek Kanal Fanı 100', ad_en: 'Example Duct Fan 100', durum: 'yayinda' },
      { id: 'md-2', tenant_id: T, aile_id: 'a-1', sku: 'ORNEK-A1-125', ad_tr: 'Örnek Kanal Fanı 125', ad_en: 'Example Duct Fan 125', durum: 'yayinda' },
      { id: 'md-3', tenant_id: T, aile_id: 'a-2', sku: 'ORNEK-A2-160', ad_tr: 'Örnek Kanal Fanı 160', ad_en: 'Example Duct Fan 160', durum: 'yayinda' },
      { id: 'md-4', tenant_id: T, aile_id: 'a-2', sku: 'ORNEK-A2-200', ad_tr: 'Örnek Kanal Fanı 200', ad_en: 'Example Duct Fan 200', durum: 'yayinda' },
      { id: 'md-5', tenant_id: T, aile_id: 'a-3', sku: 'ORNEK-B1-250', ad_tr: 'Örnek Çatı Fanı 250', ad_en: 'Example Roof Fan 250', durum: 'yayinda' },
      { id: 'md-6', tenant_id: T, aile_id: 'a-3', sku: 'ORNEK-B1-315', ad_tr: 'Örnek Çatı Fanı 315 (taslak)', ad_en: 'Example Roof Fan 315 (draft)', durum: 'taslak' },
      // Gerçek duruma benzeyen uzun ürün adı (Ürün ilişkileri ekranında yayında üst üste binen yazı bu yüzden kaçmıştı, 28 Aralık): hücre ad + kod iki satırda kalmalı, taşmamalı.
      { id: 'md-7', tenant_id: T, aile_id: 'a-1', sku: 'ORNEK-A1-UZUN-315', ad_tr: 'Örnek Sessiz Çalışan Yüksek Basınçlı Dikdörtgen Kesitli Kanal Tipi Aksiyal Fan, Yalıtımlı Gövde ve Ters Akış Damperli, 315 mm', ad_en: 'Example Low-Noise High-Pressure Rectangular Inline Axial Fan, Insulated Casing with Backdraft Damper, 315 mm', durum: 'yayinda' },
    ],
    // Ürün ilişkileri ekranı (URN-413 ÜI-15): beş ilişki, her türden bir tane; uçlar yukarıdaki model satırlarındandır (taslak model kullanılmaz).
    katalog_model_iliski: [
      iliski('il-1', 'md-1', 'md-5', 'aksesuar'),
      iliski('il-2', 'md-1', 'md-2', 'zorunlu'),
      iliski('il-3', 'md-3', 'md-4', 'alternatif'),
      iliski('il-4', 'md-4', 'md-3', 'yedek'),
      iliski('il-5', 'md-5', 'md-1', 'uyumsuz'),
      // Gerçek duruma benzeyen kayıtlar: uzun adlı kaynak ürün (md-7) ve uzun adlı hedef; md-6 (taslak) ve md-2 hiçbir ilişkide KAYNAK değildir (ilişkisi olmayan ürün).
      iliski('il-6', 'md-7', 'md-1', 'alternatif'),
      iliski('il-7', 'md-3', 'md-7', 'aksesuar'),
    ],
    // Görseller ekranı (URN-392): model galerisi satırları (GORSEL_SECIM kolonları + tenant_id). Her model_id yukarıdaki katalog_model satırlarından biridir.
    katalog_model_gorsel: [
      gorsel('g-1', 'md-1', 'model', 1, 'Örnek kanal fanı 100 ön görünüş', 'Example duct fan 100 front view', 'yayinda'),
      gorsel('g-2', 'md-1', 'model', 2, null, null, 'yayinda'),
      gorsel('g-3', 'md-2', 'model', 1, 'Örnek kanal fanı 125 ön görünüş', null, 'yayinda'),
      gorsel('g-4', 'md-2', 'seri', 2, null, null, 'taslak'),
      gorsel('g-5', 'md-3', 'model', 1, 'Örnek kanal fanı 160 ön görünüş', 'Example duct fan 160 front view', 'arsiv'),
    ],
    katalog_fiyat_listesi: [
      { id: 'fl-1', tenant_id: T, kod: 'ORNEK-PERAKENDE', segment: 'perakende', para_birimi: 'TRY', gecerli_bas: '2026-01-01', gecerli_bit: null, aktif: true, durum: 'yayinda' },
      { id: 'fl-2', tenant_id: T, kod: 'ORNEK-BAYI', segment: 'bayi', para_birimi: 'EUR', gecerli_bas: '2026-01-01', gecerli_bit: null, aktif: true, durum: 'yayinda' },
    ],
    katalog_model_fiyat: [
      fiyatSatiri('mf-1', 'md-1', 'fl-1', 'TRY', 10000),
      fiyatSatiri('mf-2', 'md-2', 'fl-1', 'TRY', 12500),
      fiyatSatiri('mf-3', 'md-3', 'fl-2', 'EUR', 320),
      fiyatSatiri('mf-4', 'md-4', 'fl-2', 'EUR', 450),
    ],
    currency_rates: [
      kurSatiri('cr-1', 'USD', 36.1, 0),
      kurSatiri('cr-2', 'EUR', 39.4, 0),
      kurSatiri('cr-3', 'USD', 36.0, 1),
    ],
    katalog_ozellik_grup: [
      { tenant_id: T, kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1, durum: 'yayinda' },
      { tenant_id: T, kod: 'olcu', etiket_tr: 'Ölçüler', etiket_en: 'Dimensions', sira: 2, durum: 'yayinda' },
    ],
    katalog_ozellik: [
      { tenant_id: T, anahtar: 'debi', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'performans', birim: 'm³/h', sira: 1, durum: 'yayinda' },
      { tenant_id: T, anahtar: 'basinc', etiket_tr: 'Basınç', etiket_en: 'Pressure', grup: 'performans', birim: 'Pa', sira: 2, durum: 'yayinda' },
      { tenant_id: T, anahtar: 'cap', etiket_tr: 'Çap', etiket_en: 'Diameter', grup: 'olcu', birim: 'mm', sira: 3, durum: 'taslak' },
    ],
    uygulama_mahal: [
      { id: 'u-1', tenant_id: T, kod: 'ofis', tip: 'mahal', ad_tr: 'Örnek Ofis', ad_en: 'Example Office' },
      { id: 'u-2', tenant_id: T, kod: 'konut', tip: 'mekan', ad_tr: 'Örnek Konut', ad_en: 'Example Home' },
    ],
    icerik_yazi: [
      yazi('y-1', 'ornek-rehber-1', 'Örnek rehber yazısı bir', 'yayinda', 'bina', 20),
      // Canlıda RLS yalnız yayındaki yazıyı verir; ölçüm verisinde Taslak satırı ekran notuyla çelişirdi (URN-400).
      yazi('y-2', 'ornek-rehber-2', 'Örnek rehber yazısı iki', 'yayinda', 'bina', 21),
      yazi('y-3', 'ornek-rehber-3', 'Örnek rehber yazısı üç', 'yayinda', 'ticari', 22),
    ],
    venthub_orders: [
      siparis(1, { status: 'confirmed', payment_status: 'paid', total_amount: 12500 }),
      siparis(2, { status: 'shipped', payment_status: 'paid', total_amount: 10000, shipping_carrier: 'Örnek Kargo', shipping_tracking_number: 'ORNEK-TAKIP-0001' }),
      siparis(3, { status: 'pending', payment_status: 'pending', total_amount: 3200, payment_method: 'kart', coupon_code: 'ORNEK10', coupon_discount: 320 }),
      siparis(4, { status: 'delivered', payment_status: 'paid', total_amount: 640 }),
    ],
    venthub_order_items: [kalem(1, 'Örnek Kanal Fanı 125', 1, 12500), kalem(2, 'Örnek Kanal Fanı 100', 1, 10000), kalem(3, 'Örnek Aksesuar', 2, 1600), kalem(4, 'Örnek Filtre', 4, 160)],
    coupons: [
      kupon(1, 'ORNEK10'),
      kupon(2, 'ORNEKSABIT', { discount_type: 'fixed_amount', discount_value: 250, minimum_order_amount: 2000, usage_limit: 50, used_count: 7, valid_from: '2026-12-01T00:00:00Z', valid_until: '2027-01-31T20:59:59Z' }),
      kupon(3, 'ORNEKESKI', { is_active: false, used_count: 12 }),
    ],
    user_profiles: [
      uye(1, 'super_admin', 'Örnek Yönetici'),
      uye(2, 'sales', 'Örnek Satış'),
      uye(3, 'user', 'Örnek Müşteri'),
      uye(4, 'user', null),
      uye(5, 'moderator', 'Örnek İçerik'),
      uye(6, 'viewer', 'Örnek İzleyici'),
    ],
    // Müşteri talepleri (TSR-266): örnek kişiler, `.test` e-posta ve sıfırlı telefon (gerçek kişi verisi yok). Zaman her açılışta bugüne göre kurulur.
    satis_talep: [
      talep('t-1', 'teklif', 'alindi', 'Örnek Kişi Bir', 'ornek.bir@venthub.test', 'Örnek Mekanik A.Ş.', 'Kocaeli', 1, 'Depo havalandırması için aksiyel fan'),
      // Prototip örnek verisi: tüm talepler teklif talebidir (prototipte "Geri arama" türü ve "Kapandı" durumu yoktur); sol süzgeç seçenekleri veriden geldiği için ölçüm sayfası prototiple aynı seçenekleri gösterir.
      talep('t-2', 'teklif', 'alindi', 'Örnek Kişi İki', 'ornek.iki@venthub.test', 'Örnek Yapı Ltd.', 'İstanbul', 2, 'Egzoz hattı için danışma'),
      talep('t-3', 'teklif', 'teklif_hazirlaniyor', 'Örnek Kişi Üç', 'ornek.uc@venthub.test', 'Örnek Tesisat', 'Ankara', 4, 'Otopark jet fan seti'),
      talep('t-4', 'teklif', 'teklif_gonderildi', 'Örnek Kişi Dört', 'ornek.dort@venthub.test', 'Örnek Mühendislik', 'İzmir', 7, 'Mutfak davlumbaz fanı'),
      talep('t-5', 'teklif', 'reddedildi', 'Örnek Kişi Beş', 'ornek.bes@venthub.test', 'Örnek Otel', 'Antalya', 12, 'Hava perdesi bilgi'),
    ],
    // İmha günlüğü: son koşum taze ve kalan 0 (uyarı çizilmez); açılışta bugüne göre kurulur.
    satis_talep_imha_gunlugu: [
      { kosum_id: 'k-1', kosum_zamani: new Date(Date.now() - 6 * 3_600_000).toISOString(), silinen: 0, kalan: 0, parti_sayisi: 1, tenant_id: T },
    ],
    firma_ayar: [
      { tenant_id: T, alan: 'firma', deger: { unvan: 'Örnek Firma A.Ş.', kisa_ad: 'Örnek Firma', vergi_no: '0000000000', iban: 'TR00 0000 0000 0000 0000 0000 00' }, updated_at: '2026-12-20T09:00:00Z' },
      { tenant_id: T, alan: 'genel', deger: { para_birimi: 'TRY', dil: 'tr' }, updated_at: '2026-12-20T09:00:00Z' },
      { tenant_id: T, alan: 'gorunum', deger: { tema: 'acik' }, updated_at: '2026-12-20T09:00:00Z' },
      {
        tenant_id: T,
        alan: 'magaza',
        deger: { satis_kipi: 'ikisi', fiyat_gosterimi: 'gizli', havale_acik: true, iban: 'TR00 0000 0000 0000 0000 0000 00', alici_adi: 'Örnek Alıcı Ünvanı', site_basligi: 'Örnek Mağaza' },
        updated_at: '2026-12-20T09:00:00Z',
      },
    ],
  },
  rpcler: {
    // Yalnız okuma işlevleri kayıtlıdır. Yazma işlevleri (kupon_*, siparis_*, iade_gecis) bilerek KAYITSIZ: ölçüm yolunda çağrılırsa OLCUM_RPC_YOK ile görünür hata verir.
    // İade okuma yanıtı iade ekranı dizinindedir (iade tutarı ve yönetici notu alanları yalnız orada ve okuma katmanında geçebilir: INV-YENI-SITE-IC-NOT-SIZINTI-1).
    ...IADE_OLCUM_RPCLERI,
    admin_kupon_gecmisi: [{ id: 'kg-1', at: '2026-12-02T10:00:00Z', action: 'CREATE', before: null, after: { type: 'percentage', value: 10, is_active: true }, comment: 'Örnek kampanya' }],
    satis_kipi_oku: { acik: false, damga: '2026-12-20T09:00:00Z' },
    // Kullanıcılar ekranı e-postayı yalnız bu işlevden okur (STS-126). Gerçek işlev telefon da döndürür: örnekte de var ki okuma katmanının onu ATTIĞI ölçülsün (ekranda telefon çıkmaz).
    admin_list_all_users: KULLANICI_EPOSTALARI,
    katalog_panel_model_liste: modelListesi,
    // Ürün kartı ölçümü (URN-404): kart SKU çözümlemesine tür adı ekleyen liste sarmalayıcısı ve model okuma RPC'si (sonraki kayıt öncekinin üstüne yazar).
    ...urunKartiRpcleri(modelListesi),
  },
}

/**
 * `?bos=1` (STS-125): Satış ekranlarının (Müşteri talepleri, Site siparişleri, İadeler, Kuponlar, Site kullanıcıları) BOŞ okuma verisi. Tablolar ve iade okuma işlevi boş döner;
 * hata DEĞİL gerçek "kayıt yok" hâli çizilsin diye talep okumasının yetki sorusu (`erp_yetki_alan_k`) "var" yanıtlar (yoksa boş liste "okunamadı" sayılırdı). Öteki ekranların verisi
 * değişmez (imha günlüğü dahil: taze koşum, uyarı çizilmez). Yalnız `lib/panel-olcum/istemci.ts` seçer.
 */
export const PANEL_OLCUM_BOS_VERISI: PanelOlcumVerisi = {
  ...PANEL_OLCUM_VERISI,
  // Katalog (URN-407 ölçümü): boş katalog başlangıç kartları ve seri seviyesi boş hâli; model listesi RPC'si boş sayfa döner (toplam 0, süzgeçsiz).
  tablolar: {
    ...PANEL_OLCUM_VERISI.tablolar,
    venthub_orders: [],
    venthub_order_items: [],
    coupons: [],
    user_profiles: [],
    satis_talep: [],
    icerik_yazi: [],
    katalog_marka: [],
    katalog_kategori: [],
    katalog_aile: [],
    katalog_model: [],
    katalog_model_iliski: [],
  },
  rpcler: {
    ...PANEL_OLCUM_VERISI.rpcler,
    ...IADE_OLCUM_BOS_RPCLERI,
    erp_yetki_alan_k: true,
    admin_list_all_users: [],
    katalog_panel_model_liste: (arg: Record<string, unknown>): unknown => ({ toplam: 0, sayfa: typeof arg.p_sayfa === 'number' ? arg.p_sayfa : 1, boyut: typeof arg.p_boyut === 'number' ? arg.p_boyut : 50, satirlar: [] }),
  },
}
