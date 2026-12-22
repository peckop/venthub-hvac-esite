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

  // ALT-354: ağ geçidi hataları (22 Aralık 02:07 UTC tek 522 derlemeyi düşürdü). postgrest-js yalnız 503/520'yi ve ağ hatasını dener.
  const gecit = (durum: number) => new Response('<html>error</html>', { status: durum })

  it.each([502, 504, 521, 522, 523, 524])('GET %i derlemede yeniden denenir, ikinci denemede başarılı yanıt döner', async (durum) => {
    const k = kur([gecit(durum), new Response('[]')])
    expect((await k.f('https://ornek.test', { method: 'GET' })).status).toBe(200)
    expect(k.asil).toHaveBeenCalledTimes(2)
    expect(k.bekle.mock.calls).toEqual([[1000]])
  })

  it('ağ geçidi hatası en çok 3 yeniden deneme (1, 3, 7 sn), sonra SON yanıt aynen döner (derleme kırmızı kalır)', async () => {
    const k = kur([gecit(522), gecit(522), gecit(522), gecit(522), new Response('[]')])
    const yanit = await k.f('https://ornek.test')
    expect(yanit.status).toBe(522)
    expect(k.asil).toHaveBeenCalledTimes(4)
    expect(k.bekle.mock.calls).toEqual([[1000], [3000], [7000]])
  })

  it('HEAD de okumadır; GET varsayılan yöntemdir (seçenek yok)', async () => {
    const k = kur([gecit(504), new Response('[]')])
    expect((await k.f('https://ornek.test', { method: 'HEAD' })).status).toBe(200)
    const k2 = kur([gecit(504), new Response('[]')])
    expect((await k2.f('https://ornek.test')).status).toBe(200)
  })

  it('yazma isteği (POST/PATCH/PUT/DELETE) ağ geçidi hatasında YENİDEN DENENMEZ', async () => {
    for (const yontem of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      const k = kur([gecit(522), new Response('[]')])
      expect((await k.f('https://ornek.test', { method: yontem })).status).toBe(522)
      expect(k.asil).toHaveBeenCalledTimes(1)
    }
  })

  it('Request nesnesiyle verilen yazma yöntemi de okuma sayılmaz', async () => {
    const k = kur([gecit(522), new Response('[]')])
    expect((await k.f(new Request('https://ornek.test', { method: 'POST', body: '{}' }))).status).toBe(522)
    expect(k.asil).toHaveBeenCalledTimes(1)
  })

  it('4xx, 500 (kodsuz), 503 ve 520 bu katmanda denenmez (503/520 kütüphanenin kendi denemesi)', async () => {
    for (const durum of [400, 401, 403, 404, 429, 500, 503, 520]) {
      const k = kur([gecit(durum), new Response('[]')])
      expect((await k.f('https://ornek.test')).status).toBe(durum)
      expect(k.asil).toHaveBeenCalledTimes(1)
    }
  })

  it('derleme dışında (çalışma anı) ağ geçidi hatası da tek deneme', async () => {
    const k = kur([gecit(522), new Response('[]')], false)
    expect((await k.f('https://ornek.test')).status).toBe(522)
    expect(k.asil).toHaveBeenCalledTimes(1)
  })

  it('karışık: 57014 sonra 522 sonra başarı; iki sayaç ayrı işler, toplam üç istek', async () => {
    const k = kur([hata('57014'), gecit(522), new Response('[]')])
    expect((await k.f('https://ornek.test')).status).toBe(200)
    expect(k.asil).toHaveBeenCalledTimes(3)
    expect(k.bekle.mock.calls).toEqual([[1000], [1000]])
  })

  it('yeniden deneme taze sinyalle gider (tekilleştiren fetch altında ağa çıkar), ilk istek değişmez', async () => {
    const k = kur([gecit(522), new Response('[]')])
    await k.f('https://ornek.test', { method: 'GET' })
    expect(k.asil.mock.calls[0]?.[1]).toEqual({ method: 'GET' })
    expect(k.asil.mock.calls[1]?.[1]?.signal).toBeInstanceOf(AbortSignal)
  })
})
