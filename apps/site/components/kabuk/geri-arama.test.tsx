import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GERI_ARAMA_OLAYI, GeriArama, telefonGecerliMi } from './geri-arama'

/** TSR-155 (IL-8): geri arama paneli. Metinler `bant.metin` biçiminde elle verilir; gönderim kapalıdır (STS-45). */
const METIN = {
  'ds.beni-arayin': 'Beni arayın',
  'ds.geri-arama-not': 'Numaranızı bırakın; uzmanımız sizi arasın. Arama ücreti size yansımaz.',
  'ds.geri-arama-zaman': 'Ne zaman arayalım?',
  'ds.geri-arama-simdi': 'Hemen',
  'ds.geri-arama-ogleden-sonra': 'Öğleden sonra',
  'ds.geri-arama-yarin': 'Yarın',
  'ds.teklif-telefon-ph': '05XX XXX XX XX',
  'ds.teklif-telefon-hata': 'Telefon numarası hatalı; ör. 05XX XXX XX XX ya da +90 5XX XXX XX XX',
  'tx.e_telefonN': 'Telefon',
  'geriarama.kapali': 'Gönderim henüz açık değil',
  't.kapat': 'Kapat',
}

const ac = () => act(() => void window.dispatchEvent(new Event(GERI_ARAMA_OLAYI)))

beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }))
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('geri arama paneli', () => {
  it('olay gelmeden çizilmez; olay gelince başlık, not, telefon alanı ve üç zaman seçeneğiyle açılır', () => {
    render(<GeriArama metin={METIN} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    ac()
    expect(screen.getByText('Beni arayın', { selector: 'span' })).toBeTruthy()
    expect(screen.getByText(METIN['ds.geri-arama-not'])).toBeTruthy()
    expect(screen.getByLabelText(/Telefon/)).toBeTruthy()
    expect(screen.getByText('Hemen')).toBeTruthy()
    expect(screen.getByText('Öğleden sonra')).toBeTruthy()
    expect(screen.getByText('Yarın')).toBeTruthy()
  })

  it('gönder düğmesi "Gönderim henüz açık değil" der ve devre dışıdır; talep alındı ekranı ve yerel kayıt yok', () => {
    render(<GeriArama metin={METIN} />)
    ac()
    const dugme = screen.getByRole('button', { name: 'Gönderim henüz açık değil' }) as HTMLButtonElement
    expect(dugme.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText(/Telefon/), { target: { value: '0555 123 45 67' } })
    fireEvent.submit(dugme.closest('form') as HTMLFormElement)
    expect(screen.queryByText(/Talebiniz alındı/)).toBeNull()
    expect(localStorage.getItem('vh-geri-arama')).toBeNull()
  })

  it('hatalı numara alandan çıkınca hata verir, doğru numara vermez', () => {
    render(<GeriArama metin={METIN} />)
    ac()
    const alan = screen.getByLabelText(/Telefon/)
    fireEvent.change(alan, { target: { value: '123' } })
    fireEvent.blur(alan)
    expect(screen.getByText(METIN['ds.teklif-telefon-hata'])).toBeTruthy()
    fireEvent.change(alan, { target: { value: '+90 555 123 45 67' } })
    expect(screen.queryByText(METIN['ds.teklif-telefon-hata'])).toBeNull()
  })

  it('numara kuralı prototipteki: ayraçlar atılır, en az 10 rakam, başta isteğe bağlı +', () => {
    expect(telefonGecerliMi('0555 123 45 67')).toBe(true)
    expect(telefonGecerliMi('+90 (555) 123-45-67')).toBe(true)
    expect(telefonGecerliMi('555 123')).toBe(false)
    expect(telefonGecerliMi('abcdefghijk')).toBe(false)
  })

  it('açılışta alan boş ve zaman "Hemen"; kapatınca panel kalkar', () => {
    render(<GeriArama metin={METIN} />)
    ac()
    expect((screen.getByLabelText(/Telefon/) as HTMLInputElement).value).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }))
    expect(screen.queryByText(METIN['ds.geri-arama-not'])).toBeNull()
  })
})
