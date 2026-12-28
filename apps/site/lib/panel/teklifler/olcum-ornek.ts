import { type TeklifOkuma, teklifleriCoz, yetkiyeGoreSuz } from './okuma'

/**
 * Teklifler ekranının ÖLÇÜM yolu örnek verisi (STS-141): Tasarım'ın prototip ölçümünde kullandığı 12 teklifin tarifi (`TASARIM-teklifler-prototip-ornek-tarif`):
 * 5 cari (Örnek Firma A, B, F, G, H) sırayla döner (`i % 5`); durumlar sırayla taslak, taslak, onay bekliyor, gönderildi, gönderildi, kabul, siparişe döndü,
 * kayıp, iptal, taslak, gönderildi, gönderildi; her teklifte TEK satır: ad "Kalem i", miktar `2 + i`, birim fiyat `1000 * (i + 1)`; geçerlilik `bugün + (i - 4) * 3` gün.
 * Kâr, sorumlu, proje ve görüşme alanları boştur (hücre "–"). Ham satırlar gerçek okumanın AYNI çözücüsünden (`teklifleriCoz`) geçer: ölçümde görünen tutar, durum
 * ve hızlı görünüm sayıları üretimdeki kodla hesaplanır. Veri sabittir ve sahtedir; `OLCUM_SIMDI` sabit "bugün"dür. Yalnız `(panel-olcum)` sayfası kapıdan sonra içe
 * alır; üretim yolu bu dosyayı bilmez.
 *
 * UYDURMA (deterministik) alanlar: kimlik, numara (TK2026{0001+i}), kaynak (dizi sırasına göre pdp/cart/project), oluşturma tarihi (`OLCUM_SIMDI` + `i` dakika: hepsi
 * "bugün", en yeni en sonda; prototipte de hepsi ölçüm günü yazılmıştı), KDV oranı (%20), para birimi (TRY), kiracı. Gönderim tarihi yoktur (cevapsız sayılmaz).
 * Canlı şemada karşılığı olmayan "Onay bekliyor" durumu `draft` (Taslak) olarak yazılır.
 */
export const OLCUM_SIMDI = new Date('2026-12-26T09:00:00Z')

const KIRACI = '00000000-0000-4000-8000-0000000000c1'
const KAYNAKLAR = ['pdp', 'cart', 'project'] as const
const CARILER = ['Örnek Firma A', 'Örnek Firma B', 'Örnek Firma F', 'Örnek Firma G', 'Örnek Firma H'] as const

type Durum = 'draft' | 'quoted' | 'accepted' | 'converted' | 'rejected' | 'expired' | 'cancelled'

/** Tarifteki durum sırası (onay_bekliyor canlıda yok: taslak yazılır). */
const DURUMLAR: readonly Durum[] = ['draft', 'draft', 'draft', 'quoted', 'quoted', 'accepted', 'converted', 'rejected', 'cancelled', 'draft', 'quoted', 'quoted']

const GUN_MS = 86_400_000
const tarih = (ofsetGun: number): string => new Date(OLCUM_SIMDI.getTime() + ofsetGun * GUN_MS).toISOString().slice(0, 10)

function satir(durum: Durum, i: number): Record<string, unknown> {
  const net = (2 + i) * 1000 * (i + 1)
  return {
    id: `00000000-0000-4000-8000-00000000a1${String(i + 1).padStart(2, '0')}`,
    quote_no: `TK2026${String(i + 1).padStart(4, '0')}`,
    revision_no: 1,
    status: durum,
    source: KAYNAKLAR[i % KAYNAKLAR.length],
    contact_name: CARILER[i % CARILER.length],
    currency: 'TRY',
    total_amount: net,
    valid_until: tarih((i - 4) * 3),
    sent_at: null,
    created_at: new Date(OLCUM_SIMDI.getTime() + i * 60_000).toISOString(),
    converted_order_id: durum === 'converted' ? `00000000-0000-4000-8000-00000000b1${String(i + 1).padStart(2, '0')}` : null,
    sales_project_id: null,
    tenant_id: KIRACI,
    venthub_quote_items: [{ product_name: `Kalem ${i}`, qty: 2 + i, line_total: net, tax_rate: 20 }],
  }
}

export const OLCUM_TEKLIFLERI: readonly Record<string, unknown>[] = DURUMLAR.map(satir)

/**
 * `bos` (`?bos=1`): "Henüz teklif yok" hâli; değilse örnek veri. `maliyetYetkisi` ölçüm yolunda varsayılan AÇIK (prototip ölçümü maliyet yetkili kullanıcıyla alındı:
 * Kâr sütunu görünür, hücreler "–"); yetkisiz hâli test eder.
 */
export function olcumOkumasi(bos: boolean, maliyetYetkisi = true): TeklifOkuma {
  if (bos) return { durum: 'tamam', teklifler: [], kesildi: false, maliyetYetkisi }
  const teklifler = teklifleriCoz(OLCUM_TEKLIFLERI)
  return teklifler === null ? { durum: 'olculemedi' } : { durum: 'tamam', teklifler: yetkiyeGoreSuz(teklifler, maliyetYetkisi), kesildi: false, maliyetYetkisi }
}
