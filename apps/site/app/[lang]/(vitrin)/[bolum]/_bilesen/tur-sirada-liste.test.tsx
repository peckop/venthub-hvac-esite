import { cleanup, render, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KokGrubu } from '@/lib/katalog/sayfa/icerik'
import type { TurModeli, TurSayfasi } from '@/lib/katalog/sayfa/tur-sayfasi'
import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import { TurGovdesi } from './tur-govdesi'

/** Tür sayfası "Sırada ne var?" bandındaki Teklif listesine git kartı (TR-101). Gerçek bileşenler çizilir; yalnız `next/navigation` sahte. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

beforeEach(() => {
  window.localStorage.clear()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.matchMedia = (q: string): MediaQueryList => ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })
})
afterEach(cleanup)

function modeli(sku: string, seriSlug: string, seri: string, o: Partial<TurModeli> = {}): TurModeli {
  return {
    sku, ad: `Model ${sku}`, seri, seriSlug,
    adlar: { tr: `Model ${sku}`, en: `Model ${sku} EN` },
    adresler: { tr: `/tr/urunler/model-${sku}-p-${sku}`, en: `/en/products/model-${sku}-p-${sku}` },
    degerler: [{ v: '100', birim: 'm³/h' }, { v: null }, { v: '40', birim: 'dB(A)' }],
    kartDegerleri: [{ k: 'debi', v: '100', birim: 'm³/h' }], gorseller: [], suz: { seri: seriSlug, motor: 'AC' }, debi: 100,
    olcu: { debi: 100, basinc: null, ses: 40, cap: null }, bul: {}, ...o,
  }
}

function veri(): TurSayfasi {
  const modeller = [
    modeli('A1', 's1', 'Punto'),
    modeli('A2', 's1', 'Punto', { suz: { seri: 's1', motor: 'EC' }, olcu: { debi: 300, basinc: null, ses: 40, cap: null } }),
    modeli('B1', 's2', 'Vario'),
  ]
  return {
    ad: 'Banyo Fanları', adres: '/tr/urunler/banyo-fanlari', modelSayisi: 3,
    seriler: [{ slug: 's1', ad: 'Punto', modelSayisi: 2 }, { slug: 's2', ad: 'Vario', modelSayisi: 1, href: '/tr/urunler/vortice-vario-serisi' }],
    seriGruplari: [
      { anahtar: 's1', ad: 'Punto', kisaAd: 'Punto', modelSayisi: 2, seriSayisi: 1, seriSluglari: ['s1'] },
      { anahtar: 's2', ad: 'Vario', kisaAd: 'Vario', href: '/tr/urunler/vortice-vario-serisi', modelSayisi: 1, seriSayisi: 1, seriSluglari: ['s2'] },
    ],
    modeller, sutunlar: ['debi', 'basinc', 'ses'],
    fark: { kolonlar: [{ kisa: 'Punto', tam: 'Punto' }, { kisa: 'Vario', tam: 'Vario' }], satirlar: [{ tur: 'model', degerler: ['2', '1'] }, { tur: 'debi', degerler: ['100–300', '100'] }] },
    ozet: { cap: null, debi: '100', basinc: null, motor: 'AC · EC' }, kapakFoto: null, sss: [],
  }
}

const GRUPLAR: KokGrubu[] = [
  {
    slug: 'g', ad: 'Konut', href: '/tr/urunler/konut', modelSayisi: 4,
    turler: [
      { slug: 't1', ad: 'Banyo Fanları', href: '/tr/urunler/banyo-fanlari', modelSayisi: 3, seriler: [] },
      { slug: 't2', ad: 'Şömine', href: '/tr/urunler/somine-ve-baca-fanlari', modelSayisi: 1, seriler: [] },
    ],
  },
]

describe('TurGovdesi: "Sırada ne var?" Teklif listesine git kartı (TR-101, R7)', () => {
  const bos = () => {}
  const liste = (urunler: KabukListesi['urunler']): KabukListesi => ({ urunler, ekle: bos, onAdet: bos, onSil: bos, onGeriKoy: bos, onTemizle: bos, onAc: bos, iller: [] })
  const goster = (urunler: KabukListesi['urunler'] | null) =>
    render(
      <KabukListeBaglam.Provider value={urunler === null ? null : liste(urunler)}>
        <TurGovdesi dil="tr" veri={veri()} gruplar={GRUPLAR} agac={null} />
      </KabukListeBaglam.Provider>,
    )
  const bandAdlari = () => within(document.querySelector('[data-vh-sonraki]') as HTMLElement).getAllByRole('button').map((d) => d.textContent ?? '')

  it('liste boşken (ya da sağlayıcı yokken) kart çizilmez (prototip sonraki: liste yoksa eylem null); "0 ürün" yazılmaz', () => {
    for (const u of [null, []] as Array<KabukListesi['urunler'] | null>) {
      goster(u)
      expect(bandAdlari().some((a) => a.includes('Teklif listesine git'))).toBe(false)
      expect(document.body.textContent).not.toMatch(/0 ürün/)
      cleanup()
    }
  })

  it('liste doluyken kart grup kartından önce gelir ve adet toplamını yazar', () => {
    goster([{ sku: 'A', ad: 'A', adet: 2 }])
    const adlar = bandAdlari()
    const liste = adlar.findIndex((a) => a.includes('Teklif listesine git'))
    const grup = adlar.findIndex((a) => a.includes('Konut'))
    expect(liste).toBeGreaterThanOrEqual(0)
    expect(liste).toBeLessThan(grup)
    expect(adlar[liste]).toContain('(2 ürün)')
  })
})

describe('TurGovdesi: yapışkan konum satırı (TR-17…20)', () => {
  it('konum satırı Anasayfa bağlantısı ile başlar, tür bulunulan sayfa olarak bağlantısız biter (dar ölçüde ortadaki seviyeler katlanır)', () => {
    render(<TurGovdesi dil="tr" veri={veri()} gruplar={GRUPLAR} agac={null} />)
    const konum = document.querySelector('[data-vh-konum]') as HTMLElement
    expect(konum.textContent).toContain('Banyo Fanları')
    expect(within(konum).getByRole('link', { name: 'Anasayfa' }).getAttribute('href')).toBe('/tr')
    expect(within(konum).queryByRole('link', { name: 'Banyo Fanları' })).toBeNull()
  })
})
