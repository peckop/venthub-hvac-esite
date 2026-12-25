import { describe, expect, it } from 'vitest'
import { modelCizimleri, olcuCizimiOku } from './olcu-cizimi'

const HAM = {
  harf: ['A', 'B', 'C'],
  olcu: {
    'VRT-12010': { A: 252, B: 23, C: '106.5' },
    'VRT-9': { A: 156, B: '-' },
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

  it('URN-372/A5 (prototip Aile.dc.html:163): modeller ØD (yoksa D) değerine göre artan; eşitte doğal kod sırası; çapı olmayan başa', () => {
    const o = olcuCizimiOku({
      harf: ['ØD', 'A'],
      olcu: { 'VRT-3': { 'ØD': 150, A: 1 }, 'VRT-1': { 'ØD': 200, A: 2 }, 'VRT-2': { 'ØD': 100, A: 3 }, 'VRT-10': { 'ØD': 100, A: 4 }, 'VRT-0': { A: 5 } },
      cizim: [],
    })
    expect(o?.modeller.map((m) => m.kod)).toEqual(['VRT-0', 'VRT-2', 'VRT-10', 'VRT-3', 'VRT-1'])
  })

  it('hiç değeri olmayan model düşer; yalnız https çizimler kalır; kaynak tek satır', () => {
    const o = olcuCizimiOku(HAM)
    expect(o?.modeller.some((m) => m.kod === 'VRT-0')).toBe(false)
    expect(o?.cizimler.map((c) => c.src)).toEqual(['https://medya.example/olcu/a.png', 'https://medya.example/olcu/b.png'])
    expect(o?.cizimler[0]?.kaynakSayfa).toBe(59)
    expect(o?.kaynak).toBe('Vortice 2024 · s.59, 63')
    expect(olcuCizimiOku(HAM, 'en')?.kaynak).toBe('Vortice 2024 · p.59, 63')
  })

  describe('kaynak satırı: belge_en ve sayfa_en (KTL-223)', () => {
    const kaynakla = (kaynak: Record<string, unknown>) => ({ ...HAM, kaynak })
    it('TR: belge_en ve sayfa_en dolu olsa da hiç kullanılmaz', () => {
      expect(olcuCizimiOku(kaynakla({ belge: 'Vortice LINEO kataloğu', belge_en: 'Vortice LINEO catalogue', sayfa: '35', sayfa_en: '36' }), 'tr')?.kaynak).toBe('Vortice LINEO kataloğu · s.35')
    })
    it('EN + belge_en dolu: belge_en; sayfa öneki p. korunur', () => {
      expect(olcuCizimiOku(kaynakla({ belge: 'Vortice LINEO kataloğu', belge_en: 'Vortice LINEO catalogue', sayfa: '35' }), 'en')?.kaynak).toBe('Vortice LINEO catalogue · p.35')
    })
    it('EN + belge_en yok ya da yalnız boşluk: Türkçe belge aynen', () => {
      expect(olcuCizimiOku(kaynakla({ belge: 'Vortice LINEO kataloğu', sayfa: '35' }), 'en')?.kaynak).toBe('Vortice LINEO kataloğu · p.35')
      expect(olcuCizimiOku(kaynakla({ belge: 'Vortice LINEO kataloğu', belge_en: '', sayfa: '35' }), 'en')?.kaynak).toBe('Vortice LINEO kataloğu · p.35')
      expect(olcuCizimiOku(kaynakla({ belge: 'Vortice LINEO kataloğu', belge_en: '   ', sayfa: '35' }), 'en')?.kaynak).toBe('Vortice LINEO kataloğu · p.35')
    })
    it('EN + sayfa_en dolu: sayfa_en; boş ya da yok: sayfa (iki alan birbirinden bağımsız)', () => {
      expect(olcuCizimiOku(kaynakla({ belge: 'Katalog', sayfa: '59, 63', sayfa_en: '61, 65' }), 'en')?.kaynak).toBe('Katalog · p.61, 65')
      expect(olcuCizimiOku(kaynakla({ belge: 'Katalog', sayfa: '59, 63', sayfa_en: '' }), 'en')?.kaynak).toBe('Katalog · p.59, 63')
      expect(olcuCizimiOku(kaynakla({ belge: 'Katalog', belge_en: 'Catalogue', sayfa: '59' }), 'en')?.kaynak).toBe('Catalogue · p.59')
      expect(olcuCizimiOku(kaynakla({ belge: 'Katalog', sayfa: '59', sayfa_en: '61' }), 'en')?.kaynak).toBe('Katalog · p.61')
    })
    it('sayfa yoksa yalnız belge; belge yoksa kaynak yok', () => {
      expect(olcuCizimiOku(kaynakla({ belge: 'Katalog', belge_en: 'Catalogue' }), 'en')?.kaynak).toBe('Catalogue')
      expect(olcuCizimiOku(kaynakla({ belge_en: 'Catalogue', sayfa: '5' }), 'en')?.kaynak).toBeUndefined()
    })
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

  it('olcuYeri: cizim ise tablo verisi atılır, çizim kalır; tablo ve alan yoksa bugünkü davranış; bozuk değer yok sayılır', () => {
    const cizim = olcuCizimiOku({ ...HAM, olcuYeri: 'cizim' })
    expect(cizim?.olcuYeri).toBe('cizim')
    expect(cizim?.harf).toEqual([])
    expect(cizim?.modeller).toEqual([])
    expect(cizim?.cizimler).toHaveLength(2)
    expect(olcuCizimiOku({ ...HAM, olcuYeri: 'tablo' })?.modeller).toHaveLength(2)
    expect(olcuCizimiOku({ ...HAM, olcuYeri: 'tablo' })?.olcuYeri).toBe('tablo')
    expect(olcuCizimiOku(HAM)?.olcuYeri).toBeUndefined()
    expect(olcuCizimiOku({ ...HAM, olcuYeri: 'baska' })?.olcuYeri).toBeUndefined()
    expect(olcuCizimiOku({ ...HAM, olcuYeri: 'cizim', cizim: [] })).toBeNull()
  })

  it('birim yoksa mm', () => {
    expect(olcuCizimiOku({ harf: ['A'], olcu: { K: { A: 1 } } })?.birim).toBe('mm')
  })
})

describe('olcuCizimiOku değerler', () => {
  it('sayıya çevrilemeyen dolu metin olduğu gibi gelir; yalnız boş, null ve "-" null olur', () => {
    const o = olcuCizimiOku({
      harf: ['Y', 'Z', 'F', 'D', 'E', 'G', 'H', 'I', 'J'],
      olcu: { K: { Y: 'M12', Z: '8x45º', F: '400–450', D: '540-540', E: '106.5', G: '', H: '-', I: null, J: '260÷265' } },
    })
    expect(o?.modeller[0]?.degerler).toEqual({ Y: 'M12', Z: '8x45º', F: '400–450', D: '540-540', E: 106.5, G: null, H: null, I: null, J: '260÷265' })
  })

  it('yalnız metin değeri olan model de tabloya girer', () => {
    const o = olcuCizimiOku({ harf: ['Y'], olcu: { K: { Y: 'M12' } } })
    expect(o?.modeller.map((m) => m.kod)).toEqual(['K'])
  })

  it('yalnız boş ve "-" olan model düşer', () => {
    expect(olcuCizimiOku({ harf: ['Y'], olcu: { K: { Y: '-' } } })).toBeNull()
  })
})

describe('olcuCizimiOku konum', () => {
  it('konum ve etiketEk isteğe bağlı okunur; aralık dışı nokta ve bilinmeyen değer atılır', () => {
    const o = olcuCizimiOku({
      harf: ['A'],
      olcu: { K: { A: 1 } },
      cizim: [{ gorsel: 'https://medya.example/x.png', modeller: [], konum: { A: [0.25, 0.5], B: 'çizimde yok', C: 'veri yok', D: [2, 0.1], E: 'x', etiketEk: { A: [[0.75, 0.5], [9, 9]] } } }],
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
