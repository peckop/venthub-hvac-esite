import { describe, expect, it } from 'vitest'
import { koleksiyonVerisi, konumYoluVerisi } from './yapisal-veri'

const ANA = { ad: 'Ana Sayfa', href: '/tr' }

/** INV-KATALOG-YAPISAL-VERI-1 (cetvel §4a, §1 A2): konum yolu kalıbı. */
describe('konumYoluVerisi (§4a)', () => {
  it('ana sayfa halkası düşer, son halka kanonik adrestir, her halkada item dolu', () => {
    const v = konumYoluVerisi([ANA, { ad: 'Ürünler', href: '/tr/urunler' }, { ad: 'Konut' }], '/tr/urunler/konut')
    expect(v).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Ürünler', item: 'https://venthub.com.tr/tr/urunler' },
        { '@type': 'ListItem', position: 2, name: 'Konut', item: 'https://venthub.com.tr/tr/urunler/konut' },
      ],
    })
  })

  it('son halka adresi görünür halkadaki href değil sayfanın kanonik adresidir', () => {
    const v = konumYoluVerisi([ANA, { ad: 'Ürünler', href: '/tr/urunler' }, { ad: 'Konut', href: '/tr/yanlis' }], '/tr/urunler/konut')
    expect(JSON.stringify(v)).toContain('/tr/urunler/konut')
    expect(JSON.stringify(v)).not.toContain('yanlis')
  })

  it('2 halkaya ulaşılamıyorsa basılmaz (ürünler kökü)', () => {
    expect(konumYoluVerisi([ANA, { ad: 'Ürünler' }], '/tr/urunler')).toBeNull()
  })

  it('ara halkada adres ya da ad yoksa basılmaz (adressiz halka yoktur)', () => {
    expect(konumYoluVerisi([ANA, { ad: 'Ürünler' }, { ad: 'Konut' }], '/tr/urunler/konut')).toBeNull()
    expect(konumYoluVerisi([ANA, { ad: ' ', href: '/tr/urunler' }, { ad: 'Konut' }], '/tr/urunler/konut')).toBeNull()
  })

  it('sayfa adresi boşsa basılmaz', () => {
    expect(konumYoluVerisi([ANA, { ad: 'Ürünler', href: '/tr/urunler' }, { ad: 'Konut' }], ' ')).toBeNull()
  })
})

/** INV-KATALOG-YAPISAL-VERI-2 (cetvel §1 A1/A2, §2, §3.2): koleksiyon teklifsizdir, boş alan yazılmaz. */
describe('koleksiyonVerisi (§2)', () => {
  const GIRDI = {
    ad: 'Lineo Kanal Fanları',
    adres: '/tr/urunler/lineo',
    ogeler: [
      { ad: 'Lineo 100', adres: '/tr/urunler/lineo-100' },
      { ad: 'Lineo 125', adres: '/tr/urunler/lineo-125' },
    ],
  }

  it('CollectionPage + ItemList; mutlak adres; sıralı position; numberOfItems', () => {
    const v = koleksiyonVerisi(GIRDI)
    expect(v['@type']).toBe('CollectionPage')
    expect(v['url']).toBe('https://venthub.com.tr/tr/urunler/lineo')
    expect(v['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: 2,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Lineo 100', url: 'https://venthub.com.tr/tr/urunler/lineo-100' },
        { '@type': 'ListItem', position: 2, name: 'Lineo 125', url: 'https://venthub.com.tr/tr/urunler/lineo-125' },
      ],
    })
  })

  it('teklifsiz: Offer, price, review, aggregateRating, Product, ProductGroup, hasVariant, FAQPage yok', () => {
    const metin = JSON.stringify(koleksiyonVerisi({ ...GIRDI, marka: 'Vortice', aciklama: 'Kanal fanı', gorsel: '/g.webp' }))
    for (const yasak of ['Offer', 'offers', 'price', 'review', 'aggregateRating', '"Product"', 'ProductGroup', 'hasVariant', 'FAQPage']) {
      expect(metin, yasak).not.toContain(yasak)
    }
  })

  it('değeri olmayan alan hiç yazılmaz (null, boş dize, yedek yok)', () => {
    const v = koleksiyonVerisi({ ...GIRDI, aciklama: '  ', marka: '', gorsel: ' ' })
    expect('description' in v).toBe(false)
    expect('about' in v).toBe(false)
    expect('image' in v).toBe(false)
  })

  it('marka, açıklama ve görsel varsa yazılır', () => {
    const v = koleksiyonVerisi({ ...GIRDI, marka: 'Vortice', aciklama: 'Kanal fanı', gorsel: '/g.webp' })
    expect(v['about']).toEqual({ '@type': 'Brand', name: 'Vortice' })
    expect(v['description']).toBe('Kanal fanı')
    expect(v['image']).toBe('https://venthub.com.tr/g.webp')
  })

  it('adsız öğe atlanır, adresi olmayan öğede url yazılmaz, hiç öğe kalmazsa mainEntity yazılmaz', () => {
    const v = koleksiyonVerisi({ ...GIRDI, ogeler: [{ ad: ' ' }, { ad: 'Adressiz' }] })
    expect(v['mainEntity']).toEqual({ '@type': 'ItemList', numberOfItems: 1, itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Adressiz' }] })
    expect('mainEntity' in koleksiyonVerisi({ ...GIRDI, ogeler: [] })).toBe(false)
  })
})
