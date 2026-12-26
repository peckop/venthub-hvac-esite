import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ARAMA_PARAMETRELERI, DepoKapsamiBaglam, aramasizSorgu, depoKapsami, kapsamliAnahtar } from './DepoKapsami'
import { FilterRail } from './FilterRail'

/** Liste tercihi depo kapsamı (ALT-476, TSR-299): anahtar kullanıcı+kiracıya bağlanır, arama metni kalıcı kayda girmez. */
describe('DepoKapsami', () => {
  it('kapsam yalnız kullanıcı VE kiracı doluyken kurulur; kimlik eksikse null', () => {
    expect(depoKapsami({ kullaniciId: 'u1', kiraciId: 'k1' })).toBe('k1.u1')
    expect(depoKapsami({ kullaniciId: 'u1', kiraciId: null })).toBeNull()
    expect(depoKapsami({ kullaniciId: '  ', kiraciId: 'k1' })).toBeNull()
    expect(depoKapsami({})).toBeNull()
  })

  it('kimlikteki ayırıcı karakterler anahtara sızmaz', () => {
    expect(depoKapsami({ kullaniciId: 'a@b:c', kiraciId: 'k/1' })).toBe('k-1.a-b-c')
  })

  it('kapsamlı anahtar: kapsam yoksa aynen, varsa @ ile', () => {
    expect(kapsamliAnahtar('x', null)).toBe('x')
    expect(kapsamliAnahtar('x', 'k.u')).toBe('x@k.u')
  })

  it('aramasizSorgu arama parametresini atar, diğerlerini ve başındaki ? işaretini korur', () => {
    expect(aramasizSorgu('lk-q=ali&lk-s-durum=a')).toBe('lk-s-durum=a')
    expect(aramasizSorgu('?lk-q=ali&lk-o=ad')).toBe('?lk-o=ad')
    expect(aramasizSorgu('?lk-q=ali')).toBe('')
    expect(aramasizSorgu('')).toBe('')
  })

  it('arama parametre listesi adres şemasındaki arama parametresiyle aynıdır (kayma testi)', () => {
    const adres = readFileSync(resolve(__dirname, '../../../lib/panel/liste/adres.ts'), 'utf8')
    expect(adres).toContain("p.get('lk-q')")
    expect(ARAMA_PARAMETRELERI).toEqual(['lk-q'])
  })
})

describe('FilterRail katlı tercihi kapsamlıdır', () => {
  beforeEach(() => localStorage.clear())
  afterEach(cleanup)

  it('kapsam varken katlama tercihi kapsamlı anahtara yazılır, eski anahtara yazılmaz', () => {
    render(
      <DepoKapsamiBaglam.Provider value="k1.u1">
        <FilterRail etiket="Süzgeç" metin={{ katla: 'Katla' }} bloklar={[{ baslik: 'Blok', ogeler: [{ ad: 'x' }] }]} />
      </DepoKapsamiBaglam.Provider>,
    )
    const dugme = screen.getByRole('button', { name: /Katla/ })
    fireEvent.click(dugme)
    const anahtarlar = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '')
    expect(anahtarlar.length).toBeGreaterThan(0)
    expect(anahtarlar.filter((a) => !a.endsWith('@k1.u1'))).toEqual([])
  })
})

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => '/x' }))
