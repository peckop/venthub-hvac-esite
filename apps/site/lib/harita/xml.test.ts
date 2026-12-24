// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { dilAlternatifleri } from '@/lib/katalog/sayfa/dil-alternatifleri'
import { ADRES_SINIRI, haritaXml, xmlKacis } from './xml'

describe('haritaXml', () => {
  it('iki dilli girdi: her dil sürümü kendi <url> girdisidir ve iki sürümü de alternate olarak taşır', () => {
    const xml = haritaXml([{ url: 'https://x.tr/tr/a', diller: { tr: 'https://x.tr/tr/a', en: 'https://x.tr/en/a' } }])
    expect(xml.match(/<url>/g)).toHaveLength(2)
    expect(xml.match(/<loc>/g)).toHaveLength(2)
    expect(xml.match(/<xhtml:link /g)).toHaveLength(6)
    expect(xml).toContain('<loc>https://x.tr/en/a</loc>')
    expect(xml).toContain('hreflang="en" href="https://x.tr/en/a"')
    expect(xml).toContain('hreflang="tr" href="https://x.tr/tr/a"')
    expect(xml).toContain('hreflang="x-default" href="https://x.tr/tr/a"')
  })

  it('INV-HREFLANG-1: sayfa üst verisindeki üçlü (dilAlternatifleri) = haritadaki üçlü', () => {
    const diller = { tr: 'https://x.tr/tr/a', en: 'https://x.tr/en/a' }
    const sayfa = dilAlternatifleri(diller)
    const xml = haritaXml([{ url: diller.tr, diller }])
    const harita = Object.fromEntries([...xml.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]))
    expect(Object.keys(sayfa).sort()).toEqual(['en', 'tr', 'x-default'])
    expect(harita).toEqual(sayfa)
  })

  it('tek dilli girdi alternate taşımaz; lastmod hiç yoktur', () => {
    const xml = haritaXml([{ url: 'https://x.tr/tr/a', diller: { tr: 'https://x.tr/tr/a' } }])
    expect(xml).not.toContain('xhtml:link rel')
    expect(xml).not.toContain('lastmod')
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
    expect(xml.trimEnd().endsWith('</urlset>')).toBe(true)
  })

  it('özel karakterler kaçırılır', () => {
    expect(xmlKacis(`a&b<c>"d"'e'`)).toBe('a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;')
    expect(haritaXml([{ url: 'u', diller: { tr: 'https://x.tr/tr/a?x=1&y=2' } }])).toContain('a?x=1&amp;y=2')
  })

  it('50.000 adres sınırı aşılırsa sessizce kesmez, fırlatır', () => {
    const cok = Array.from({ length: ADRES_SINIRI + 1 }, (_, i) => ({ url: `u${i}`, diller: { tr: `https://x.tr/tr/${i}` } }))
    expect(() => haritaXml(cok)).toThrow(/bölümlü harita/)
    expect(() => haritaXml(cok.slice(0, ADRES_SINIRI))).not.toThrow()
  })
})
