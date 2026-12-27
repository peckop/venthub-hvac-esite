import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MarkaKarti, MarkaSayfasi } from '@/lib/katalog/sayfa/marka'
import { MarkaListesi, MarkaSayfasiGovdesi } from './marka-bolumleri'
import { MarkaTanitimi } from './marka-tanitim'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }))

afterEach(cleanup)

const SAYFA: MarkaSayfasi = {
  ad: 'Vortice',
  kunye: [],
  seriler: [],
  gruplar: [],
  grupsuz: [],
  dallar: [],
  urunVar: false,
}

/**
 * Kabul turu D3 · MRK-22/36: marka sayfasının bölümleri (kapak, "Kimdir?", Seriler, telefon bandı) prototipteki gibi `--sayfa-ara` ile ayrılır;
 * sayfa kabının `--space-block` aralığı (masaüstü 30, telefon 18) yerine tek sütun kökü aralığı kurar.
 */
describe('MarkaSayfasiGovdesi bölüm aralığı (MRK-22/36)', () => {
  it('kök tek sütundur ve bölümleri --sayfa-ara ile ayırır (--space-block değil)', () => {
    const { container } = render(<MarkaSayfasiGovdesi dil="tr" sayfa={SAYFA} />)
    const kok = container.querySelector('[data-marka-sayfa]') as HTMLElement
    expect(kok).not.toBeNull()
    expect(kok.style.display).toBe('flex')
    expect(kok.style.flexDirection).toBe('column')
    expect(kok.style.gap).toBe('var(--sayfa-ara)')
  })

  it('masaüstünde "Sırada ne var?" bandı DOM üretmez (boş çocuk ek aralık doğurmaz)', () => {
    const { container } = render(<MarkaSayfasiGovdesi dil="tr" sayfa={SAYFA} />)
    expect(container.querySelector('[data-marka-sirada]')).toBeNull()
  })
})

/** Kabul turu E · MRK-40…48: grup başlığı (h3) telefonda da prototipteki 18 px'tir (grup ve tür sayfalarında 16; yalnız marka sayfası). */
describe('MarkaSayfasiGovdesi grup başlığı boyu (MRK-40…48)', () => {
  it('seri grubu başlığı sabit 18px ile çizilir: --size-h3 (telefonda 16) ve --size-h2-mobil (kökte 20) jetonlarına bağlı değildir, iki kipte de 18', () => {
    const seri = { slug: 'ca-rm', ad: 'CA-RM', href: '/tr/urunler/ca-rm' }
    const sayfa: MarkaSayfasi = { ...SAYFA, seriler: [seri], gruplar: [{ id: 'mrk-g-konut', ad: 'Konut Havalandırma Ürünleri', seriler: [seri] }], urunVar: true }
    const { container } = render(<MarkaSayfasiGovdesi dil="tr" sayfa={sayfa} />)
    const baslik = container.querySelector('#mrk-g-konut h3') as HTMLElement
    expect(baslik).not.toBeNull()
    expect(baslik.style.fontSize).toBe('18px')
    expect(baslik.style.fontSize).not.toContain('var(')
  })
})

const P = {
  baslik: 'Vortice hakkında',
  ust: 'Kimdir?',
  kaynakBaslik: 'Kaynaklar',
  ad: 'Vortice',
  paragraf: [{ m: 'Kuruluş öyküsü', k: ['https://www.ornek.com/a'] }],
  kilometre: [],
}

/** URN-410: marka kartındaki kategori çipinin simgesi grubun kendi simgesidir (prototip Markalar.dc `KT.grupIkon`); önceden her çipte aynı "ağaç" simgesi çiziliyordu. */
describe('MarkaListesi çip simgeleri (URN-410)', () => {
  const kart = (kategoriler: MarkaKarti['kategoriler']): MarkaKarti => ({ slug: 'vortice', ad: 'Vortice', urunVar: true, gorseller: [], kategoriler })

  it('her çip kendi grubunun simgesini 20 px img olarak taşır; kodsuz grup fan simgesi', () => {
    const { container } = render(
      <MarkaListesi
        dil="tr"
        kartlar={[
          kart([
            { ad: 'Konut', kod: 'konut' },
            { ad: 'Isı Geri Kazanım', kod: 'igk' },
            { ad: 'Nem Alma', kod: 'dehumidifiers' },
            { ad: 'Hava Perdeleri', kod: 'perde' },
            { ad: 'Kodsuz' },
          ]),
        ]}
      />,
    )
    const simgeler = [...container.querySelectorAll('img[width="20"]')].map((i) => i.getAttribute('src') ?? '')
    expect(simgeler).toHaveLength(5)
    expect(simgeler[0]).toMatch(/venthub-kat-fan-24-lacivert[^/]*\.svg$/)
    expect(simgeler[1]).toMatch(/venthub-kat-isi-geri-kazanim-24-lacivert[^/]*\.svg$/)
    expect(simgeler[2]).toMatch(/venthub-kat-hava-sartlandirma-24-lacivert[^/]*\.svg$/)
    expect(simgeler[3]).toMatch(/venthub-kat-hava-perdesi-24-lacivert[^/]*\.svg$/)
    expect(simgeler[4]).toMatch(/venthub-kat-fan-24-lacivert[^/]*\.svg$/)
    expect(container.querySelector('li svg')).toBeNull()
  })
})

describe('MarkaTanitimi Kaynaklar (MRK-31)', () => {
  it('"Kaynaklar · N" prototipteki gibi KAPALI gelir ve düğmeyle açılıp kapanır', () => {
    const { getByRole } = render(<MarkaTanitimi {...P} />)
    const dugme = getByRole('button', { name: /Kaynaklar/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
  })
})
