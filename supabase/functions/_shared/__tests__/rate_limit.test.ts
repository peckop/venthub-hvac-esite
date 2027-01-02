import { afterEach, describe, expect, it, vi } from 'vitest'

import { checkRateLimit } from '../rate_limit'

/**
 * `_shared/rate_limit.ts` DAVRANIŞ KİLİDİ (STS-60): RPC yanıtı boş ya da bozuksa `allowed: true` UYDURULMAZ;
 * `rate_limit_rpc_empty` fırlatılır ve çağıranın catch dalı karar verir. fetch taklittir (gerçek ağ yok).
 */

const GECERLI = { allowed: true, remaining: 4, reset_at: '2026-12-24T10:00:00.000Z' }

/** fetch'i verilen ham gövde ve durumla taklit eder; her çağrıda taze Response üretir. */
function fetchTaklit(gövde: string, status = 200) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(gövde, { status }))
}

describe('checkRateLimit', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('normal satır geçer', async () => {
    fetchTaklit(JSON.stringify([GECERLI]))
    const { result, limit, windowSec } = await checkRateLimit('k', 'https://x.test', 'srk', { limit: 5, windowSec: 60 })
    expect(result).toEqual({ allowed: true, remaining: 4, resetAt: '2026-12-24T10:00:00.000Z' })
    expect(limit).toBe(5)
    expect(windowSec).toBe(60)
  })

  it('allowed:false satırı allowed false döner (fırlatmaz)', async () => {
    fetchTaklit(JSON.stringify([{ allowed: false, remaining: 0, reset_at: '2026-12-24T10:00:00.000Z' }]))
    const { result } = await checkRateLimit('k', 'https://x.test', 'srk', { limit: 5, windowSec: 60 })
    expect(result.allowed).toBe(false)
    expect(result.remaining).toBe(0)
  })

  it('200 + boş dizi fırlatır', async () => {
    fetchTaklit('[]')
    await expect(checkRateLimit('k', 'https://x.test', 'srk')).rejects.toThrow('rate_limit_rpc_empty')
  })

  it('200 + bozuk gövde fırlatır', async () => {
    fetchTaklit('{')
    await expect(checkRateLimit('k', 'https://x.test', 'srk')).rejects.toThrow('rate_limit_rpc_empty')
  })

  it('200 + boş gövde fırlatır', async () => {
    fetchTaklit('')
    await expect(checkRateLimit('k', 'https://x.test', 'srk')).rejects.toThrow('rate_limit_rpc_empty')
  })

  it('200 + dizi olmayan gövde fırlatır', async () => {
    fetchTaklit(JSON.stringify({ allowed: true }))
    await expect(checkRateLimit('k', 'https://x.test', 'srk')).rejects.toThrow('rate_limit_rpc_empty')
  })

  it.each([
    ['allowed metin', [{ allowed: 'true', remaining: 1, reset_at: '2026-12-24T10:00:00.000Z' }]],
    ['allowed yok', [{ remaining: 1, reset_at: '2026-12-24T10:00:00.000Z' }]],
    ['satır null', [null]],
    ['reset_at yok', [{ allowed: true, remaining: 1 }]],
    ['reset_at geçersiz tarih', [{ allowed: true, remaining: 1, reset_at: 'dun' }]],
    ['reset_at metin değil (allowed true)', [{ allowed: true, remaining: 0, reset_at: 123 }]],
  ])('bozuk satır (allowed boolean değil ya da reset_at geçersiz): %s', async (_ad, gövde) => {
    fetchTaklit(JSON.stringify(gövde))
    await expect(checkRateLimit('k', 'https://x.test', 'srk')).rejects.toThrow('rate_limit_rpc_empty')
  })

  it.each([
    ['reset_at yok', { allowed: false, remaining: 0 }],
    ['reset_at geçersiz tarih', { allowed: false, remaining: 0, reset_at: 'dun' }],
    ['reset_at metin değil', { allowed: false, remaining: 0, reset_at: 123 }],
  ])('allowed:false iken %s: RET korunur (fırlatmaz), resetAt şimdi + windowSec', async (_ad, satir) => {
    fetchTaklit(JSON.stringify([satir]))
    const once = Date.now()
    const { result } = await checkRateLimit('k', 'https://x.test', 'srk', { limit: 5, windowSec: 120 })
    expect(result.allowed).toBe(false)
    const reset = new Date(result.resetAt).getTime()
    expect(reset).toBeGreaterThanOrEqual(once + 120_000)
    expect(reset).toBeLessThanOrEqual(Date.now() + 120_000)
  })

  it('allowed:true iken reset_at eksik: fırlatır (izin kararı bozuk yanıttan verilmez)', async () => {
    fetchTaklit(JSON.stringify([{ allowed: true, remaining: 3 }]))
    await expect(checkRateLimit('k', 'https://x.test', 'srk')).rejects.toThrow('rate_limit_rpc_empty')
  })

  it('!ok yanıtı rate_limit_rpc_failed ile fırlatır', async () => {
    fetchTaklit('[]', 503)
    await expect(checkRateLimit('k', 'https://x.test', 'srk')).rejects.toThrow('rate_limit_rpc_failed:503')
  })
})
