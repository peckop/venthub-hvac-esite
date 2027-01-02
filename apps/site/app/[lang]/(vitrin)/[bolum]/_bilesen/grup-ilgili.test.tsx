import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { GrupIlgili } from './grup-ilgili'

afterEach(cleanup)

const TURLER = [
  { kod: 'single-room-hrv', slug: 'tek-oda-isi-geri-kazanim-cihazlari', ad: 'Tek Oda Isı Geri Kazanım Cihazları', modelSayisi: 8, href: '/tr/urunler/vortice-vort-mono' },
  { kod: 'dehumidifiers', slug: 'nem-alma-cihazlari', ad: 'Nem Alma Cihazları', modelSayisi: 3, href: '/tr/urunler/vortice-deumido-nem-alma-cihazlari' },
]

function ciz(mobil: boolean) {
  return render(
    <OlcuBaglam.Provider value={mobil}>
      <GrupIlgili dil="tr" baslik="İlgili ürün türleri" alt="Başka gruplarda duran türler." turler={TURLER} metin={{}} />
    </OlcuBaglam.Provider>,
  )
}

/** GR-53: prototip telefonda iki ilgili tür kartını yan yana (2 sütun, 10 px aralık) dizer; masaüstünde tür kartı ızgarasıdır. */
describe('GrupIlgili ızgarası (GR-53)', () => {
  it('telefonda 2 sütun ve dar aralık', () => {
    const { container } = ciz(true)
    const izgara = container.querySelector<HTMLElement>('[data-vh-izgara]')
    expect(izgara?.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))')
    expect(izgara?.style.gap).toBe('var(--bosluk-10)')
  })

  it('masaüstünde tür kartı ızgarası', () => {
    const { container } = ciz(false)
    const izgara = container.querySelector<HTMLElement>('[data-vh-izgara]')
    expect(izgara?.style.gridTemplateColumns).toBe('var(--izgara-kategori)')
    expect(izgara?.style.gap).toBe('var(--bosluk-16)')
  })

  it('kartlar seri sayfasına gider', () => {
    const { container } = ciz(false)
    expect([...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/tr/urunler/vortice-vort-mono', '/tr/urunler/vortice-deumido-nem-alma-cihazlari'])
  })
})
