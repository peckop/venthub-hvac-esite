import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PlanSayfaKabi, TELEFON_BASLIK } from './plan-sayfa-kabi'

const genislik = (px: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })

afterEach(() => {
  cleanup()
  genislik(1024)
})

describe('PlanSayfaKabi (TSR-285 düzeltme)', () => {
  it.each([1366, 375])('%s px: başlık işareti her zaman yazılır (JS karardan bağımsız, hidrasyon uyuşmazlığı yok) ve h1 tektir', (px) => {
    genislik(px)
    const { container } = render(<PlanSayfaKabi baslik="Planlanan sayfalar" alt="Alt">gövde</PlanSayfaKabi>)
    expect(container.querySelector('main[data-gf-kabuk] [data-panel-sayfa-ust] h1')?.textContent).toBe('Planlanan sayfalar')
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })

  it('masaüstü yan boşluk 24, telefon 16; alt boşluk 40', () => {
    genislik(1366)
    const masa = render(<PlanSayfaKabi baslik="B">x</PlanSayfaKabi>).container.querySelector('main')
    expect(masa?.style.padding).toBe('0 var(--bosluk-24) var(--bosluk-40)')
    cleanup()
    genislik(375)
    const tel = render(<PlanSayfaKabi baslik="B">x</PlanSayfaKabi>).container.querySelector('main')
    expect(tel?.style.padding).toBe('0 var(--bosluk-16) var(--bosluk-40)')
  })

  it('telefon medya kuralı 767 px altında 24 px başlığı geri verir ve belgede bulunur', () => {
    const { container } = render(<PlanSayfaKabi baslik="B">x</PlanSayfaKabi>)
    expect(container.querySelector('style')?.textContent).toBe(TELEFON_BASLIK)
    expect(TELEFON_BASLIK).toMatch(/max-width: 767px/)
    // `--size-h1` (her iki panel kapsamında 24); `--size-h1-mobil` panel kapsamında vitrin :root değerine (26) düşer.
    expect(TELEFON_BASLIK).toMatch(/font-size:var\(--size-h1\)!important/)
    expect(TELEFON_BASLIK).not.toMatch(/size-h1-mobil/)
  })
})
