import { type TeklifOkuma, teklifleriCoz } from './okuma'

/**
 * Teklifler ekranının ÖLÇÜM yolu örnek verisi (STS-141): prototipteki 18 teklif kaydı (`satis/templates/panel-teklifler-yeni/kalip/tablo.json`, TK20260034-52;
 * yalnız KAYITLAR, görünüş değil). Gerçek okuma katmanının AYNI çözücüsünden (`teklifleriCoz`) geçen ham satırlardır: ölçümde görünen tutar, durum ve hızlı görünüm
 * sayıları üretimdeki kodla hesaplanır. Veri sabittir ve sahtedir (firma adları örnektir); `OLCUM_SIMDI` sabit "bugün"dür, böylece geçerlilik günleri her ölçümde
 * aynı çıkar. Yalnız `(panel-olcum)` sayfası kapıdan sonra içe alır; üretim yolu bu dosyayı bilmez.
 *
 * KAYITTAN GELEN alanlar: numara, revizyon, firma, durum, net tutar, kalem sayısı (musteri alt satırı), kalan geçerlilik günü (tutar alt satırı).
 * UYDURMA (deterministik) alanlar: kimlik, kaynak (dizi sırasına göre pdp/cart/project), oluşturma tarihi (`OLCUM_SIMDI`den sıra+1 gün önce), gönderim tarihi,
 * geçerlilik tarihi (`OLCUM_SIMDI` + kalan gün; süresi doldu ve kayıp için sabit geçmiş tarih), kalem adları ("Örnek kalem N", #47'nin ilk dört kalemi hariç),
 * kalem tutar dağılımı (net tam liralarla eşit bölünür, kalan sonuncuda), KDV oranı (hepsi %20), para birimi (TRY), kiracı. Canlı şemada karşılığı olmayan
 * "Onay bekliyor" durumu `draft` (Taslak) olarak yazılır. Prototipteki maliyet, kâr, sorumlu, proje, şehir, sıradaki adım ve görüşme alanları canlıda okunmadığı için
 * bu dosyaya girmez.
 */
export const OLCUM_SIMDI = new Date('2026-12-26T09:00:00Z')

const KIRACI = '00000000-0000-4000-8000-0000000000c1'
const KAYNAKLAR = ['pdp', 'cart', 'project'] as const

type Durum = 'draft' | 'quoted' | 'accepted' | 'converted' | 'rejected' | 'expired'

/** Prototip kaydı: numara, Rev. N, firma, canlı durum (+ prototipteki ad), net tutar (₺, kuruşsuz), kalem sayısı, kalan geçerlilik günü (null: kapandı ya da süresi doldu). */
interface PrototipKaydi {
  readonly no: string
  readonly rev: number
  readonly firma: string
  readonly durum: Durum
  readonly net: number
  readonly kalem: number
  readonly kalanGun: number | null
}

/** Prototipteki sıra (tablo.json satır sırası). */
const PROTOTIP: readonly PrototipKaydi[] = [
  { no: 'TK20260047', rev: 2, firma: 'Örnek Firma E', durum: 'expired', net: 156400, kalem: 22, kalanGun: null },
  { no: 'TK20260046', rev: 0, firma: 'Örnek Firma F', durum: 'draft', net: 98500, kalem: 11, kalanGun: 4 },
  { no: 'TK20260045', rev: 0, firma: 'Örnek Firma G', durum: 'draft', net: 112000, kalem: 15, kalanGun: 9 },
  { no: 'TK20260044', rev: 1, firma: 'Örnek Firma H', durum: 'draft', net: 72000, kalem: 8, kalanGun: 10 },
  { no: 'TK20260052', rev: 2, firma: 'Örnek Firma A', durum: 'draft', net: 128450, kalem: 14, kalanGun: 12 },
  { no: 'TK20260051', rev: 0, firma: 'Örnek Firma B', durum: 'draft', net: 84200, kalem: 9, kalanGun: 15 },
  { no: 'TK20260049', rev: 1, firma: 'Örnek Firma C', durum: 'draft', net: 142800, kalem: 18, kalanGun: 3 },
  { no: 'TK20260048', rev: 0, firma: 'Örnek Firma D', durum: 'draft', net: 94250, kalem: 7, kalanGun: 11 },
  { no: 'TK20260043', rev: 2, firma: 'Örnek Firma J', durum: 'quoted', net: 88750, kalem: 13, kalanGun: 2 },
  { no: 'TK20260042', rev: 0, firma: 'Örnek Firma K', durum: 'quoted', net: 76250, kalem: 10, kalanGun: 5 },
  { no: 'TK20260041', rev: 0, firma: 'Örnek Firma L', durum: 'quoted', net: 64500, kalem: 6, kalanGun: 8 },
  { no: 'TK20260040', rev: 1, firma: 'Örnek Firma M', durum: 'quoted', net: 95500, kalem: 12, kalanGun: 11 },
  { no: 'TK20260039', rev: 2, firma: 'Örnek Firma N', durum: 'accepted', net: 135400, kalem: 16, kalanGun: 14 },
  { no: 'TK20260038', rev: 0, firma: 'Örnek Firma P', durum: 'accepted', net: 89550, kalem: 9, kalanGun: 10 },
  { no: 'TK20260037', rev: 0, firma: 'Örnek Firma R', durum: 'rejected', net: 80000, kalem: 11, kalanGun: null },
  { no: 'TK20260036', rev: 0, firma: 'Örnek Firma S', durum: 'converted', net: 148200, kalem: 19, kalanGun: 18 },
  { no: 'TK20260035', rev: 1, firma: 'Örnek Firma T', durum: 'converted', net: 92400, kalem: 12, kalanGun: 16 },
  { no: 'TK20260034', rev: 0, firma: 'Örnek Firma U', durum: 'converted', net: 88300, kalem: 10, kalanGun: 13 },
]

/** Prototipin #47 önizlemesindeki ilk dört kalem (ad, tutar); kalan 18 kalemin tutarı 0'dır (net toplam 156.400 tutar). */
const KALEM_47: readonly (readonly [string, number])[] = [
  ['Hücreli Egzoz Fanı', 64200],
  ['Elektrostatik Yağ Tutucu', 48900],
  ['Aktif Karbon Modülü', 24500],
  ['Hücre Susturucu', 18800],
]

type Kalem = { product_name: string; qty: number; line_total: number; tax_rate: number }

const GUN_MS = 86_400_000
const gunIso = (ofsetGun: number): string => new Date(OLCUM_SIMDI.getTime() + ofsetGun * GUN_MS).toISOString()
const tarih = (ofsetGun: number): string => gunIso(ofsetGun).slice(0, 10)

function kalemler(k: PrototipKaydi): Kalem[] {
  if (k.no === 'TK20260047') {
    return Array.from({ length: k.kalem }, (_, i): Kalem => {
      const ilk = KALEM_47[i]
      return { product_name: ilk === undefined ? `Örnek kalem ${i + 1}` : ilk[0], qty: 1, line_total: ilk === undefined ? 0 : ilk[1], tax_rate: 20 }
    })
  }
  // Tam lira bölünür: yüzde 20 KDV her satırda kuruş yuvarlaması bırakmaz, genel toplam net × 1,2 ile birebir çıkar.
  const pay = Math.floor(k.net / k.kalem)
  return Array.from({ length: k.kalem }, (_, i): Kalem => ({
    product_name: `Örnek kalem ${i + 1}`,
    qty: 1,
    line_total: i === k.kalem - 1 ? k.net - pay * (k.kalem - 1) : pay,
    tax_rate: 20,
  }))
}

function satir(k: PrototipKaydi, sira: number): Record<string, unknown> {
  const gonderildi = k.durum !== 'draft'
  return {
    id: `00000000-0000-4000-8000-00000000a1${String(sira + 1).padStart(2, '0')}`,
    quote_no: k.no,
    revision_no: k.rev + 1,
    status: k.durum,
    source: KAYNAKLAR[sira % KAYNAKLAR.length],
    contact_name: k.firma,
    currency: 'TRY',
    total_amount: k.net,
    valid_until: k.kalanGun === null ? (k.durum === 'expired' ? '2026-12-23' : '2026-12-15') : tarih(k.kalanGun),
    sent_at: gonderildi ? (k.durum === 'quoted' ? gunIso(-1) : gunIso(-(10 + sira))) : null,
    created_at: gunIso(-(sira + 1)),
    converted_order_id: k.durum === 'converted' ? `00000000-0000-4000-8000-00000000b1${String(sira + 1).padStart(2, '0')}` : null,
    sales_project_id: null,
    tenant_id: KIRACI,
    venthub_quote_items: kalemler(k),
  }
}

export const OLCUM_TEKLIFLERI: readonly Record<string, unknown>[] = PROTOTIP.map(satir)

/** `bos` (`?bos=1`): "Henüz teklif yok" hâli; değilse örnek veri. */
export function olcumOkumasi(bos: boolean): TeklifOkuma {
  if (bos) return { durum: 'tamam', teklifler: [], kesildi: false }
  const teklifler = teklifleriCoz(OLCUM_TEKLIFLERI)
  return teklifler === null ? { durum: 'olculemedi' } : { durum: 'tamam', teklifler, kesildi: false }
}
