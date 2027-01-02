import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NedenAlani } from './neden-alani'

const METIN: Record<string, string> = {
  neden: 'Neden',
  'neden-yardim': 'Bu not işlem geçmişine yazılır.',
  'neden-sayac': '{n} / {m} karakter',
  'neden-zorunlu': 'Neden yazmanız gerekiyor.',
  'neden-gecersiz': 'Neden en az 3, en çok 500 karakter olmalı.',
}

afterEach(() => cleanup())

function Kapsayici({ zorunlu, hata }: { zorunlu: boolean; hata: 'zorunlu' | 'gecersiz' | null }) {
  const [deger, setDeger] = useState('')
  return <NedenAlani deger={deger} degistir={setDeger} zorunlu={zorunlu} hata={hata} metin={METIN} />
}

describe('NedenAlani', () => {
  it('etiketli çok satırlı alan; yardım ve karakter sayacı sözlük metninden', () => {
    render(<Kapsayici zorunlu={false} hata={null} />)
    const alan = screen.getByLabelText(/^Neden/)
    expect(alan.tagName).toBe('TEXTAREA')
    expect(screen.getByText('Bu not işlem geçmişine yazılır. 0 / 500 karakter')).toBeTruthy()
  })

  it('yazdıkça sayaç ilerler (kod noktası sayılır)', () => {
    render(<Kapsayici zorunlu={false} hata={null} />)
    fireEvent.change(screen.getByLabelText(/^Neden/), { target: { value: 'abc\u{1F600}' } })
    expect(screen.getByText('Bu not işlem geçmişine yazılır. 4 / 500 karakter')).toBeTruthy()
  })

  it('değer değişince değiştir çağrılır', () => {
    const degistir = vi.fn()
    render(<NedenAlani deger="" degistir={degistir} zorunlu={false} hata={null} metin={METIN} />)
    fireEvent.change(screen.getByLabelText(/^Neden/), { target: { value: 'musteri istedi' } })
    expect(degistir).toHaveBeenCalledWith('musteri istedi')
  })

  it('zorunluysa alan aria-required taşır; değilse taşımaz', () => {
    const { unmount } = render(<Kapsayici zorunlu hata={null} />)
    expect(screen.getByLabelText(/^Neden/).getAttribute('aria-required')).toBe('true')
    unmount()
    render(<Kapsayici zorunlu={false} hata={null} />)
    expect(screen.getByLabelText(/^Neden/).getAttribute('aria-required')).toBeNull()
  })

  it('hata yoksa geçersiz işareti ve hata metni yok', () => {
    render(<Kapsayici zorunlu hata={null} />)
    expect(screen.getByLabelText(/^Neden/).getAttribute('aria-invalid')).toBeNull()
    expect(screen.queryByText(METIN['neden-zorunlu'] ?? '')).toBeNull()
  })

  it.each([
    ['zorunlu', 'Neden yazmanız gerekiyor.'],
    ['gecersiz', 'Neden en az 3, en çok 500 karakter olmalı.'],
  ] as const)('hata %s: ilgili metin görünür ve alan geçersiz işaretlenir', (hata, yazi) => {
    render(<Kapsayici zorunlu hata={hata} />)
    expect(screen.getByText(yazi)).toBeTruthy()
    expect(screen.getByLabelText(/^Neden/).getAttribute('aria-invalid')).toBe('true')
  })
})
