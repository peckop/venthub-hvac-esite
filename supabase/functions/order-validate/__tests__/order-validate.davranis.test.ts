/**
 * DAVRANIŞ · order-validate satır fiyatı çözümü (STS-87 PR-1)
 *
 * Gerçek edge kaynağı Deno simülatöründe koşar; `fetch` PostgREST sorgu süzgeçlerini (`currency`,
 * `price_list_id`, `is_active`) gerçekten uygulayan küçük bir tablo sahtesidir: süzgeç koddan kalkarsa
 * yanlış satır DÖNER ve test kırılır (yalnız URL metnine bakılmaz).
 *
 * Sözleşme: `items[]` ve `ok` DEĞİŞMEZ; yalnız `price_issues` ve `missing_products` EKLENİR.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DenoRuntimeSimulator,setupDenoRuntime } from '../../../../tests/e2e/helpers/denoRuntime'

const SUPABASE_URL = 'https://ornek-proje.supabase.co'
const SERVICE_KEY = 'service-role-anahtari-0123456789'
const ANON_KEY = 'anon-anahtari'
const TENANT = 'd3b07384-d113-495f-a558-8c38634e0000'
const KULLANICI = '11111111-2222-4333-8444-555555555555'
const URUN = '99999999-aaaa-4bbb-8ccc-dddddddddddd'
const URUN_2 = '88888888-aaaa-4bbb-8ccc-dddddddddddd'
const LISTE = 'pl-1'
const TOKEN = 'jwt-musteri'
const KOK = process.cwd().replace(/\\/g, '/')
const FN_YOLU = KOK + '/supabase/functions/order-validate/index.ts'

const dunya = vi.hoisted(() => ({
  kullanicilar: new Map<string, { id: string; app_metadata: Record<string, unknown> }>(),
  profiller: new Map<string, { role: string; tenant_id: string }>(),
}))

vi.mock('@supabase/supabase-js', () => {
  const zincir = (tablo: string) => {
    const filtre: Record<string, unknown> = {}
    const q: Record<string, unknown> = {}
    for (const ad of ['select', 'order', 'limit']) q[ad] = () => q
    q.eq = (kolon: string, deger: unknown) => {
      filtre[kolon] = deger
      return q
    }
    q.maybeSingle = async () =>
      tablo === 'user_profiles'
        ? { data: dunya.profiller.get(String(filtre.id)) ?? null, error: null }
        : { data: null, error: null }
    return q
  }
  return {
    createClient: () => ({
      auth: {
        getUser: async (token: string) => {
          const user = dunya.kullanicilar.get(token)
          return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'bad jwt' } }
        },
      },
      from: (tablo: string) => zincir(tablo),
    }),
  }
})

type Satir = Record<string, unknown>
interface Yanit {
  ok: boolean
  items: Array<{ product_id: string; quantity: number; unit_price: number; price_list_id: string | null }>
  mismatches: unknown[]
  stock_issues: unknown[]
  price_issues: Array<{ product_id: string }>
  missing_products: Array<{ product_id: string }>
  totals: { subtotal: number }
}
interface Sahne {
  sepetKalemleri: Satir[]
  urunler: Satir[]
  fiyatSatirlari: Satir[]
}
let sahne: Sahne
let simulator: DenoRuntimeSimulator

const jsonCevap = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } })

function fetchKur() {
  vi.stubGlobal('fetch', async (girdi: string | URL | Request) => {
    const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url
    const u = new URL(url)
    const p = u.searchParams
    if (u.pathname.endsWith('/rest/v1/shopping_carts')) return jsonCevap([{ id: 'cart-1' }])
    if (u.pathname.endsWith('/rest/v1/cart_items')) return jsonCevap(sahne.sepetKalemleri)
    if (u.pathname.endsWith('/rest/v1/products')) return jsonCevap(sahne.urunler)
    if (u.pathname.endsWith('/rest/v1/price_lists')) {
      return jsonCevap([{ id: LISTE, user_type: 'individual', effective_from: '2020-01-01T00:00:00Z' }])
    }
    if (u.pathname.endsWith('/rest/v1/product_prices')) {
      const esit = (kolon: string) => (p.get(kolon) ?? '').replace(/^eq\./, '')
      const satirlar = sahne.fiyatSatirlari.filter((s) => {
        if (p.has('product_id') && s.product_id !== esit('product_id')) return false
        if (p.has('price_list_id') && s.price_list_id !== esit('price_list_id')) return false
        if (p.has('is_active') && String(s.is_active) !== esit('is_active')) return false
        // Gerçek PostgREST gibi: süzgeç YOKSA her para birimi döner.
        if (p.has('currency') && s.currency !== esit('currency')) return false
        return true
      })
      return jsonCevap(satirlar)
    }
    return jsonCevap([])
  })
}

const urun = (id: string, ekstra: Satir = {}) => ({ id, stock_qty: 100, ...ekstra })
const sepetKalemi = (id: string, adet = 1, birim: number | null = null) => ({
  product_id: id,
  quantity: adet,
  unit_price: birim,
  price_list_id: LISTE,
})
const fiyatSatiri = (id: string, ekstra: Satir = {}) => ({
  product_id: id,
  price_list_id: LISTE,
  is_active: true,
  currency: 'TRY',
  valid_from: null,
  valid_until: null,
  net_price: null,
  gross_price: 500,
  base_price: 500,
  sale_price: null,
  discount_percentage: null,
  ...ekstra,
})

async function cagir(): Promise<{ status: number; json: Yanit }> {
  const res = await simulator.invokeFunction(
    FN_YOLU,
    new Request('https://localhost/functions/v1/order-validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: '{}',
    }),
  )
  return { status: res.status, json: (await res.json()) as Yanit }
}

beforeEach(() => {
  dunya.kullanicilar.clear()
  dunya.profiller.clear()
  dunya.kullanicilar.set(TOKEN, { id: KULLANICI, app_metadata: { tenant_id: TENANT } })
  dunya.profiller.set(KULLANICI, { role: 'user', tenant_id: TENANT })
  sahne = { sepetKalemleri: [], urunler: [], fiyatSatirlari: [] }
  fetchKur()
  simulator = setupDenoRuntime({
    env: { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: ANON_KEY },
  })
})
afterEach(() => {
  simulator.cleanup()
  vi.unstubAllGlobals()
})

describe('sağlam sepet', () => {
  it('liste fiyatı çözülür; price_issues ve missing_products BOŞ dizi olarak yanıtta bulunur', async () => {
    sahne.sepetKalemleri = [sepetKalemi(URUN, 2, 500)]
    sahne.urunler = [urun(URUN)]
    sahne.fiyatSatirlari = [fiyatSatiri(URUN)]
    const { status, json } = await cagir()
    expect(status).toBe(200)
    expect(json.items).toEqual([{ product_id: URUN, quantity: 2, unit_price: 500, price_list_id: LISTE }])
    expect(json.price_issues).toEqual([])
    expect(json.missing_products).toEqual([])
    expect(json.ok).toBe(true)
    expect(json.totals.subtotal).toBe(1000)
  })
})

describe('A · fiyatsız kalem', () => {
  it('liste fiyatı yoksa emekli products.price yedeğine DÜŞÜLMEZ: kalem unit_price 0 ile listede kalır ve price_issues\'a yazılır', async () => {
    sahne.sepetKalemleri = [sepetKalemi(URUN, 1, 750)]
    sahne.urunler = [urun(URUN, { price: 750 })]
    sahne.fiyatSatirlari = []
    const { json } = await cagir()
    expect(json.items).toEqual([{ product_id: URUN, quantity: 1, unit_price: 0, price_list_id: LISTE }])
    expect(json.price_issues).toEqual([{ product_id: URUN }])
    expect(json.totals.subtotal).toBe(0)
  })

  it('yalnız başka para biriminde (EUR) satır varsa kalem fiyatsızdır; TL sanılmaz', async () => {
    sahne.sepetKalemleri = [sepetKalemi(URUN, 1, 500)]
    sahne.urunler = [urun(URUN)]
    sahne.fiyatSatirlari = [fiyatSatiri(URUN, { currency: 'EUR', gross_price: 500 })]
    const { json } = await cagir()
    expect(json.items[0].unit_price).toBe(0)
    expect(json.price_issues).toEqual([{ product_id: URUN }])
  })

  it('TRY ve EUR satırı bir arada iken TRY satırı seçilir', async () => {
    sahne.sepetKalemleri = [sepetKalemi(URUN, 1, 300)]
    sahne.urunler = [urun(URUN)]
    sahne.fiyatSatirlari = [
      fiyatSatiri(URUN, { currency: 'EUR', gross_price: 9 }),
      fiyatSatiri(URUN, { currency: 'TRY', gross_price: 300 }),
    ]
    const { json } = await cagir()
    expect(json.items[0].unit_price).toBe(300)
    expect(json.price_issues).toEqual([])
  })

  it('karma sepet: yalnız fiyatsız kalem price_issues\'a girer, fiyatlı kalem normal kalır', async () => {
    sahne.sepetKalemleri = [sepetKalemi(URUN, 1, 500), sepetKalemi(URUN_2, 1, null)]
    sahne.urunler = [urun(URUN), urun(URUN_2)]
    sahne.fiyatSatirlari = [fiyatSatiri(URUN)]
    const { json } = await cagir()
    expect(json.items.map((i) => [i.product_id, i.unit_price])).toEqual([
      [URUN, 500],
      [URUN_2, 0],
    ])
    expect(json.price_issues).toEqual([{ product_id: URUN_2 }])
  })

  it('`ok` hesabı değişmedi: yalnız uyuşmazlık ve stok sorunu belirler (sepet birimi 0 ise fiyatsız kalem tek başına ok\'u düşürmez)', async () => {
    sahne.sepetKalemleri = [sepetKalemi(URUN, 1, 0)]
    sahne.urunler = [urun(URUN)]
    sahne.fiyatSatirlari = []
    const { json } = await cagir()
    expect(json.mismatches).toEqual([])
    expect(json.stock_issues).toEqual([])
    expect(json.price_issues).toHaveLength(1)
    expect(json.ok).toBe(true)
  })
})

describe('A · eksik ürün', () => {
  it('ürün satırı bulunamayan kalem sessizce düşmez: missing_products\'a yazılır, items\'a girmez', async () => {
    sahne.sepetKalemleri = [sepetKalemi(URUN, 1, 500), sepetKalemi(URUN_2, 1, 500)]
    sahne.urunler = [urun(URUN)]
    sahne.fiyatSatirlari = [fiyatSatiri(URUN)]
    const { json } = await cagir()
    expect(json.items.map((i) => i.product_id)).toEqual([URUN])
    expect(json.missing_products).toEqual([{ product_id: URUN_2 }])
  })
})

describe('çözüm kuralı: geçerli tarihli satır yoksa ilk satır (vitrin çözücüsüyle aynı)', () => {
  it('süresi geçmiş tek satır seçilir; geçerli satır varsa o kazanır', async () => {
    sahne.sepetKalemleri = [sepetKalemi(URUN, 1, 100)]
    sahne.urunler = [urun(URUN)]
    sahne.fiyatSatirlari = [fiyatSatiri(URUN, { gross_price: 111, valid_until: '2020-02-01T00:00:00Z' })]
    expect((await cagir()).json.items[0].unit_price).toBe(111)

    sahne.fiyatSatirlari = [
      fiyatSatiri(URUN, { gross_price: 111, valid_until: '2020-02-01T00:00:00Z' }),
      fiyatSatiri(URUN, { gross_price: 222 }),
    ]
    expect((await cagir()).json.items[0].unit_price).toBe(222)
  })
})
