import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { sozluk } from '@/i18n'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import { TASLAK_ANAHTARI, TASLAK_OTURUM_ANAHTARI } from '@/lib/teklif/form/taslak-deposu'
import { TEKLIF_FORMU_ANAHTARLARI } from '@/lib/teklif/form/anahtarlar'
import { TeklifFormu, type TeklifFormuGirdisi } from './teklif-formu'

/**
 * STS-54: form `talepNo` durumunda formun YERİNE "Talebiniz alındı" ekranını çizer (TT-1). Gönderim kapalı olduğundan canlıda
 * talep numarası hiç gelmez; `ilkTalepNo` o durumu ölçülebilir kılar (gönderim bağlanınca aynı çizim çalışır).
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))
vi.setConfig({ testTimeout: 30_000 })

function metinKur(dil: 'tr' | 'en'): Record<string, string> {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of TEKLIF_FORMU_ANAHTARLARI) metin[anahtar] = s[anahtar] ?? ''
  return metin
}

function girdi(ek: Partial<TeklifFormuGirdisi> = {}): TeklifFormuGirdisi {
  return {
    dil: 'TR',
    metin: metinKur('tr'),
    adresler: { urunler: '/tr/urunler', secici: '/tr/hesapla', kvkk: '/tr/kvkk', anasayfa: '/tr', hesapOlustur: '/tr/auth/register' },
    yolSimgeleri: { a: null, b: null },
    gonderimAcik: false,
    ...ek,
  }
}

async function ciz(g: TeklifFormuGirdisi) {
  const sonuc = render(
    <TeklifKabugu dil={g.dil === 'EN' ? 'en' : 'tr'} adresler={{ karsilastir: '/tr/karsilastir', teklifIste: '/tr/teklif-iste' }}>
      <TeklifFormu {...g} />
    </TeklifKabugu>,
  )
  await act(async () => {})
  await act(async () => {})
  return sonuc
}

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.scrollTo = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => cleanup())

describe('form: talep numarası gelince "Talebiniz alındı" ekranı (STS-54)', () => {
  it('talepNo yokken form çizilir, alındı ekranı çizilmez (gönderim kapalı hâli)', async () => {
    await ciz(girdi())
    expect(screen.getByRole('button', { name: 'Teklif talebini gönder' })).toBeTruthy()
    expect(screen.queryByText('Talebiniz alındı.')).toBeNull()
    expect(screen.queryByText('Sırada ne var?')).toBeNull()
  })

  it('talepNo varken form gider, ekran gelir; tek h1 (TT-1, TT-37)', async () => {
    await ciz(girdi({ ilkTalepNo: 'TLP-7421' }))
    expect(screen.queryByRole('button', { name: 'Teklif talebini gönder' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 1, name: 'Teklif talebi' })).toBeNull()
    expect(screen.getAllByRole('heading', { level: 1 }).length).toBe(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Talebiniz alındı.' })).toBeTruthy()
    expect(screen.getByText('TLP-7421')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ürünlere dön' }).getAttribute('href')).toBe('/tr/urunler')
    expect(screen.getByRole('link', { name: 'Ana sayfaya dön' }).getAttribute('href')).toBe('/tr')
  })

  it('TT-30/37: alındı ekranına geçince odak h1\'e gider ve görünmez canlı bölge "Talebiniz alındı." duyurur', async () => {
    await ciz(girdi({ ilkTalepNo: 'TLP-7421' }))
    const baslik = screen.getByRole('heading', { level: 1, name: 'Talebiniz alındı.' })
    expect(document.activeElement).toBe(baslik)
    expect(baslik.getAttribute('tabindex')).toBe('-1')
    const durum = screen.getByRole('status')
    expect(durum.getAttribute('aria-live')).toBe('polite')
    expect(durum.textContent).toBe('Talebiniz alındı.')
  })

  it('formdaki geçerli e-posta bilgi satırına girer; taslak depolaması temizlenir ve yeniden yazılmaz (TT-14, TT-30)', async () => {
    window.sessionStorage.setItem(TASLAK_OTURUM_ANAHTARI, JSON.stringify({ ad: 'Ayşe Yılmaz', eposta: 'ayse@firma.com.tr' }))
    window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { yol: 'b', uygulama: 'Otel mutfağı egzozu' } }))
    await ciz(girdi({ ilkTalepNo: 'TLP-7421' }))
    expect(screen.getByText('Teklif ayse@firma.com.tr adresine gönderilir.')).toBeTruthy()
    expect(window.localStorage.getItem(TASLAK_ANAHTARI)).toBeNull()
    expect(window.sessionStorage.getItem(TASLAK_OTURUM_ANAHTARI)).toBeNull()
  })

  it('e-posta boşken satır yok; ürün listesi doluysa özet kartı "Talebinizdeki ürünler" ve toplam ile gelir (TT-21..26)', async () => {
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: null }]))
    const { container } = await ciz(girdi({ ilkTalepNo: 'TLP-7421' }))
    expect(container.textContent ?? '').not.toContain('adresine gönderilir')
    expect(screen.getByText('Talebinizdeki ürünler')).toBeTruthy()
    expect(screen.getByText('Kanal Fanı')).toBeTruthy()
    expect(screen.getByText('× 2')).toBeTruthy()
    expect(screen.getByText('1 ürün · 2 adet')).toBeTruthy()
  })

  it('hesap önerisi: oturum bilgisi verilmedikçe çizilmez; oturumsuz verilince çizilir (TT-29)', async () => {
    await ciz(girdi({ ilkTalepNo: 'TLP-7421' }))
    expect(screen.queryByText('Talebinizi izleyin')).toBeNull()
    cleanup()
    await ciz(girdi({ ilkTalepNo: 'TLP-7421', oturumsuz: true }))
    expect(screen.getByText('Talebinizi izleyin')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hesap oluşturun' })).toBeTruthy()
  })

  it('İngilizce ekran ve axe 0 ihlal', async () => {
    const { container } = await ciz(girdi({ dil: 'EN', metin: metinKur('en'), ilkTalepNo: 'TLP-7421', oturumsuz: true, adresler: { urunler: '/en/products', secici: null, kvkk: null, anasayfa: '/en', hesapOlustur: '/en/auth/register' } }))
    expect(screen.getByRole('heading', { level: 1, name: 'Your request has been received.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to products' }).getAttribute('href')).toBe('/en/products')
    expect((await axe(container)).violations).toEqual([])
  })
})
