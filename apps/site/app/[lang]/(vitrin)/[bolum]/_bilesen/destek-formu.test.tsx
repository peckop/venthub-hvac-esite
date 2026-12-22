import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa from '@/app/[lang]/(vitrin)/[bolum]/page'

/**
 * TSR-162 (şartname J, K-1…K-9): `?konu=` ve `?belge=` ön seçimi gerçek sayfa üzerinden. `useSearchParams` sahtedir; sayfa ve
 * `page.tsx` `searchParams` almaz (statik kalır).
 */
const sahte = vi.hoisted(() => ({ katalogHazirMi: vi.fn(), sorgu: { deger: '' } }))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(sahte.sorgu.deger),
}))

const ozellik = (lang: string) => ({ params: Promise.resolve({ lang, bolum: 'destek' }) })
const seciliKonu = () => screen.getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true')?.textContent ?? ''
const belgeAlani = () => screen.queryByLabelText(/Belge türü|Document type/) as HTMLInputElement | null

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(false)
  sahte.sorgu.deger = ''
})
afterEach(cleanup)

describe('destek formu: adres ön seçimi', () => {
  it('K-2 parametresiz: Ürün seçimi seçili, belge türü alanı yok, debi alanı var', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(seciliKonu()).toContain('Ürün seçimi')
    expect(belgeAlani()).toBeNull()
    expect(screen.getByLabelText(/Gereken debi/)).toBeTruthy()
  })

  it('K-3 ?konu=belge: Belge talebi seçili, belge sorusu, debi/basınç yok, belge türü boş', async () => {
    sahte.sorgu.deger = 'konu=belge'
    render(await Sayfa(ozellik('tr')))
    expect(seciliKonu()).toContain('Belge talebi')
    expect(screen.getByLabelText(/Sorunuz/).getAttribute('placeholder')).toBe('Hangi model için hangi belge (föy, CAD, CE)?')
    expect(screen.queryByLabelText(/Gereken debi/)).toBeNull()
    expect(screen.queryByLabelText(/Statik basınç/)).toBeNull()
    expect(belgeAlani()?.value).toBe('')
  })

  it('K-4 montaj ve arıza kendi satırını seçer', async () => {
    sahte.sorgu.deger = 'konu=montaj'
    render(await Sayfa(ozellik('tr')))
    expect(seciliKonu()).toContain('Montaj')
    cleanup()
    sahte.sorgu.deger = 'konu=ariza'
    render(await Sayfa(ozellik('tr')))
    expect(seciliKonu()).toContain('Arıza')
    expect(screen.getByLabelText(/Seri no/)).toBeTruthy()
  })

  it('K-5 bilinmeyen kimlik: ilk konu, hata ve ham değer yok', async () => {
    for (const k of ['foo', 'Belge talebi', '', 'a'.repeat(40), '<script>alert(1)</script>']) {
      sahte.sorgu.deger = 'konu=' + encodeURIComponent(k)
      const { container } = render(await Sayfa(ozellik('tr')))
      expect(seciliKonu()).toContain('Ürün seçimi')
      expect(screen.queryByRole('alert')).toBeNull()
      expect(container.innerHTML).not.toContain('alert(1)')
      cleanup()
    }
  })

  it('K-6 ?konu=belge&belge=foy,cad: belge türü "Teknik föyler, CAD çizimleri" ve düzenlenebilir', async () => {
    sahte.sorgu.deger = 'konu=belge&belge=foy,cad'
    render(await Sayfa(ozellik('tr')))
    const alan = belgeAlani() as HTMLInputElement
    expect(alan.value).toBe('Teknik föyler, CAD çizimleri')
    expect(alan.readOnly).toBe(false)
    expect(alan.disabled).toBe(false)
  })

  it('K-6 tekrar ve bilinmeyen atılır; konu=belge dışında belge yok sayılır', async () => {
    sahte.sorgu.deger = 'konu=belge&belge=foy,xx,foy'
    render(await Sayfa(ozellik('tr')))
    expect(belgeAlani()?.value).toBe('Teknik föyler')
    cleanup()
    sahte.sorgu.deger = 'konu=montaj&belge=foy'
    render(await Sayfa(ozellik('tr')))
    expect(belgeAlani()).toBeNull()
  })

  it('K-9 EN: aynı davranış, İngilizce adlar', async () => {
    sahte.sorgu.deger = 'konu=belge&belge=foy,cad'
    render(await Sayfa(ozellik('en')))
    expect(seciliKonu()).toContain('Document request')
    expect(belgeAlani()?.value).toBe('Datasheets, CAD drawings')
  })

  it('K-1/K-7 kaynak taraması: sayfa dosyaları adres/çerez/başlık okumaz; useSearchParams yalnız formda ve Suspense içinde', () => {
    const kok = path.resolve(__dirname, '..')
    const oku = (d: string) => readFileSync(path.join(kok, d), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    for (const d of ['page.tsx', '_bilesen/destek.tsx']) {
      const k = oku(d)
      expect(k).not.toMatch(/searchParams|headers\(|cookies\(|useSearchParams/)
    }
    const form = oku('_bilesen/destek-formu.tsx')
    expect(form).toContain('useSearchParams')
    expect(form).toContain('<React.Suspense')
  })
})
