import type { Database } from '@db/database.types'
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { yazilariOku } from './okuma'

/**
 * URN-397: panel › Yazılar okuma katmanı, kiracı süzgeci. Ağ yok: gerçek Supabase istemcisi + sahte `fetch`; her isteğin adresi kaydedilir.
 */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

const satir = (kod: string): Record<string, unknown> => ({
  id: `id-${kod}`, kod, baslik_tr: `Yazı ${kod}`, baslik_en: null, slug_en: null, durum: 'yayinda', raf: 'konfor', guncelleme_tarihi: '2026-11-03', yayin_tarihi: null,
})

function istemci(veri: readonly Record<string, unknown>[] | { kod: string }, adresler: URL[]) {
  const sahteFetch = async (girdi: RequestInfo | URL): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    adresler.push(adres)
    const json = { 'content-type': 'application/json' }
    if (!Array.isArray(veri)) return new Response(JSON.stringify({ code: (veri as { kod: string }).kod, message: 'x', details: null, hint: null }), { status: (veri as { kod: string }).kod === '42501' ? 403 : 500, headers: json })
    const bas = Number(adres.searchParams.get('offset') ?? '0')
    const sinir = Number(adres.searchParams.get('limit') ?? veri.length)
    return new Response(JSON.stringify(veri.slice(bas, bas + sinir)), { status: 200, headers: json })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anon-test-anahtari', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

describe('yazilariOku: kiracı süzgeci (URN-397)', () => {
  it('her sayfa sorgusu tenant_id=eq.<kiracı> ile gider ve sıra benzersiz anahtarla (id) biter', async () => {
    const adresler: URL[] = []
    const satirlar = Array.from({ length: 501 }, (_, i) => satir(`y${String(i).padStart(3, '0')}`))
    const sonuc = await yazilariOku(istemci(satirlar, adresler), KIRACI)
    expect(sonuc.durum === 'tamam' ? sonuc.yazilar.length : -1).toBe(501)
    expect(adresler).toHaveLength(2)
    for (const a of adresler) {
      expect(a.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
      expect(a.searchParams.get('order')).toBe('id.asc')
    }
  })

  it('kiracı yoksa (null): istek atılmaz, yetkisiz döner', async () => {
    const adresler: URL[] = []
    expect(await yazilariOku(istemci([satir('a')], adresler), null)).toEqual({ durum: 'yetkisiz' })
    expect(adresler).toHaveLength(0)
  })

  it('hata yolları: 42501 yetkisiz, başka hata olculemedi (ayrıntı sızmaz)', async () => {
    expect(await yazilariOku(istemci({ kod: '42501' }, []), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await yazilariOku(istemci({ kod: 'XX000' }, []), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('sayfa sınırını aşan sonsuz liste kesilmez, olculemedi olur', async () => {
    const adresler: URL[] = []
    const dolu = Array.from({ length: 500 }, (_, i) => satir(`s${i}`))
    const sabit = createClient<Database>('http://127.0.0.1:1', 'anon-test-anahtari', {
      global: {
        fetch: async (girdi: RequestInfo | URL) => {
          adresler.push(new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url))
          return new Response(JSON.stringify(dolu), { status: 200, headers: { 'content-type': 'application/json' } })
        },
      },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    expect(await yazilariOku(sabit, KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(adresler).toHaveLength(20)
  })
})
