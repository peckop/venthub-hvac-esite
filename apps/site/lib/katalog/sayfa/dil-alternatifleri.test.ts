import { describe, expect, it } from 'vitest'
import { dilAlternatifleri, dilAlternatifleriKur } from './dil-alternatifleri'

describe('dilAlternatifleri (URN-356): tr, en ve x-default', () => {
  it('iki dilde sayfa varsa üç bağlantı; x-default Türkçe adres', () => {
    expect(dilAlternatifleri({ tr: '/tr/destek', en: '/en/support' })).toEqual({ tr: '/tr/destek', en: '/en/support', 'x-default': '/tr/destek' })
  })
  it('yalnız İngilizce sayfa varsa tek dillidir: hreflang yazılmaz', () => {
    expect(dilAlternatifleri({ tr: null, en: '/en/x' })).toEqual({})
  })
  it('tek dilli sayfada hreflang yazılmaz (yalnız canonical kalır)', () => {
    expect(dilAlternatifleri({ tr: '/tr/rehber/a', en: null })).toEqual({})
  })
  it('kurucu: canonical bu dilin adresi, tablo her dil için okunur', () => {
    const r = dilAlternatifleriKur((dil) => `/${dil}`, 'en')
    expect(r.canonical).toBe('/en')
    expect(r.languages).toEqual({ tr: '/tr', en: '/en', 'x-default': '/tr' })
    expect(dilAlternatifleriKur(() => null, 'tr')).toEqual({ canonical: undefined, languages: {} })
  })
})
