import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { LevelIcon, LevelLabel } from './LevelIcon'

/** Hiyerarşi grubu duman testi (TSR-105): simge ve etiket çizilir, axe 0 ihlal. */
afterEach(cleanup)

const METIN = { 't.model-3': 'Model', 'ds.uygulama-alani-ust': 'Uygulama alanı' }

describe('LevelIcon', () => {
  it('altı seviyenin hepsi boyutuyla çizilir ve ekran okuyucudan gizlidir', async () => {
    for (const seviye of ['urunler', 'urun-grubu', 'urun-turu', 'urun-ailesi', 'seri', 'model'] as const) {
      const { container, unmount } = render(<LevelIcon seviye={seviye} boyut={30} />)
      const svg = container.querySelector('svg')
      expect(svg?.getAttribute('width'), seviye).toBe('30')
      expect(svg?.getAttribute('aria-hidden'), seviye).toBe('true')
      expect((await axe(container)).violations).toEqual([])
      unmount()
    }
  })
})

describe('LevelLabel', () => {
  it('sözlükten gelen yazıyı ve markayı büyük harfle çizer; simgeli seviyede svg vardır', async () => {
    const { container } = render(<LevelLabel seviye="model" marka="Vortice" metin={METIN} />)
    expect(screen.getByText('Model')).toBeTruthy()
    expect(container.textContent).toContain('VORTICE')
    expect(container.querySelector('svg')).not.toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it("uygulama-alani simgesizdir; eksik anahtar ⟦anahtar⟧ olarak görünür, EN dilinde lang='en'", () => {
    const a = render(<LevelLabel seviye="uygulama-alani" metin={METIN} />)
    expect(a.container.querySelector('svg')).toBeNull()
    a.unmount()
    const b = render(<LevelLabel seviye="seri" dil="EN" metin={METIN} />)
    expect(b.container.textContent).toContain('⟦t.seri-2⟧')
    expect(b.container.querySelector('[lang="en"]')).not.toBeNull()
  })
})
