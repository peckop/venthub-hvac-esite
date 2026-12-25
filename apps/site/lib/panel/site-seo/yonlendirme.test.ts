import { describe, expect, it } from 'vitest'

import { ESKI_ADRES_HARITASI, GONE_ADRESLERI } from '@/lib/yonlendirme'
import { GONE_SATIRLARI } from '@/lib/yonlendirme/gone'
import { HARITA_SATIRLARI } from '@/lib/yonlendirme/harita'

import { yonlendirmeSatirlari } from './yonlendirme'

/** URN-390: yönlendirme listesi proxy'nin gerçekten kullandığı iki tablodur (SS-14, OPS kararı); sayı, tür ve içerik tablolardan ölçülür. */
describe('yonlendirmeSatirlari (gerçek tablolar)', () => {
  const okuma = yonlendirmeSatirlari()
  const satirlar = okuma.durum === 'tamam' ? okuma.satirlar : []

  it('tamamdır ve sayı, proxy`nin kullandığı 308 haritası + 410 kümesine eşittir', () => {
    expect(okuma.durum).toBe('tamam')
    expect(satirlar.length).toBe(ESKI_ADRES_HARITASI.size + GONE_ADRESLERI.size)
    expect(satirlar.filter((s) => s.tur === '308').length).toBe(HARITA_SATIRLARI.length)
    expect(satirlar.filter((s) => s.tur === '410').length).toBe(GONE_SATIRLARI.length)
  })

  it('308 satırı yeni adresi taşır ve proxy haritasıyla birebir aynıdır', () => {
    for (const s of satirlar.filter((x) => x.tur === '308')) expect(s.yeni, s.eski).toBe(ESKI_ADRES_HARITASI.get(s.eski))
  })

  it('eski adres listede benzersizdir; her biri / ile başlar, sorgu ve parça içermez', () => {
    expect(new Set(satirlar.map((s) => s.eski)).size).toBe(satirlar.length)
    for (const s of satirlar) {
      expect(s.eski.startsWith('/'), s.eski).toBe(true)
      expect(/[?#]/.test(s.eski), s.eski).toBe(false)
    }
  })
})

describe('yonlendirmeSatirlari (sentetik girdi)', () => {
  it('410 satırı yeni adres taşımaz; 308 satırı taşır; sıra 308 sonra 410', () => {
    const okuma = yonlendirmeSatirlari([['/tr/a', '/tr/b', 'karar']], [['/tr/c', 'karar']])
    expect(okuma).toEqual({
      durum: 'tamam',
      satirlar: [
        { eski: '/tr/a', yeni: '/tr/b', tur: '308' },
        { eski: '/tr/c', yeni: null, tur: '410' },
      ],
    })
  })

  it('aynı eski adres iki kez gelirse ilki kalır (308 öncelikli)', () => {
    const okuma = yonlendirmeSatirlari([['/tr/a', '/tr/b', 'karar'], ['/tr/a', '/tr/x', 'adres']], [['/tr/a', 'karar']])
    expect(okuma.durum === 'tamam' && okuma.satirlar).toEqual([{ eski: '/tr/a', yeni: '/tr/b', tur: '308' }])
  })

  it('iki tablo da boşsa `bos` (hata değil)', () => {
    expect(yonlendirmeSatirlari([], [])).toEqual({ durum: 'bos' })
  })
})
