import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import yazilar from '@/lib/yazi/fikstur/yazilar.json'
import type { KatalogAile, KatalogRehberAile, KatalogYazi, KatalogYaziOzeti } from '@/lib/services/katalog/tipler'

/** URN-204: yazı sayfası bağlaması (slug → yazı, gövde → iskelet proplarına, üst veri, JSON-LD, hata yolları). Yükleyiciler sahte; gövde gerçek fikstürdür. */
const sahte = vi.hoisted(() => ({
  yaziOzetleri: vi.fn(),
  yazi: vi.fn(),
  rehberAileBaglari: vi.fn(),
  yayindakiSeriler: vi.fn(),
}))
vi.mock('@/lib/yazi/yukleyiciler', () => ({ YAZI_YUKLEYICILERI: sahte }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
}))

import { yaziAdresiMi, yaziGovdesi, yaziUstVerisi } from './yazi-sayfasi'

const ILK = yazilar[0]
if (ILK === undefined) throw new Error('fikstür boş')

const ozet = (kod: string, slug: string, id: string): KatalogYaziOzeti => ({
  id, kod, slug_tr: slug, slug_en: null, baslik_tr: `Başlık ${kod}`, baslik_en: null, kart_ozeti_tr: 'Kart özeti', kart_ozeti_en: null, raf: 'verimlilik', okuma_dk: 12, guncelleme_tarihi: '2026-12-01', yayin_tarihi: null,
})
const OZETLER = yazilar.map((y, i) => ozet(y.kod, y.slug_tr, `y-${i}`))
const yaziSatiri = (govde: unknown, ek: Partial<KatalogYazi> = {}): KatalogYazi => ({ ...OZETLER[0]!, ozet_tr: 'Meta açıklaması', govde: govde as KatalogYazi['govde'], ...ek })

const girdi = (slug: string) => ({ dil: 'tr' as const, bolum: 'bilgi-merkezi', slug })

beforeEach(() => {
  sahte.yaziOzetleri.mockResolvedValue(OZETLER)
  sahte.yazi.mockResolvedValue(yaziSatiri(ILK.govde))
  sahte.rehberAileBaglari.mockResolvedValue([] satisfies KatalogRehberAile[])
  sahte.yayindakiSeriler.mockResolvedValue([] satisfies KatalogAile[])
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('yaziAdresiMi', () => {
  it('yalnız TR bilgi-merkezi bölümü; EN bölümü ve başka bölüm değil', () => {
    expect(yaziAdresiMi('tr', 'bilgi-merkezi')).toBe(true)
    expect(yaziAdresiMi('en', 'knowledge-hub')).toBe(false)
    expect(yaziAdresiMi('tr', 'urunler')).toBe(false)
  })
})

describe('yaziGovdesi', () => {
  it('bilinmeyen slug: 404 ve gövde sorgusu AÇILMAZ (yazı başına önbellek girdisi yok)', async () => {
    await expect(yaziGovdesi(girdi('olmayan-slug'))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(sahte.yazi).not.toHaveBeenCalled()
  })

  it('yayından kalkmış yazı (liste var, satır yok) 404', async () => {
    sahte.yazi.mockResolvedValue(null)
    await expect(yaziGovdesi(girdi(ILK.slug_tr))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('boş gövde yayınlanmaz: 404', async () => {
    sahte.yazi.mockResolvedValue(yaziSatiri([{ t: 'md', x: '  ' }]))
    await expect(yaziGovdesi(girdi(ILK.slug_tr))).rejects.toThrow('NEXT_NOT_FOUND')
    sahte.yazi.mockResolvedValue(yaziSatiri(null))
    await expect(yaziGovdesi(girdi(ILK.slug_tr))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('bozuk gövdede hata yükselir (sessiz boş sayfa yok)', async () => {
    sahte.yazi.mockResolvedValue(yaziSatiri('düz metin'))
    await expect(yaziGovdesi(girdi(ILK.slug_tr))).rejects.toThrow(/gövdesi okunamadı/)
  })

  it('okuma hatası yutulmaz', async () => {
    sahte.yaziOzetleri.mockRejectedValue(new Error('ağ yok'))
    await expect(yaziGovdesi(girdi(ILK.slug_tr))).rejects.toThrow('ağ yok')
  })

  it('18 yazı: tek h1 = baslik_tr, künye süresi okuma_dk, çözülemeyen vh: bağlantı düz yazı (ham "vh:" metni yok), ⟦ yok', async () => {
    for (const y of yazilar) {
      sahte.yazi.mockResolvedValue(yaziSatiri(y.govde, { kod: y.kod, slug_tr: y.slug_tr, baslik_tr: `Başlık ${y.kod}` }))
      const { container, unmount } = render(await yaziGovdesi(girdi(y.slug_tr)))
      expect(container.querySelectorAll('h1'), y.kod).toHaveLength(1)
      expect(container.querySelector('h1')?.textContent, y.kod).toBe(`Başlık ${y.kod}`)
      expect(container.textContent, y.kod).toContain('12 dk tamamı')
      expect(container.textContent, y.kod).not.toContain('vh:')
      expect(container.textContent, y.kod).not.toContain('⟦')
      for (const a of container.querySelectorAll('a[href]')) expect(a.getAttribute('href'), y.kod).not.toMatch(/^vh:|undefined/)
      unmount()
    }
  }, 60_000)

  it('gövdedeki vh:yazi bağlantıları yazı adresine, gövdenin tamamı sunucu çıktısında (SSS cevapları, bölüm kartı gizli gövdeleri, kaynaklar)', async () => {
    const { container } = render(await yaziGovdesi(girdi(ILK.slug_tr)))
    const yaziBaglari = [...container.querySelectorAll<HTMLAnchorElement>('a[href^="/tr/bilgi-merkezi/"]')]
    expect(yaziBaglari.length).toBeGreaterThan(0)
    expect(container.querySelector('#y-sss')).not.toBeNull()
    expect(container.querySelector('#y-kaynak')).not.toBeNull()
    expect(container.querySelectorAll('[data-vh-tam][hidden]').length).toBeGreaterThan(0)
  })

  it('JSON-LD: Article + BreadcrumbList; tarih alanları ve FAQPage yok', async () => {
    const { container } = render(await yaziGovdesi(girdi(ILK.slug_tr)))
    const ld = [...container.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent ?? '{}') as Record<string, unknown>)
    expect(ld.map((x) => x['@type'])).toEqual(['Article', 'BreadcrumbList'])
    expect(JSON.stringify(ld)).not.toMatch(/datePublished|dateModified|FAQPage/)
    expect(ld[0]?.headline).toBe('Başlık ' + ILK.kod)
  })

  it('"Sırada ne var?" bandı ve yazının serileri: seri adresi rota tablosundan, "Öteki rehberler" kökü her zaman', async () => {
    sahte.rehberAileBaglari.mockResolvedValue([{ id: 'b', yazi_id: 'y-0', aile_id: 's-lineo', sira: 0 }])
    sahte.yayindakiSeriler.mockResolvedValue([{ id: 's-lineo', ad_tr: 'Vortice Lineo', ad_en: null, kisa_ad_tr: 'Lineo', kisa_ad_en: null, slug_tr: 'vortice-lineo-kanal-fanlari', slug_en: null } as KatalogAile])
    const { container } = render(await yaziGovdesi(girdi(ILK.slug_tr)))
    expect(container.textContent).toContain('Lineo')
    expect(container.textContent).toContain('Öteki rehberler')
  })
})

describe('yaziUstVerisi', () => {
  it('başlık baslik_tr, açıklama ozet_tr, canonical tek ve hreflang yok, noindex yok', async () => {
    const m = await yaziUstVerisi(girdi(ILK.slug_tr))
    expect(m.title).toBe(`Başlık ${ILK.kod}`)
    expect(m.description).toBe('Meta açıklaması')
    expect(m.alternates).toEqual({ canonical: `/tr/bilgi-merkezi/${ILK.slug_tr}` })
    expect(m.robots).toBeUndefined()
  })

  it('ozet_tr boşsa açıklama yazılmaz; yazı yoksa üst veri boş', async () => {
    sahte.yazi.mockResolvedValue(yaziSatiri(ILK.govde, { ozet_tr: '  ' }))
    expect(await yaziUstVerisi(girdi(ILK.slug_tr))).not.toHaveProperty('description')
    expect(await yaziUstVerisi(girdi('olmayan'))).toEqual({})
  })
})
