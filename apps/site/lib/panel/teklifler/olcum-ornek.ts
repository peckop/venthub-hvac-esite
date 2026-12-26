import { type TeklifOkuma, teklifleriCoz } from './okuma'

/**
 * Teklifler ekranının ÖLÇÜM yolu örnek verisi (STS-141). Gerçek okuma katmanının AYNI çözücüsünden (`teklifleriCoz`) geçen ham satırlardır: ölçümde görünen tutar, durum
 * ve hızlı görünüm sayıları üretimdeki kodla hesaplanır. Veri sabittir ve sahtedir (kişi adı, numara, tutar uydurmadır); `OLCUM_SIMDI` sabit "bugün"dür, böylece
 * geçerlilik ve cevapsızlık günleri her ölçümde aynı çıkar. Yalnız `(panel-olcum)` sayfası kapıdan sonra içe alır; üretim yolu bu dosyayı bilmez.
 */
export const OLCUM_SIMDI = new Date('2026-12-26T09:00:00Z')

const KIRACI = '00000000-0000-4000-8000-0000000000c1'

type Kalem = { product_name: string; qty: number; line_total: number | null; tax_rate: number | null }

const kalem = (ad: string, adet: number, tutar: number | null, kdv: number | null = 20): Kalem => ({ product_name: ad, qty: adet, line_total: tutar, tax_rate: kdv })

function satir(n: number, ek: Readonly<Record<string, unknown>>, kalemler: readonly Kalem[]): Record<string, unknown> {
  return {
    id: `00000000-0000-4000-8000-00000000a1${String(n).padStart(2, '0')}`,
    quote_no: null,
    revision_no: 1,
    status: 'draft',
    source: 'pdp',
    contact_name: `Örnek Müşteri ${n}`,
    currency: 'TRY',
    total_amount: null,
    valid_until: null,
    sent_at: null,
    created_at: `2026-12-${String(Math.max(1, 26 - n)).padStart(2, '0')}T10:00:00Z`,
    converted_order_id: null,
    sales_project_id: null,
    tenant_id: KIRACI,
    venthub_quote_items: kalemler,
    ...ek,
  }
}

export const OLCUM_TEKLIFLERI: readonly Record<string, unknown>[] = [
  satir(1, { status: 'requested', source: 'cart' }, []),
  satir(2, {}, [kalem('Örnek Kanal Fanı 160', 2, 4000)]),
  satir(3, { status: 'quoted', quote_no: 'TK-20261224-0003', total_amount: 12500, valid_until: '2026-12-30', sent_at: '2026-12-24T09:00:00Z', source: 'project' }, [kalem('Örnek Çatı Fanı 250', 1, 12500)]),
  satir(4, { status: 'quoted', quote_no: 'TK-20261210-0004', revision_no: 2, total_amount: 8000, valid_until: '2027-01-15', sent_at: '2026-12-10T09:00:00Z' }, [kalem('Örnek Kanal Fanı 125', 4, 8000)]),
  satir(5, { status: 'quoted', quote_no: 'TK-20261201-0005', total_amount: 3000, valid_until: '2026-12-20', sent_at: '2026-12-01T09:00:00Z' }, [kalem('Örnek Hava Perdesi', 1, 3000)]),
  satir(6, { status: 'accepted', quote_no: 'TK-20261205-0006', total_amount: 20000, valid_until: '2027-01-05', sent_at: '2026-12-05T09:00:00Z' }, [kalem('Örnek Fan A', 2, 15000), kalem('Örnek Hizmet', 1, 5000, 10)]),
  satir(7, { status: 'converted', quote_no: 'TK-20261120-0007', total_amount: 9000, valid_until: '2026-12-20', sent_at: '2026-11-20T09:00:00Z', converted_order_id: '00000000-0000-4000-8000-00000000b001' }, [kalem('Örnek Fan B', 3, 9000)]),
  satir(8, { status: 'rejected', quote_no: 'TK-20261115-0008', total_amount: 5000, valid_until: '2026-12-15', sent_at: '2026-11-15T09:00:00Z' }, [kalem('Örnek Fan C', 1, 5000)]),
  satir(9, { status: 'expired', quote_no: 'TK-20261101-0009', total_amount: 7000, valid_until: '2026-11-30', sent_at: '2026-11-01T09:00:00Z' }, [kalem('Örnek Fan D', 1, 7000)]),
  satir(10, { status: 'cancelled', quote_no: 'TK-20261102-0010', total_amount: 1000, valid_until: '2026-12-02', sent_at: '2026-11-02T09:00:00Z' }, [kalem('Örnek Aksesuar', 5, 1000)]),
  // Fiyatı eksik kalem: tutar "—" (hesaplanamaz).
  satir(11, { status: 'quoted', quote_no: 'TK-20261220-0011', total_amount: null, valid_until: '2027-01-20', sent_at: '2026-12-20T09:00:00Z' }, [kalem('Örnek Fan E', 1, null)]),
]

/** `bos` (`?bos=1`): "Henüz teklif yok" hâli; değilse örnek veri. */
export function olcumOkumasi(bos: boolean): TeklifOkuma {
  if (bos) return { durum: 'tamam', teklifler: [], kesildi: false }
  const teklifler = teklifleriCoz(OLCUM_TEKLIFLERI)
  return teklifler === null ? { durum: 'olculemedi' } : { durum: 'tamam', teklifler, kesildi: false }
}
