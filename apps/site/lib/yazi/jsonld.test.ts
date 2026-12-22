// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { SITE_KOKU, jsonLdMetni, listeJsonLd, yaziJsonLd } from './jsonld'

const girdi = {
  baslik: 'Fan nasıl seçilir?',
  adres: '/tr/bilgi-merkezi/fan-nasil-secilir',
  kokAdres: '/tr/bilgi-merkezi',
  kokAd: 'Bilgi Merkezi',
  marka: 'VentHub',
}

describe('yaziJsonLd', () => {
  it('Article + BreadcrumbList: headline h1, author Organization (ad ve adres), kanonik adres mutlak, Ana Sayfa halkası yok, son halka kanonik adres', () => {
    const [makale, yol] = yaziJsonLd(girdi)
    expect(makale).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: 'Fan nasıl seçilir?',
      inLanguage: 'tr',
      mainEntityOfPage: `${SITE_KOKU}/tr/bilgi-merkezi/fan-nasil-secilir`,
      author: { '@type': 'Organization', name: 'VentHub', url: SITE_KOKU },
    })
    expect(yol).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Bilgi Merkezi', item: `${SITE_KOKU}/tr/bilgi-merkezi` },
        { '@type': 'ListItem', position: 2, name: 'Fan nasıl seçilir?', item: `${SITE_KOKU}/tr/bilgi-merkezi/fan-nasil-secilir` },
      ],
    })
  })

  it('tarih alanları ve FAQPage YOKTUR (Recep kararı BLG-88: tarih arama sonucunda görünmez; FAQ zengin sonucu kalktı)', () => {
    const metin = JSON.stringify(yaziJsonLd(girdi))
    expect(metin).not.toMatch(/datePublished|dateModified|FAQPage/)
  })

  it('görsel verilirse mutlak image; verilmezse image alanı yok', () => {
    expect(yaziJsonLd(girdi)[0]).not.toHaveProperty('image')
    expect(yaziJsonLd({ ...girdi, gorsel: 'https://medya.venthub.com.tr/a.webp' })[0]).toMatchObject({ image: 'https://medya.venthub.com.tr/a.webp' })
    expect(yaziJsonLd({ ...girdi, gorsel: '/yerel/a.webp' })[0]).toMatchObject({ image: `${SITE_KOKU}/yerel/a.webp` })
  })
})

describe('listeJsonLd', () => {
  it('tek halkalı BreadcrumbList: Bilgi Merkezi, kanonik adres mutlak', () => {
    expect(listeJsonLd({ kokAdres: '/tr/bilgi-merkezi', kokAd: 'Bilgi Merkezi' })).toEqual([
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Bilgi Merkezi', item: `${SITE_KOKU}/tr/bilgi-merkezi` }],
      },
    ])
  })
})

describe('jsonLdMetni', () => {
  it('"<" kaçışlanır: metin script öğesini kapatamaz', () => {
    const m = jsonLdMetni({ ad: '</script><script>alert(1)</script>' })
    expect(m).not.toContain('<')
    expect(JSON.parse(m)).toEqual({ ad: '</script><script>alert(1)</script>' })
  })
})
