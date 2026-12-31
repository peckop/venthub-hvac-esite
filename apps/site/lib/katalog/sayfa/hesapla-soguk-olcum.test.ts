// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { ParcaOlcumu } from '@/lib/services/katalog/okuma-olcumu'
import {
  BOYUT_SINIRI_BAYT,
  BOYUT_UYARI_BAYT,
  EK_KALEM_EN_COK,
  asamaDokumu,
  asamaOlc,
  boyutDurumu,
  dokumGunlugu,
  dokumKalemleri,
  kalemSinirla,
  parcaGunlugu,
  serverTiming,
  sogukAsamaBildir,
  sogukBaslikAdi,
  sogukAsamalariTopla,
} from './hesapla-soguk-olcum'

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

const parca = (o: Partial<ParcaOlcumu>): ParcaOlcumu => ({
  ad: 'p', asama: 'modeller', toplamMs: 0, okuMs: 0, isabet: false, istekMs: 0, bekleMs: 0, istekSayisi: 0, yenidenDeneme: 0, yenidenKodlar: [], satir: 0, bayt: 0, ...o,
})

describe('asamaDokumu (URN-436 süre dökümü)', () => {
  it('istek, dönüştürme ve önbellek kalemleri parça başına ayrışır; en uzun parça ve bekleme aşama süresinden çıkar', () => {
    const d = asamaDokumu(1000, [
      parca({ toplamMs: 400, okuMs: 300, istekMs: 200, bekleMs: 50, satir: 10, bayt: 1000, istekSayisi: 2, yenidenDeneme: 1, yenidenKodlar: ['57014'] }),
      parca({ toplamMs: 600, okuMs: 500, istekMs: 100, satir: 5, bayt: 500, istekSayisi: 1 }),
    ])
    expect(d).toEqual({
      parca: 2, isabet: 0, istekMs: 300, jsonMs: 50 + 400, onbellekMs: 100 + 100, enUzunMs: 600, beklemeMs: 400,
      satir: 15, tahminiBayt: 1500, istekSayisi: 3, yenidenDeneme: 1, yenidenBeklemeMs: 50, yenidenKodlar: '57014:1',
    })
  })

  it('eksi çıkan farklar 0\'a sabitlenir (koşut saat kayması); isabet parçası sayılır; parçasız aşama bekleme = aşama süresi', () => {
    const d = asamaDokumu(50, [parca({ toplamMs: 10, okuMs: 0, isabet: true }), parca({ toplamMs: 5, okuMs: 20, istekMs: 30 })])
    expect(d.jsonMs).toBe(0)
    expect(d.onbellekMs).toBe(10)
    expect(d.isabet).toBe(1)
    expect(asamaDokumu(70, []).beklemeMs).toBe(70)
    expect(asamaDokumu(5, [parca({ toplamMs: 9 })]).beklemeMs).toBe(0)
  })
})

describe('başlık kalemleri', () => {
  const d = asamaDokumu(1000, [parca({ toplamMs: 400, okuMs: 300, istekMs: 200, satir: 10, bayt: 1000, istekSayisi: 1 })])

  it('aşama başına 5 kalem: istek (desc: parça, satır, tahmini bayt, deneme), json, onb, uzun, bekle', () => {
    const k = dokumKalemleri('m', d)
    expect(k.map((x) => x.ad)).toEqual(['m-istek', 'm-json', 'm-onb', 'm-uzun', 'm-bekle'])
    expect(serverTiming(k.map(sogukBaslikAdi))).toBe(
      'soguk-m-istek;dur=200.0;desc="p=1 s=10 B=1000 d=0", soguk-m-json;dur=100.0, soguk-m-onb;dur=100.0, soguk-m-uzun;dur=400.0, soguk-m-bekle;dur=600.0',
    )
  })

  it('iki aşama toplamı sınırın altındadır; sınır ek kalemleri baştan keser', () => {
    const iki = [...dokumKalemleri('m', d), ...dokumKalemleri('k', d)]
    expect(iki.length).toBeLessThanOrEqual(EK_KALEM_EN_COK)
    expect(kalemSinirla(iki, 3).map((x) => x.ad)).toEqual(['m-istek', 'm-json', 'm-onb'])
    expect(kalemSinirla(iki, 0)).toEqual([])
    expect(kalemSinirla(iki)).toHaveLength(iki.length)
  })

  it('desc içindeki jetona uymayan karakterler tire olur (başlık enjeksiyonu yok)', () => {
    expect(serverTiming([{ ad: 'a', ms: 1, not: 'x"y;z\r\n' }])).toBe('a;dur=1.0;desc="x-y-z--"')
  })

  it('günlük özeti kişisel veri taşımaz: yalnız ad, aşama, ms, satır, bayt', () => {
    const g = parcaGunlugu(parca({ ad: 'aile-modelleri-parcasi', toplamMs: 12.6, okuMs: 10, istekMs: 4, satir: 3, bayt: 99 }))
    expect(Object.keys(g).sort()).toEqual(['ad', 'asama', 'isabet', 'istek', 'istekMs', 'jsonMs', 'ms', 'onbellekMs', 'satir', 'tahminiBayt', 'yenidenDeneme', 'yenidenKodlar'])
    expect(g).toMatchObject({ ms: 13, istekMs: 4, jsonMs: 6, onbellekMs: 3 })
    expect(dokumGunlugu(d)).toMatchObject({ parca: 1, istekMs: 200, tahminiBayt: 1000 })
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
