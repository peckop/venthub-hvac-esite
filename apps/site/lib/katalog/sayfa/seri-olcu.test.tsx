import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { SeriOlcu, type SeriOlcuMetni } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/seri-olcu'
import { olcuCizimiOku } from './olcu-cizimi'

afterEach(cleanup)

const METIN: SeriOlcuMetni = { harfler: 'Ölçü harfleri', not: 'Ölçüler mm.', veriYok: 'veri yok', secili: 'seçili', cizimAlt: 'Ölçü çizimi', konumYok: 'konum yok', cizimdeYok: 'çizimde yok' }

const OLCU = olcuCizimiOku({
  harf: ['A', 'B'],
  olcu: { 'VRT-1': { A: 156, B: 23.5 }, 'VRT-2': { A: 200 }, 'VRT-3': { A: 210, B: 'M12' } },
  cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: [], konum: { A: [0.5, 0.25], B: 'çizimde yok' } }],
  kaynak: { belge: 'Katalog 2024', sayfa: '59' },
})

function ciz() {
  if (OLCU === null) throw new Error('ham geçerli')
  return render(<SeriOlcu olcu={OLCU} metin={METIN} dil="tr" />)
}

describe('SeriOlcu', () => {
  it('çizim bağlantısı ve harf satırları çizilir; eksik değer "veri yok"', () => {
    ciz()
    expect(document.querySelector('[data-olcu-cizim]')?.getAttribute('href')).toBe('https://medya.example/olcu/a.png')
    expect(screen.getAllByText('veri yok').length).toBeGreaterThan(0)
    expect(screen.getAllByText('23,5').length).toBeGreaterThan(0)
    expect(screen.getAllByText('M12').length).toBeGreaterThan(0)
  })

  it('harf çipine basınca yalnız o harfin satırı kalır; tekrar basınca hepsi döner', () => {
    ciz()
    const grup = screen.getByRole('group', { name: 'Ölçü harfleri' })
    const b = Array.from(grup.querySelectorAll('button')).find((d) => d.textContent?.includes('B'))
    if (b === undefined) throw new Error('B çipi yok')
    fireEvent.click(b)
    expect(screen.getByText('çizimde yok')).toBeTruthy()
    expect(document.querySelector('[data-olcu-halka]')).toBeNull()
    expect(screen.queryAllByText('156').length).toBe(0)
    expect(screen.getAllByText('23,5').length).toBeGreaterThan(0)
    fireEvent.click(b)
    expect(screen.getAllByText('156').length).toBeGreaterThan(0)
  })

  it('konumu bilinen harf seçilince çizimde halka çıkar, uyarı metni çıkmaz', () => {
    ciz()
    const a = Array.from(screen.getByRole('group', { name: 'Ölçü harfleri' }).querySelectorAll('button')).find((d) => d.textContent?.includes('A'))
    if (a === undefined) throw new Error('A çipi yok')
    fireEvent.click(a)
    expect(document.querySelectorAll('[data-olcu-halka]')).toHaveLength(1)
    expect(screen.queryByText('konum yok')).toBeNull()
  })
})
