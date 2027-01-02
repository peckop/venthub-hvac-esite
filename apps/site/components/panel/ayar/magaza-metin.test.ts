import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { MAGAZA_ANAHTARLARI } from './magaza-metin'

type Harita = Record<string, string | undefined>

describe('Mağaza ayarları: istenen her anahtar iki dilde dolu', () => {
  for (const dil of ['tr', 'en'] as const) {
    it(`${dil.toUpperCase()}: ${MAGAZA_ANAHTARLARI.length} anahtarın hepsi sözlükte var ve boş değil`, () => {
      const s = sozluk(dil) as Harita
      const eksik = MAGAZA_ANAHTARLARI.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')
      expect(eksik).toEqual([])
    })
  }

  it('anahtar listesinde yineleme yok', () => {
    expect(new Set(MAGAZA_ANAHTARLARI).size).toBe(MAGAZA_ANAHTARLARI.length)
  })

  it('karakter sayacı {n} yer tutucusunu iki dilde taşır', () => {
    for (const dil of ['tr', 'en'] as const) expect((sozluk(dil) as Harita)['ma.karakter']).toContain('{n}')
  })

  it('"Tanımlı değil" ve "istek" etiketleri iki dilde farklı ve açık', () => {
    expect((sozluk('tr') as Harita)['dt.tanimsiz']).toBe('tanımlı değil')
    expect((sozluk('en') as Harita)['dt.tanimsiz']).toBe('not set')
    expect((sozluk('tr') as Harita)['ma.kip-istek']).toContain('istek')
    expect((sozluk('en') as Harita)['ma.kip-istek']).toContain('request')
  })

  it('okunamadı iletileri "tanımlı değil" ile karıştırılmaz (okuma başarısızlığını söyler)', () => {
    expect((sozluk('tr') as Harita)['fb.magaza-okunamadi']).toContain('okuma başarısız')
    expect((sozluk('tr') as Harita)['ma.satis-okunamadi']).toContain('okuma başarısız')
  })
})
