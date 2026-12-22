import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ustSayfayiOku } from './geri-kaydi'
import { KabukSerit } from './kabuk-serit'

afterEach(cleanup)

const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })
const GERI = { ad: 'Ürünler', href: '/tr/urunler' }
const BOLUMLER = [{ id: 'k-modeller', ad: 'Modeller' }]

describe('KabukSerit: telefonda ‹ başlıkta, şeritte değil (SR-12)', () => {
  it('telefonda şerit geri bağlantısı çizmez, üst sayfayı kabuğa kaydeder ve sayfadan çıkınca siler', () => {
    const { container, unmount } = render(<KabukSerit mobil metin={METIN} geri={GERI} bolumler={BOLUMLER} />)
    expect(container.querySelector('a[href="/tr/urunler"]')).toBeNull()
    expect(container.textContent).toContain('Modeller')
    expect(ustSayfayiOku()).toEqual(GERI)
    unmount()
    expect(ustSayfayiOku()).toBeNull()
  })

  it('masaüstünde geriyi eskisi gibi şeride verir ve kayıt yazmaz', () => {
    const { container } = render(<KabukSerit metin={METIN} konum={[{ ad: 'Anasayfa', href: '/tr' }, { ad: 'Ürünler', href: '/tr/urunler' }, { ad: 'Lineo' }]} geri={GERI} bolumler={BOLUMLER} />)
    expect(container.querySelector('a[href="/tr/urunler"]')).not.toBeNull()
    expect(ustSayfayiOku()).toBeNull()
  })

  it('bölümsüz telefon şeridi (grup sayfası) hiçbir şey çizmez ama üst sayfa kayıtlıdır', () => {
    const { container } = render(<KabukSerit mobil metin={METIN} geri={GERI} bolumler={[]} />)
    expect(container.firstChild).toBeNull()
    expect(ustSayfayiOku()).toEqual(GERI)
  })
})
