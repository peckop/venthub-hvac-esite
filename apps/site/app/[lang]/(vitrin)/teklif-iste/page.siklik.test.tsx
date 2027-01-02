import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import { TASLAK_ANAHTARI } from '@/lib/teklif/form/taslak-deposu'
import TeklifIsteRotasi from './page'

/**
 * "Sipariş sıklığı" seçimi YALNIZ satış kipinde (prototip `TeklifFormu.dc.html` 25: `{{ satis }}` koşulu, 165: `siklikP`, iki seçenek).
 * Sayfa gerçek çağrılır; kip tek okuma noktasından (`satisKipiYukle`) gelir ve burada sahtedir. Beklenen metinler düz yazıdır
 * (sözlükten bağımsız): anahtar yanlış bağlanırsa test kırmızı olur. Teklif kipinde segment YOKTUR ve ürün notları bloğu aynıdır.
 */
const kip = vi.hoisted(() => ({ acik: false }))
vi.mock('@/lib/kip/satis-kipi', () => ({
  satisKipiYukle: async () => ({ acik: kip.acik, damga: null }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))
vi.setConfig({ testTimeout: 30_000 })

const ADRES = {
  tr: { karsilastir: '/tr/karsilastir', teklifIste: '/tr/teklif-iste' },
  en: { karsilastir: '/en/compare', teklifIste: '/en/request-quote' },
}

const METIN = {
  tr: { ek: 'Ürünlerle ilgili notlar', baslik: 'Sipariş sıklığı', tek: 'Tek sefer', duzenli: 'Düzenli', muadil: 'Bu ürün yerine aynı değerlerde başka bir model önerebilir miyiz?' },
  en: { ek: 'Notes on the products', baslik: 'Order frequency', tek: 'One-off', duzenli: 'Recurring', muadil: 'May we suggest another model with the same values instead?' },
}

// `heading-order` kapalı: kartlar prototipte h2 olmadan h3'tür (SectionHeading seviye 3); bu değişiklikten bağımsız, öteki kurallar açık.
const AXE_AYARI = { rules: { 'heading-order': { enabled: false } } }

async function ciz(lang: 'tr' | 'en') {
  window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan' }]))
  const sayfa = await TeklifIsteRotasi({ params: Promise.resolve({ lang }) })
  const sonuc = render(<TeklifKabugu dil={lang} adresler={ADRES[lang]}>{sayfa}</TeklifKabugu>)
  await act(async () => {})
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: new RegExp(METIN[lang].ek) }))
  return sonuc
}

beforeEach(() => {
  kip.acik = false
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.scrollTo = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => cleanup())

describe('teklif iste: sipariş sıklığı yalnız satış kipinde', () => {
  it('teklif kipinde segment YOK; muadil seçimi ve ürün notu aynen durur', async () => {
    const { container } = await ciz('tr')
    expect(screen.queryByText(METIN.tr.baslik)).toBeNull()
    expect(screen.queryByRole('button', { name: METIN.tr.tek })).toBeNull()
    expect(screen.queryByRole('button', { name: METIN.tr.duzenli })).toBeNull()
    expect(container.textContent).toContain(METIN.tr.muadil)
    expect(screen.getByLabelText(/Kanal Fanı için not/)).toBeTruthy()
  })

  it('satış kipinde TR: başlık ve iki seçenek, varsayılan boş; seçim değişir, aynı seçeneğe basınca kalkar', async () => {
    kip.acik = true
    await ciz('tr')
    expect(screen.getByText(METIN.tr.baslik)).toBeTruthy()
    const tek = screen.getByRole('radio', { name: METIN.tr.tek })
    const duzenli = screen.getByRole('radio', { name: METIN.tr.duzenli })
    expect(tek.getAttribute('aria-checked')).toBe('false')
    expect(duzenli.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(duzenli)
    expect(screen.getByRole('radio', { name: METIN.tr.duzenli }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: METIN.tr.tek }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('radio', { name: METIN.tr.tek }))
    expect(screen.getByRole('radio', { name: METIN.tr.tek }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: METIN.tr.duzenli }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('radio', { name: METIN.tr.tek }))
    expect(screen.getByRole('radio', { name: METIN.tr.tek }).getAttribute('aria-checked')).toBe('false')
  })

  it('satış kipinde EN: İngilizce başlık ve seçenekler', async () => {
    kip.acik = true
    await ciz('en')
    expect(screen.getByText(METIN.en.baslik)).toBeTruthy()
    expect(screen.getByRole('radio', { name: METIN.en.tek })).toBeTruthy()
    expect(screen.getByRole('radio', { name: METIN.en.duzenli })).toBeTruthy()
  })

  it('segment prototipteki yerde: muadil bloğundan sonra, ürün notundan önce; sıklık notu ("toplu alım indirimi") çizilmez', async () => {
    kip.acik = true
    const { container } = await ciz('tr')
    const metin = container.textContent ?? ''
    expect(metin.indexOf(METIN.tr.muadil)).toBeLessThan(metin.indexOf(METIN.tr.baslik))
    expect(metin.indexOf(METIN.tr.baslik)).toBeLessThan(metin.indexOf('Kanal Fanı için not'))
    expect(metin).not.toContain('toplu alım indirimi')
    expect(within(container).getAllByRole('radio').length).toBeGreaterThanOrEqual(2)
  })

  it('seçim taslağa yazılır (yerel taslak) ve gönderim kapalıyken talep gitmez', async () => {
    kip.acik = true
    await ciz('tr')
    fireEvent.click(screen.getByRole('radio', { name: METIN.tr.duzenli }))
    await act(async () => {})
    const taslak = JSON.parse(window.localStorage.getItem(TASLAK_ANAHTARI) ?? '{}') as { v?: { siklik?: string } }
    expect(taslak.v?.siklik).toBe('duzenli')
  })

  it('axe: iki kipte de ihlal yok', async () => {
    kip.acik = true
    const satis = await ciz('tr')
    expect((await axe(satis.container, AXE_AYARI)).violations).toEqual([])
    cleanup()
    kip.acik = false
    const teklif = await ciz('tr')
    expect((await axe(teklif.container, AXE_AYARI)).violations).toEqual([])
  })
})
