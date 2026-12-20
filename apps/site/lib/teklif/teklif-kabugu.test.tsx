import { act, cleanup, render, screen } from '@testing-library/react'
import { useContext } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TeklifKabugu } from '@/app/[lang]/(vitrin)/_bilesen/teklif-kabugu'
import { ListeBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'

const yonlendir = vi.fn()

function Gozlem() {
  const kart = useContext(ListeBaglam)
  const kabuk = useContext(KabukListeBaglam)
  return (
    <>
      <button
        type="button"
        onClick={() => kart?.ekle?.({ sku: 'VRT-1', adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' }, ...({ adresler: { tr: '/urun/fan', en: '//kotu.example' } }) })}
      >
        ekle
      </button>
      <button type="button" onClick={() => kabuk?.onAc('VRT-1')}>
        ac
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
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    expect(cizilen()).toBe('Kanal Fanı:2')
    ilk.unmount()
    render(
      <TeklifKabugu dil="en" gitAction={yonlendir}>
        <Gozlem />
      </TeklifKabugu>,
    )
    expect(cizilen()).toBe('Duct Fan:2')
    /* Dış adres saklanmaz; o dilde site içi yol yoksa diğer dilinki açılır. */
    act(() => screen.getByRole('button', { name: 'ac' }).click())
    expect(yonlendir).toHaveBeenCalledExactlyOnceWith('/urun/fan')
  })
})
