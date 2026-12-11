// @vitest-environment node
import { randomUUID } from 'node:crypto'

import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Database } from '@db/database.types'

import { olayKimligi, olayTuket } from './olay'

/**
 * INV-YENI-SITE-TAZELEME-7 (ALT-261 parça H) · kalıcı tekrar koruması: `webhook_olay_tuket` sonucu -> karar eşlemesi ve
 * fail-closed davranış (eski uçtaki `olayTekil.ts` ile aynı sözleşme). Gerçek supabase-js istemcisi, ağ katmanı sahte
 * `fetch` ile: RPC'nin HTTP adı ve gövdesi de ölçülür.
 */
const ARGS = { zamanSn: '1800000000', hamGovde: '{"a":1}', imza: 'f'.repeat(64) }

interface Istek {
  url: string
  govde: unknown
}

function istemci(yanit: { durum?: number; govde: unknown } | (() => never)) {
  const istekler: Istek[] = []
  const sahteFetch: typeof fetch = async (girdi, init) => {
    if (typeof yanit === 'function') yanit()
    istekler.push({ url: String(girdi), govde: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body })
    const { durum = 200, govde } = yanit as { durum?: number; govde: unknown }
    return new Response(JSON.stringify(govde), { status: durum, headers: { 'content-type': 'application/json' } })
  }
  const supabase = createClient<Database>('http://supabase.yerel.test', 'anahtar-yerel-test', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: sahteFetch },
  })
  return { supabase, istekler }
}

let stderr: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})

afterEach(() => {
  stderr.mockRestore()
})

describe('olayKimligi', () => {
  it('yalnız UUID biçimli event_id geçerli', () => {
    const id = randomUUID()
    expect(olayKimligi({ event_id: id })).toBe(id)
    for (const g of [null, undefined, 5, 'x', [], {}, { event_id: 'x' }, { event_id: 7 }, { event_id: `${id}x` }]) {
      expect(olayKimligi(g)).toBeNull()
    }
  })
})

describe('olayTuket', () => {
  it('RPC adı ve parametreleri: webhook_olay_tuket(p_zaman, p_govde, p_imza)', async () => {
    const { supabase, istekler } = istemci({ govde: 'yeni' })
    expect(await olayTuket(supabase, ARGS)).toBe('yeni')
    expect(istekler).toHaveLength(1)
    expect(istekler[0]?.url).toBe('http://supabase.yerel.test/rest/v1/rpc/webhook_olay_tuket')
    expect(istekler[0]?.govde).toEqual({ p_zaman: ARGS.zamanSn, p_govde: ARGS.hamGovde, p_imza: ARGS.imza })
  })

  it("sonuç eşlemesi: yeni/tekrar aynen; gecersiz ve bayat 'reddedildi'", async () => {
    const eslem: Array<[string, string]> = [['yeni', 'yeni'], ['tekrar', 'tekrar'], ['gecersiz', 'reddedildi'], ['bayat', 'reddedildi']]
    for (const [data, beklenen] of eslem) {
      expect(await olayTuket(istemci({ govde: data }).supabase, ARGS), data).toBe(beklenen)
    }
  })

  it("FAIL-CLOSED: RPC hatası ve beklenmeyen sonuç 'hata' döner ve günlüğe yazılır", async () => {
    expect(await olayTuket(istemci({ durum: 500, govde: { message: 'baglanti yok' } }).supabase, ARGS)).toBe('hata')
    expect(await olayTuket(istemci({ govde: 'baska' }).supabase, ARGS)).toBe('hata')
    expect(await olayTuket(istemci({ govde: null }).supabase, ARGS)).toBe('hata')
    const gunluk = JSON.stringify(stderr.mock.calls)
    expect(gunluk).toContain('webhook-olay-rpc-hatasi')
    expect(gunluk).toContain('webhook-olay-beklenmeyen-sonuc')
  })

  it("FAIL-CLOSED: ağ düşse de (fetch fırlatır) 'hata' döner; çağrı fırlatırsa da", async () => {
    const dusen = istemci(() => {
      throw new Error('ag koptu')
    })
    expect(await olayTuket(dusen.supabase, ARGS)).toBe('hata')
    const { supabase } = istemci({ govde: 'yeni' })
    vi.spyOn(supabase, 'rpc').mockImplementation(() => {
      throw new Error('rpc fırladı')
    })
    expect(await olayTuket(supabase, ARGS)).toBe('hata')
    expect(JSON.stringify(stderr.mock.calls)).toContain('webhook-olay-cagrisi-dustu')
  })

  it('günlük imzayı, sırrı ve ham gövdeyi yazmaz', async () => {
    await olayTuket(istemci({ durum: 500, govde: { message: 'x' } }).supabase, ARGS)
    const gunluk = JSON.stringify(stderr.mock.calls)
    expect(gunluk).not.toContain(ARGS.imza)
    expect(gunluk).not.toContain(ARGS.hamGovde)
  })
})
