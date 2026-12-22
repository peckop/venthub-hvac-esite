import { describe, expect, it } from 'vitest'
import { modelCizimleri, olcuCizimiOku } from './olcu-cizimi'

const HAM = {
  harf: ['A', 'B', 'C'],
  olcu: {
    'VRT-12010': { A: 252, B: 23, C: '106.5' },
    'VRT-9': { A: 156, B: 'x' },
    'VRT-0': { A: null },
  },
  birim: 'mm',
  cizim: [
    { gorsel: 'https://medya.example/olcu/a.png', modeller: ['VRT-9'], kaynakSayfa: 59 },
    { gorsel: 'https://medya.example/olcu/b.png', modeller: [] },
    { gorsel: 'http://yanlis.example/c.png', modeller: [] },
  ],
  kaynak: { belge: 'Vortice 2024', sayfa: '59, 63' },
}

describe('olcuCizimiOku', () => {
  it('modelleri doğal kod sırasıyla, değerleri sayıya çevirerek verir; eksik/bozuk değer null', () => {
    const o = olcuCizimiOku(HAM)
    expect(o?.harf).toEqual(['A', 'B', 'C'])
    expect(o?.modeller.map((m) => m.kod)).toEqual(['VRT-9', 'VRT-12010'])
    expect(o?.modeller[0]?.degerler).toEqual({ A: 156, B: null, C: null })
    expect(o?.modeller[1]?.degerler).toEqual({ A: 252, B: 23, C: 106.5 })
    expect(o?.birim).toBe('mm')
  })

  it('hiç değeri olmayan model düşer; yalnız https çizimler kalır; kaynak tek satır', () => {
    const o = olcuCizimiOku(HAM)
    expect(o?.modeller.some((m) => m.kod === 'VRT-0')).toBe(false)
    expect(o?.cizimler.map((c) => c.src)).toEqual(['https://medya.example/olcu/a.png', 'https://medya.example/olcu/b.png'])
    expect(o?.cizimler[0]?.kaynakSayfa).toBe(59)
    expect(o?.kaynak).toBe('Vortice 2024, s.59, 63')
  })

  it('tablo yoksa ama çizim varsa yalnız çizim döner; ikisi de yoksa ve biçim bozuksa null', () => {
    const yalnizCizim = olcuCizimiOku({ harf: [], olcu: {}, cizim: [{ gorsel: 'https://medya.example/x.png', modeller: [] }] })
    expect(yalnizCizim?.harf).toEqual([])
    expect(yalnizCizim?.modeller).toEqual([])
    expect(yalnizCizim?.cizimler).toHaveLength(1)
    expect(olcuCizimiOku({ harf: ['A'], olcu: {}, cizim: [] })).toBeNull()
    expect(olcuCizimiOku(null)).toBeNull()
    expect(olcuCizimiOku('x')).toBeNull()
    expect(olcuCizimiOku([])).toBeNull()
  })

  it('birim yoksa mm', () => {
    expect(olcuCizimiOku({ harf: ['A'], olcu: { K: { A: 1 } } })?.birim).toBe('mm')
  })
})

describe('olcuCizimiOku konum', () => {
  it('konum ve etiketEk isteğe bağlı okunur; aralık dışı nokta ve bilinmeyen değer atılır', () => {
    const o = olcuCizimiOku({
      harf: ['A'],
      olcu: { K: { A: 1 } },
      cizim: [{ gorsel: 'https://medya.example/x.png', modeller: [], konum: { A: [0.25, 0.5], B: 'çizimde yok', C: 'veri yok', D: [2, 0.1], E: 'x' }, etiketEk: { A: [[0.75, 0.5], [9, 9]] } }],
    })
    expect(o?.cizimler[0]?.konum).toEqual({ A: [0.25, 0.5], B: 'cizimde-yok', C: 'veri-yok' })
    expect(o?.cizimler[0]?.etiketEk).toEqual({ A: [[0.75, 0.5]] })
  })

  it('konum yoksa alan hiç eklenmez', () => {
    expect(olcuCizimiOku(HAM)?.cizimler[0]?.konum).toBeUndefined()
  })
})

describe('modelCizimleri', () => {
  it('modeli anan çizim önce; anan yoksa seri geneli çizimler', () => {
    const o = olcuCizimiOku(HAM)
    if (o === null) throw new Error('ham geçerli')
    expect(modelCizimleri(o, 'VRT-9').map((c) => c.src)).toEqual(['https://medya.example/olcu/a.png'])
    expect(modelCizimleri(o, 'VRT-12010').map((c) => c.src)).toEqual(['https://medya.example/olcu/b.png'])
  })
})
