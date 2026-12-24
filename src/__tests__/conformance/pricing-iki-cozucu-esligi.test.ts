import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getEffectivePriceInfo } from '../../lib/services/pricing.service'
import type { Database } from '../../types/database.types'
import type { Product } from '../../types/ui-models'
import { setupDenoRuntime, DenoRuntimeSimulator } from '../../../tests/e2e/helpers/denoRuntime'

/**
 * INV-PRICE-2 eşlik · iki fiyat çözücü AYNI satır kuralını uygular (STS-87).
 *
 * Fiyat hattının iki çözücüsü var: vitrin/sepet `pricing.service.ts::getEffectivePriceInfo` ve ödeme
 * öncesi `order-validate` (edge). Aynı fiyat satırı kümesi ikisine de verilir; seçilen birim fiyat
 * AYNI olmalı. Kural: yalnız `TRY` satırı; geçerli tarihli satır varsa o, yoksa ilk satır; liste
 * fiyatı yoksa fiyatsız (vitrinde `null`, edge'de `0`). Bir çözücü kuralı tek başına değiştirirse
 * (ör. süresi geçmiş satırı bırakmak, para birimi süzgecini kaldırmak) bu test kırmızı olur.
 *
 * İki çözücü de GERÇEK supabase-js istemcisiyle koşar; tek `fetch` sahtesi PostgREST süzgeçlerini
 * (`currency`, `is_active`, `price_list_id`) gerçekten uygular. Cast ve sahte istemci yok.
 */

const SUPABASE_URL = 'https://ornek-proje.supabase.co'
const SERVICE_KEY = 'service-role-anahtari-0123456789'
const ANON_KEY = 'anon-anahtari'
const TENANT = 'd3b07384-d113-495f-a558-8c38634e0000'
const KULLANICI = '11111111-2222-4333-8444-555555555555'
const URUN = '99999999-aaaa-4bbb-8ccc-dddddddddddd'
const LISTE = 'pl-1'
const TOKEN = 'jwt-musteri'
const FN_YOLU = process.cwd().replace(/\\/g, '/') + '/supabase/functions/order-validate/index.ts'
const GECMIS = '2020-02-01T00:00:00Z'

type Satir = Record<string, unknown>
const fiyatSatiri = (ekstra: Satir = {}): Satir => ({
  product_id: URUN,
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

const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } })

/** İki çözücünün de konuştuğu tek sahte PostgREST/Auth: süzgeçler gerçekten uygulanır. */
function sahteSunucu(satirlar: Satir[]): typeof fetch {
  return (async (girdi: string | URL | Request) => {
    const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url
    const u = new URL(url)
    const p = u.searchParams
    if (u.pathname.endsWith('/auth/v1/user')) return json({ id: KULLANICI, app_metadata: { tenant_id: TENANT } })
    if (u.pathname.endsWith('/user_profiles')) return json({ role: 'user', tenant_id: TENANT })
    if (u.pathname.endsWith('/shopping_carts')) return json([{ id: 'cart-1' }])
    if (u.pathname.endsWith('/cart_items')) return json([{ product_id: URUN, quantity: 1, unit_price: null, price_list_id: LISTE }])
    if (u.pathname.endsWith('/products')) return json([{ id: URUN, stock_qty: 100 }])
    if (u.pathname.endsWith('/price_lists')) return json([{ id: LISTE, user_type: 'individual', effective_from: '2020-01-01T00:00:00Z' }])
    if (u.pathname.endsWith('/product_prices')) {
      const esit = (k: string) => (p.get(k) ?? '').replace(/^eq\./, '')
      return json(
        satirlar.filter((s) => {
          if (p.has('currency') && s.currency !== esit('currency')) return false
          if (p.has('price_list_id') && s.price_list_id !== esit('price_list_id')) return false
          if (p.has('is_active') && String(s.is_active) !== esit('is_active')) return false
          return true
        }),
      )
    }
    return json([])
  }) as typeof fetch
}

let simulator: DenoRuntimeSimulator
beforeEach(() => {
  simulator = setupDenoRuntime({
    env: { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: ANON_KEY },
  })
})
afterEach(() => {
  simulator.cleanup()
  vi.unstubAllGlobals()
})

async function edgeBirimFiyat(satirlar: Satir[]): Promise<number> {
  vi.stubGlobal('fetch', sahteSunucu(satirlar))
  const res = await simulator.invokeFunction(
    FN_YOLU,
    new Request('https://localhost/functions/v1/order-validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: '{}',
    }),
  )
  const govde = (await res.json()) as { items: Array<{ unit_price: number }> }
  return govde.items[0].unit_price
}

async function vitrinBirimFiyat(satirlar: Satir[]): Promise<number> {
  const istemci = createClient<Database>(SUPABASE_URL, ANON_KEY, {
    global: { fetch: sahteSunucu(satirlar) },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const bilgi = await getEffectivePriceInfo(istemci, { id: URUN } as Product)
  return bilgi.unitPrice ?? 0
}

const senaryolar: Array<[string, Satir[], number]> = [
  ['yalnız TRY satırı', [fiyatSatiri()], 500],
  ['yalnız EUR satırı (fiyatsız)', [fiyatSatiri({ currency: 'EUR', gross_price: 9 })], 0],
  ['EUR ve TRY bir arada: TRY seçilir', [fiyatSatiri({ currency: 'EUR', gross_price: 9 }), fiyatSatiri({ gross_price: 300 })], 300],
  ['yalnız süresi geçmiş satır: ilk satır seçilir', [fiyatSatiri({ gross_price: 111, valid_until: GECMIS })], 111],
  ['süresi geçmiş ve geçerli satır: geçerli kazanır', [fiyatSatiri({ gross_price: 111, valid_until: GECMIS }), fiyatSatiri({ gross_price: 222 })], 222],
  ['hiç satır yok (fiyatsız)', [], 0],
]

describe('INV-PRICE-2 eşlik: vitrin çözücüsü ve order-validate aynı birim fiyatı seçer', () => {
  it.each(senaryolar)('%s', async (_ad, satirlar, beklenen) => {
    const vitrin = await vitrinBirimFiyat(satirlar)
    const edge = await edgeBirimFiyat(satirlar)
    expect(vitrin, 'vitrin çözücüsü').toBe(beklenen)
    expect(edge, 'order-validate çözücüsü').toBe(beklenen)
    expect(edge).toBe(vitrin)
  })
})
