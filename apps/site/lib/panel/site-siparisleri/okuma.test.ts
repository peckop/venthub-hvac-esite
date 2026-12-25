import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import {
  DENETIM_KOLONLARI,
  IADE_KOLONLARI,
  KALEM_KOLONLARI,
  NOT_KOLONLARI,
  SIPARIS_KOLONLARI,
  SIPARIS_SAYFA_SINIRI,
  YANIT_SATIR_SINIRI,
  gecmisiCoz,
  kalemleriCoz,
  notlariCoz,
  siparisleriCoz,
  siparisleriOku,
} from './okuma'

/**
 * STS-107: okuma katmanı. Ağ yok: gerçek Supabase istemcisi, `fetch`'i sahte PostgREST yanıtına yönlenmiş olarak kurulur.
 * Yanıt tabloya göre verilir (`{ kod }` = o PostgREST hata koduyla döner); sorgudaki `select=` dizgesi kaydedilir.
 */
type Yanit = unknown[] | { kod: string } | ((adres: URL) => unknown[])
type Yanitlar = Partial<Record<string, Yanit>>

function istemci(yanitlar: Yanitlar, secimler: Record<string, string[]> = {}, firlat = false, sorgular: URL[] = []) {
  const sahteFetch = async (girdi: RequestInfo | URL): Promise<Response> => {
    if (firlat) throw new Error('ag yok')
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    sorgular.push(adres)
    const tablo = adres.pathname.split('/').pop() ?? ''
    ;(secimler[tablo] ??= []).push(adres.searchParams.get('select') ?? '')
    const ham = yanitlar[tablo] ?? []
    const yanit: unknown[] | { kod: string } = typeof ham === 'function' ? ham(adres) : ham
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

const SIP = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  order_number: `W-${id}`,
  status: 'pending',
  payment_status: 'pending',
  payment_method: 'iyzico',
  total_amount: 1250.5,
  currency: 'TRY',
  created_at: '2026-12-20T10:00:00Z',
  customer_email: 'a@example.com',
  carrier: null,
  shipping_carrier: null,
  tracking_number: null,
  shipping_tracking_number: null,
  coupon_code: null,
  coupon_discount: null,
  shipping_address: { fullAddress: 'Örnek Mah. 1', district: 'Kadıköy', city: 'İstanbul' },
  shipping_method: 'standard',
  ...ek,
})

describe('seçilen kolonlar', () => {
  it('yasak kolon yok, joker yok, kolon dizgeleri sabit', () => {
    const hepsi = [SIPARIS_KOLONLARI, KALEM_KOLONLARI, NOT_KOLONLARI, IADE_KOLONLARI, DENETIM_KOLONLARI].join(',')
    for (const yasak of ['*', 'customer_phone', 'customer_name', 'billing_address', 'invoice_profile', 'invoice_info', 'legal_consents', 'conversation_id', 'payment_token', 'payment_debug', 'misafir', 'kargo_tutari', 'anonimlestirildi_at', 'checkout_form_url', 'form_', 'onceki_odeme_tokenlari', 'on_bilgi_kopyasi', 'yasal_onay_kaydi', 'user_id', 'actor']) {
      expect(hepsi.includes(yasak), yasak).toBe(false)
    }
    expect(SIPARIS_KOLONLARI).toBe(
      'id, order_number, status, payment_status, payment_method, total_amount, currency, created_at, customer_email, carrier, shipping_carrier, tracking_number, shipping_tracking_number, coupon_code, coupon_discount, shipping_address, shipping_method, updated_at',
    )
    expect(KALEM_KOLONLARI).toBe('order_id, product_name, quantity, unit_price')
    expect(NOT_KOLONLARI).toBe('order_id, note, is_internal, created_at')
    expect(IADE_KOLONLARI).toBe('order_id, amount, reason, created_at')
    expect(DENETIM_KOLONLARI).toBe(
      'row_pk, at, comment, onceki:before->>status, sonra:after->>status, onceki_odeme:before->>payment_status, sonra_odeme:after->>payment_status',
    )
  })

  it('okuma ağa bu dizgelerle gider (joker yok)', async () => {
    const secimler: Record<string, string[]> = {}
    await siparisleriOku(istemci({ venthub_orders: [SIP('1')] }, secimler), KIRACI)
    const sade = (l: string | undefined) => (l ?? '').replace(/\s+/g, '')
    expect(sade(secimler.venthub_orders?.[0])).toBe(sade(SIPARIS_KOLONLARI))
    expect(sade(secimler.venthub_order_items?.[0])).toBe(sade(KALEM_KOLONLARI))
    expect(sade(secimler.order_notes?.[0])).toBe(sade(NOT_KOLONLARI))
    expect(sade(secimler.order_refund_events?.[0])).toBe(sade(IADE_KOLONLARI))
    expect(sade(secimler.admin_audit_log?.[0])).toBe(sade(DENETIM_KOLONLARI))
    for (const l of Object.values(secimler).flat()) expect(l.includes('*')).toBe(false)
  })
})

describe('siparisleriCoz', () => {
  it('kargo firması carrier, yedek shipping_carrier; takip önce shipping_tracking_number; adres birleşir; boş e-posta null', () => {
    const [s] = siparisleriCoz([SIP('1', { carrier: ' ', shipping_carrier: 'Aras', tracking_number: 'T2', shipping_tracking_number: 'T1', customer_email: ' ', coupon_code: 'YAZ', coupon_discount: 50 })]) ?? []
    expect(s).toMatchObject({ tasiyici: 'Aras', takipNo: 'T1', eposta: null, adres: 'Örnek Mah. 1, Kadıköy, İstanbul', kuponKodu: 'YAZ', kuponIndirimi: 50, toplam: 1250.5 })
  })

  it('bozuk satır bütün sonucu null yapar', () => {
    expect(siparisleriCoz([SIP('1'), SIP('2', { total_amount: '12' })])).toBeNull()
    expect(siparisleriCoz([SIP('1', { id: '' })])).toBeNull()
    expect(siparisleriCoz([SIP('1', { customer_email: 5 })])).toBeNull()
    expect(siparisleriCoz(null)).toBeNull()
  })
})

describe('kalem, not ve geçmiş çözümü', () => {
  it('kalemler siparişe göre gruplanır; bozuk satır null', () => {
    const k = kalemleriCoz([{ order_id: 'a', product_name: 'Fan', quantity: 2, unit_price: 10 }])
    expect(k?.get('a')).toEqual([{ ad: 'Fan', adet: 2, fiyat: 10 }])
    expect(kalemleriCoz([{ order_id: 'a', product_name: '', quantity: 1, unit_price: 1 }])).toBeNull()
  })

  it('müşteriye görünen not (is_internal=false) elenir; en yeni üstte', () => {
    const n = notlariCoz([
      { order_id: 'a', note: 'eski', is_internal: true, created_at: '2026-12-01T00:00:00Z' },
      { order_id: 'a', note: 'görünen', is_internal: false, created_at: '2026-12-02T00:00:00Z' },
      { order_id: 'a', note: 'yeni', is_internal: null, created_at: '2026-12-03T00:00:00Z' },
    ])
    expect(n?.get('a')?.map((x) => x.metin)).toEqual(['yeni', 'eski'])
  })

  it('geçmiş: denetim durum değişimi + iade, en yeni üstte, en çok 8; öntanımlı comment neden olmaz', () => {
    const denetim = Array.from({ length: 9 }, (_, i) => ({
      row_pk: 'a',
      at: `2026-12-0${i + 1}T00:00:00Z`,
      onceki: 'pending',
      sonra: 'confirmed',
      comment: i === 0 ? 'status → confirmed' : 'elle',
    }))
    const g = gecmisiCoz([...denetim, { row_pk: 'a', at: '2026-12-20T00:00:00Z', onceki: null, sonra: null, comment: null }], [{ order_id: 'a', amount: 40, reason: 'hasarlı', created_at: '2026-12-15T00:00:00Z' }])
    const liste = g?.get('a') ?? []
    expect(liste).toHaveLength(8)
    expect(liste[0]).toEqual({ tarih: '2026-12-15T00:00:00Z', once: null, sonra: null, odeme: null, neden: 'hasarlı', tutar: 40 })
    expect(liste[1]?.neden).toBe('elle')
    // Sipariş durumu aynı kalıp ödeme durumu değişen kayıt (kısmi iade) görünür; hiçbiri değişmeyen kayıt görünmez.
    const kismi = gecmisiCoz(
      [
        { row_pk: 'b', at: '2026-12-05T00:00:00Z', onceki: 'delivered', sonra: 'delivered', onceki_odeme: 'paid', sonra_odeme: 'partial_refunded', comment: null },
        { row_pk: 'b', at: '2026-12-06T00:00:00Z', onceki: 'delivered', sonra: 'delivered', onceki_odeme: 'paid', sonra_odeme: 'paid', comment: null },
      ],
      [],
    )
    expect(kismi?.get('b')).toEqual([{ tarih: '2026-12-05T00:00:00Z', once: null, sonra: null, odeme: 'partial_refunded', neden: null, tutar: null }])
    expect(gecmisiCoz([{ row_pk: 'a', at: '', sonra: null }], [])).toBeNull()
  })
})

describe('siparisleriOku', () => {
  it('beş tablonun her sorgusu kiracıyla süzülür (STS-124)', async () => {
    const sorgular: URL[] = []
    await siparisleriOku(istemci({ venthub_orders: [SIP('1')] }, {}, false, sorgular), KIRACI)
    const tablolar = new Set(sorgular.map((u) => u.pathname.split('/').pop()))
    expect([...tablolar].sort()).toEqual(['admin_audit_log', 'order_notes', 'order_refund_events', 'venthub_order_items', 'venthub_orders'])
    for (const u of sorgular) expect(u.searchParams.get('tenant_id'), u.pathname).toBe(`eq.${KIRACI}`)
  })

  it('kiracı yoksa (null) hiçbir sorgu atılmaz ve yetkisiz döner (STS-124)', async () => {
    const sorgular: URL[] = []
    expect(await siparisleriOku(istemci({ venthub_orders: [SIP('1')] }, {}, false, sorgular), null)).toEqual({ durum: 'yetkisiz' })
    expect(sorgular).toEqual([])
  })

  it('tamam: kalem, not ve geçmiş siparişe bağlanır', async () => {
    const s = await siparisleriOku(
      istemci({
        venthub_orders: [SIP('1')],
        venthub_order_items: [{ order_id: '1', product_name: 'Fan', quantity: 1, unit_price: 5 }],
        order_notes: [{ order_id: '1', note: 'n', is_internal: true, created_at: '2026-12-01T00:00:00Z' }],
      }),
      KIRACI,
    )
    expect(s.durum).toBe('tamam')
    if (s.durum !== 'tamam') return
    expect(s.kesildi).toBe(false)
    expect(s.siparisler[0]?.kalemler).toHaveLength(1)
    expect(s.siparisler[0]?.notlar).toHaveLength(1)
    expect(s.siparisler[0]?.gecmis).toEqual([])
  })

  it('sipariş yok: tamam ve boş (okunamadıdan ayrı)', async () => {
    expect(await siparisleriOku(istemci({ venthub_orders: [] }), KIRACI)).toEqual({ durum: 'tamam', siparisler: [], kesildi: false })
  })

  it('42501: yetkisiz; başka hata ya da bozuk satır: olculemedi', async () => {
    expect(await siparisleriOku(istemci({ venthub_orders: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await siparisleriOku(istemci({ venthub_orders: { kod: 'XX000' } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await siparisleriOku(istemci({ venthub_orders: [SIP('1', { status: 3 })] }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('kalem okunamazsa olculemedi, not yetkisizse yetkisiz', async () => {
    const ana = { venthub_orders: [SIP('1')] }
    expect(await siparisleriOku(istemci({ ...ana, venthub_order_items: { kod: 'XX000' } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await siparisleriOku(istemci({ ...ana, order_notes: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
  })

  it('not okunamaz ya da bozuk satır içerirse yalnız notlar null olur; sipariş ve kalemler görünür', async () => {
    const ana = { venthub_orders: [SIP('1')], venthub_order_items: [{ order_id: '1', product_name: 'Fan', quantity: 1, unit_price: 5 }] }
    for (const notlar of [{ kod: 'XX000' }, [{ order_id: '1', note: 3, is_internal: true, created_at: '2026-12-01T00:00:00Z' }]]) {
      const s = await siparisleriOku(istemci({ ...ana, order_notes: notlar }), KIRACI)
      expect(s.durum).toBe('tamam')
      if (s.durum !== 'tamam') return
      expect(s.siparisler[0]?.notlar).toBeNull()
      expect(s.siparisler[0]?.kalemler).toHaveLength(1)
    }
  })

  it('1000 satıra dayanan grup bölünüp yeniden okunur (sessiz kesilme yok)', async () => {
    const siparisler = Array.from({ length: 60 }, (_, i) => SIP(String(i)))
    // Her sipariş 20 kalemli: 50'lik grup 1000 satır ister ve sınıra dayanır; 25'lik yarım 500 satır döner.
    const kalemler = (adres: URL): unknown[] => {
      const kimlikler = (adres.searchParams.get('order_id') ?? '').replace(/^in\.\(|\)$/g, '').split(',').map((k) => k.replace(/"/g, ''))
      return kimlikler.flatMap((id) => Array.from({ length: 20 }, (_, j) => ({ order_id: id, product_name: `K${j}`, quantity: 1, unit_price: 1 })))
    }
    const s = await siparisleriOku(istemci({ venthub_orders: siparisler, venthub_order_items: kalemler }), KIRACI)
    expect(s.durum).toBe('tamam')
    if (s.durum !== 'tamam') return
    expect(s.siparisler.every((x) => x.kalemler.length === 20)).toBe(true)
  })

  it('tek siparişte bile 1000 satıra dayanırsa kesik veri tam gösterilmez: olculemedi', async () => {
    const kalemler = (adres: URL): unknown[] => {
      const id = (adres.searchParams.get('order_id') ?? '').replace(/^in\.\(|\)$/g, '').replace(/"/g, '').split(',')[0] ?? ''
      return Array.from({ length: YANIT_SATIR_SINIRI }, (_, j) => ({ order_id: id, product_name: `K${j}`, quantity: 1, unit_price: 1 }))
    }
    expect(await siparisleriOku(istemci({ venthub_orders: [SIP('1')], venthub_order_items: kalemler }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('geçmiş okunamazsa siparişler yine gelir ve gecmis null olur', async () => {
    const s = await siparisleriOku(istemci({ venthub_orders: [SIP('1')], admin_audit_log: { kod: '42501' } }), KIRACI)
    expect(s.durum === 'tamam' && s.siparisler[0]?.gecmis).toBeNull()
  })

  it(`sınır: ${SIPARIS_SAYFA_SINIRI + 1}. kayıt gelirse kesildi`, async () => {
    const hepsi = Array.from({ length: SIPARIS_SAYFA_SINIRI + 1 }, (_, i) => SIP(String(i)))
    const s = await siparisleriOku(istemci({ venthub_orders: hepsi }), KIRACI)
    expect(s.durum === 'tamam' && s.kesildi && s.siparisler.length).toBe(SIPARIS_SAYFA_SINIRI)
  })

  // postgrest-js ağ hatasında GET isteğini geri çekilerek yeniden dener (toplam ~7 sn); CI'ın 5 sn varsayılanı bunu kesiyordu.
  it('ağ hatası olculemedi olur', { timeout: 30_000 }, async () => {
    expect(await siparisleriOku(istemci({}, {}, true), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})
