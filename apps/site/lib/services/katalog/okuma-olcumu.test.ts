// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { bekleOlc, gecerliOkumaKaydi, istekOlc, okumaAsamasinda, okumaOlcumuKapsaminda, parcaOlcuruBaslat, sonucuKaydet } from './okuma-olcumu'
import { listeOku } from './sorgu'

/** URN-436: soğuk yol süre dökümü. Sıcak yolda (kapsam yok) ölçüm maliyeti sıfırdır; kapsam içinde parça, aşama ve okuma kayıtları doğru bağlanır. */

type Yanit = { data: unknown[] | null; error: { code: string; message: string } | null }
type Sorgu = Parameters<typeof listeOku<unknown>>[1]

/** Her `await` bir sonraki yanıtı verir (supabase-js kurucusu gibi); `abortSignal` zincir halkasıdır. */
const sorguYap = (yanitlar: Yanit[]): Sorgu => {
  let i = 0
  const sorgu: Sorgu = {
    abortSignal: () => sorgu,
    then: (coz, red) => Promise.resolve(yanitlar[Math.min(i++, yanitlar.length - 1)] as Yanit).then(coz, red),
  }
  return sorgu
}

describe('kapsam dışı (sıcak yol)', () => {
  it('kayıt ve parça ölçer yoktur; yardımcılar işi aynen çalıştırır ve performance.now, JSON.stringify çağırmaz', async () => {
    const simdi = vi.spyOn(performance, 'now')
    const stringify = vi.spyOn(JSON, 'stringify')
    expect(gecerliOkumaKaydi()).toBeUndefined()
    expect(parcaOlcuruBaslat('x')).toBeUndefined()
    expect(await istekOlc(undefined, async () => 5)).toBe(5)
    await bekleOlc(undefined, async () => undefined)
    sonucuKaydet(undefined, [{ a: 1 }])
    expect(await okumaAsamasinda('modeller', async () => 'a')).toBe('a')
    expect(await listeOku('t', sorguYap([{ data: [{ id: 1 }], error: null }]))).toEqual([{ id: 1 }])
    expect(simdi).not.toHaveBeenCalled()
    expect(stringify).not.toHaveBeenCalled()
    simdi.mockRestore()
    stringify.mockRestore()
  })
})

describe('kapsam içinde', () => {
  it('listeOku: istek sayısı, satır ve tahmini bayt (JSON uzunluğu) parçasız kayda yazılır; yeniden deneme ve bekleme sayılır', async () => {
    const satirlar = [{ id: 'ş1' }, { id: 'b' }]
    const bekle = vi.fn(async () => undefined)
    const { olcum, sonuc } = await okumaOlcumuKapsaminda(() => listeOku('t', sorguYap([{ data: null, error: { code: '57014', message: 'iptal' } }, { data: satirlar, error: null }]), bekle))
    expect(sonuc).toEqual(satirlar)
    expect(bekle).toHaveBeenCalledTimes(1)
    expect(olcum.parcasiz).toMatchObject({ istekSayisi: 2, yenidenDeneme: 1, yenidenKodlar: ['57014'], satir: 2 })
    expect(olcum.parcasiz.bayt).toBe(Buffer.byteLength(JSON.stringify(satirlar)))
    expect(olcum.parcasiz.istekMs).toBeGreaterThanOrEqual(0)
  })

  it('hata yanıtı satır saymaz ve hata yutulmaz', async () => {
    const { olcum, sonuc } = await okumaOlcumuKapsaminda(() =>
      listeOku('t', sorguYap([{ data: null, error: { code: '42501', message: 'yetki' } }])).then(
        () => 'gecti',
        () => 'hata',
      ),
    )
    expect(sonuc).toBe('hata')
    expect(olcum.parcasiz).toMatchObject({ istekSayisi: 1, yenidenDeneme: 0, satir: 0, bayt: 0 })
  })

  it('parça: okuma kaydı parçaya, aşama adı parçaya bağlanır; süre kalemleri tutarlıdır', async () => {
    const { olcum } = await okumaOlcumuKapsaminda(() =>
      okumaAsamasinda('modeller', async () => {
        const o = parcaOlcuruBaslat('aile-modelleri-parcasi')
        if (o === undefined) throw new Error('kapsam yok')
        try {
          await o.sar(async () => {
            await listeOku('t', sorguYap([{ data: [{ id: 1 }], error: null }]))
          })()
        } finally {
          o.bitir()
        }
      }),
    )
    expect(olcum.parcalar).toHaveLength(1)
    const p = olcum.parcalar[0]
    expect(p).toMatchObject({ ad: 'aile-modelleri-parcasi', asama: 'modeller', satir: 1, istekSayisi: 1, isabet: false })
    expect(p?.toplamMs).toBeGreaterThanOrEqual(p?.okuMs ?? 0)
    expect(p?.okuMs).toBeGreaterThanOrEqual(p?.istekMs ?? 0)
    expect(olcum.parcasiz.satir).toBe(0)
  })

  it('önbellek isabeti: geri çağrı koşmaz, okuMs 0 ve isabet true', async () => {
    const { olcum } = await okumaOlcumuKapsaminda(async () => {
      parcaOlcuruBaslat('x')?.bitir()
    })
    expect(olcum.parcalar[0]).toMatchObject({ ad: 'x', isabet: true, okuMs: 0, satir: 0 })
  })

  it('koşut parçalar birbirinin kaydına karışmaz', async () => {
    const parca = async (ad: string, satir: number) => {
      const o = parcaOlcuruBaslat(ad)
      if (o === undefined) throw new Error('kapsam yok')
      try {
        await o.sar(async () => {
          await Promise.resolve()
          sonucuKaydet(gecerliOkumaKaydi(), Array.from({ length: satir }, () => ({})))
          await new Promise((c) => setTimeout(c, 2))
          sonucuKaydet(gecerliOkumaKaydi(), [{}])
        })()
      } finally {
        o.bitir()
      }
    }
    const { olcum } = await okumaOlcumuKapsaminda(() => Promise.all([parca('a', 3), parca('b', 10)]))
    expect(Object.fromEntries(olcum.parcalar.map((p) => [p.ad, p.satir]))).toEqual({ a: 4, b: 11 })
  })

  it('geri çağrı düşerse parça yine yazılır ve hata yükselir', async () => {
    let yakalanan: unknown
    const { olcum } = await okumaOlcumuKapsaminda(async () => {
      const o = parcaOlcuruBaslat('d')
      try {
        await o?.sar(() => Promise.reject(new Error('ağ yok')))()
      } catch (h) {
        yakalanan = h
      } finally {
        o?.bitir()
      }
    })
    expect(yakalanan).toEqual(new Error('ağ yok'))
    expect(olcum.parcalar).toHaveLength(1)
  })

  it('kapsam bitince sızmaz', async () => {
    await okumaOlcumuKapsaminda(async () => undefined)
    expect(gecerliOkumaKaydi()).toBeUndefined()
  })
})
