import { describe, expect, it } from 'vitest'

import { agacCoz, agacSecimiOku, daralt, suzgecDegistir } from './agac'

const G1 = '11111111-1111-4111-8111-111111111111'
const G2 = '22222222-2222-4222-8222-222222222222'
const T1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const T2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
const T3 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'
const M1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'
const M2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'
const M3 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3'

const marka = (id: string, ad: string, n: number) => ({ id, ad, model_sayisi: n })
const tur = (id: string, ad: string, n: number, markalar: unknown[], ek: Record<string, unknown> = {}) => ({ id, kod: `k-${ad}`, ad_tr: ad, ad_en: `${ad} EN`, sira: 1, model_sayisi: n, markalar, ...ek })

/** İki grup: G1 (T1 Fan: M1 3 + M2 2; T2 Klima: M2 4), G2 (T3 Pompa: M3 6). */
const HAM = {
  gruplar: [
    tur(G1, 'Havalandırma', 9, [marka(M1, 'Vortice', 3), marka(M2, 'Daikin', 6)], {
      turler: [tur(T1, 'Fan', 5, [marka(M1, 'Vortice', 3), marka(M2, 'Daikin', 2)]), tur(T2, 'Klima', 4, [marka(M2, 'Daikin', 4)])],
    }),
    tur(G2, 'Hidrolik', 6, [marka(M3, 'Wilo', 6)], { turler: [tur(T3, 'Pompa', 6, [marka(M3, 'Wilo', 6)])] }),
  ],
}

const agac = (() => {
  const a = agacCoz(HAM)
  if (a === null) throw new Error('fikstür ayrıştırılamadı')
  return a
})()

describe('agacCoz', () => {
  it('geçerli jsonb: alanlar eşlenir', () => {
    expect(agac.gruplar).toHaveLength(2)
    expect(agac.gruplar[0]?.turler[0]).toMatchObject({ id: T1, adTr: 'Fan', adEn: 'Fan EN', modelSayisi: 5 })
    expect(agac.gruplar[0]?.markalar.map((m) => m.ad)).toEqual(['Vortice', 'Daikin'])
  })

  it('marka adı `ad_tr` ile de gelebilir; turler/markalar yoksa boş dizi', () => {
    const a = agacCoz({ gruplar: [{ id: G1, ad_tr: 'G', model_sayisi: 1, markalar: [{ id: M1, ad_tr: 'X', model_sayisi: 1 }] }] })
    expect(a?.gruplar[0]?.markalar[0]?.ad).toBe('X')
    expect(a?.gruplar[0]?.turler).toEqual([])
  })

  it('adı boş (ad_tr null/boş) grup ve tür yalnız atlanır, ağaç düşmez; kimliği de bozuksa yine null', () => {
    const a = agacCoz({
      gruplar: [
        { id: G1, ad_tr: null, model_sayisi: 1, markalar: [] },
        tur(G2, 'G2', 2, [], { turler: [{ id: T1, ad_tr: null, model_sayisi: 1 }, tur(T2, 'T2', 1, [])] }),
      ],
    })
    expect(a?.gruplar.map((g) => g.id)).toEqual([G2])
    expect(a?.gruplar[0]?.turler.map((t) => t.id)).toEqual([T2])
    expect(agacCoz({ gruplar: [{ id: '', ad_tr: null }] })).toBeNull()
  })

  it('bozuk şekil bütün ağacı null yapar (yarım ağaç yok)', () => {
    expect(agacCoz(null)).toBeNull()
    expect(agacCoz({})).toBeNull()
    expect(agacCoz({ gruplar: 'x' })).toBeNull()
    expect(agacCoz({ gruplar: [{ id: G1, ad_tr: 'G' }] })).toBeNull()
    expect(agacCoz({ gruplar: [tur(G1, 'G', 1, [{ id: M1, ad: 'X' }])] })).toBeNull()
    expect(agacCoz({ gruplar: [tur(G1, 'G', 1, [], { turler: [{ id: T1 }] })] })).toBeNull()
    expect(agacCoz({ gruplar: [tur(G1, 'G', 1, [], { turler: 'x' })] })).toBeNull()
  })
})

describe('daralt (bağlı daralma)', () => {
  it('seçim yok: bütün gruplar, bütün türler, bütün markalar (grup toplamıyla), sayılarla', () => {
    const s = daralt(agac, { grup: null, tur: null, marka: null }, 'tr')
    expect(s.gruplar).toEqual([
      { deger: G1, ad: 'Havalandırma', n: 9 },
      { deger: G2, ad: 'Hidrolik', n: 6 },
    ])
    expect(s.turler.map((t) => [t.ad, t.n])).toEqual([['Fan', 5], ['Klima', 4], ['Pompa', 6]])
    // Daikin G1'de 6, Vortice 3, Wilo 6: ada göre sıralı (Daikin, Vortice, Wilo)
    expect(s.markalar.map((m) => [m.ad, m.n])).toEqual([['Daikin', 6], ['Vortice', 3], ['Wilo', 6]])
  })

  it('grup seçilince türler o grubun türlerine, markalar o grubun markalarına iner', () => {
    const s = daralt(agac, { grup: G1, tur: null, marka: null }, 'tr')
    expect(s.turler.map((t) => t.ad)).toEqual(['Fan', 'Klima'])
    expect(s.markalar.map((m) => m.ad)).toEqual(['Daikin', 'Vortice'])
  })

  it('tür seçilince markalar o türün markalarına iner (sayılar türün)', () => {
    const s = daralt(agac, { grup: G1, tur: T2, marka: null }, 'tr')
    expect(s.markalar).toEqual([{ deger: M2, ad: 'Daikin', n: 4 }])
  })

  it('seçili tür başka gruba aitse temizlenir (grup kazanır)', () => {
    const s = daralt(agac, { grup: G2, tur: T1, marka: null }, 'tr')
    expect(s.secim).toEqual({ grup: G2, tur: null, marka: null })
    expect(s.turler.map((t) => t.ad)).toEqual(['Pompa'])
  })

  it('daralmış markalarda olmayan marka temizlenir; olan korunur', () => {
    expect(daralt(agac, { grup: G2, tur: null, marka: M1 }, 'tr').secim.marka).toBeNull()
    expect(daralt(agac, { grup: G1, tur: T1, marka: M1 }, 'tr').secim.marka).toBe(M1)
  })

  it('ağaçta olmayan grup, tür ve marka temizlenir', () => {
    const yok = '99999999-9999-4999-8999-999999999999'
    expect(daralt(agac, { grup: yok, tur: yok, marka: yok }, 'tr').secim).toEqual({ grup: null, tur: null, marka: null })
  })

  it('EN: ad_en kullanılır, yoksa TR\'ye düşer', () => {
    const s = daralt(agac, { grup: null, tur: null, marka: null }, 'en')
    expect(s.turler[0]?.ad).toBe('Fan EN')
    const a = agacCoz({ gruplar: [{ id: G1, ad_tr: 'Yalnız TR', model_sayisi: 1, markalar: [] }] })
    expect(a && daralt(a, { grup: null, tur: null, marka: null }, 'en').gruplar[0]?.ad).toBe('Yalnız TR')
  })

  it('girdi değişmez', () => {
    const once = JSON.stringify(agac)
    daralt(agac, { grup: G1, tur: T1, marka: M1 }, 'tr')
    expect(JSON.stringify(agac)).toBe(once)
  })
})

describe('suzgecDegistir', () => {
  it('grup değişince tür sıfırlanır (ağaç yokken doğrulanamaz: tür ve marka gider)', () => {
    const y = suzgecDegistir({ 'grup': G1, 'tur': T1, 'marka': M1 }, 'grup', G2, null, 'tr')
    expect(y).toEqual({ grup: G2 })
  })

  it('ağaç varken grup değişince tür ve marka, yeni gruba uyuyorsa KALIR', () => {
    // G1 → G1 aynı grup değeri: tür T1 ve marka M1 hâlâ geçerli
    const y = suzgecDegistir({ grup: G2, tur: T3, marka: M3 }, 'grup', G2, agac, 'tr')
    expect(y).toEqual({ grup: G2, tur: T3, marka: M3 })
  })

  it('ağaç varken grup değişince başka gruba ait tür ve uymayan marka gider', () => {
    const y = suzgecDegistir({ grup: G1, tur: T1, marka: M1 }, 'grup', G2, agac, 'tr')
    expect(y).toEqual({ grup: G2 })
  })

  it('tür değişince seri düşer, marka uyuyorsa kalır', () => {
    const y = suzgecDegistir({ grup: G1, tur: T1, marka: M2, seri: 'x' }, 'tur', T2, agac, 'tr')
    expect(y).toEqual({ grup: G1, tur: T2, marka: M2 })
  })

  it('tür değişince uymayan marka gider', () => {
    const y = suzgecDegistir({ grup: G1, tur: T1, marka: M1 }, 'tur', T2, agac, 'tr')
    expect(y).toEqual({ grup: G1, tur: T2 })
  })

  it('"Hepsi" (null) o süzgeci siler; stok yalnız var|yok kabul eder ve diğerlerine dokunmaz', () => {
    expect(suzgecDegistir({ grup: G1, tur: T1 }, 'tur', null, agac, 'tr')).toEqual({ grup: G1 })
    expect(suzgecDegistir({ grup: G1, seri: 's' }, 'stok', 'var', agac, 'tr')).toEqual({ grup: G1, seri: 's', stok: 'var' })
    expect(suzgecDegistir({ stok: 'var' }, 'stok', 'bozuk', agac, 'tr')).toEqual({})
    expect(suzgecDegistir({ stok: 'var' }, 'stok', null, null, 'tr')).toEqual({})
  })

  it('girdi haritası değişmez', () => {
    const girdi = { grup: G1, tur: T1 }
    suzgecDegistir(girdi, 'grup', G2, agac, 'tr')
    expect(girdi).toEqual({ grup: G1, tur: T1 })
  })
})

describe('agacSecimiOku', () => {
  it('lk-s-grup/tur/marka haritasından okur, boşu null yapar', () => {
    expect(agacSecimiOku({ grup: G1, marka: '' })).toEqual({ grup: G1, tur: null, marka: null })
    expect(agacSecimiOku({})).toEqual({ grup: null, tur: null, marka: null })
  })
})
