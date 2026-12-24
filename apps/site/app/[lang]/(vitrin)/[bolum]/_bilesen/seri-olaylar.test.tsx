import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SeriModelListesi } from './seri-model-listesi'
import { MODELLER_AC_OLAYI, modelleriAcVeGit } from './seri-olaylar'
import { SeriUst, type SeriUstProps } from './seri-ust'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }), useSearchParams: () => new URLSearchParams('') }))

afterEach(cleanup)

const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })

const UST: SeriUstProps = {
  dil: 'tr',
  ad: 'Lineo Quiet',
  iddia: null,
  tanim: null,
  kapakAlt: 'Lineo Quiet',
  degerler: [],
  perfDugmesi: 'Fan performansı ↓',
  perfHedefi: 'k-performans',
  modellerDugmesi: 'Modeller ↓',
  modellerHedefi: 'k-modeller',
  katalogDugmesi: 'Katalog modu',
  metin: METIN,
}

describe('SR-29: "Modeller ↓" kapalı listeyi açar, sonra iner (prototip Aile.dc.html:194)', () => {
  it('kapak düğmesi önce açma olayını gönderir, sonra bir çizim sonra devam eder', () => {
    const olay = vi.fn()
    window.addEventListener(MODELLER_AC_OLAYI, olay)
    const devam = vi.fn()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => {
      f(0)
      return 0
    })
    modelleriAcVeGit(devam)
    expect(olay).toHaveBeenCalledTimes(1)
    expect(devam).toHaveBeenCalledTimes(1)
    window.removeEventListener(MODELLER_AC_OLAYI, olay)
    vi.restoreAllMocks()
  })

  it('SeriUst "Modeller ↓" düğmesi olayı yollar', () => {
    const olay = vi.fn()
    window.addEventListener(MODELLER_AC_OLAYI, olay)
    render(<SeriUst {...UST} />)
    fireEvent.click(screen.getByRole('button', { name: 'Modeller ↓' }))
    expect(olay).toHaveBeenCalledTimes(1)
    window.removeEventListener(MODELLER_AC_OLAYI, olay)
  })

  it('URN-331: "Fan performansı ↓" ve "Katalog modu" çizilmeyen kapakta da "Modeller ↓" olayı yollar', () => {
    const olay = vi.fn()
    window.addEventListener(MODELLER_AC_OLAYI, olay)
    render(<SeriUst {...UST} perfDugmesi={null} katalogDugmesi={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Modeller ↓' }))
    expect(olay).toHaveBeenCalledTimes(1)
    window.removeEventListener(MODELLER_AC_OLAYI, olay)
  })

  it('liste kapatılmışken olay gelince yeniden açılır', () => {
    const { container } = render(<SeriModelListesi dil="tr" baslik="Lineo Quiet modelleri" modeller={[]} sutunlar={[]} suzgecler={[]} metin={METIN} />)
    const acKapa = () => container.querySelector('#k-modeller [aria-expanded]')
    expect(acKapa()?.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(acKapa()!)
    expect(acKapa()?.getAttribute('aria-expanded')).toBe('false')
    act(() => {
      window.dispatchEvent(new Event(MODELLER_AC_OLAYI))
    })
    expect(acKapa()?.getAttribute('aria-expanded')).toBe('true')
  })
})
