import { describe, expect, it } from 'vitest'

import { SINIRLAR } from '../yazma-tipleri'
import { yazimGirdisiniDogrula } from './yaz-dogrulama'
import { YAZIM_PARCA_UST } from './yaz-tipleri'

/** URN-409: eylem girdisi güvenilmezdir. Parça YAPISI bozuksa tümden ret; yapı sağlamsa geçersiz satır yalnız kendi hata kaydını alır. */
const SERI = '22222222-2222-4222-8222-222222222222'
const DAMGA = '2026-12-24T22:15:03.123456+00:00'
const yeni = { tur: 'yeni', satirNo: 2, kod: 'FAN-1', ad: 'Fan 1', seriId: SERI, teknik: {}, sitede: null }
const guncel = { tur: 'guncel', satirNo: 3, kod: 'FAN-2', ad: null, sitede: true, teknik: { debi: 1500, ip: 'IP44' }, beklenen: DAMGA }

describe('yazimGirdisiniDogrula: geçerli parça', () => {
  it('geçerli parça aynen döner, geçersiz satır yok', () => {
    // Teslim alanı eksikse `null` (değişmez) olarak tamamlanır: teslim kolonu olmayan eski istemci parçası da geçerlidir.
    expect(yazimGirdisiniDogrula([yeni, guncel])).toEqual({ satirlar: [{ ...yeni, teslim: null }, { ...guncel, teslim: null }], gecersiz: [] })
  })

  it('teslim günü (URN-409): 0, 365 ve null geçerli; -1, 366, ondalık, metin yalnız o satırı "dogrulama" yapar', () => {
    for (const iyi of [0, 365, 14, null]) expect(yazimGirdisiniDogrula([{ ...yeni, teslim: iyi }, { ...guncel, teslim: iyi }])?.gecersiz, String(iyi)).toEqual([])
    for (const kotu of [-1, 366, 2.5, '7', {}, true]) {
      const r = yazimGirdisiniDogrula([{ ...yeni, teslim: kotu }, { ...guncel, teslim: 7 }])
      expect(r?.gecersiz.map((g) => g.hata), String(kotu)).toEqual(['dogrulama'])
      expect(r?.satirlar, String(kotu)).toHaveLength(1)
    }
  })

  it('yeni seri satırı (seriId null) geçerlidir; yazma çekirdeği onu "yeni-seri" diye raporlar', () => {
    expect(yazimGirdisiniDogrula([{ ...yeni, seriId: null }])?.satirlar).toHaveLength(1)
  })

  it('yeni satır teknik ve sitede taşır; beklenen damga null ya da geçerli ISO damgası olabilir', () => {
    const r = yazimGirdisiniDogrula([{ ...yeni, teknik: { debi: 5 }, sitede: true }, { ...guncel, satirNo: 4, kod: 'B', beklenen: null }])
    expect(r?.gecersiz).toEqual([])
    expect(r?.satirlar).toHaveLength(2)
  })
})

describe('yazimGirdisiniDogrula: parça yapısı bozuksa TÜMDEN ret (null)', () => {
  for (const [ad, ham] of [
    ['dizi değil', { ...yeni }],
    ['boş dizi', []],
    ['null', null],
    ['eleman nesne değil', [yeni, 'x']],
    ['eleman dizi', [yeni, [1]]],
    ['satır no 1 (başlık satırı)', [{ ...yeni, satirNo: 1 }]],
    ['kesirli satır no', [{ ...yeni, satirNo: 2.5 }]],
    ['satır no yok', [{ tur: 'yeni', kod: 'A' }]],
  ] as const) {
    it(`reddeder: ${ad}`, () => {
      expect(yazimGirdisiniDogrula(ham)).toBeNull()
    })
  }

  it('aynı satır numarası ya da aynı kod iki kez gelirse tümden reddedilir (çift yazım yok)', () => {
    expect(yazimGirdisiniDogrula([yeni, { ...guncel, satirNo: 2 }])).toBeNull()
    expect(yazimGirdisiniDogrula([yeni, { ...guncel, kod: 'FAN-1' }])).toBeNull()
    // boşluk farkı kodu ayırmaz
    expect(yazimGirdisiniDogrula([yeni, { ...guncel, kod: ' FAN-1 ' }])).toBeNull()
  })

  it(`parça sınırı ${YAZIM_PARCA_UST}: sınırda geçerli, bir fazlası reddedilir`, () => {
    const satir = (i: number) => ({ ...yeni, satirNo: i + 2, kod: `K-${i}` })
    expect(yazimGirdisiniDogrula(Array.from({ length: YAZIM_PARCA_UST }, (_, i) => satir(i)))?.satirlar).toHaveLength(YAZIM_PARCA_UST)
    expect(yazimGirdisiniDogrula(Array.from({ length: YAZIM_PARCA_UST + 1 }, (_, i) => satir(i)))).toBeNull()
  })
})

describe('yazimGirdisiniDogrula: geçersiz satır yalnız KENDİ hata kaydını alır, kalanı yazılabilir kalır', () => {
  const bozukSatirlar: readonly (readonly [string, Record<string, unknown>])[] = [
    ['bilinmeyen tür', { ...yeni, tur: 'sil' }],
    ['kaynak alanı', { ...yeni, kaynak: 'unopim' }],
    ['kiracı alanı', { ...yeni, tenant_id: 'x' }],
    ['fiyat alanı', { ...guncel, fiyat: 10 }],
    ['stok alanı', { ...guncel, stok: 3 }],
    ['seri kimliği uuid değil', { ...yeni, seriId: 'abc' }],
    ['boş kod', { ...yeni, kod: '  ' }],
    ['teknik değer nesne', { ...guncel, teknik: { debi: { a: 1 } } }],
    ['NUL karakterli ad', { ...yeni, ad: 'a\u0000b' }],
    ['uzun ad', { ...yeni, ad: 'a'.repeat(SINIRLAR.ad + 1) }],
    ['uzun kod', { ...yeni, kod: 'K'.repeat(SINIRLAR.sku + 1) }],
    ['uzun teknik metin', { ...guncel, teknik: { ip: 'x'.repeat(SINIRLAR.teknikMetin + 1) } }],
    ['biçimsiz beklenen damga', { ...guncel, beklenen: 'dün' }],
    ['beklenen damga yok (alan eksik)', { tur: 'guncel', satirNo: 3, kod: 'FAN-2', ad: null, sitede: true, teknik: {} }],
  ]

  for (const [ad, bozuk] of bozukSatirlar) {
    it(`${ad}: yalnız o satır "dogrulama" hatası; 100 satırlık parçanın kalanı yazılacaklar arasında`, () => {
      const saglam = Array.from({ length: YAZIM_PARCA_UST - 1 }, (_, i) => ({ ...yeni, satirNo: i + 10, kod: `S-${i}` }))
      const sonuc = yazimGirdisiniDogrula([{ ...bozuk, satirNo: 5 }, ...saglam])
      expect(sonuc).not.toBeNull()
      expect(sonuc?.satirlar).toHaveLength(YAZIM_PARCA_UST - 1)
      expect(sonuc?.gecersiz).toHaveLength(1)
      expect(sonuc?.gecersiz[0]).toMatchObject({ satirNo: 5, hata: 'dogrulama' })
    })
  }

  it('hata kaydının kodu kırpılır, NUL ayıklanır ve sınırla kesilir (uzun hücre listeyi şişirmez)', () => {
    const sonuc = yazimGirdisiniDogrula([{ ...yeni, kod: `  ${'K'.repeat(500)}\u0000  ` }])
    expect(sonuc?.gecersiz[0]?.kod).toBe('K'.repeat(SINIRLAR.sku))
    expect(yazimGirdisiniDogrula([{ ...yeni, kod: 7 }])?.gecersiz[0]?.kod).toBe('')
  })

  it('__proto__ teknik anahtarı sonuca ASLA girmez (kirlenme yok)', () => {
    const sonuc = yazimGirdisiniDogrula([{ ...guncel, teknik: JSON.parse('{"__proto__": 1, "debi": 5}') as Record<string, number> }])
    const teknik = sonuc?.satirlar[0]?.tur === 'guncel' ? sonuc.satirlar[0].teknik : { baska: 1 }
    expect(Object.hasOwn(teknik, '__proto__')).toBe(false)
    expect(Object.getPrototypeOf(teknik)).toBe(Object.prototype)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})
