import { describe, expect, it } from 'vitest'
import { ATIS_DEGERLERI, atexMetni, atisTipi, degerleriCevir } from './deger-cevirisi'

/** Canlı değerler (23 Aralık 2026, katalog_model.teknik yayında): yeni bir değer çıkarsa bu liste güncellenir ve çeviri tablosu genişler. */
const CANLI_ATIS = ['horizontal', 'radial']
const CANLI_ATEX = [
  'ATEX Zone II, category 3 G, ATEX directive 94/9/CE',
  'Fan: Ex h IIB T3 Gc · Motor: Ex ec IIC T3 Gc',
  'Fan: Ex h IIB+H2 T4 Gb · Motor: Ex eb IIC T4 Gb',
  'II 2G/D h T3/125°C X Gb/Db',
  'Zone 1',
  'Zone 2',
  'Zone 2, Category 3G, Directive 94/9/CE',
  'Zone II, Category 3G (Directive 94/9/CE)',
]

describe('değer çevirisi (atış tipi, ATEX metni)', () => {
  it('bekçi: canlıdaki her atış tipi çeviri tablosunda; tablo canlıdan fazla değer taşımaz', () => {
    expect(CANLI_ATIS.filter((d) => atisTipi(d, 'tr') === null)).toEqual([])
    expect([...ATIS_DEGERLERI].sort()).toEqual([...CANLI_ATIS].sort())
  })

  it('atış tipi TR/EN; listede olmayan değerde null', () => {
    expect(atisTipi('horizontal', 'tr')).toBe('Yatay')
    expect(atisTipi('radial', 'tr')).toBe('Radyal')
    expect(atisTipi('horizontal', 'en')).toBe('Horizontal')
    expect(atisTipi('Radial', 'en')).toBe('Radial')
    expect(atisTipi('Yatay', 'en')).toBe('Horizontal')
    expect(atisTipi('diagonal', 'tr')).toBeNull()
  })

  it('ATEX metni TR: Zone/Category/Directive çevrilir, işaretleme aynen kalır; EN değişmez', () => {
    expect(atexMetni('Zone 2, Category 3G, Directive 94/9/CE', 'tr')).toBe('Bölge 2, Kategori 3G, Direktif 94/9/CE')
    expect(atexMetni('Zone II, Category 3G (Directive 94/9/CE)', 'tr')).toBe('Bölge II, Kategori 3G (Direktif 94/9/CE)')
    expect(atexMetni('ATEX Zone II, category 3 G, ATEX directive 94/9/CE', 'tr')).toBe('ATEX Bölge II, kategori 3 G, ATEX direktif 94/9/CE')
    expect(atexMetni('Fan: Ex h IIB T3 Gc · Motor: Ex ec IIC T3 Gc', 'tr')).toBe('Fan: Ex h IIB T3 Gc · Motor: Ex ec IIC T3 Gc')
    expect(atexMetni('II 2G/D h T3/125°C X Gb/Db', 'tr')).toBe('II 2G/D h T3/125°C X Gb/Db')
    expect(atexMetni('Zone 2, Category 3G, Directive 94/9/CE', 'en')).toBe('Zone 2, Category 3G, Directive 94/9/CE')
  })

  it('canlı ATEX değerlerinde TR çıktıda İngilizce Zone/Category/Directive kalmaz', () => {
    for (const d of CANLI_ATEX) expect(atexMetni(d, 'tr'), d).not.toMatch(/\b(zone|category|directive)\b/iu)
  })

  it('haritaya uygulanır: bilinmeyen atış tipi satırı düşer', () => {
    const h = new Map([['discharge_type', 'horizontal'], ['atex_zone', 'Zone 2'], ['rpm_max', '1400']])
    degerleriCevir(h, 'tr')
    expect(h.get('discharge_type')).toBe('Yatay')
    expect(h.get('atex_zone')).toBe('Bölge 2')
    expect(h.get('rpm_max')).toBe('1400')
    const y = new Map([['discharge_type', 'diagonal']])
    degerleriCevir(y, 'tr')
    expect(y.has('discharge_type')).toBe(false)
  })
})
