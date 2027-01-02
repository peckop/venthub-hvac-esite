import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { OlcuBaglam } from '../shell/KiyasBaglam'
import { SectionHeading } from './SectionHeading'

/** TSR-144: `mobil` verilmezse telefon kipi `OlcuBaglam`'dan gelir; verilirse prop kazanır. */
afterEach(cleanup)

const boy = () => screen.getByRole('heading').style.fontSize

describe('SectionHeading ölçü bağlamı', () => {
  it.each([
    { baglam: false, mobil: undefined, beklenen: '--size-h2)' },
    { baglam: true, mobil: undefined, beklenen: '--size-h2-mobil)' },
    { baglam: true, mobil: false, beklenen: '--size-h2)' },
    { baglam: false, mobil: true, beklenen: '--size-h2-mobil)' },
  ])('bağlam $baglam, prop $mobil', ({ baglam, mobil, beklenen }) => {
    render(
      <OlcuBaglam.Provider value={baglam}>
        <SectionHeading baslik="Markalar" mobil={mobil} />
      </OlcuBaglam.Provider>,
    )
    expect(boy()).toContain(beklenen)
  })
})
