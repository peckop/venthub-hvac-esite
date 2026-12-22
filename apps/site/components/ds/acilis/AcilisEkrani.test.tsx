import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AcilisEkrani } from './AcilisEkrani'
import { ACILIS_SVG } from './acilisSvg'

/** TSR-105 / URN-212: açılış marka animasyonu (karar 408), prototip AnaSayfa.dc.html 58-96. */
const kok = path.dirname(fileURLToPath(import.meta.url))
const oku = (ad: string) => readFileSync(path.join(kok, ad), 'utf8').replace(/\r\n/g, '\n')
const katman = () => document.querySelector('[data-vh-acilis]')
const gecDugmesi = () => screen.queryByRole('button', { name: 'Geç' })
const ilerle = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const hareketAz = (deger: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: deger && q.includes('reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }))

beforeEach(() => {
  vi.useFakeTimers()
  hareketAz(false)
})
afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('kaynak dosyalar', () => {
  it('satır içi SVG, kaynak dosyanın yalnız metadata bloğu çıkarılmış hâlidir', () => {
    expect(ACILIS_SVG).toBe(oku('venthub-acilis-13c.svg').replace(/<metadata>[\s\S]*?<\/metadata>/, ''))
    expect(ACILIS_SVG).not.toContain('<metadata')
  })
})

describe('AcilisEkrani', () => {
  it('sunucu çıktısı boştur: sayfa içeriği gizlenmez', () => {
    expect(renderToString(<AcilisEkrani gec="Geç" />)).toBe('')
  })

  it('hydrate sonrası uyuşmazlık uyarısı vermeden açılır', () => {
    const kap = document.createElement('div')
    kap.innerHTML = renderToString(<AcilisEkrani gec="Geç" />)
    document.body.appendChild(kap)
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    let k: ReturnType<typeof hydrateRoot> | undefined
    act(() => { k = hydrateRoot(kap, <AcilisEkrani gec="Geç" />) })
    expect(katman()).not.toBeNull()
    expect(katman()?.querySelector('svg.vha')).not.toBeNull()
    expect(hata).not.toHaveBeenCalled()
    act(() => { k?.unmount() })
  })

  it('"Geç" 0,5 sn sonra görünür; 4,3 sn’de solmaya başlar, 600 ms sonra kalkar', () => {
    render(<AcilisEkrani gec="Geç" />)
    expect(katman()).not.toBeNull()
    ilerle(499)
    expect(gecDugmesi()).toBeNull()
    ilerle(1)
    expect(gecDugmesi()).not.toBeNull()
    ilerle(3799)
    expect((katman() as HTMLElement).style.animation).toBe('')
    const kutu = () => document.querySelector('.vh-acilis-kutu') as HTMLElement
    expect(kutu().style.opacity).toBe('1')
    ilerle(1)
    expect((katman() as HTMLElement).style.animation).toContain('vhAcSol 600ms')
    // AN-12: çizim solma başlar başlamaz 160 ms'de söner (prototip AnaSayfa.dc.html:94), zemin 600 ms'de.
    expect(kutu().style.opacity).toBe('0')
    expect(kutu().style.transition).toContain('opacity 160ms')
    expect(gecDugmesi()).toBeNull()
    ilerle(599)
    expect(katman()).not.toBeNull()
    ilerle(1)
    expect(katman()).toBeNull()
    expect(sessionStorage.getItem('vh-acilis-oturum')).toBe('1')
  })

  it('"Geç" düğmesi görününce SVG yeniden kurulmaz (animasyon baştan başlamaz)', () => {
    render(<AcilisEkrani gec="Geç" />)
    const svg = katman()?.querySelector('svg')
    ilerle(600)
    expect(katman()?.querySelector('svg')).toBe(svg)
  })

  it('hareket azaltma tercihinde 1,6 sn sonra kapanmaya başlar', () => {
    hareketAz(true)
    render(<AcilisEkrani gec="Geç" />)
    ilerle(1599)
    expect((katman() as HTMLElement).style.animation).toBe('')
    ilerle(1)
    expect((katman() as HTMLElement).style.animation).toContain('vhAcSol')
    ilerle(600)
    expect(katman()).toBeNull()
  })

  it.each([
    ['"Geç" tıklaması', () => fireEvent.click(gecDugmesi()!)],
    ['katmana dokunma', () => fireEvent.click(katman()!)],
    ['Esc tuşu', () => fireEvent.keyDown(window, { key: 'Escape' })],
  ])('%s kapatır', (_ad, eylem) => {
    render(<AcilisEkrani gec="Geç" />)
    ilerle(500)
    act(() => { eylem() })
    ilerle(600)
    expect(katman()).toBeNull()
  })

  it('oturumda bir kez: kapandıktan sonra yeniden takılınca çizilmez', () => {
    const ilk = render(<AcilisEkrani gec="Geç" />)
    ilerle(5000)
    ilk.unmount()
    render(<AcilisEkrani gec="Geç" />)
    expect(katman()).toBeNull()
  })

  it('depolama erişimi hata verirse de açılır ve kendiliğinden kapanır', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => { throw new Error('engelli') },
      setItem: () => { throw new Error('engelli') },
      clear: () => {},
    })
    render(<AcilisEkrani gec="Geç" />)
    expect(katman()).not.toBeNull()
    ilerle(4300)
    ilerle(600)
    expect(katman()).toBeNull()
  })

  it('grup adları verilirse değişir (kaçışlı); verilmeyen kaynakta kaldığı gibi', () => {
    render(<AcilisEkrani gec="Skip" etiketler={{ kontrol: 'Electrical <b> & Co', fan: 'Fans' }} />)
    const ad = (anahtar: string) => katman()?.querySelector(`[data-anahtar="grup.${anahtar}"]`)?.textContent
    expect(ad('kontrol')).toBe('Electrical <b> & Co')
    expect(ad('fan')).toBe('Fans')
    expect(ad('perde')).toBe('Hava Perdesi')
    expect(katman()?.querySelector('b')).toBeNull()
  })

  it('geniş ekranda tam çizim (0 0 720 400); 600 px altında prototipteki kırpma (70 0 580 400, oran 580/400) — AN-16', () => {
    vi.stubGlobal('innerWidth', 1366)
    render(<AcilisEkrani gec="Geç" />)
    expect(katman()?.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 720 400')
    expect(katman()?.querySelector('.vh-acilis-kutu')?.hasAttribute('data-dar')).toBe(false)
    cleanup()
    sessionStorage.clear()
    vi.stubGlobal('innerWidth', 375)
    render(<AcilisEkrani gec="Geç" />)
    expect(katman()?.querySelector('svg')?.getAttribute('viewBox')).toBe('70 0 580 400')
    expect(katman()?.querySelector('.vh-acilis-kutu')?.hasAttribute('data-dar')).toBe(true)
  })

  describe('?acilis= kipi (AN-9, prototip AnaSayfa.dc.html:60)', () => {
    afterEach(() => { window.history.replaceState(null, '', '/') })
    const adres = (q: string) => window.history.replaceState(null, '', `/${q}`)

    it('kapali: oturum boş olsa da hiç çizilmez', () => {
      adres('?acilis=kapali')
      render(<AcilisEkrani gec="Geç" />)
      expect(katman()).toBeNull()
    })

    it('her-acilista: oturumda görüldü işaretli olsa da yeniden oynar', () => {
      sessionStorage.setItem('vh-acilis-oturum', '1')
      adres('?acilis=her-acilista')
      render(<AcilisEkrani gec="Geç" />)
      expect(katman()).not.toBeNull()
    })

    it('bilinmeyen ya da boş değer bir-kez gibi davranır', () => {
      sessionStorage.setItem('vh-acilis-oturum', '1')
      adres('?acilis=baska')
      render(<AcilisEkrani gec="Geç" />)
      expect(katman()).toBeNull()
      cleanup()
      sessionStorage.clear()
      adres('?acilis=')
      render(<AcilisEkrani gec="Geç" />)
      expect(katman()).not.toBeNull()
    })
  })
})
