import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import type { KarsilastirOlcuBolumu } from '@/lib/katalog/sayfa/karsilastir'
import { karsilastirTabloMetni } from './karsilastir-metin'
import { farkSayimi, gorunenOlculer, harfleriYerlestir, harfYerSayisi, olcuNotlari, olcuOzeti } from './karsilastir-olcu-yardim'

const s: Readonly<Record<string, string>> = sozluk('tr')
const metin = karsilastirTabloMetni((a) => s[a] ?? '')
const listele = (l: readonly string[]) => new Intl.ListFormat('tr', { type: 'conjunction' }).format(l)

const bolum = (ek: Partial<KarsilastirOlcuBolumu>): KarsilastirOlcuBolumu => ({
  cizimler: [{ src: 'https://medya.example/1.png', konum: { A: [0.1, 0.1], B: [0.5, 0.5] }, ek: { B: [[0.6, 0.6], [0.7, 0.7]] } }],
  seriAdi: 'Vortice Lineo',
  birim: 'mm',
  uye: [0, 1],
  satirlar: [{ harf: 'A', degerler: ['1', '2'] }, { harf: 'B', degerler: ['3', '3'] }],
  ...ek,
})

describe('harfleriYerlestir', () => {
  it('kenardaki harf çizimin içine alınır: alt kenara ve köşeye gelen yuvarlak kesilmez (Ariett B, 0,92); dar çizimde de geçerlidir', () => {
    for (const ayir of [true, false]) {
      const [alt, kose] = harfleriYerlestir([{ x: 142, y: 128.8, w: 24 }, { x: 0, y: 0, w: 32 }], 200, 130, ayir)
      expect(alt!.y).toBeLessThanOrEqual(130 - 12)
      expect(kose).toMatchObject({ x: 17, y: 12 })
    }
  })

  it('çakışan harfler birbirinden itilir, kutunun içinde kalır; uzak harf yerinden oynamaz; girdi değişmez', () => {
    const girdi = [{ x: 100, y: 100, w: 24 }, { x: 102, y: 101, w: 24 }, { x: 300, y: 50, w: 24 }]
    const once = JSON.stringify(girdi)
    const [a, b, c] = harfleriYerlestir(girdi, 400, 300, true)
    expect(Math.abs(a!.y - b!.y) >= 22.8 || Math.abs(a!.x - b!.x) >= 24.8).toBe(true)
    expect(c).toEqual({ x: 300, y: 50, w: 24 })
    expect(JSON.stringify(girdi)).toBe(once)
  })
})

describe('sayaç, görünür satır ve özet', () => {
  it('ortak çizimin ölçüleri sayıma girer, tek modelin ölçüsü girmez', () => {
    const satirlar = [{ degerler: ['1', '1'] }, { degerler: ['1', null] }]
    expect(farkSayimi(satirlar, undefined)).toEqual({ fark: 1, toplam: 2 })
    expect(farkSayimi(satirlar, { grup: 'g', sira: 0, cizimsiz: [], bolumler: [bolum({}), bolum({ uye: [2], satirlar: [{ harf: 'A', degerler: ['9'] }] })] })).toEqual({ fark: 2, toplam: 4 })
  })

  it('yalnız farklar görünümünde ortak çizimin aynı ölçüsü gizlenir, tek modelin ölçüleri hep durur', () => {
    expect(gorunenOlculer(bolum({}), true).map((x) => x.harf)).toEqual(['A'])
    expect(gorunenOlculer(bolum({}), false)).toHaveLength(2)
    expect(gorunenOlculer(bolum({ uye: [0], satirlar: [{ harf: 'A', degerler: ['1'] }] }), true)).toHaveLength(1)
  })

  it('özet: ölçü sayısı ve farklı sayısı; hepsi aynıysa söyler; harfin çizimdeki yer sayısı ek yerlerle', () => {
    expect(olcuOzeti(bolum({}), metin)).toBe('2 ölçü · 1 farklı')
    expect(olcuOzeti(bolum({ satirlar: [{ harf: 'A', degerler: ['1', '1'] }] }), metin)).toBe('1 ölçü · hepsi aynı')
    expect(olcuOzeti(bolum({ uye: [0] }), metin)).toBe('2 ölçü')
    expect([harfYerSayisi(bolum({}), 'A'), harfYerSayisi(bolum({}), 'B'), harfYerSayisi(bolum({}), 'Z')]).toEqual([1, 3, 0])
  })
})

describe('olcuNotlari', () => {
  const adlar = ['Lineo 150', 'Lineo 200', 'Lineo 250']
  it('eksik değer ve çizimde olmayan harf adıyla söylenir; "—" sıfır demek değildir; gizlenen aynı ölçü sayılır; kaynak sonda', () => {
    const b = bolum({
      satirlar: [{ harf: 'A', degerler: ['1', '2'] }, { harf: 'B', degerler: ['3', '3'] }, { harf: 'N', degerler: [null, '280'] }],
      kaynak: { belge: 'Vortice LINEO (193047)', sayfa: '29' },
    })
    expect(olcuNotlari(b, adlar, 2, metin, listele)).toEqual([
      'N ölçüsünün değeri kayıtlı, ama bu çizimde yeri gösterilmiyor.',
      'N değeri Lineo 150 için kayıtlı değil.',
      '“—” kayıtlı değer yok demektir; sıfır demek değildir.',
      '1 ölçü bu modellerde aynı; “Tüm satırlar” görünümünde listelenir.',
      'Kaynak: Vortice LINEO (193047), s. 29',
    ])
  })

  it('aynı modellerde eksik harfler tek cümlede toplanır; hiçbir üyede değeri olmayan harf "bu modellerde" der', () => {
    const b = bolum({ satirlar: [{ harf: 'A', degerler: [null, null] }, { harf: 'B', degerler: [null, null] }] })
    expect(olcuNotlari(b, adlar, 2, metin, listele)[0]).toBe('A ve B çizimde var, bu modellerde değeri kayıtlı değil.')
  })

  it('harf konumu hiç kayıtlı değilse tek cümle; değeri çizimde yazılı seride "kayıtlı değil" denmez', () => {
    expect(olcuNotlari(bolum({ konumYok: true }), adlar, 2, metin, listele)).toEqual([s['ds.olcu-konum-yok-2']])
    const yazili = bolum({ degerCizimde: true, satirlar: [{ harf: 'A', degerler: [null, null] }] })
    expect(olcuNotlari(yazili, adlar, 1, metin, listele)).toEqual([s['ds.olcu-notu-cizimde']])
  })
})
