import { type TeklifOkuma, teklifleriCoz, yetkiyeGoreSuz } from './okuma'

/**
 * Teklifler ekranının ÖLÇÜM yolu örnek verisi (STS-141): Tasarım'ın prototip ölçümünde kullandığı 12 teklifin tarifi (`TASARIM-teklifler-prototip-ornek-tarif`):
 * 5 cari (Örnek Firma A, B, F, G, H) sırayla döner (`i % 5`); durumlar sırayla taslak, taslak, onay bekliyor, gönderildi, gönderildi, kabul, siparişe döndü,
 * kayıp, iptal, taslak, gönderildi, gönderildi; her teklifte TEK satır: ad "Kalem i", miktar `2 + i`, birim fiyat `1000 * (i + 1)`; geçerlilik `bugün + (i - 4) * 3` gün.
 * Kâr, proje ve görüşme alanları boştur (hücre "–"). SORUMLU yalnız bu ölçüm örneğinde doludur (aşağıda `OLCUM_SORUMLULAR`): prototipin avatar çizimi ölçülsün diye; gerçek okuma
 * yolunda sorumlu ayrı okumadan gelir (STS-154, `teklifleriOku` içinde `sorumlulariOku`; `venthub_quotes.user_id` MÜŞTERİ hesabıdır); çözücü (`teklifleriCoz`) onu doldurmaz. Ham satırlar gerçek okumanın AYNI çözücüsünden (`teklifleriCoz`) geçer: ölçümde görünen tutar, durum
 * ve hızlı görünüm sayıları üretimdeki kodla hesaplanır. Veri sabittir ve sahtedir; `OLCUM_SIMDI` sabit "bugün"dür. Yalnız `(panel-olcum)` sayfası kapıdan sonra içe
 * alır; üretim yolu bu dosyayı bilmez.
 *
 * UYDURMA (deterministik) alanlar: kimlik, numara (TK2026{0001+i}), kaynak (dizi sırasına göre pdp/cart/project), oluşturma zamanı (`OLCUM_SIMDI` + `OLUSTURMA_DAKIKA[i]` dakika:
 * hepsi "bugün"; gün eşitken tablo oluşturma zamanına göre sıralar, Tasarım ölçümünün Taslak sırası 0010, 0002, 0003, 0001 olduğundan o dört kaydın dakikaları buna göre verildi,
 * öteki kayıtlar dizi sırasıdır), KDV oranı (%20), para birimi (TRY), kiracı. Gönderim tarihi yoktur (cevapsız sayılmaz).
 * Canlı şemada karşılığı olmayan "Onay bekliyor" durumu `draft` (Taslak) olarak yazılır.
 */
export const OLCUM_SIMDI = new Date('2026-12-26T09:00:00Z')

const KIRACI = '00000000-0000-4000-8000-0000000000c1'
const KAYNAKLAR = ['pdp', 'cart', 'project'] as const
const CARILER = ['Örnek Firma A', 'Örnek Firma B', 'Örnek Firma F', 'Örnek Firma G', 'Örnek Firma H'] as const

type Durum = 'draft' | 'quoted' | 'accepted' | 'converted' | 'rejected' | 'expired' | 'cancelled'

/** Tarifteki durum sırası (onay_bekliyor canlıda yok: taslak yazılır). */
const DURUMLAR: readonly Durum[] = ['draft', 'draft', 'draft', 'quoted', 'quoted', 'accepted', 'converted', 'rejected', 'cancelled', 'draft', 'quoted', 'quoted']

/** Kayıt i'nin oluşturma zamanı = `OLCUM_SIMDI` + bu kadar dakika (azalan tarih sırası: 0010 > 0002 > 0003 > 0001 Taslak grubunda; öteki durumlar dizi sırasında). */
const OLUSTURMA_DAKIKA: readonly number[] = [0, 20, 10, 3, 4, 5, 6, 7, 8, 30, 10, 11]

const GUN_MS = 86_400_000
const tarih = (ofsetGun: number): string => new Date(OLCUM_SIMDI.getTime() + ofsetGun * GUN_MS).toISOString().slice(0, 10)

const TEMEL_ADET = 12
/** `?n=` üst sınırı (ölçüm yolu; sayfalama ölçmek için yeter, bellek ve çizim süresini şişirmez). */
export const OLCUM_EN_COK = 500

/**
 * `?n=` adres değeri → kayıt sayısı. YALNIZ ölçüm yolu okur (üretim sayfası bu dosyayı bilmez). Yalnız onluk tam sayı kabul edilir ve yalnız 12'den BÜYÜKSE işe yarar:
 * yok, boş, sayı olmayan, ondalık, eksi, 12 ve altı, dizi (`?n=1&n=2`) değerleri `null` verir (varsayılan 12 kayıt değişmez). 500'ün üstü 500'e iner.
 */
export function olcumAdedi(ham: string | readonly string[] | undefined): number | null {
  if (typeof ham !== 'string' || !/^\d+$/.test(ham)) return null
  const n = Number(ham)
  return n > TEMEL_ADET ? Math.min(n, OLCUM_EN_COK) : null
}

/**
 * Kayıt i'nin kimliği: ilk 12 kayıtta ESKİ biçim (değişmez), sonrakilerde 3 haneli sayaç (son bölüm 12 karakter kalır, ilk 12 ile çakışmaz).
 */
const kimlik = (i: number): string => (i < TEMEL_ADET ? `00000000-0000-4000-8000-00000000a1${String(i + 1).padStart(2, '0')}` : `00000000-0000-4000-8000-0000000a1${String(i + 1).padStart(3, '0')}`)

/** Son güncellemesi 5 gün önce olan temel kayıt (dizi sırası); kartta "5 gündür" görünür. */
export const OLCUM_BEKLEYEN_KAYIT = 1

function satir(durum: Durum, i: number): Record<string, unknown> {
  const net = (2 + i) * 1000 * (i + 1)
  return {
    id: kimlik(i),
    quote_no: `TK2026${String(i + 1).padStart(4, '0')}`,
    revision_no: 1,
    status: durum,
    source: KAYNAKLAR[i % KAYNAKLAR.length],
    contact_name: CARILER[i % CARILER.length],
    currency: 'TRY',
    total_amount: net,
    // Ek kayıtlarda (i ≥ 12) geçerlilik tarifin 12'lik döngüsünü izler: tarih sonsuza gitmez, durum/tarih ilişkisi (gecikme, dolacak) tutarlı kalır.
    valid_until: tarih(((i % TEMEL_ADET) - 4) * 3),
    sent_at: null,
    created_at: new Date(OLCUM_SIMDI.getTime() + (OLUSTURMA_DAKIKA[i] ?? i) * 60_000).toISOString(),
    // Örnek veri "bugün" yazılmış sayılır: son güncelleme = oluşturma, bu yüzden Pano sütun başlığı "en eski 0 gün" çıkar (ölçüm; gerçek veride updated_at'tan).
    // İstisna: temel kayıt 1 (ikinci taslak) 5 gün önce güncellenmiş sayılır; kartta "5 gündür" ölçülebilsin (hiçbir sayaç ya da sıra created_at'a bağlı olduğundan etkilenmez).
    updated_at: i === OLCUM_BEKLEYEN_KAYIT ? new Date(OLCUM_SIMDI.getTime() - 5 * GUN_MS).toISOString() : new Date(OLCUM_SIMDI.getTime() + (OLUSTURMA_DAKIKA[i] ?? i) * 60_000).toISOString(),
    converted_order_id: durum === 'converted' ? kimlik(i).replace('a1', 'b1') : null,
    sales_project_id: null,
    tenant_id: KIRACI,
    venthub_quote_items: [{ product_name: `Kalem ${i}`, qty: 2 + i, line_total: net, tax_rate: 20 }],
  }
}

export const OLCUM_TEKLIFLERI: readonly Record<string, unknown>[] = DURUMLAR.map(satir)

/** `?n=` ile büyütülmüş liste: 12 temel kayıt aynen, kalanı aynı tarifin döngüsüyle (durum `i % 12`) üretilir; numara TK2026 sayacıyla sürer. `n` ≤ 12 ise temel liste. */
function olcumTeklifleri(n: number | undefined): readonly Record<string, unknown>[] {
  if (n === undefined || n <= TEMEL_ADET) return OLCUM_TEKLIFLERI
  const toplam = Math.min(n, OLCUM_EN_COK)
  const ek = Array.from({ length: toplam - TEMEL_ADET }, (_, k) => satir(DURUMLAR[(TEMEL_ADET + k) % TEMEL_ADET] ?? 'draft', TEMEL_ADET + k))
  return [...OLCUM_TEKLIFLERI, ...ek]
}

/** `?zor=1` kayıtlarının cari adı: 90 karakter, boşluksuz parçalar da var (taşma sınaması). */
export const ZOR_UZUN_AD = 'Çok Uzun Unvanlı Havalandırma İklimlendirme Soğutma Sistemleri Sanayi ve Ticaret Anonim Şirketi Merkez Şube'
/** Çok uzun ürün adı (tek kalem). */
export const ZOR_UZUN_KALEM = 'Yüksek verimli çift cidarlı yalıtımlı paslanmaz çelik kanal tipi santrifüj fan kutusu 4000 m3/h 1500 Pa 400 V'

function zorSatir(i: number, ek: Record<string, unknown>, kalemler: readonly Record<string, unknown>[]): Record<string, unknown> {
  return {
    id: `00000000-0000-4000-8000-00000000c1${String(i + 1).padStart(2, '0')}`,
    quote_no: `TK2026${String(101 + i).padStart(4, '0')}`,
    revision_no: 1,
    status: 'draft',
    source: 'pdp',
    contact_name: 'Örnek Firma Z',
    currency: 'TRY',
    total_amount: null,
    valid_until: null,
    sent_at: null,
    created_at: new Date(OLCUM_SIMDI.getTime() + (20 + i) * 60_000).toISOString(),
    updated_at: new Date(OLCUM_SIMDI.getTime() + (20 + i) * 60_000).toISOString(),
    converted_order_id: null,
    sales_project_id: null,
    tenant_id: KIRACI,
    venthub_quote_items: kalemler,
    ...ek,
  }
}

/**
 * ZOR KAYITLAR (`?zor=1`, varsayılan 12 teklif DEĞİŞMEZ): 0 çok uzun cari adı, 1 kalemsiz ve net 0 (tutar boş), 2 süresi geçmiş gönderilmiş (geçerlilik 40 gün önce, gönderim 50 gün önce),
 * 3 projeye bağlı (proje ADI okumada yok: yalnız bağlı işareti), 4 tek kalem + çok uzun ürün adı, 5 eksi kâr (maliyet yetkisinde; `kar` ham satırda kolon yok, bu yüzden okuma sonrası eklenir).
 */
export const OLCUM_ZOR_TEKLIFLERI: readonly Record<string, unknown>[] = [
  zorSatir(0, { contact_name: ZOR_UZUN_AD, total_amount: 1000 }, [{ product_name: 'Kalem', qty: 1, line_total: 1000, tax_rate: 20 }]),
  zorSatir(1, { total_amount: 0 }, []),
  zorSatir(2, { status: 'quoted', valid_until: tarih(-40), sent_at: new Date(OLCUM_SIMDI.getTime() - 50 * GUN_MS).toISOString(), total_amount: 5000 }, [{ product_name: 'Kalem', qty: 1, line_total: 5000, tax_rate: 20 }]),
  zorSatir(3, { sales_project_id: '00000000-0000-4000-8000-00000000d101', total_amount: 2000 }, [{ product_name: 'Kalem', qty: 1, line_total: 2000, tax_rate: 20 }]),
  zorSatir(4, { total_amount: 3000 }, [{ product_name: ZOR_UZUN_KALEM, qty: 1, line_total: 3000, tax_rate: 20 }]),
  zorSatir(5, { total_amount: 4000 }, [{ product_name: 'Kalem', qty: 1, line_total: 4000, tax_rate: 20 }]),
]

/** Eksi kâr verilen zor kaydın numarası (yetkilide kâr hücresi eksi çizilir). */
export const ZOR_EKSI_KAR = -35

/**
 * Ölçüm örneğinin sorumluları (prototipteki avatar harfleri MD, EY, AK; MD oturumdaki kullanıcıdır). Kayıt i için döngü: MD, EY, MD, AK. Yalnız ölçüm örneğidir; gerçek
 * okuma yolunda sorumlu atama tablosundan gelir (`teklifleriCoz` her zaman `null` verir).
 */
const OLCUM_SORUMLULAR: readonly { ad: string; ben: boolean }[] = [
  { ad: 'Mehmet Demir', ben: true },
  { ad: 'Elif Yıldız', ben: false },
  { ad: 'Mehmet Demir', ben: true },
  { ad: 'Ali Kaya', ben: false },
]

/** Sol raydaki "Benim" sayısı: prototipteki değer (12). Yalnız ölçüm yolunda gösterilir; gerçek veride sayı kayıtlardan (sorumlusu ben olanlar) sayılır. Ölçümde sayım kayıtlardan değil sabittir (prototip örnek verisi 12 kaydın hepsini kapsamaz). */
export const OLCUM_BENIM_SAYISI = 12

/**
 * `bos` (`?bos=1`): "Henüz teklif yok" hâli; değilse örnek veri. `maliyetYetkisi` ölçüm yolunda varsayılan AÇIK (prototip ölçümü maliyet yetkili kullanıcıyla alındı:
 * Kâr sütunu görünür, hücreler "–"); yetkisiz hâli test eder. `zor` (`?zor=1`): varsayılan 12 teklifin ardına `OLCUM_ZOR_TEKLIFLERI` eklenir.
 */
export function olcumOkumasi(bos: boolean, maliyetYetkisi = true, zor = false, n?: number): TeklifOkuma {
  if (bos) return { durum: 'tamam', teklifler: [], kesildi: false, maliyetYetkisi }
  // `n` (`?n=`, `olcumAdedi`): temel 12 kaydın ardına döngüyle üretilmiş kayıtlar eklenir; `zor` kayıtları HER ZAMAN en sonda durur (n + 6).
  const temel = olcumTeklifleri(n)
  const cozulen = teklifleriCoz(zor ? [...temel, ...OLCUM_ZOR_TEKLIFLERI] : temel)
  if (cozulen === null) return { durum: 'olculemedi' }
  // Sorumlu temel ve ek kayıtlarda (yalnız ölçüm örneği; gerçek okumada kolon yok) döngüyle verilir; zor kayıtlar sorumlusuz kalır ("–" yolu ölçülür).
  const teklifler = cozulen.map((t, i) => (i < temel.length ? { ...t, sorumlu: OLCUM_SORUMLULAR[i % OLCUM_SORUMLULAR.length] ?? null } : t))
  // Eksi kâr: okumada kolon yok, bu yüzden çözülmüş kayda eklenir; yetkisiz rolde `yetkiyeGoreSuz` nesneyi bütünüyle siler.
  const kayitlar = zor ? teklifler.map((t, i) => (i === temel.length + 5 ? { ...t, maliyet: { tutar: 6500, kar: ZOR_EKSI_KAR } } : t)) : teklifler
  return { durum: 'tamam', teklifler: yetkiyeGoreSuz(kayitlar, maliyetYetkisi), kesildi: false, maliyetYetkisi }
}
