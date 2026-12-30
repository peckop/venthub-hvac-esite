// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { BOYUT_SINIRI_BAYT, BOYUT_UYARI_BAYT, asamaOlc, boyutDurumu, serverTiming, sogukAsamaBildir, sogukBaslikAdi, sogukAsamalariTopla } from './hesapla-soguk-olcum'

describe('asamaOlc', () => {
  it('ölçer verilmediyse (sıcak yol) performance.now ÇAĞRILMAZ ve iş aynen çalışır', async () => {
    const simdi = vi.spyOn(performance, 'now')
    const sonuc = await asamaOlc(undefined, 'a', async () => 7)
    expect(sonuc).toBe(7)
    expect(simdi).not.toHaveBeenCalled()
    simdi.mockRestore()
  })

  it('süreyi performance.now farkından bildirir', async () => {
    const simdi = vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(142.5)
    const olcer = vi.fn()
    await asamaOlc(olcer, 'modeller', async () => 'x')
    expect(olcer).toHaveBeenCalledExactlyOnceWith('modeller', 42.5)
    simdi.mockRestore()
  })

  it('iş düşse de süre bildirilir ve hata yutulmaz', async () => {
    const olcer = vi.fn()
    await expect(asamaOlc(olcer, 'kademe', () => Promise.reject(new Error('ağ yok')))).rejects.toThrow('ağ yok')
    expect(olcer).toHaveBeenCalledTimes(1)
    expect(olcer.mock.calls[0]?.[0]).toBe('kademe')
  })
})

describe('sogukAsamalariTopla ve sogukAsamaBildir', () => {
  it('kapsam içinde bildirilen aşamalar istek başına toplanır; kapsam dışı bildirim sessizce atılır', async () => {
    sogukAsamaBildir([{ ad: 'dis', ms: 1 }])
    const bir = sogukAsamalariTopla(async () => {
      await Promise.resolve()
      sogukAsamaBildir([{ ad: 'bir', ms: 5 }])
      return 'a'
    })
    const iki = sogukAsamalariTopla(async () => {
      sogukAsamaBildir([{ ad: 'iki', ms: 9 }])
      return 'b'
    })
    expect(await bir).toEqual({ sonuc: 'a', asamalar: [{ ad: 'bir', ms: 5 }] })
    expect(await iki).toEqual({ sonuc: 'b', asamalar: [{ ad: 'iki', ms: 9 }] })
  })

  it('önbellek isabetinde (bildirim yok) aşama listesi boştur', async () => {
    expect((await sogukAsamalariTopla(async () => 1)).asamalar).toEqual([])
  })
})

describe('serverTiming', () => {
  it('her aşama bir ondalıklı dur ile yazılır; boş liste boş dizgi; soğuk aşama soguk- önekini alır', () => {
    expect(serverTiming([])).toBe('')
    expect(serverTiming([{ ad: 'seriler', ms: 12.34 }, { ad: 'kademe', ms: 3000 }].map(sogukBaslikAdi))).toBe('soguk-seriler;dur=12.3, soguk-kademe;dur=3000.0')
  })

  it('başlık jetonuna uymayan karakterler tireye çevrilir; sonlu olmayan ya da eksi süre atılır', () => {
    expect(serverTiming([{ ad: 'a b;c', ms: 1 }, { ad: 'x', ms: Number.NaN }, { ad: 'y', ms: -1 }])).toBe('a-b-c;dur=1.0')
  })
})

describe('boyutDurumu (Next veri önbelleği girdi sınırı 2 MB)', () => {
  it('1,5 MB altı tamam, 1,5 MB ve üstü uyarı, 2 MB üstü sınır aşıldı', () => {
    expect(BOYUT_UYARI_BAYT).toBe(1.5 * 1024 * 1024)
    expect(BOYUT_SINIRI_BAYT).toBe(2 * 1024 * 1024)
    expect(boyutDurumu(514_000)).toBe('tamam')
    expect(boyutDurumu(BOYUT_UYARI_BAYT - 1)).toBe('tamam')
    expect(boyutDurumu(BOYUT_UYARI_BAYT)).toBe('uyari')
    expect(boyutDurumu(BOYUT_SINIRI_BAYT)).toBe('uyari')
    expect(boyutDurumu(BOYUT_SINIRI_BAYT + 1)).toBe('sinir-asildi')
  })
})
