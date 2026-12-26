import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KatalogYaziOzeti } from '@/lib/services/katalog/tipler'

/** URN-204: liste sayfası bağlaması (TR kartlar + canonical + liste JSON-LD; EN boş durum + noindex; okuma hatası yutulmaz). Yükleyiciler sahte. */
const sahte = vi.hoisted(() => ({
  yaziOzetleri: vi.fn(),
  yazi: vi.fn(),
  rehberAileBaglari: vi.fn(),
  yayindakiSeriler: vi.fn(),
  fotografliModeller: vi.fn(),
  aileModelleri: vi.fn(),
  modelGorselleri: vi.fn(),
}))
vi.mock('@/lib/yazi/yukleyiciler', () => ({ YAZI_YUKLEYICILERI: sahte }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

import { bilgiMerkeziGovdesi, bilgiMerkeziKokuMu, bilgiMerkeziUstVerisi, konuAdi, sozluktenSuz } from './bilgi-merkezi'

const ozet = (kod: string, slug: string, id: string, guncelleme: string): KatalogYaziOzeti => ({
  id, kod, slug_tr: slug, slug_en: null, baslik_tr: `Başlık ${kod}`, baslik_en: null, kart_ozeti_tr: `Özet ${kod}`, kart_ozeti_en: null, raf: 'verimlilik', okuma_dk: 9, guncelleme_tarihi: guncelleme, yayin_tarihi: null,
})

beforeEach(() => {
  sahte.yaziOzetleri.mockResolvedValue([ozet('a', 'a-yazisi', 'y1', '2026-11-01'), ozet('b', 'b-yazisi', 'y2', '2026-12-01')])
  sahte.rehberAileBaglari.mockResolvedValue([])
  sahte.yayindakiSeriler.mockResolvedValue([])
  sahte.fotografliModeller.mockResolvedValue([])
  sahte.aileModelleri.mockResolvedValue([])
  sahte.modelGorselleri.mockResolvedValue([])
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('bilgi merkezi liste sayfası', () => {
  it('kök bölüm adı yalnız kendi dilinde tanınır', () => {
    expect(bilgiMerkeziKokuMu('tr', 'bilgi-merkezi')).toBe(true)
    expect(bilgiMerkeziKokuMu('en', 'knowledge-hub')).toBe(true)
    expect(bilgiMerkeziKokuMu('tr', 'knowledge-hub')).toBe(false)
  })

  it('TR üst veri: canonical kök, dizine açık (robots yok)', () => {
    const m = bilgiMerkeziUstVerisi('tr')
    expect(m.alternates).toEqual({ canonical: '/tr/bilgi-merkezi' })
    expect(m.robots).toBeUndefined()
    expect(typeof m.description).toBe('string')
  })

  it('EN üst veri: noindex,follow', () => {
    expect(bilgiMerkeziUstVerisi('en').robots).toEqual({ index: false, follow: true })
  })

  it('TR: yazılar güncellemeye göre yeniden eskiye, bağlantılar yazı adresine, liste JSON-LD tek', async () => {
    const { container } = render(await bilgiMerkeziGovdesi('tr'))
    const baglar = [...container.querySelectorAll<HTMLAnchorElement>('a[href^="/tr/bilgi-merkezi/"]')].map((a) => a.getAttribute('href'))
    expect(baglar.indexOf('/tr/bilgi-merkezi/b-yazisi')).toBeGreaterThanOrEqual(0)
    expect(baglar.indexOf('/tr/bilgi-merkezi/b-yazisi')).toBeLessThan(baglar.indexOf('/tr/bilgi-merkezi/a-yazisi'))
    expect(container.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(1)
    expect(container.textContent).not.toContain('⟦')
    // Öznitelikler de (aria-label, placeholder): textContent onları görmez, "⟦t.ara-2⟧" etiketi böyle kaçmıştı.
    expect(container.innerHTML).not.toContain('⟦')
    expect(sahte.yazi).not.toHaveBeenCalled()
  })

  it('EN: yazı yok, boş durum; JSON-LD yok; ham metin anahtarı sızmaz', async () => {
    const { container } = render(await bilgiMerkeziGovdesi('en'))
    expect(container.querySelectorAll('a[href*="/bilgi-merkezi/"]')).toHaveLength(0)
    expect(container.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(0)
    expect(container.textContent).not.toContain('⟦')
    // Öznitelikler de (aria-label, placeholder): textContent onları görmez, "⟦t.ara-2⟧" etiketi böyle kaçmıştı.
    expect(container.innerHTML).not.toContain('⟦')
    expect(container.textContent).toContain('There are no articles at the moment.')
  })

  it('okuma hatası yutulmaz (sayfa önbelleğe girmez)', async () => {
    sahte.yaziOzetleri.mockRejectedValue(new Error('ağ yok'))
    await expect(bilgiMerkeziGovdesi('tr')).rejects.toThrow('ağ yok')
  })

  it('sozluktenSuz yalnız var olan anahtarı taşır; konuAdi tanımsız konuda boş', () => {
    expect(sozluktenSuz('tr', ['ds.bm-ara', 'olmayan.anahtar'])).toEqual({ 'ds.bm-ara': 'Yazılarda ara' })
    expect(konuAdi('tr', 'olmayan-konu')).toBe('')
    expect(konuAdi('tr', '')).toBe('')
  })
})
