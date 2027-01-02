/**
 * DAVRANIŞ · iyzico-payment gövde ve sepet kapıları (STS-87 PR-1)
 *
 * Gerçek edge kaynağı Deno simülatöründe koşar; Supabase istemcisi, `fetch` ve İyzico SDK'sı sahte.
 * "Sağlayıcıya ve veritabanına gitmedi" ölçütü ÜÇ sayaçla ve üçü de 0 olmalıdır:
 *   1) İyzico SDK `checkoutFormInitialize.create` çağrısı,
 *   2) `venthub_orders` POST,
 *   3) `venthub_order_items` POST.
 * Pozitif kol: geçerli bir istek İyzico'ya TAM 1 kez gider (sayaçların gerçekten sayabildiğinin kanıtı).
 *
 * Kontrol sırası (plan §3.1): kimlik, zorunlu alanlar, satış kipi kapısı, gövde retleri
 * (AMOUNT_INVALID, COUPON_DISABLED, LEGAL_CONSENT_MISSING), order-validate, stok, fiyat eksikliği,
 * boş sepet, tutar uyuşmazlığı, sipariş yazımı, sağlayıcı.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DenoRuntimeSimulator,setupDenoRuntime } from '../../../../tests/e2e/helpers/denoRuntime'
import { iyzipaySayac } from './iyzipay.sahte'

const SUPABASE_URL = 'https://ornek-proje.supabase.co'
const SERVICE_KEY = 'service-role-anahtari-0123456789'
const ANON_KEY = 'anon-anahtari'
const TENANT = 'd3b07384-d113-495f-a558-8c38634e0000'
const KULLANICI = '11111111-2222-4333-8444-555555555555'
const URUN = '99999999-aaaa-4bbb-8ccc-dddddddddddd'
const URUN_2 = '88888888-aaaa-4bbb-8ccc-dddddddddddd'
const TOKEN = 'jwt-musteri'
// Windows'ta `process.cwd()` ters eğik çizgilidir; derlenen kopyanın import dizesinde `\t` sekmeye döner.
const KOK = process.cwd().replace(/\\/g, '/')
const SAHTE_PATH = KOK + '/supabase/functions/iyzico-payment/__tests__/iyzipay.sahte.ts'
const FN_YOLU = KOK + '/supabase/functions/iyzico-payment/index.ts'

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

interface DogrulamaKalemi { product_id: string; quantity: number; unit_price: number; price_list_id: string | null }
interface Sahne {
  satisAcik: boolean
  /** order-validate yanıtı; `null` = hiç çağrılmaması beklenir ama çağrılırsa 500 dönülür. */
  validate: Record<string, unknown>
  validateDurumu: number
  urunMeta: Array<Record<string, unknown>>
  sayac: { validate: number; siparis: number; kalem: number; denetim: number; kipOkuma: number }
  siparisGovdesi: Record<string, unknown> | null
  /** Jeton PATCH yaniti (status=eq.pending, return=representation): satir = bir satir guncellendi, bos = sifir satir, hata = HTTP 500. */
  jetonYaniti: 'satir' | 'bos' | 'hata'
  sayacJeton: number
}

const gecerliDogrulama = (kalemler: DogrulamaKalemi[] = [{ product_id: URUN, quantity: 2, unit_price: 500, price_list_id: 'pl-1' }]) => ({
  ok: true,
  items: kalemler,
  mismatches: [],
  stock_issues: [],
  price_issues: [],
  missing_products: [],
  totals: { subtotal: kalemler.reduce((s, k) => s + k.unit_price * k.quantity, 0) },
  cart_id: 'cart-1',
})

const urunMeta = (id = URUN) => ({ id, name: 'Test Ürün', sku: 'SKU-1', tax_rate: 20, is_taxable: true })

let sahne: Sahne
const jsonCevap = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } })

function fetchKur() {
  sahne.sayac = { validate: 0, siparis: 0, kalem: 0, denetim: 0, kipOkuma: 0 }
  sahne.siparisGovdesi = null
  vi.stubGlobal('fetch', async (girdi: string | URL | Request, init?: RequestInit) => {
    const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url
    const yontem = (init?.method ?? 'GET').toUpperCase()
    if (url.includes('/rest/v1/rpc/bump_rate_limit')) {
      return jsonCevap([{ allowed: true, remaining: 29, reset_at: new Date(Date.now() + 60000).toISOString() }])
    }
    if (url.includes('/rest/v1/rpc/satis_kipi_oku')) {
      sahne.sayac.kipOkuma++
      return jsonCevap({ acik: sahne.satisAcik })
    }
    if (url.includes('/functions/v1/order-validate')) {
      sahne.sayac.validate++
      return jsonCevap(sahne.validate, sahne.validateDurumu)
    }
    if (url.includes('/rest/v1/admin_audit_log') && yontem === 'POST') {
      sahne.sayac.denetim++
      return new Response(null, { status: 201 })
    }
    if (url.includes('/rest/v1/venthub_orders') && yontem === 'POST') {
      sahne.sayac.siparis++
      sahne.siparisGovdesi = JSON.parse(String(init?.body ?? '{}'))
      return jsonCevap([{ id: (sahne.siparisGovdesi as { id: string }).id }], 201)
    }
    if (url.includes('/rest/v1/venthub_order_items') && yontem === 'POST') {
      sahne.sayac.kalem++
      return jsonCevap([{}], 201)
    }
    if (url.includes('/rest/v1/products?')) return jsonCevap(sahne.urunMeta)
    if (url.includes('/rest/v1/venthub_orders') && yontem === 'PATCH' && url.includes('status=eq.pending')) {
      sahne.sayacJeton++
      if (sahne.jetonYaniti === 'hata') return new Response('x', { status: 500 })
      return jsonCevap(sahne.jetonYaniti === 'bos' ? [] : [{ id: 'siparis-1' }])
    }
    // PATCH (token kaydı), alarm kaydı, bildirim: başarılı ve boş.
    return new Response(null, { status: 204 })
  })
}

interface GovdeAyar { [k: string]: unknown }
const onaylar = (ts = '2026-01-01T00:00:00.000Z') => ({
  kvkk: { accepted: true, ts },
  distanceSales: { accepted: true, ts },
  preInfo: { accepted: true, ts },
  orderConfirm: { accepted: true, ts },
  marketing: { accepted: false, ts: null },
})
const temelGovde = (): GovdeAyar => ({
  amount: 1000,
  user_id: null,
  customerInfo: { name: 'Ali Veli', email: 'ali@ornek.test', phone: '+905550000000' },
  shippingAddress: { fullAddress: 'Test Mah. 1', city: 'Ankara', postalCode: '06000' },
  legalConsents: onaylar(),
  couponCode: null,
})
function istek(govde: GovdeAyar | string = temelGovde(), token: string | null = TOKEN) {
  return new Request('https://localhost/functions/v1/iyzico-payment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: typeof govde === 'string' ? govde : JSON.stringify(govde),
  })
}
async function cagir(govde?: GovdeAyar | string, token?: string | null) {
  const res = await simulator.invokeFunction(FN_YOLU, istek(govde, token))
  const json = (await res.json().catch(() => null)) as { error?: { code?: string }; data?: Record<string, unknown> } | null
  return { status: res.status, kod: json?.error?.code, json }
}

function uc_sifir() {
  expect(iyzipaySayac.create, 'İyzico create çağrısı').toBe(0)
  expect(sahne.sayac.siparis, 'venthub_orders POST').toBe(0)
  expect(sahne.sayac.kalem, 'venthub_order_items POST').toBe(0)
}

let simulator: DenoRuntimeSimulator
beforeEach(() => {
  dunya.kullanicilar.clear()
  dunya.profiller.clear()
  dunya.kullanicilar.set(TOKEN, { id: KULLANICI, app_metadata: { tenant_id: TENANT } })
  dunya.profiller.set(KULLANICI, { role: 'user', tenant_id: TENANT })
  iyzipaySayac.kurulum = 0
  iyzipaySayac.create = 0
  iyzipaySayac.sonIstek = null
  sahne = {
    satisAcik: true,
    validate: gecerliDogrulama(),
    validateDurumu: 200,
    urunMeta: [urunMeta()],
    sayac: { validate: 0, siparis: 0, kalem: 0, denetim: 0, kipOkuma: 0 },
    siparisGovdesi: null,
    jetonYaniti: 'satir',
    sayacJeton: 0,
  }
  fetchKur()
  simulator = setupDenoRuntime({
    env: {
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
      SUPABASE_ANON_KEY: ANON_KEY,
      IYZICO_API_KEY: 'k',
      IYZICO_SECRET_KEY: 's',
      IYZICO_BASE_URL: 'https://sandbox-api.iyzipay.com',
      IYZICO_CALLBACK_URL: 'https://ornek-proje.functions.supabase.co/iyzico-callback',
    },
    moduleRewrites: { 'npm:iyzipay': SAHTE_PATH },
  })
})
afterEach(() => {
  simulator.cleanup()
  vi.unstubAllGlobals()
})

describe('pozitif kol (sayaçların gerçekten saydığının kanıtı)', () => {
  it('geçerli istek İyzico\'ya tam 1 kez gider; sipariş ve kalem yazılır', async () => {
    const r = await cagir()
    expect(r.status).toBe(200)
    expect(iyzipaySayac.create).toBe(1)
    expect(sahne.sayac.siparis).toBe(1)
    expect(sahne.sayac.kalem).toBe(1)
    expect(r.json?.data?.amount).toBe(1000)
  })

  it('ALT-448: jeton yalnız bekleyen siparişe yazılır; tek satır güncellenince form döner', async () => {
    const r = await cagir()
    expect(r.status).toBe(200)
    expect(sahne.sayacJeton).toBe(1)
  })

  it('ALT-448: sıfır satır güncellendiyse (sipariş artık bekleyen değil) form DÖNÜLMEZ: 409 ORDER_NOT_PAYABLE', async () => {
    sahne.jetonYaniti = 'bos'
    const r = await cagir()
    expect(r.status).toBe(409)
    expect(r.kod).toBe('ORDER_NOT_PAYABLE')
    expect(r.json?.data).toBeUndefined()
    expect(sahne.sayacJeton).toBe(1)
  })

  it('ALT-448: jeton yazımı belirsizse bir kez daha denenir, yine hataysa form DÖNÜLMEZ: 503', async () => {
    sahne.jetonYaniti = 'hata'
    const r = await cagir()
    expect(r.status).toBe(503)
    expect(r.kod).toBe('PAYMENT_TOKEN_STORE_FAILED')
    expect(r.json?.data).toBeUndefined()
    expect(sahne.sayacJeton).toBe(2)
  })

  it('boş kupon alanı (boş dize, boşluk, null, yok) ödemeyi engellemez', async () => {
    for (const kupon of ['', '   ', null, undefined]) {
      iyzipaySayac.create = 0
      const g = temelGovde()
      if (kupon === undefined) delete g.couponCode
      else g.couponCode = kupon
      const r = await cagir(g)
      expect(r.status, `kupon=${JSON.stringify(kupon)}`).toBe(200)
      expect(iyzipaySayac.create).toBe(1)
    }
  })
})

describe('kupon kapısını geçen boş değerler siparişe yazılmaz', () => {
  it.each(['', '   ', null, undefined])('couponCode=%j → sipariş kaydında coupon_code null', async (kupon) => {
    const g = temelGovde()
    if (kupon === undefined) delete g.couponCode
    else g.couponCode = kupon
    const r = await cagir(g)
    expect(r.status).toBe(200)
    expect(sahne.siparisGovdesi?.coupon_code).toBeNull()
  })
})

describe('B · amount sonlu pozitif sayı olmalı', () => {
  const kotuler: Array<[string, GovdeAyar | string]> = [
    ['dize', { ...temelGovde(), amount: '1000' }],
    ['eksik', (() => { const g = temelGovde(); delete g.amount; return g })()],
    ['null', { ...temelGovde(), amount: null }],
    ['sonsuz (1e999)', JSON.stringify(temelGovde()).replace('"amount":1000', '"amount":1e999')],
    ['negatif', { ...temelGovde(), amount: -5 }],
    ['sıfır', { ...temelGovde(), amount: 0 }],
    ['nesne', { ...temelGovde(), amount: { v: 1 } }],
  ]
  it.each(kotuler)('amount %s → 400 AMOUNT_INVALID, üç sayaç 0', async (_ad, govde) => {
    const r = await cagir(govde)
    expect(r.status).toBe(400)
    expect(r.kod).toBe('AMOUNT_INVALID')
    uc_sifir()
  })

  it('sayı ama sunucu toplamıyla uyuşmuyorsa mevcut AMOUNT_MISMATCH korunur', async () => {
    const r = await cagir({ ...temelGovde(), amount: 999 })
    expect(r.status).toBe(409)
    expect(r.kod).toBe('AMOUNT_MISMATCH')
    uc_sifir()
  })
})

describe('K · kupon (a): dolu kupon tahsilattan önce reddedilir', () => {
  const doluKuponlar: Array<[string, unknown]> = [
    ['dize', 'INDIRIM10'],
    ['boşluklu dize', '  INDIRIM10  '],
    ['nesne', { code: 'INDIRIM10' }],
    ['dizi', ['INDIRIM10']],
    ['sayı', 5],
  ]
  it.each(doluKuponlar)('couponCode %s → 400 COUPON_DISABLED, üç sayaç 0', async (_ad, kupon) => {
    const r = await cagir({ ...temelGovde(), couponCode: kupon })
    expect(r.status).toBe(400)
    expect(r.kod).toBe('COUPON_DISABLED')
    uc_sifir()
  })
})

describe('L · yasal onay: ön bilgilendirme ve mesafeli satış zorunlu', () => {
  const eksikler: Array<[string, unknown]> = [
    ['yok', undefined],
    ['null', null],
    ['dize', 'evet'],
    ['preInfo reddedilmiş', { ...onaylar(), preInfo: { accepted: false, ts: null } }],
    ['distanceSales reddedilmiş', { ...onaylar(), distanceSales: { accepted: false, ts: null } }],
    ['preInfo yok', (() => { const o: Record<string, unknown> = onaylar(); delete o.preInfo; return o })()],
    ['accepted yanlış tip', { ...onaylar(), distanceSales: { accepted: 'true', ts: null } }],
    ['accepted sayı', { ...onaylar(), preInfo: { accepted: 1, ts: null } }],
  ]
  it.each(eksikler)('onay %s → 400 LEGAL_CONSENT_MISSING, üç sayaç 0', async (_ad, onay) => {
    const g = temelGovde()
    if (onay === undefined) delete g.legalConsents
    else g.legalConsents = onay
    const r = await cagir(g)
    expect(r.status).toBe(400)
    expect(r.kod).toBe('LEGAL_CONSENT_MISSING')
    uc_sifir()
  })

  it('kvkk ve orderConfirm reddi ödemeyi durdurmaz (yalnız iki sözleşme zorunlu), kayıt biçimi korunur', async () => {
    const g = temelGovde()
    g.legalConsents = { ...onaylar(), kvkk: { accepted: false, ts: '2001-01-01T00:00:00.000Z' }, orderConfirm: { accepted: false, ts: null } }
    const r = await cagir(g)
    expect(r.status).toBe(200)
    const kayit = sahne.siparisGovdesi?.legal_consents as Record<string, { accepted: boolean; ts: string | null }>
    expect(kayit.kvkk).toEqual({ accepted: false, ts: null })
    expect(kayit.orderConfirm).toEqual({ accepted: false, ts: null })
  })

  it('kayıt izinli anahtarlardan kurulur; kabul edilen alanın zamanı SUNUCU saatidir, istemci zamanı düşer', async () => {
    const g = temelGovde()
    g.legalConsents = { ...onaylar('1999-01-01T00:00:00.000Z'), baskaAnahtar: { accepted: true, ts: 'x' } }
    const oncesi = Date.now()
    const r = await cagir(g)
    const sonrasi = Date.now()
    expect(r.status).toBe(200)
    const kayit = sahne.siparisGovdesi?.legal_consents as Record<string, { accepted: boolean; ts: string | null }>
    expect(Object.keys(kayit).sort()).toEqual(['distanceSales', 'kvkk', 'marketing', 'orderConfirm', 'preInfo'])
    for (const anahtar of ['kvkk', 'distanceSales', 'preInfo', 'orderConfirm'] as const) {
      expect(kayit[anahtar].accepted).toBe(true)
      const zaman = Date.parse(String(kayit[anahtar].ts))
      expect(zaman).toBeGreaterThanOrEqual(oncesi - 1000)
      expect(zaman).toBeLessThanOrEqual(sonrasi + 1000)
    }
    expect(kayit.marketing).toEqual({ accepted: false, ts: null })
  })

  it('pazarlama onayı verilmişse kabul edilen alan olarak sunucu saatiyle damgalanır', async () => {
    const g = temelGovde()
    g.legalConsents = { ...onaylar(), marketing: { accepted: true, ts: '1999-01-01T00:00:00.000Z' } }
    await cagir(g)
    const kayit = sahne.siparisGovdesi?.legal_consents as Record<string, { accepted: boolean; ts: string | null }>
    expect(kayit.marketing.accepted).toBe(true)
    expect(kayit.marketing.ts).not.toBe('1999-01-01T00:00:00.000Z')
    expect(Number.isFinite(Date.parse(String(kayit.marketing.ts)))).toBe(true)
  })
})

describe('A · satır fiyatı ve eksik ürün', () => {
  it('tek kalemli sepette fiyatsız kalem → 409 VALIDATION_PRICE_MISSING (boş sepet kodu DEĞİL)', async () => {
    sahne.validate = {
      ...gecerliDogrulama([{ product_id: URUN, quantity: 1, unit_price: 0, price_list_id: 'pl-1' }]),
      price_issues: [{ product_id: URUN }],
    }
    const r = await cagir({ ...temelGovde(), amount: 0.01 })
    expect(r.status).toBe(409)
    expect(r.kod).toBe('VALIDATION_PRICE_MISSING')
    uc_sifir()
  })

  it('karma sepet (biri fiyatsız) ödemeye geçmez', async () => {
    sahne.validate = {
      ...gecerliDogrulama([
        { product_id: URUN, quantity: 1, unit_price: 500, price_list_id: 'pl-1' },
        { product_id: URUN_2, quantity: 1, unit_price: 0, price_list_id: 'pl-1' },
      ]),
      price_issues: [{ product_id: URUN_2 }],
    }
    const r = await cagir({ ...temelGovde(), amount: 500 })
    expect(r.status).toBe(409)
    expect(r.kod).toBe('VALIDATION_PRICE_MISSING')
    uc_sifir()
  })

  it('eksik ürün (kalem listesi boş, missing_products dolu) → VALIDATION_PRICE_MISSING', async () => {
    sahne.validate = { ...gecerliDogrulama([]), missing_products: [{ product_id: URUN }], totals: { subtotal: 0 } }
    const r = await cagir()
    expect(r.status).toBe(409)
    expect(r.kod).toBe('VALIDATION_PRICE_MISSING')
    uc_sifir()
  })

  it('eski order-validate (yeni alanlar YOK) + fiyatsız kalem: unit_price kontrolü alan varlığından bağımsız çalışır', async () => {
    const eski = gecerliDogrulama([
      { product_id: URUN, quantity: 1, unit_price: 500, price_list_id: 'pl-1' },
      { product_id: URUN_2, quantity: 1, unit_price: 0, price_list_id: 'pl-1' },
    ]) as Record<string, unknown>
    delete eski.price_issues
    delete eski.missing_products
    sahne.validate = eski
    const r = await cagir({ ...temelGovde(), amount: 500 })
    expect(r.status).toBe(409)
    expect(r.kod).toBe('VALIDATION_PRICE_MISSING')
    uc_sifir()
  })

  it('eski order-validate (yeni alanlar YOK) + sağlam sepet: ödeme geçer', async () => {
    const eski = gecerliDogrulama() as Record<string, unknown>
    delete eski.price_issues
    delete eski.missing_products
    sahne.validate = eski
    const r = await cagir()
    expect(r.status).toBe(200)
    expect(iyzipaySayac.create).toBe(1)
  })

  it('yeni order-validate, boş price_issues ve missing_products ile sağlam sepet: ödeme geçer', async () => {
    const r = await cagir()
    expect(r.status).toBe(200)
  })

  it('sepet gerçekten boşsa (kalem yok, sorun yok) VALIDATION_EMPTY_CART korunur', async () => {
    sahne.validate = { ...gecerliDogrulama([]), totals: { subtotal: 0 } }
    const r = await cagir()
    expect(r.status).toBe(409)
    expect(r.kod).toBe('VALIDATION_EMPTY_CART')
    uc_sifir()
  })

  it('miktar tamsayı değilse ya da 0 ise ödeme geçmez', async () => {
    for (const miktar of [0, 1.5, -1]) {
      sahne.validate = gecerliDogrulama([{ product_id: URUN, quantity: miktar, unit_price: 500, price_list_id: 'pl-1' }])
      const r = await cagir({ ...temelGovde(), amount: 500 })
      expect(r.status, `miktar=${miktar}`).toBe(409)
      expect(r.kod, `miktar=${miktar}`).toBe('VALIDATION_QUANTITY_INVALID')
    }
    uc_sifir()
  })

  it('NaN ya da sonsuz birim fiyat ödeme dışıdır', async () => {
    sahne.validate = { ...gecerliDogrulama([{ product_id: URUN, quantity: 1, unit_price: Number.NaN, price_list_id: 'pl-1' }]), totals: { subtotal: 1 } }
    const r = await cagir({ ...temelGovde(), amount: 1 })
    expect(r.status).toBe(409)
    expect(r.kod).toBe('VALIDATION_PRICE_MISSING')
    uc_sifir()
  })

  it('stok sorunu fiyat sorunundan önce raporlanır (sıra: stok, fiyat, boş sepet)', async () => {
    sahne.validate = {
      ...gecerliDogrulama([{ product_id: URUN, quantity: 1, unit_price: 0, price_list_id: null }]),
      stock_issues: [{ product_id: URUN, required: 5, available: 1 }],
      price_issues: [{ product_id: URUN }],
    }
    const r = await cagir()
    expect(r.kod).toBe('VALIDATION_STOCK')
    uc_sifir()
  })

  it('order-validate çökerse ödeme başlamaz (fail-closed, mevcut davranış)', async () => {
    sahne.validateDurumu = 500
    const r = await cagir()
    expect(r.status).toBe(502)
    expect(r.kod).toBe('VALIDATION_UNAVAILABLE')
    uc_sifir()
  })
})

describe('sıra · satış kipi kapısı gövde retlerinden ÖNCE gelir', () => {
  it('kapalı kipte (e-posta ve adres dolu) kötü gövde 403 SALES_CLOSED kalır; order-validate hiç çağrılmaz', async () => {
    sahne.satisAcik = false
    const kotu = { ...temelGovde(), amount: 'x', couponCode: 'INDIRIM10', legalConsents: null }
    const r = await cagir(kotu)
    expect(r.status).toBe(403)
    expect(r.kod).toBe('SALES_CLOSED')
    expect(sahne.sayac.kipOkuma).toBe(1)
    expect(sahne.sayac.validate).toBe(0)
    uc_sifir()
  })

  it('kapalı kipte yalnız kupon dolu istek de 403 SALES_CLOSED (400 COUPON_DISABLED değil)', async () => {
    sahne.satisAcik = false
    const r = await cagir({ ...temelGovde(), couponCode: 'INDIRIM10' })
    expect(r.status).toBe(403)
    expect(r.kod).toBe('SALES_CLOSED')
    uc_sifir()
  })

  it('e-posta ya da adres yoksa kip kapısından ÖNCE 400 VALIDATION_ERROR (sıra ölçümü e-posta ve adres dolu yapılır)', async () => {
    sahne.satisAcik = false
    const g = temelGovde()
    delete g.shippingAddress
    const r = await cagir(g)
    expect(r.status).toBe(400)
    expect(r.kod).toBe('VALIDATION_ERROR')
    expect(sahne.sayac.kipOkuma).toBe(0)
  })

  it('kimlik yoksa her şeyden önce 401', async () => {
    const r = await cagir(temelGovde(), null)
    expect(r.status).toBe(401)
    expect(sahne.sayac.kipOkuma).toBe(0)
    uc_sifir()
  })
})

describe('DENEME_IZNI kolu: kip kapalıyken sandbox deneme kullanıcısı için gövde retleri çalışır', () => {
  beforeEach(() => {
    sahne.satisAcik = false
    simulator.setEnv('SATIS_KIPI_DENEME_KULLANICILARI', KULLANICI)
  })

  it('kapıyı geçer: kötü gövdeler reddedilir, üç sayaç 0', async () => {
    const kotuler: Array<[GovdeAyar, string]> = [
      [{ ...temelGovde(), amount: '1000' }, 'AMOUNT_INVALID'],
      [{ ...temelGovde(), couponCode: 'INDIRIM10' }, 'COUPON_DISABLED'],
      [{ ...temelGovde(), legalConsents: { ...onaylar(), preInfo: { accepted: false, ts: null } } }, 'LEGAL_CONSENT_MISSING'],
    ]
    for (const [govde, kod] of kotuler) {
      const r = await cagir(govde)
      expect(r.status, kod).toBe(400)
      expect(r.kod).toBe(kod)
    }
    expect(sahne.sayac.kipOkuma).toBe(3)
    uc_sifir()
  })

  it('geçerli istek yazar: denetim kaydı, sipariş, kalem ve İyzico tam 1 kez', async () => {
    const r = await cagir()
    expect(r.status).toBe(200)
    expect(sahne.sayac.denetim).toBe(1)
    expect(sahne.sayac.siparis).toBe(1)
    expect(iyzipaySayac.create).toBe(1)
  })

  it('listede olmayan kullanıcı için kapalı kip 403 kalır', async () => {
    simulator.setEnv('SATIS_KIPI_DENEME_KULLANICILARI', '00000000-0000-4000-8000-000000000000')
    const r = await cagir()
    expect(r.status).toBe(403)
    expect(r.kod).toBe('SALES_CLOSED')
    uc_sifir()
  })
})
