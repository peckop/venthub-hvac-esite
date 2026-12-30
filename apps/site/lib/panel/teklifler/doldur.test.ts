import { describe, expect, it } from 'vitest'

import { doldurSayili } from './doldur'
import { teklifMetniDilden } from './metin'

describe('doldurSayili: tekil/çoğul', () => {
  const EN = teklifMetniDilden('en')
  const TR = teklifMetniDilden('tr')
  const enM = (a: string): string => EN[a] ?? ''
  const trM = (a: string): string => TR[a] ?? ''

  it('EN: 1 → tekil ("1 line"), 0 ve 2+ → çoğul ("2 lines")', () => {
    expect(doldurSayili(enM, 'tk.pano-kalem', 'tkl.kalem-tek', 1)).toBe('1 line')
    expect(doldurSayili(enM, 'tk.pano-kalem', 'tkl.kalem-tek', 2)).toBe('2 lines')
    expect(doldurSayili(enM, 'tk.pano-kalem', 'tkl.kalem-tek', 0)).toBe('0 lines')
  })

  it('EN: ekranın ekrandaki sayıyla kurulan öteki metinleri de 1 için tekildir', () => {
    expect(doldurSayili(enM, 'tk.pano-n', 'tkl.teklif-tek', 1)).toBe('1 quote')
    expect(doldurSayili(enM, 'tk.pano-n', 'tkl.teklif-tek', 3)).toBe('3 quotes')
    expect(doldurSayili(enM, 'tk.tt-gosterilen', 'tkl.gosterilen-tek', 1, { m: 1 })).toBe('Showing 1 of 1 quote')
    expect(doldurSayili(enM, 'tk.tt-gosterilen', 'tkl.gosterilen-tek', 5, { m: 2 })).toBe('Showing 2 of 5 quotes')
    expect(doldurSayili(enM, 'tkl.csv-indi', 'tkl.csv-indi-tek', 1)).toBe('CSV downloaded: 1 quote.')
    expect(doldurSayili(enM, 'tkl.csv-indi', 'tkl.csv-indi-tek', 4)).toBe('CSV downloaded: 4 quotes.')
    expect(doldurSayili(enM, 'tkl.sorumlu-not', 'tkl.sorumlu-not-tek', 1)).toBe('The same owner is assigned to 1 selected quote.')
    expect(doldurSayili(enM, 'tkl.sorumlu-yapildi', 'tkl.sorumlu-yapildi-tek', 1, { a: 'Ada' })).toBe('Owner of 1 quote: Ada.')
    expect(doldurSayili(enM, 'tkl.sorumlu-h-kismi', 'tkl.sorumlu-h-kismi-tek', 1, { h: 2 })).toBe('Assigned to 1 quote; 2 could not be assigned. Try again.')
    expect(doldurSayili(enM, 'tk.ozet', 'tkl.ozet-tek', 1, { a: 1, b: 1 })).toBe('1 quote · 1 open · 1 match the filter')
    expect(doldurSayili(enM, 'tkl.csv-secim-eksik', 'tkl.csv-secim-eksik-tek', 1, { m: 0 })).toContain('0 of 1 selected quote was')
  })

  it('TR: tekil kayıtlar çoğulla aynı biçimdedir (Türkçede sayıdan sonra çoğul eki yok)', () => {
    expect(doldurSayili(trM, 'tk.pano-kalem', 'tkl.kalem-tek', 1)).toBe('1 kalem')
    expect(doldurSayili(trM, 'tk.pano-kalem', 'tkl.kalem-tek', 7)).toBe('7 kalem')
    expect(doldurSayili(trM, 'tk.pano-n', 'tkl.teklif-tek', 1)).toBe('1 teklif')
  })

  it('tekil kaydı olmayan ya da boş dilde genel metne düşer ve n her zaman dolar', () => {
    const bos = (a: string): string => (a === 'genel' ? '{n} şey' : '')
    expect(doldurSayili(bos, 'genel', 'yok', 1)).toBe('1 şey')
  })
})
