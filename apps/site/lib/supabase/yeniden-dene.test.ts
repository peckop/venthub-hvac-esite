import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { derlemeYenidenDeneyenFetch } from './yeniden-dene'

/** INV-DERLEME-TEKRAR-1 (ALT-332): yalnız derlemede, yalnız 57014/25P02, en çok 3 deneme, sonunda hata yutulmaz. */
const hata = (code: string) => new Response(JSON.stringify({ code }), { status: 500 })
const kur = (yanitlar: Response[], derlemede = true) => {
  const asil = vi.fn<typeof fetch>(async () => yanitlar.shift() as Response)
  const bekle = vi.fn(async () => {})
  return { asil, bekle, f: derlemeYenidenDeneyenFetch(asil, bekle, () => derlemede) }
}

describe('INV-DERLEME-TEKRAR-1', () => {
  it('57014 sonrası başarılı yanıt döner, bekleme artar', async () => {
    const k = kur([hata('57014'), hata('25P02'), new Response('[]')])
    expect((await k.f('https://ornek.test')).status).toBe(200)
    expect(k.bekle.mock.calls).toEqual([[1000], [3000]])
  })

  it('tekilleştiren fetch altında yineleme gerçekten ağa gider', async () => {
    // Next createDedupeFetch davranışı: sinyalsiz aynı GET ilk yanıtın kopyasını alır.
    const ag = [hata('57014'), new Response('[]')]
    let ilk: Response | undefined
    const tekil: typeof fetch = async (_girdi, secenek) => {
      if (secenek?.signal) return ag.shift() as Response
      ilk ??= ag.shift() as Response
      return ilk.clone()
    }
    const f = derlemeYenidenDeneyenFetch(tekil, async () => {}, () => true)
    expect((await f('https://ornek.test')).status).toBe(200)
  })

  it('ilk istek aynen geçer: başarılı okuma tekilleştirmede kalır', async () => {
    const k = kur([new Response('[]')])
    await k.f('https://ornek.test', { method: 'GET' })
    expect(k.asil.mock.calls[0]?.[1]).toEqual({ method: 'GET' })
  })

  it('eski sitenin kopyası birebir aynı', () => {
    const oku = (yol: string) => readFileSync(new URL(yol, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    expect(oku('../../../../src/lib/supabase/yenidenDene.ts')).toBe(oku('./yeniden-dene.ts'))
  })

  it('hepsi düşerse son hata aynen döner (derleme kırmızı kalır)', async () => {
    const k = kur([hata('57014'), hata('57014'), hata('57014'), new Response('[]')])
    const yanit = await k.f('https://ornek.test')
    expect(yanit.status).toBe(500)
    expect(await yanit.json()).toEqual({ code: '57014' })
    expect(k.asil).toHaveBeenCalledTimes(3)
  })

  it('başka hata ya da derleme dışı: tek deneme', async () => {
    for (const k of [kur([hata('42501')]), kur([hata('57014')], false)]) {
      await k.f('https://ornek.test')
      expect(k.asil).toHaveBeenCalledTimes(1)
    }
  })
})
