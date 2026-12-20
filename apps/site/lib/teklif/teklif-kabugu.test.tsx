import { act, cleanup, render, screen } from '@testing-library/react'
import { useContext } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { TeklifKabugu } from '@/app/[lang]/(vitrin)/_bilesen/teklif-kabugu'
import { ListeBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'

function Gozlem() {
  const kart = useContext(ListeBaglam)
  const kabuk = useContext(KabukListeBaglam)
  return (
    <>
      <button type="button" onClick={() => kart?.ekle?.({ sku: 'VRT-1', adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' } })}>
        ekle
      </button>
      <output>{kabuk?.urunler.map((u) => `${u.ad}:${u.adet}`).join(',') ?? ''}</output>
    </>
  )
}

const cizilen = () => screen.getByRole('status').textContent

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

describe('TeklifKabugu', () => {
  it('karttan eklenen ürün kabuğun listesine düşer ve yeniden kurulunca kalır', () => {
    const ilk = render(
      <TeklifKabugu dil="tr">
        <Gozlem />
      </TeklifKabugu>,
    )
    act(() => screen.getByRole('button').click())
    act(() => screen.getByRole('button').click())
    expect(cizilen()).toBe('Kanal Fanı:2')
    ilk.unmount()
    render(
      <TeklifKabugu dil="en">
        <Gozlem />
      </TeklifKabugu>,
    )
    expect(cizilen()).toBe('Duct Fan:2')
  })
})
