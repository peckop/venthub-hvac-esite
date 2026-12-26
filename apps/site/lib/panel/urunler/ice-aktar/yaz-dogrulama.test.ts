import { describe, expect, it } from 'vitest'

import { yazimGirdisiniDogrula } from './yaz-dogrulama'
import { YAZIM_PARCA_UST } from './yaz-tipleri'

/** URN-409: eylem girdisi güvenilmezdir; bilinmeyen alan, çift satır ve sınır aşımı tümden reddedilir. */
const SERI = '22222222-2222-4222-8222-222222222222'
const yeni = { tur: 'yeni', satirNo: 2, kod: 'FAN-1', ad: 'Fan 1', seriId: SERI }
const guncel = { tur: 'guncel', satirNo: 3, kod: 'FAN-2', ad: null, sitede: true, teknik: { debi: 1500, ip: 'IP44' } }

describe('yazimGirdisiniDogrula', () => {
  it('geçerli parça aynen döner', () => {
    expect(yazimGirdisiniDogrula([yeni, guncel])).toEqual([yeni, guncel])
  })

  it('yeni seri satırı (seriId null) geçerlidir; yazma çekirdeği onu "yeni-seri" diye raporlar', () => {
    expect(yazimGirdisiniDogrula([{ ...yeni, seriId: null }])).not.toBeNull()
  })

  for (const [ad, ham] of [
    ['dizi değil', { ...yeni }],
    ['boş dizi', []],
    ['null', null],
    ['bilinmeyen tür', [{ ...yeni, tur: 'sil' }]],
    ['kaynak alanı', [{ ...yeni, kaynak: 'unopim' }]],
    ['kiracı alanı', [{ ...yeni, tenant_id: 'x' }]],
    ['fiyat alanı', [{ ...guncel, fiyat: 10 }]],
    ['stok alanı', [{ ...guncel, stok: 3 }]],
    ['seri kimliği uuid değil', [{ ...yeni, seriId: 'abc' }]],
    ['boş kod', [{ ...yeni, kod: '  ' }]],
    ['satır no 1 (başlık satırı)', [{ ...yeni, satirNo: 1 }]],
    ['kesirli satır no', [{ ...yeni, satirNo: 2.5 }]],
    ['teknik değer nesne', [{ ...guncel, teknik: { debi: { a: 1 } } }]],
    ['NUL karakterli ad', [{ ...yeni, ad: 'a\u0000b' }]],
  ] as const) {
    it(`reddeder: ${ad}`, () => {
      expect(yazimGirdisiniDogrula(ham)).toBeNull()
    })
  }

  it('__proto__ teknik anahtarı sonuca ASLA girmez (kirlenme yok)', () => {
    const sonuc = yazimGirdisiniDogrula([{ ...guncel, teknik: JSON.parse('{"__proto__": 1, "debi": 5}') as Record<string, number> }])
    const teknik = sonuc?.[0]?.tur === 'guncel' ? sonuc[0].teknik : {}
    expect(Object.hasOwn(teknik, '__proto__')).toBe(false)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('aynı satır numarası ya da aynı kod iki kez gelirse tümden reddedilir (çift yazım yok)', () => {
    expect(yazimGirdisiniDogrula([yeni, { ...guncel, satirNo: 2 }])).toBeNull()
    expect(yazimGirdisiniDogrula([yeni, { ...guncel, kod: 'FAN-1' }])).toBeNull()
  })

  it(`parça sınırı ${YAZIM_PARCA_UST}: sınırda geçerli, bir fazlası reddedilir`, () => {
    const satir = (i: number) => ({ ...yeni, satirNo: i + 2, kod: `K-${i}` })
    expect(yazimGirdisiniDogrula(Array.from({ length: YAZIM_PARCA_UST }, (_, i) => satir(i)))).toHaveLength(YAZIM_PARCA_UST)
    expect(yazimGirdisiniDogrula(Array.from({ length: YAZIM_PARCA_UST + 1 }, (_, i) => satir(i)))).toBeNull()
  })
})
