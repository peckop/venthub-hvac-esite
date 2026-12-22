import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { ModelKarsilastirmaTablosu, ModelOzellikIzgarasi } from './model-tablolar'

const alinan = vi.hoisted(() => ({ tablo: [] as Array<boolean | undefined>, izgara: [] as Array<boolean | undefined> }))
vi.mock('@/components/ds/data/CompareTable', () => ({
  CompareTable: (p: { mobil?: boolean }) => {
    alinan.tablo.push(p.mobil)
    return null
  },
}))
vi.mock('@/components/ds/data/SpecGrid', () => ({
  SpecGrid: (p: { mobil?: boolean }) => {
    alinan.izgara.push(p.mobil)
    return null
  },
}))

afterEach(() => {
  cleanup()
  alinan.tablo.length = 0
  alinan.izgara.length = 0
})

describe('model tabloları: ölçü bağlamını DS tablolarına geçirir (MD-30, 32, 33, 42, 43)', () => {
  it('telefonda mobil=true, masaüstünde false', () => {
    render(
      <OlcuBaglam.Provider value>
        <ModelKarsilastirmaTablosu dil="TR" kolonlar={[]} satirlar={[]} />
        <ModelOzellikIzgarasi satirlar={[]} />
      </OlcuBaglam.Provider>,
    )
    expect(alinan.tablo.at(-1)).toBe(true)
    expect(alinan.izgara.at(-1)).toBe(true)
    cleanup()
    render(
      <OlcuBaglam.Provider value={false}>
        <ModelKarsilastirmaTablosu dil="TR" kolonlar={[]} satirlar={[]} />
        <ModelOzellikIzgarasi satirlar={[]} />
      </OlcuBaglam.Provider>,
    )
    expect(alinan.tablo.at(-1)).toBe(false)
    expect(alinan.izgara.at(-1)).toBe(false)
  })
})
