import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { YeniTeklifVerisi } from '@/lib/panel/teklifler/yeni-veri'
import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'

import { YeniTeklif } from './yeni-teklif'

/** Yeni teklif tasarım kabul ölçümü farkları (STS-169, prototip `PanelTeklif.dc.html` tur=teklif): F3, F4, F5, F6, F15, F16. */
const T = yeniTeklifMetniDilden('tr')
const M = (a: string): string => T[a] ?? ''
const CARI = '11111111-1111-4111-8111-111111111111'
const BEN = '55555555-5555-4555-8555-555555555555'

function veri(): YeniTeklifVerisi {
  return {
    cariler: { durum: 'tamam', veri: [{ id: CARI, kod: 'C-1', unvan: 'Deneme Mekanik', para: 'TRY', uyari: null }] },
    projeler: { durum: 'tamam', veri: [] },
    kurlar: { durum: 'tamam', veri: { USD: 40, EUR: null } },
    adaylar: { durum: 'tamam', adaylar: [{ id: BEN, ad: 'Ben' }] },
    kullanici: { id: BEN, ad: 'Ben', yonetici: false, maliyetYetkisi: false },
    bugun: '2026-12-31',
  }
}

const genislik = (g: number): void => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: g })
}

afterEach(() => {
  cleanup()
})

describe('yeni teklif kabul farkları: masaüstü', () => {
  beforeEach(() => genislik(1366))

  it('F3: Geçerlilik etiketinde zorunlu işareti (kırmızı *) yoktur', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    await screen.findByText(M('ta.gecerlilik'))
    const alan = container.querySelector('[data-gec-tarih]')
    expect(alan).not.toBeNull()
    expect(alan?.textContent ?? '').not.toContain('*')
  })

  it('F4/F6: Bilgi kutusu sarmalayıcısı satır aralığı vermez (başlık 18 InfoBox kalıbından gelir; "Cari kartı" düğmesine sızmaz)', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    await screen.findByText(M('tk.kk-baslik'))
    const sarmal = container.querySelector<HTMLElement>('[data-yeni-bilgi]')
    expect(sarmal).not.toBeNull()
    expect(sarmal?.style.lineHeight).toBe('')
    expect(sarmal?.style.getPropertyValue('--kontrol-32')).not.toBe('')
  })

  it('F24: "Yeni kayıt · kaydedilmedi" satırı içeriğin hemen altındadır (içerik sarmalayıcısı büyümez)', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    await screen.findByText(M('tk.kk-baslik'))
    const durum = container.querySelector<HTMLElement>('[data-yeni-kayit-durumu]')
    const onceki = durum?.previousElementSibling as HTMLElement | null
    expect(onceki?.querySelector('[data-yeni-bilgi]')).not.toBeNull()
    expect(onceki?.style.flexGrow).toBe('0')
  })

  it('F12: para birimi seçeneği prototipteki gibi "TL (₺) · Kur …" yazar', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    await screen.findByText(M('tk.a-para'))
    expect(container.textContent).toContain('TL (₺)')
  })

  it('F5: "Müşteri seçilmedi" ve "Belgede satır yok" düz metindir, düğme değildir', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const kart = await waitForKart(container, 'siradaki')
    expect(within(kart).getByText(M('tk.kt-satir'))).toBeTruthy()
    expect(within(kart).queryByRole('button', { name: new RegExp(M('tk.kt-satir')) })).toBeNull()
    expect(within(kart).queryByRole('button', { name: /seçilmedi|eklenmedi|yok/i })).toBeNull()
  })

  it('F6: cari seçilmemişken kart başlığı "Müşteri özeti", seçilince firma adıdır', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const kart = await waitForKart(container, 'musteri')
    expect(within(kart).getByText(M('tk.km-baslik'))).toBeTruthy()
    const kutu = screen.getAllByRole('combobox').find((k) => k.tagName === 'INPUT')
    expect(kutu).toBeDefined()
    if (kutu === undefined) return
    fireEvent.click(kutu)
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    fireEvent.keyDown(kutu, { key: 'Enter' })
    const dolu = await waitForKart(container, 'musteri')
    expect(within(dolu).queryByText(M('tk.km-baslik'))).toBeNull()
    expect(dolu.querySelector('[data-bilgi-baslik]')?.textContent ?? '').toContain('Deneme Mekanik')
  })

  it('F6: dolu müşteri kartında "Cari kartı →" bağlantısı çizilir, cari adresi verilmemişse çizilmez', async () => {
    const sec = (container: HTMLElement): void => {
      const kutu = screen.getAllByRole('combobox').find((k) => k.tagName === 'INPUT')
      expect(kutu).toBeDefined()
      if (kutu === undefined) return
      fireEvent.click(kutu)
      fireEvent.keyDown(kutu, { key: 'ArrowDown' })
      fireEvent.keyDown(kutu, { key: 'Enter' })
      expect(container).toBeTruthy()
    }
    const ilk = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" cariAdresi="/tr/panel/cariler" />)
    await waitForKart(ilk.container, 'musteri')
    sec(ilk.container)
    const dolu = await waitForKart(ilk.container, 'musteri')
    expect(within(dolu).getByText(`${M('tk.g-cari')} \u2192`)).toBeTruthy()
    ilk.unmount()
    const ikinci = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    await waitForKart(ikinci.container, 'musteri')
    sec(ikinci.container)
    const yok = await waitForKart(ikinci.container, 'musteri')
    expect(within(yok).queryByText(`${M('tk.g-cari')} \u2192`)).toBeNull()
  })

  it('F22: cari seçiliyken Müşteri kartında yalnız Risk · Açık teklif (Kazanma oranı ve Vadesi geçen çizilmez); seçilmemişken Vadesi geçen yer tutucudur', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const bos = await waitForKart(container, 'musteri')
    expect(within(bos).getByText(M('tk.km-gecen'))).toBeTruthy()
    const kutu = screen.getAllByRole('combobox').find((k) => k.tagName === 'INPUT')
    expect(kutu).toBeDefined()
    if (kutu === undefined) return
    fireEvent.click(kutu)
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    fireEvent.keyDown(kutu, { key: 'Enter' })
    const dolu = await waitForKart(container, 'musteri')
    expect(within(dolu).queryByText(/Kazanma/)).toBeNull()
    expect(within(dolu).queryByText(M('tk.km-gecen'))).toBeNull()
    expect(within(dolu).getByText(M('tk.km-risk'))).toBeTruthy()
    expect(within(dolu).getByText(M('tk.km-acik'))).toBeTruthy()
  })
})

describe('yeni teklif kabul farkları: 375', () => {
  beforeEach(() => genislik(375))

  it('F15: müşteri kartı etiketi 600, F16: etkin sekme dolgusu --p2-tint', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const kart = await waitFor(() => container.querySelector<HTMLElement>('[data-yeni-musteri-karti]'))
    const etiket = kart.querySelector('small')
    expect(etiket?.style.fontWeight).toBe('600')
    const sekme = screen.getAllByRole('tab').find((s) => s.getAttribute('aria-selected') === 'true')
    expect(sekme?.style.background).toContain('--p2-tint')
    expect(sekme?.style.background).not.toContain('--surface-inset')
  })

  it('F17: alt çubuktaki ⋯ düğmesi gövde metni rengindedir (prototip rgb(51,51,51), güçlü metin değil)', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const dugme = await waitFor(() => container.querySelector<HTMLElement>('[data-yeni-diger-menu]'))
    expect(dugme.style.color).toContain('--text-body')
    expect(dugme.style.color).not.toContain('--text-strong')
  })

  it('F21: müşteri kartı kenarı --border-row, köşe 5 (10/2), kart adı --size-caption ve --text-muted', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const kart = await waitFor(() => container.querySelector<HTMLElement>('[data-yeni-musteri-karti]'))
    expect(kart.style.border).toContain('--border-row')
    expect(kart.style.border).not.toContain('--border-hairline')
    expect(kart.style.borderRadius).toBe('calc(var(--bosluk-10) / 2)')
    const ad = kart.querySelector('b')
    expect(ad?.style.fontSize).toBe('var(--size-caption)')
    expect(ad?.style.color).toContain('--text-muted')
  })

  it('F5 telefon: eksik satırları düğme kalır (telefon düzeni değişmedi)', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const kart = await waitForKart(container, 'siradaki')
    expect(within(kart).getAllByRole('button').length).toBeGreaterThan(0)
  })
})

async function waitFor<T>(oku: () => T | null): Promise<T> {
  for (let i = 0; i < 60; i += 1) {
    const d = oku()
    if (d !== null) return d
    await new Promise((r) => setTimeout(r, 25))
  }
  throw new Error('öğe çizilmedi')
}

async function waitForKart(container: HTMLElement, id: string): Promise<HTMLElement> {
  return waitFor(() => container.querySelector<HTMLElement>(`[data-bilgi-kart="${id}"]`))
}
