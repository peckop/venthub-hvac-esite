import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const yol = vi.hoisted(() => ({ deger: '/tr/hesapla' as string | null }))
const gecis = vi.hoisted(() => vi.fn())

vi.mock('next/navigation', () => ({ usePathname: () => yol.deger }))
vi.mock('./dil-gecisi', () => ({ esDilaGit: gecis }))

import { AltBantDil } from './alt-bant-dil'

afterEach(() => {
  cleanup()
  gecis.mockReset()
  yol.deger = '/tr/hesapla'
})

/** ALT-491: alt bilgideki TR/EN bağlantısı yalnız ana sayfaya değil sayfanın eşlenik adresine gider (üst bandın tam menüsüyle aynı işlev). */
describe('AltBantDil (alt bilgi dil grubu)', () => {
  it('sunucu çıktısı dilin ana sayfasına giden düz bağlantıdır; etkin dil işaretli', () => {
    render(<AltBantDil etiket="Dil" dil="TR" />)
    expect(screen.getByRole('link', { name: 'EN' }).getAttribute('href')).toBe('/en')
    expect(screen.getByRole('link', { name: 'TR' }).getAttribute('aria-current')).toBe('true')
  })

  it('EN tıklanınca sayfanın eşlenik adresine gider (yol ve hedef dil işleve verilir), tarayıcı gezintisi durdurulur', () => {
    render(<AltBantDil etiket="Dil" dil="TR" />)
    const tikla = fireEvent.click(screen.getByRole('link', { name: 'EN' }))
    expect(tikla).toBe(false) // preventDefault çağrıldı
    expect(gecis).toHaveBeenCalledWith('/tr/hesapla', 'en')
  })

  it('TR sayfasından TR tıklanınca (etkin dil) ve değiştirici tuşlarla tarayıcıya bırakılır', () => {
    render(<AltBantDil etiket="Dil" dil="TR" />)
    expect(fireEvent.click(screen.getByRole('link', { name: 'TR' }))).toBe(true)
    expect(fireEvent.click(screen.getByRole('link', { name: 'EN' }), { ctrlKey: true })).toBe(true)
    expect(fireEvent.click(screen.getByRole('link', { name: 'EN' }), { metaKey: true })).toBe(true)
    expect(gecis).not.toHaveBeenCalled()
  })

  it('EN sayfasında TR tıklanınca hedef dil tr', () => {
    yol.deger = '/en/calculate'
    render(<AltBantDil etiket="Dil" dil="EN" />)
    fireEvent.click(screen.getByRole('link', { name: 'TR' }))
    expect(gecis).toHaveBeenCalledWith('/en/calculate', 'tr')
  })
})
