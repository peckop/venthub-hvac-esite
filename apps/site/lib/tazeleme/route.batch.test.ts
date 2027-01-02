// @vitest-environment node
import { createHmac, randomBytes, randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { etiket } from './etiket'
import { imzaTekrarKumesiniSifirla } from './imza'
import { BATCH_OLAY_SINIRI } from './isle'

/**
 * INV-YENI-SITE-TAZELEME-9 (ALT-313 P1) · `/api/webhook/supabase` rotası GERÇEK BATCH isteğiyle çağrılır: ham gövde tek
 * `webhook_olay_tuket` çağrısına gider, `revalidateTag` her tekil etiket için bir kez ve profille çevrilmiş (`anlik` ->
 * { expire: 0 }, `max` -> 'max') çağrılır, gövde sınırı (256 KB) BATCH'te de imzadan önce geçerlidir. `next/cache` ve
 * `@supabase/supabase-js` taklittir; imza, karar akışı ve birleştirme gerçektir. Test sırrı her koşuda üretilir.
 * Tek olay yolunun rota testleri `route.test.ts`'tedir ve değişmeden yeşil kalır.
 */
const mocks = vi.hoisted(() => ({
  revalidateTag: vi.fn(),
  rpc: vi.fn(),
  createClient: vi.fn(),
}))

vi.mock('next/cache', () => ({ revalidateTag: mocks.revalidateTag }))
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }))

const KIRACI = randomUUID()
const SIR = randomBytes(24).toString('hex')
const URL_ADRESI = 'http://yerel.test/api/webhook/supabase'

function istek(ham: string): NextRequest {
  const zaman = String(Math.floor(Date.now() / 1000))
  return new NextRequest(URL_ADRESI, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-webhook-timestamp': zaman,
      'x-webhook-signature': createHmac('sha256', SIR).update(`${zaman}.${ham}`).digest('hex'),
    },
    body: ham,
  })
}

type Kayit = Record<string, unknown>

function icOlay(ref: number, table: string, record: Kayit | null, old_record: Kayit | null = null, type = 'INSERT'): Kayit {
  return { ref, surum: 1, type, table, schema: 'public', record, old_record }
}

function batchGovde(olaylar: readonly unknown[]): string {
  return JSON.stringify({ event_id: randomUUID(), type: 'BATCH', events: olaylar })
}

async function rota() {
  return import('../../app/api/webhook/supabase/route')
}

let stderr: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  imzaTekrarKumesiniSifirla()
  mocks.revalidateTag.mockReset()
  mocks.rpc.mockReset().mockResolvedValue({ data: 'yeni', error: null })
  mocks.createClient.mockReset().mockImplementation(() => ({ rpc: mocks.rpc }))
  vi.stubEnv('SUPABASE_WEBHOOK_SECRET', SIR)
  vi.stubEnv('SUPABASE_WEBHOOK_SECRET_NEXT', '')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.yerel.test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', randomBytes(8).toString('hex'))
  stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})

afterEach(() => {
  vi.unstubAllEnvs()
  stderr.mockRestore()
})

describe('POST: BATCH zarfı', () => {
  it('ham gövde TEK olay tüketimine gider; revalidateTag her tekil etiket için bir kez, profille ({ expire: 0 } ya da "max")', async () => {
    const modelId = randomUUID()
    const eski = { id: randomUUID(), tenant_id: KIRACI, sku: 'VRT-1', slug_tr: 'a', slug_en: 'a', durum: 'yayinda', teklif_modu: false, kdv_orani: 20 }
    const ham = batchGovde([
      icOlay(1, 'katalog_model_fiyat', { id: randomUUID(), tenant_id: KIRACI, model_id: modelId, net: 10 }),
      icOlay(2, 'katalog_model_fiyat', { id: randomUUID(), tenant_id: KIRACI, model_id: modelId, net: 11 }, null, 'UPDATE'), // çakışan etiketler
      icOlay(3, 'katalog_model', { ...eski, ad_tr: 'yeni' }, eski, 'UPDATE'), // içerik: max
    ])
    const r = istek(ham)
    const { POST } = await rota()
    const yanit = await POST(r)

    expect(yanit.status).toBe(200)
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
    expect(mocks.rpc).toHaveBeenCalledWith('webhook_olay_tuket', {
      p_zaman: r.headers.get('x-webhook-timestamp'),
      p_govde: ham,
      p_imza: r.headers.get('x-webhook-signature'),
    })

    const cagrilar = mocks.revalidateTag.mock.calls.map((c) => [String(c[0]), c[1]] as const)
    const etiketler = cagrilar.map(([e]) => e)
    expect(new Set(etiketler).size).toBe(etiketler.length)
    expect(cagrilar).toContainEqual([etiket.fiyat(KIRACI, 'tr', modelId), { expire: 0 }])
    expect(cagrilar).toContainEqual([etiket.fiyat(KIRACI, 'en', modelId), { expire: 0 }])
    expect(cagrilar).toContainEqual([etiket.sayfa(KIRACI, 'tr', '/tr/urunler/a-p-vrt-1'), 'max'])
    expect(cagrilar).toContainEqual([etiket.liste(KIRACI, 'tr', 'urun'), 'max'])

    expect(await yanit.json()).toEqual({
      revalidated: true,
      sonuclar: [
        { ref: 1, surum: 1, sonuc: 'tazelendi', etiket_sayisi: 2 },
        { ref: 2, surum: 1, sonuc: 'tazelendi', etiket_sayisi: 2 },
        { ref: 3, surum: 1, sonuc: 'tazelendi', etiket_sayisi: 4 },
      ],
      etiket_sayisi_toplam: 6,
    })
  })

  it('karışık parça rotada da 200: kiracısız olay kiraci-yok döner, diğerleri tazelenir', async () => {
    const modelId = randomUUID()
    const ham = batchGovde([
      icOlay(1, 'katalog_model', { id: randomUUID(), sku: 'X' }),
      icOlay(2, 'katalog_model_fiyat', { id: randomUUID(), tenant_id: KIRACI, model_id: modelId }),
    ])
    const { POST } = await rota()
    const yanit = await POST(istek(ham))
    expect(yanit.status).toBe(200)
    expect(mocks.revalidateTag).toHaveBeenCalledTimes(2)
    expect(await yanit.json()).toMatchObject({
      sonuclar: [
        { ref: 1, sonuc: 'kiraci-yok', etiket_sayisi: 0 },
        { ref: 2, sonuc: 'tazelendi', etiket_sayisi: 2 },
      ],
    })
  })

  it('tekrar eden zarf 401 (DB tekrar der), tazeleme yok', async () => {
    mocks.rpc.mockResolvedValue({ data: 'tekrar', error: null })
    const { POST } = await rota()
    const yanit = await POST(istek(batchGovde([icOlay(1, 'katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() })])))
    expect(yanit.status).toBe(401)
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('olay sayısı sınırı: sınırı aşan zarf 413 Too many events, olay tüketilmez, tazeleme yok', async () => {
    const olaylar = Array.from({ length: BATCH_OLAY_SINIRI + 1 }, (_, i) => icOlay(i, 'products', { id: 'p' }))
    const { POST } = await rota()
    const yanit = await POST(istek(batchGovde(olaylar)))
    expect(yanit.status).toBe(413)
    expect(await yanit.json()).toEqual({ error: 'Too many events', azami: BATCH_OLAY_SINIRI })
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('gövde sınırı (256 KB) BATCH\'te de imzadan önce: doğru imzalı büyük zarf 413 Payload too large, olay tüketilmez', async () => {
    const { GOVDE_SINIRI_BAYT } = await import('./govde')
    const dolgu = 'a'.repeat(GOVDE_SINIRI_BAYT)
    const ham = batchGovde([icOlay(1, 'katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID(), dolgu })])
    const { POST } = await rota()
    const yanit = await POST(istek(ham))
    expect(yanit.status).toBe(413)
    expect(await yanit.json()).toEqual({ error: 'Payload too large' })
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('boş events 400 Invalid payload; olay tüketilmez', async () => {
    const { POST } = await rota()
    const yanit = await POST(istek(batchGovde([])))
    expect(yanit.status).toBe(400)
    expect(await yanit.json()).toEqual({ error: 'Invalid payload' })
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
})
