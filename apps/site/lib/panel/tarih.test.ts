import { describe, expect, it } from 'vitest'
import { panelTarih } from './tarih'

/** Panel tarih biçimi (TSR-277): tek işlev, GG.AA.YYYY; gün, işletmenin saat diliminde (Europe/Istanbul) okunur, makine saat diliminden ve UTC gününden bağımsızdır. */
describe('panelTarih', () => {
  it('ISO zaman damgasını GG.AA.YYYY yazar (prototip örneği 23.12.2026)', () => {
    expect(panelTarih('2026-12-23T09:00:00Z')).toBe('23.12.2026')
  })

  it('tek haneli gün ve ayı sıfırla doldurur', () => {
    expect(panelTarih('2026-03-05T10:00:00Z')).toBe('05.03.2026')
  })

  it('kayıt günü İstanbul günüdür: UTC 22:30 ertesi güne geçer (UTC+3)', () => {
    expect(panelTarih('2026-12-23T22:30:00Z')).toBe('24.12.2026')
  })

  it('UTC gününün hemen içinde kalan öğleden sonra kaymaz', () => {
    expect(panelTarih('2026-12-23T20:59:59Z')).toBe('23.12.2026')
  })

  it('saat dilimi ofsetli girdiyi aynı gün olarak okur', () => {
    expect(panelTarih('2026-12-23T00:30:00+03:00')).toBe('23.12.2026')
  })

  it('yalnız tarih içeren dizgeyi kaydırmadan yazar', () => {
    expect(panelTarih('2026-12-23')).toBe('23.12.2026')
  })

  it('yıl sonu sınırı: 31 Aralık 21:30 UTC yeni yıla geçer', () => {
    expect(panelTarih('2026-12-31T21:30:00Z')).toBe('01.01.2027')
  })

  it('boş, geçersiz ve eksik değerde boş metin verir (ekran çökmez, boş değer çizilmez)', () => {
    expect(panelTarih(null)).toBe('')
    expect(panelTarih(undefined)).toBe('')
    expect(panelTarih('')).toBe('')
    expect(panelTarih('tarih degil')).toBe('')
  })
})
