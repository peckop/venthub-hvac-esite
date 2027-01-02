import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { KokGrubu } from '@/lib/katalog/sayfa/icerik'
import { koleksiyonVerisi, konumYoluVerisi } from '@/lib/katalog/sayfa/yapisal-veri'
import { urunlerKokuGovdesi } from './urunler-koku'
import { YapisalVeri } from './yapisal-veri'

afterEach(cleanup)

const dugumler = (kap: ParentNode): Array<Record<string, unknown>> =>
  Array.from(kap.querySelectorAll('script[type="application/ld+json"]')).map((s) => JSON.parse(s.textContent ?? '{}') as Record<string, unknown>)

describe('YapisalVeri (URN-349, cetvel urun-yapisal-veri-standard.md §3.2, §4a)', () => {
  it('her düğüm kendi ld+json öğesidir; null düğüm basılmaz', () => {
    const { container } = render(<YapisalVeri dugumler={[{ '@type': 'A' }, null, { '@type': 'B' }]} />)
    expect(dugumler(container).map((d) => d['@type'])).toEqual(['A', 'B'])
  })

  it('"<" kaçışlanır: metin script öğesini kapatamaz', () => {
    const { container } = render(<YapisalVeri dugumler={[{ name: '</script><b>x' }]} />)
    expect(container.querySelectorAll('script')).toHaveLength(1)
    expect(container.innerHTML).not.toContain('</script><b>')
  })

  it('konum yolu basılamıyorsa (tek halka) hiçbir şey çizilmez', () => {
    const { container } = render(<YapisalVeri dugumler={[konumYoluVerisi([{ ad: 'Anasayfa', href: '/tr' }, { ad: 'Ürünler' }], '/tr/urunler')]} />)
    expect(container.querySelectorAll('script')).toHaveLength(0)
  })

  it('koleksiyon düğümü teklif alanı taşımaz (sepet kapalı: Offer/price/review/aggregateRating, Product ve FAQPage yok)', () => {
    const { container } = render(
      <YapisalVeri dugumler={[koleksiyonVerisi({ ad: 'Seri', adres: '/tr/urunler/seri', ogeler: [{ ad: 'Model', adres: '/tr/urunler/model' }] })]} />,
    )
    const metin = container.innerHTML
    for (const yasak of ['Offer', 'price', 'review', 'aggregateRating', '"Product"', 'ProductGroup', 'hasVariant', 'FAQPage']) expect(metin).not.toContain(yasak)
    expect(dugumler(container)[0]?.['@type']).toBe('CollectionPage')
  })
})

describe('Ürünler kökü yapisal verisi', () => {
  const GRUPLAR: KokGrubu[] = [
    {
      slug: 'fanlar',
      ad: 'Fanlar',
      href: '/tr/urunler/fanlar',
      modelSayisi: 12,
      turler: [{ slug: 'kanal-fanlari', ad: 'Kanal Fanları', href: '/tr/urunler/kanal-fanlari', modelSayisi: 12, seriler: [] }],
    },
  ]

  it('CollectionPage + ItemList (gruplar) basar; mutlak adres; konum yolu ve teklif alanı yok', () => {
    const { container } = render(urunlerKokuGovdesi('tr', GRUPLAR))
    const d = dugumler(container)
    expect(d).toHaveLength(1)
    expect(d[0]?.['@type']).toBe('CollectionPage')
    expect(String(d[0]?.['url'])).toMatch(/^https:\/\/venthub\.com\.tr\/tr\//)
    const ogeler = (d[0]?.['mainEntity'] as { itemListElement: Array<{ name: string }> }).itemListElement
    expect(ogeler.map((o) => o.name)).toEqual(['Fanlar'])
    expect(container.innerHTML).not.toContain('Offer')
  })
})
