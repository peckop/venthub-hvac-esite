/**
 * INV-KESIF-ETIKET-2 — webhook'un KAYNAK-TABLO etiketi düşürme davranışı (ALT-460 E1).
 *
 * Tüketici tarafı (hangi önbellek hangi tabloya bağlı) `src/lib/cache/__tests__/kesifEtiketEslemesi.test.ts`'tedir; burada
 * olayın geldiği tablo → düşen etiket eşlemesi DAVRANIŞ olarak ölçülür: her tablo yalnız kendi kaynak etiketini düşürür,
 * geniş etiket (güvenlik ağı) ve kiracı etiketi eskisi gibi düşer, fiyat/stok/ayar olayları keşif etiketi düşürmez.
 */
import type { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { KESIF_KAYNAK_TABLOLARI, type KesifKaynakTablo, kesifKaynakTag } from '@/lib/cache/tags'

import { imzaliIstek } from './imzaliIstek'

const revalidateTagMock = vi.fn()
const revalidatePathMock = vi.fn()

vi.mock('next/cache', () => ({
  revalidateTag: (...args: unknown[]) => revalidateTagMock(...args),
  revalidatePath: (...args: unknown[]) => revalidatePathMock(...args),
}))

const { durum } = vi.hoisted(() => ({ durum: { aileSatirlari: [] as { slug: string }[] } }))

// Bu testte aile/ürün/kategori satırı çözümü yok (payload'larda `id`/`family_id` verilmez); yalnız `price_lists` ve
// `brands` dallarının aile listesi okuması beklenir.
vi.mock('@/lib/supabase/static', () => {
  const builder: Record<string, unknown> = {}
  for (const yontem of ['select', 'eq', 'is', 'in', 'order', 'limit', 'not']) builder[yontem] = vi.fn(() => builder)
  builder.single = vi.fn(async () => ({ data: null, error: null }))
  builder.then = (cozum: (v: { data: unknown; error: null }) => unknown) => cozum({ data: durum.aileSatirlari, error: null })
  return { supabaseStaticClient: { from: vi.fn(() => builder) } }
})

vi.mock('@/lib/webhook/olayTekil', async (orijinal) => ({
  ...(await orijinal<Record<string, unknown>>()),
  olayTuket: async () => 'yeni',
}))

const SIR = 'test-webhook-secret-mock'
const KIRACI = 't-1'
const GENIS = 'products-discovery'

function istek(table: string, record: Record<string, unknown>, type = 'INSERT', oldRecord: Record<string, unknown> | null = null): NextRequest {
  return imzaliIstek({ type, table, schema: 'public', record, old_record: oldRecord }, SIR)
}

/** Düşen etiketleri (çağrı sırasına bakmadan) kümeye çevirir. */
const dusenler = () => new Set(revalidateTagMock.mock.calls.map((c) => String(c[0])))

const kaynakEtiketleri = (tablolar: readonly KesifKaynakTablo[], kiraci?: string) => tablolar.map((t) => kesifKaynakTag(t, kiraci))
const globalKaynaklar = () => KESIF_KAYNAK_TABLOLARI.map((t) => kesifKaynakTag(t))
const kiraciKaynaklar = () => KESIF_KAYNAK_TABLOLARI.map((t) => kesifKaynakTag(t, KIRACI))

describe('POST /api/webhook/supabase — keşif KAYNAK-TABLO etiketleri', () => {
  const eskiSir = process.env.SUPABASE_WEBHOOK_SECRET

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('SUPABASE_WEBHOOK_SECRET', SIR)
    durum.aileSatirlari = []
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    if (eskiSir === undefined) delete process.env.SUPABASE_WEBHOOK_SECRET
    else process.env.SUPABASE_WEBHOOK_SECRET = eskiSir
  })

  // tablo → [dalı tetikleyen payload, yalnız düşmesi gereken kaynak]. `products` ayrıca alan duyarlıdır (aşağıda).
  const TABLO_KAYNAK: readonly (readonly [string, Record<string, unknown>, KesifKaynakTablo])[] = [
    ['products', { id: 'p-1', status: 'active', tenant_id: KIRACI }, 'products'],
    ['categories', { slug: 'fanlar', tenant_id: KIRACI }, 'categories'],
    ['product_families', { slug: 'aile-a', tenant_id: KIRACI }, 'product_families'],
    ['product_images', { id: 'i-1', tenant_id: KIRACI }, 'product_images'],
    ['brands', { name: 'Marka', tenant_id: KIRACI }, 'brands'],
  ]

  it.each(TABLO_KAYNAK)('%s olayı YALNIZ kendi kaynak etiketini (global + kiracı) düşürür; geniş etiket de düşer', async (tablo, kayit, kaynak) => {
    const { POST } = await import('../route')
    const res = await POST(istek(tablo, kayit))
    expect(res.status).toBe(200)
    const kume = dusenler()
    expect(kume.has(kesifKaynakTag(kaynak))).toBe(true)
    expect(kume.has(kesifKaynakTag(kaynak, KIRACI))).toBe(true)
    // Başka hiçbir kaynak etiketi düşmez.
    const digerleri = KESIF_KAYNAK_TABLOLARI.filter((t) => t !== kaynak)
    for (const e of [...kaynakEtiketleri(digerleri), ...kaynakEtiketleri(digerleri, KIRACI)]) expect(kume.has(e), e).toBe(false)
    // Güvenlik ağı: geniş etiket ve kiracı geniş etiketi eskisi gibi düşer.
    expect(kume.has(GENIS)).toBe(true)
    expect(kume.has(`${GENIS}-${KIRACI}`)).toBe(true)
  })

  it('products: duyarlı olmayan alan (stock_qty) değişimi hiçbir keşif etiketi düşürmez (kaynak etiketi dahil)', async () => {
    const { POST } = await import('../route')
    await POST(istek('products', { id: 'p-1', status: 'active', stock_qty: 5, tenant_id: KIRACI }, 'UPDATE', { id: 'p-1', status: 'active', stock_qty: 9, tenant_id: KIRACI }))
    const kume = dusenler()
    for (const e of [...globalKaynaklar(), ...kiraciKaynaklar(), GENIS, `${GENIS}-${KIRACI}`]) expect(kume.has(e), e).toBe(false)
  })

  it('products: duyarlı alan (status) değişimi kaynak etiketini düşürür', async () => {
    const { POST } = await import('../route')
    await POST(istek('products', { id: 'p-1', status: 'active', tenant_id: KIRACI }, 'UPDATE', { id: 'p-1', status: 'draft', tenant_id: KIRACI }))
    expect(dusenler().has(kesifKaynakTag('products'))).toBe(true)
  })

  it.each([
    ['inventory_movements', { id: 'm-1', tenant_id: KIRACI }],
    ['product_prices', { id: 'pp-1', tenant_id: KIRACI }],
    ['site_settings', { key: 'satis_kipi', tenant_id: KIRACI }],
  ] as const)('%s olayı hiçbir keşif (kaynak, geniş, kiracı) etiketi düşürmez', async (tablo, kayit) => {
    const { POST } = await import('../route')
    await POST(istek(tablo, { ...kayit }))
    const kume = dusenler()
    for (const e of [...globalKaynaklar(), ...kiraciKaynaklar(), GENIS, `${GENIS}-${KIRACI}`]) expect(kume.has(e), e).toBe(false)
  })

  it('price_lists: bugüne dek kiracı geniş etiketini düşürüyordu → TÜM kiracı kaynak etiketleri düşer (davranış daralmaz), global kaynak etiketi düşmez; aile detayı etiketi düşer', async () => {
    durum.aileSatirlari = [{ slug: 'aile-a' }, { slug: 'aile-b' }]
    const { POST } = await import('../route')
    await POST(istek('price_lists', { id: 'l-1', tenant_id: KIRACI }))
    const kume = dusenler()
    for (const e of kiraciKaynaklar()) expect(kume.has(e), e).toBe(true)
    expect(kume.has(`${GENIS}-${KIRACI}`)).toBe(true)
    for (const e of globalKaynaklar()) expect(kume.has(e), e).toBe(false)
    expect(kume.has(GENIS)).toBe(false)
    // E2: aile detayı önbelleği yol tazelemesiyle kalmaz; fiyat listesi değişince her ailenin etiketi düşer.
    expect(kume.has('product-family-aile-a')).toBe(true)
    expect(kume.has('product-family-aile-b')).toBe(true)
  })

  it('brands: markanın ailelerinin aile detayı etiketi de düşer (marka adı aile detayında)', async () => {
    durum.aileSatirlari = [{ slug: 'aile-a' }]
    const { POST } = await import('../route')
    await POST(istek('brands', { id: 'b-1', tenant_id: KIRACI }))
    expect(dusenler().has('product-family-aile-a')).toBe(true)
  })
})
