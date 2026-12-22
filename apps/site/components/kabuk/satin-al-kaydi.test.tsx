import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { SatinAlCubugu, SatinAlSaglayici, useSatinAl, useSatinAlKaydi } from './satin-al-kaydi'

afterEach(cleanup)

const METIN = { 'qr.teklif-listesine-ekle': 'Teklif listesine ekle' }

function Sayfa({ ayar = true }: { ayar?: boolean }) {
  useSatinAl(ayar ? { kip: 'teklif' } : null)
  return <p>sayfa</p>
}

function Okuyucu() {
  const kayit = useSatinAlKaydi()
  return <output data-testid="kayit">{kayit.var ? 'var' : 'yok'}</output>
}

function Degistirici() {
  const [acik, setAcik] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setAcik(false)}>
        kaldir
      </button>
      {acik ? <Sayfa /> : null}
    </>
  )
}

describe('SatınAl kaydı (kabuk satın alma çubuğu)', () => {
  it('sayfa kaydedince kabuk okur ve çubuğu çizer; kayıt yokken çubuk yoktur', () => {
    const { container } = render(
      <SatinAlSaglayici>
        <Okuyucu />
        <SatinAlCubugu metin={METIN} />
      </SatinAlSaglayici>,
    )
    expect(screen.getByTestId('kayit').textContent).toBe('yok')
    expect(container.querySelector('[style*="position: fixed"]')).toBeNull()
    cleanup()
    const { container: dolu } = render(
      <SatinAlSaglayici>
        <Okuyucu />
        <Sayfa />
        <SatinAlCubugu metin={METIN} />
      </SatinAlSaglayici>,
    )
    expect(screen.getByTestId('kayit').textContent).toBe('var')
    const kutu = dolu.querySelector<HTMLElement>('[style*="position: fixed"]')
    expect(kutu).not.toBeNull()
    expect(kutu?.style.bottom).toBe('0px')
    // Telefona özgü: masaüstünde çubuk görünmez (md:hidden).
    expect(kutu?.className).toContain('md:hidden')
  })

  it('sayfa sökülünce kayıt silinir ve çubuk kalkar', () => {
    const { container } = render(
      <SatinAlSaglayici>
        <Okuyucu />
        <Degistirici />
        <SatinAlCubugu metin={METIN} />
      </SatinAlSaglayici>,
    )
    expect(screen.getByTestId('kayit').textContent).toBe('var')
    fireEvent.click(screen.getByText('kaldir'))
    expect(screen.getByTestId('kayit').textContent).toBe('yok')
    expect(container.querySelector('[style*="position: fixed"]')).toBeNull()
  })

  it('sağlayıcı yokken kanca hata vermez (kabuksuz sayfa testi)', () => {
    expect(() => render(<Sayfa />)).not.toThrow()
  })
})
