import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import { IADE_KOLONLARI, IADE_SAYFA_SINIRI, SIPARIS_KOLONLARI, iadeleriCoz, iadeleriOku, siparisleriCoz } from './okuma'

/**
 * Panel › Site › İadeler okuma katmanı. Ağ yok: gerçek Supabase istemcisi, `fetch`'i sahte PostgREST yanıtına yönlenmiş olarak kurulur.
 * Yanıt tabloya göre verilir (`{ kod }` = o PostgREST hata koduyla döner); sorgudaki `select=` ve `in` süzgeci kaydedilir.
 */
type Yanit = unknown[] | { kod: string }
type Yanitlar = Partial<Record<string, Yanit>>

function istemci(yanitlar: Yanitlar, secimler: Record<string, string[]> = {}, firlat = false, sorgular: URL[] = []) {
  const sahteFetch = async (girdi: RequestInfo | URL): Promise<Response> => {
    if (firlat) throw new Error('ag yok')
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    sorgular.push(adres)
    const tablo = adres.pathname.split('/').pop() ?? ''
    ;(secimler[tablo] ??= []).push(adres.searchParams.get('select') ?? '')
    const yanit = yanitlar[tablo] ?? []
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

const IADE = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  order_id: `o-${id}`,
  status: 'approved',
  reason: 'Hasarlı geldi',
  description: null,
  requested_at: '2026-12-20T10:00:00Z',
  approved_at: '2026-12-21T10:00:00Z',
  processed_at: null,
  completed_at: null,
  ...ek,
})
const SIP = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id: `o-${id}`, order_number: `W-${id}`, customer_email: 'a@example.com', ...ek })

describe('seçilen kolonlar', () => {
  it('okunamayan ve gösterilmeyen kolon yok, joker yok, dizgeler sabit', () => {
    const hepsi = [IADE_KOLONLARI, SIPARIS_KOLONLARI].join(',')
    for (const yasak of ['*', 'refund_amount', 'admin_notes', 'user_id', 'tenant_id', 'customer_phone', 'customer_name', 'shipping_address', 'billing_address']) expect(hepsi.includes(yasak), yasak).toBe(false)
    expect(IADE_KOLONLARI).toBe('id, order_id, status, reason, description, requested_at, approved_at, processed_at, completed_at')
    expect(SIPARIS_KOLONLARI).toBe('id, order_number, customer_email')
  })

  it('okuma ağa bu dizgelerle gider (joker yok)', async () => {
    const secimler: Record<string, string[]> = {}
    await iadeleriOku(istemci({ venthub_returns: [IADE('1')], venthub_orders: [SIP('1')] }, secimler))
    const sade = (l: string | undefined) => (l ?? '').replace(/\s+/g, '')
    expect(sade(secimler.venthub_returns?.[0])).toBe(sade(IADE_KOLONLARI))
    expect(sade(secimler.venthub_orders?.[0])).toBe(sade(SIPARIS_KOLONLARI))
    for (const l of Object.values(secimler).flat()) expect(l.includes('*')).toBe(false)
  })
})

describe('iadeleriCoz ve siparisleriCoz', () => {
  it('alanlar eşlenir; boş açıklama ve boş tarih null', () => {
    const [i] = iadeleriCoz([IADE('1', { description: ' ', approved_at: '' })]) ?? []
    expect(i).toMatchObject({ id: '1', siparisId: 'o-1', durum: 'approved', neden: 'Hasarlı geldi', aciklama: null, talepTarihi: '2026-12-20T10:00:00Z', onayTarihi: null, islemTarihi: null, tamamTarihi: null })
  })

  it('bozuk satır bütün sonucu null yapar', () => {
    expect(iadeleriCoz([IADE('1'), IADE('2', { reason: 5 })])).toBeNull()
    expect(iadeleriCoz([IADE('1', { status: '' })])).toBeNull()
    expect(iadeleriCoz([IADE('1', { requested_at: null })])).toBeNull()
    expect(iadeleriCoz([IADE('1', { description: 3 })])).toBeNull()
    expect(iadeleriCoz(null)).toBeNull()
    expect(siparisleriCoz([SIP('1', { order_number: '' })])).toBeNull()
    expect(siparisleriCoz([SIP('1', { customer_email: 7 })])).toBeNull()
  })
})

describe('iadeleriOku', () => {
  it('tamam: sipariş no ve e-posta iadeye bağlanır', async () => {
    const s = await iadeleriOku(istemci({ venthub_returns: [IADE('1')], venthub_orders: [SIP('1')] }))
    expect(s.durum).toBe('tamam')
    if (s.durum !== 'tamam') return
    expect(s.kesildi).toBe(false)
    expect(s.iadeler[0]).toMatchObject({ siparisNo: 'W-1', eposta: 'a@example.com', siparisOkunamadi: false })
  })

  it('iade yok: tamam ve boş (okunamadıdan ayrı); sipariş sorgusu atılmaz', async () => {
    const secimler: Record<string, string[]> = {}
    expect(await iadeleriOku(istemci({ venthub_returns: [] }, secimler))).toEqual({ durum: 'tamam', iadeler: [], kesildi: false })
    expect(secimler.venthub_orders).toBeUndefined()
  })

  it('42501: yetkisiz; başka hata ya da bozuk satır: olculemedi', async () => {
    expect(await iadeleriOku(istemci({ venthub_returns: { kod: '42501' } }))).toEqual({ durum: 'yetkisiz' })
    expect(await iadeleriOku(istemci({ venthub_returns: { kod: 'XX000' } }))).toEqual({ durum: 'olculemedi' })
    expect(await iadeleriOku(istemci({ venthub_returns: [IADE('1', { status: 3 })] }))).toEqual({ durum: 'olculemedi' })
  })

  it('sipariş okunamazsa iadeler yine gelir, yalnız sipariş bilgisi okunamadı olur', async () => {
    for (const siparis of [{ kod: '42501' }, { kod: 'XX000' }, [SIP('1', { id: '' })]] as Yanit[]) {
      const s = await iadeleriOku(istemci({ venthub_returns: [IADE('1')], venthub_orders: siparis }))
      expect(s.durum).toBe('tamam')
      if (s.durum === 'tamam') expect(s.iadeler[0]).toMatchObject({ siparisNo: null, eposta: null, siparisOkunamadi: true })
    }
  })

  it('siparişi görünmeyen iade: okunamadı değil, bilgi yok', async () => {
    const s = await iadeleriOku(istemci({ venthub_returns: [IADE('1')], venthub_orders: [] }))
    expect(s.durum === 'tamam' && s.iadeler[0]).toMatchObject({ siparisNo: null, siparisOkunamadi: false })
  })

  it(`sınır: ${IADE_SAYFA_SINIRI + 1}. kayıt gelirse kesildi; sipariş kimlikleri 50'lik gruplanır`, async () => {
    const hepsi = Array.from({ length: IADE_SAYFA_SINIRI + 1 }, (_, i) => IADE(String(i)))
    const sorgular: URL[] = []
    const s = await iadeleriOku(istemci({ venthub_returns: hepsi }, {}, false, sorgular))
    expect(s.durum === 'tamam' && s.kesildi && s.iadeler.length).toBe(IADE_SAYFA_SINIRI)
    expect(sorgular.filter((u) => u.pathname.endsWith('venthub_orders'))).toHaveLength(4)
  })

  // postgrest-js ağ hatasında GET isteğini geri çekilerek yeniden dener (toplam ~7 sn); CI'ın 5 sn varsayılanı bunu kesiyordu.
  it('ağ hatası olculemedi olur', { timeout: 30_000 }, async () => {
    expect(await iadeleriOku(istemci({}, {}, true))).toEqual({ durum: 'olculemedi' })
  })
})
