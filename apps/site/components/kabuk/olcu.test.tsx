import { act, cleanup, render } from '@testing-library/react'
import { useContext } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '../ds/shell/KiyasBaglam'
import { bantAyariDilden } from './dilden-metin'
import { SiteShell } from './site-shell'

/** TSR-144: vitrin kabuğu (bant modu) `data-olcu` ve `OlcuBaglam` sağlar; ölçüt `useMobil` (md altı). */
function ekran(mobil: boolean) {
  vi.stubGlobal('matchMedia', (sorgu: string) => ({
    matches: sorgu.includes('max-width') ? mobil : false,
    media: sorgu,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

function Oku() {
  return <output data-oku="">{String(useContext(OlcuBaglam))}</output>
}

const kabuk = () => (
  <SiteShell bant={bantAyariDilden('tr')}>
    <main id="icerik">
      <Oku />
    </main>
  </SiteShell>
)
const kok = (k: ParentNode) => k.querySelector('[data-kabuk="vitrin"]')!
const oku = (k: ParentNode) => k.querySelector('[data-oku]')!.textContent

describe('vitrin kabuğu: telefon kipi', () => {
  it('telefonda data-olcu="mobil" ve bağlam true', () => {
    ekran(true)
    const { container } = render(kabuk())
    expect(kok(container).getAttribute('data-olcu')).toBe('mobil')
    expect(oku(container)).toBe('true')
  })

  it('masaüstünde data-olcu yok ve bağlam false', () => {
    ekran(false)
    const { container } = render(kabuk())
    expect(kok(container).hasAttribute('data-olcu')).toBe(false)
    expect(oku(container)).toBe('false')
  })

  it('her ekranda data-yuz="site" (masaüstü giriş 44 px kuralı, TSR-154 GR-62) ve masaüstü arama kabı en çok 620', () => {
    ekran(false)
    const { container } = render(kabuk())
    expect(kok(container).getAttribute('data-yuz')).toBe('site')
    const arama = container.querySelector<HTMLElement>('[data-kabuk-arama="masaustu"]')
    if (arama !== null) expect(arama.style.maxWidth).toBe('620px')
  })

  it('sunucu çıktısı masaüstüdür; telefonda hydrate hatasız, sonra telefon kipine geçer', async () => {
    ekran(true)
    const html = renderToString(kabuk())
    expect(html).not.toContain('data-olcu')
    expect(html).toContain('>false</output>')
    const kap = document.createElement('div')
    kap.innerHTML = html
    document.body.appendChild(kap)
    const hata = vi.fn()
    const konsol = vi.spyOn(console, 'error').mockImplementation(() => {})
    let kokR: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      kokR = hydrateRoot(kap, kabuk(), { onRecoverableError: hata })
    })
    expect(hata).not.toHaveBeenCalled()
    expect(konsol).not.toHaveBeenCalled()
    expect(kok(kap).getAttribute('data-olcu')).toBe('mobil')
    expect(oku(kap)).toBe('true')
    act(() => kokR?.unmount())
  })
})
