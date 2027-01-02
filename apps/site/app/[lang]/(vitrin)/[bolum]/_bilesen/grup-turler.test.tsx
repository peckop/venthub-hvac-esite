import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { GrupTuru } from '@/lib/katalog/sayfa/grup'
import { GrupTurleri } from './grup-turler'

afterEach(cleanup)
beforeEach(() => window.localStorage.clear())

const METIN = { 'ds.n-model': '{n} model', 'ds.n-model-1': '{n} model', 'tx.e_tumu': 'Tümü', 'ds.tumunu-gor-hedef': '{etiket}: {hedef}' }

const KANAL: GrupTuru = {
  id: 'kanal',
  kod: 'duct-fans',
  slug: 'kanal-tipi-fanlar',
  ad: 'Kanal Tipi Fanlar',
  href: '/tr/urunler/kanal-tipi-fanlar',
  modelSayisi: 15,
  markalar: 'Vortice',
  seriler: [
    { slug: 'vortice-ca-es', ad: 'Vortice CA ES', marka: 'Vortice', href: '/tr/urunler/vortice-ca-es', modelSayisi: 8 },
    { slug: 'vortice-ca-in-line-quiet-es', ad: 'Vortice CA-IN-LINE Quiet ES', marka: 'Vortice', href: '/tr/urunler/vortice-ca-in-line-quiet-es', modelSayisi: 7 },
  ],
}

function ciz(mobil: boolean, turler: readonly GrupTuru[] = [KANAL]) {
  return render(
    <OlcuBaglam.Provider value={mobil}>
      <GrupTurleri dil="tr" baslik="Ürün türleri" turler={turler} metin={METIN} />
    </OlcuBaglam.Provider>,
  )
}

/** URN-339 madde 5 (TSR-216/217, prototip `UrunGrubu.dc.html:25, 81-84`): tür satırı basınca o türün seri listesi satır içi açılır. */
describe('GrupTurleri Liste görünümü (telefon varsayılanı)', () => {
  it('tür satırı kapalı başlar, basınca aria-expanded açılır ve seri bağlantıları DOM kalır', () => {
    const { container, getByRole } = ciz(true)
    const dugme = getByRole('button', { name: /Kanal Tipi Fanlar/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    // SEO: kapalıyken de seri bağlantıları DOM'da.
    const hepsi = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hepsi).toContain('/tr/urunler/vortice-ca-es')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
  })

  it('seri satırı markasız ad + "marka · n model"; uzun ad kısaltılmaz; "Tümü →" tür adresine gider', () => {
    const { container } = ciz(true)
    const satirlar = [...container.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), metin: a.textContent ?? '' }))
    const quiet = satirlar.find((s) => s.href === '/tr/urunler/vortice-ca-in-line-quiet-es')
    expect(quiet?.metin).toContain('CA-IN-LINE Quiet ES')
    expect(quiet?.metin).not.toMatch(/^Vortice/)
    expect(quiet?.metin).toContain('Vortice · 7 model')
    expect(satirlar.find((s) => s.metin.startsWith('Tümü'))?.href).toBe('/tr/urunler/kanal-tipi-fanlar')
  })

  it('seri listesi boş türde yalnız "Tümü →" satırı vardır', () => {
    const { container } = ciz(true, [{ ...KANAL, seriler: [] }])
    expect([...container.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Tümü →'])
  })
})

describe('GrupTurleri Kart görünümü (masaüstü varsayılanı)', () => {
  it('kart basınca tür sayfasına gitmez, seri paneli açılır (aria-expanded) ve ikinci basış kapatır', () => {
    const { container } = ciz(false)
    const kart = container.querySelector<HTMLAnchorElement>('a[href="/tr/urunler/kanal-tipi-fanlar"]')
    expect(kart?.getAttribute('aria-expanded')).toBe('false')
    expect(container.querySelector('[data-serit]')).toBeNull()
    const olay = fireEvent.click(kart as HTMLAnchorElement)
    expect(olay).toBe(false) // preventDefault: bağlantı izlenmez
    expect(kart?.getAttribute('aria-expanded')).toBe('true')
    const bag = [...(container.querySelectorAll('[data-serit] a') as NodeListOf<HTMLAnchorElement>)].map((a) => a.getAttribute('href'))
    expect(bag).toEqual(['/tr/urunler/vortice-ca-es', '/tr/urunler/vortice-ca-in-line-quiet-es'])
    fireEvent.click(kart as HTMLAnchorElement)
    expect(container.querySelector('[data-serit]')).toBeNull()
  })
})
