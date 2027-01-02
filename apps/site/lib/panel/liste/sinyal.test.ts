// @vitest-environment node
import type { Database } from '@db/database.types'
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { gorselleriOku } from '@/lib/panel/gorseller/okuma'

import { sinyalle } from './sinyal'

/** URN-439: iptal sinyali sorgu zincirine bağlanır; sinyal yoksa zincire dokunulmaz. */
interface Zincir {
  abortSignal(sinyal: AbortSignal): Zincir
}

describe('sinyalle', () => {
  it('sinyal yoksa zincire dokunmaz (abortSignal çağrılmaz)', () => {
    const cagrilar: AbortSignal[] = []
    const sorgu: Zincir = {
      abortSignal(s) {
        cagrilar.push(s)
        return sorgu
      },
    }
    expect(sinyalle(sorgu, undefined)).toBe(sorgu)
    expect(cagrilar).toHaveLength(0)
  })

  it('sinyal varsa abortSignal(sinyal) çağrılır ve dönen sorgu kullanılır', () => {
    const sinyal = new AbortController().signal
    const sonuc: Zincir = { abortSignal: () => sonuc }
    const sorgu: Zincir = { abortSignal: vi.fn(() => sonuc) }
    expect(sinyalle(sorgu, sinyal)).toBe(sonuc)
    expect(sorgu.abortSignal).toHaveBeenCalledWith(sinyal)
  })
})

describe('okuma yardımcısı sinyali gerçek isteğe iletir (gorselleriOku, gerçek supabase-js istemcisi, sahte fetch)', () => {
  it('yanıtsız kalan istek sinyal iptal edilince biter: durum olculemedi, askıda kalmaz', async () => {
    const denetci = new AbortController()
    let istekSayisi = 0
    const sahteFetch = (_girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> =>
      new Promise<Response>((_coz, reddet) => {
        istekSayisi += 1
        const iptalHatasi = new DOMException('iptal', 'AbortError')
        if (ayar?.signal?.aborted === true) return reddet(iptalHatasi)
        ayar?.signal?.addEventListener('abort', () => reddet(iptalHatasi))
      })
    const supabase = createClient<Database>('http://127.0.0.1:1', 'anon-test-anahtari', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false }, db: { retry: false } })
    const okuma = gorselleriOku(supabase, '11111111-1111-4111-8111-111111111111', denetci.signal)
    await new Promise((coz) => setTimeout(coz, 10))
    expect(istekSayisi).toBe(1)
    denetci.abort()
    expect(await okuma).toEqual({ durum: 'olculemedi' })
  })
})
