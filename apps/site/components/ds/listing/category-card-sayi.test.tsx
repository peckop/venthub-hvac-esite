import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { OlcuBaglam } from '../shell/KiyasBaglam'
import { CategoryCard } from './CategoryCard'

/** TSR-144: sayı verilmeyen kategori kartı "0 model" diye uydurma sayı yazmaz (canlıda telefonda görüldü). */
afterEach(cleanup)

const METIN = { 'ds.n-model': '{n} model', 'ds.n-tur': '{n} tür' }
const ALTLAR = [{ ad: 'Sessiz', href: '/tr/sessiz' }]

function raf(modelSayisi?: number) {
  return render(
    <OlcuBaglam.Provider value={true}>
      <CategoryCard kategori={{ slug: 'konut', ad: 'Konut', modelSayisi }} altlar={ALTLAR} href="/tr/konut" metin={METIN} />
    </OlcuBaglam.Provider>,
  )
}

describe('CategoryCard raf kartı model sayısı', () => {
  it('sayı yoksa model sayısı yazılmaz, tür sayısı kalır', () => {
    const { container } = raf()
    expect(container.textContent).not.toContain('model')
    expect(container.textContent).toContain('1 tür')
  })

  it('sayı varsa yazılır', () => {
    const { container } = raf(204)
    expect(container.textContent).toContain('204 model · 1 tür')
  })
})
