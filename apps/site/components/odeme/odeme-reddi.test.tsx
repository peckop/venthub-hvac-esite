import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import type { Dil } from '@/lib/dil'
import { redMetniDilden } from './dilden-metin'
import { OdemeBasarisizGovdesi } from './odeme-reddi'

/**
 * URN-353 (şartname OB-0..OB-8): doğrudan adresle açılan ÖDEME BAŞARISIZ ekranı. Beklenen metinler düz yazıdır. Sade varyant (OB-9) KODLANMAZ (OPS kararı).
 */
const ADRES: Record<Dil, { odeme: string; destek: string }> = {
  tr: { odeme: '/tr/odeme', destek: '/tr/destek' },
  en: { odeme: '/en/checkout', destek: '/en/support' },
}

afterEach(() => cleanup())

describe('ödeme başarısız ekranı', () => {
  it('TR: başlık "Ödeme" + dört adım cümlesi; kart role="alert"; iki eylem ödeme sayfasına, destek destek sayfasına', () => {
    const { container } = render(<OdemeBasarisizGovdesi dil="tr" metin={redMetniDilden('tr')} adresler={ADRES.tr} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ödeme')
    expect(screen.getByText('Dört adım: teslimat, fatura, ödeme ve onay.')).toBeTruthy()
    const uyari = screen.getByRole('alert')
    expect(within(uyari).getByText('Ödeme tamamlanamadı')).toBeTruthy()
    expect(within(uyari).getByText('Ödeme kuruluşu işlemi onaylamadı; sipariş oluşmadı. Kart bilgilerini kontrol edip yeniden deneyebilir ya da başka bir ödeme yöntemi seçebilirsiniz.')).toBeTruthy()
    expect(within(uyari).getByText('Sepetiniz korunuyor. Ürünler ödeme alınınca sizin için ayrılır.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Yeniden dene' }).getAttribute('href')).toBe('/tr/odeme')
    expect(screen.getByRole('link', { name: 'Başka yöntem seç' }).getAttribute('href')).toBe('/tr/odeme')
    expect(screen.getByRole('link', { name: 'Destek' }).getAttribute('href')).toBe('/tr/destek')
    expect(within(uyari).getByText(/Sorun sürerse bize yazın; sepetiniz kaybolmaz\./)).toBeTruthy()
    expect(container.querySelector('[data-vh-odeme-basarisiz]')?.getAttribute('lang')).toBe('tr')
  })

  it('sade varyant kodlanmaz: "Tekrar dene" yok, iki eylem ve destek satırı her zaman var', () => {
    render(<OdemeBasarisizGovdesi dil="tr" metin={redMetniDilden('tr')} adresler={ADRES.tr} />)
    expect(screen.queryByText('Tekrar dene')).toBeNull()
    expect(screen.getAllByRole('link').filter((a) => a.getAttribute('href') === '/tr/odeme')).toHaveLength(2)
  })

  it('ekran sipariş numarası, tutar, kart ya da giriş kutusu taşımaz', () => {
    const { container } = render(<OdemeBasarisizGovdesi dil="tr" metin={redMetniDilden('tr')} adresler={ADRES.tr} />)
    expect(container.querySelector('input, select, textarea')).toBeNull()
    expect(container.textContent).not.toMatch(/Sipariş no|₺|IBAN/)
  })

  it('EN: başlık, kart ve düğmeler İngilizce, adresler EN', () => {
    render(<OdemeBasarisizGovdesi dil="en" metin={redMetniDilden('en')} adresler={ADRES.en} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Checkout')
    expect(screen.getByText('Payment could not be completed')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Try again' }).getAttribute('href')).toBe('/en/checkout')
    expect(screen.getByRole('link', { name: 'Choose another method' }).getAttribute('href')).toBe('/en/checkout')
    expect(screen.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe('/en/support')
    expect(screen.queryByRole('link', { name: 'Home' })).toBeNull()
  })

  it('kırıntı YOK (A-17, TASARIM hükmü: prototip OdemeBasarisiz.dc.html:12-20 konum şeridi çizmez): "Anasayfa" bağlantısı ve şerit çizilmez', () => {
    const { container } = render(<OdemeBasarisizGovdesi dil="tr" metin={redMetniDilden('tr')} adresler={ADRES.tr} />)
    expect(screen.queryByRole('link', { name: 'Anasayfa' })).toBeNull()
    expect(container.querySelector('nav')).toBeNull()
    expect(container.textContent).not.toContain('›')
  })

  it('axe: TR ve EN', async () => {
    const tr = render(<OdemeBasarisizGovdesi dil="tr" metin={redMetniDilden('tr')} adresler={ADRES.tr} />)
    expect((await axe(tr.container)).violations).toEqual([])
    tr.unmount()
    const en = render(<OdemeBasarisizGovdesi dil="en" metin={redMetniDilden('en')} adresler={ADRES.en} />)
    expect((await axe(en.container)).violations).toEqual([])
  })
})
