import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { urunKartiMetniDilden } from '@/app/[lang]/(panel)/panel/urunler/[kod]/metin-dilden'
import type { KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'

import { AltKutular, YeniSeriBlogu } from './kart-sekme-govdeleri'

/** URN-404 3/5: "Birlikte kullanılan ürünler" ek kutusu (G-54..G-61) ve "+ Yeni seri" bloğu (X1, X2). Ağ yok. */
const metin = urunKartiMetniDilden('tr')
const HAD = 'Henüz açık değil'

const iliski: KartIliskiOkuma = {
  durum: 'tamam',
  satirlar: [
    { kod: 'AKS-1', adTr: 'Klape bir', adEn: 'Damper one', tur: 'aksesuar', sira: 0 },
    { kod: 'YDK-2', adTr: null, adEn: null, tur: 'yedek', sira: 1 },
    { kod: 'KMD-2', adTr: 'Uyumsuz ürün', adEn: null, tur: 'uyumsuz', sira: 2 },
  ],
}

afterEach(() => cleanup())

describe('Birlikte kullanılan ürünler (G-54..G-61)', () => {
  it('her satır tek bağlantıdır: ad, tür, stok, fiyat dört hücre; stok ve fiyat okunmadığından "–"; ayrı Aç bağlantısı ve kod sütunu yok', () => {
    render(<AltKutular iliski={iliski} metin={metin} dil="tr" />)
    const satirlar = [...document.querySelectorAll('[data-ilgili-satir]')] as HTMLAnchorElement[]
    expect(satirlar.map((a) => a.getAttribute('data-ilgili-satir'))).toEqual(['AKS-1', 'YDK-2'])
    for (const a of satirlar) {
      expect(a.tagName).toBe('A')
      expect(a.children).toHaveLength(4)
    }
    const hucreler = (a: Element | null | undefined): (string | null)[] => [...(a?.children ?? [])].map((c) => c.textContent)
    expect(hucreler(satirlar[0])).toEqual(['Klape bir', 'Aksesuar', '–', '–'])
    expect(satirlar[0]?.getAttribute('href') ?? '').toContain('AKS-1')
    // adı olmayan ilişkide ad yerine kod yazılır (şablon: `ad || kod`)
    expect(hucreler(satirlar[1])[0]).toBe('YDK-2')
    expect(screen.queryByRole('link', { name: /^Aç/ })).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('EN dilinde ad İngilizce okunur, tür etiketi sözlükten', () => {
    render(<AltKutular iliski={iliski} metin={urunKartiMetniDilden('en')} dil="en" />)
    expect(document.querySelector('[data-ilgili-satir="AKS-1"]')?.children[0]?.textContent).toBe('Damper one')
  })

  it('başlık kartın içindeki kutu başlığıdır (K-6 prototip kusuru taşınmaz: kutu başlığı 16/700 SectionHeading); "Uyumsuz" satırı çizilmez', () => {
    render(<AltKutular iliski={iliski} metin={metin} dil="tr" />)
    const kutu = document.querySelector('[data-alt-kutu="ilgili"]') as HTMLElement
    expect(within(kutu).getByRole('heading', { name: 'Birlikte kullanılan ürünler' })).toBeTruthy()
    expect(kutu.textContent).not.toContain('Uyumsuz ürün')
  })

  it('okunamadı ve yetkisiz hata olarak çizilir; kayıt yok kutuyu hiç çizmez', () => {
    render(<AltKutular iliski={{ durum: 'olculemedi' }} metin={metin} dil="tr" />)
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
    cleanup()
    render(<AltKutular iliski={{ durum: 'bos' }} metin={metin} dil="tr" />)
    expect(document.querySelector('[data-alt-kutular]')).toBeNull()
  })
})

describe('"+ Yeni seri" bloğu (X1) ve "+ Yeni marka" (X2)', () => {
  it('X1: Yeni seri adı*, Tür*, Marka (isteğe bağlı), Seri tanıtımı, Seri kapak fotoğrafı sırasıyla; hiçbiri yazılamaz', () => {
    render(<YeniSeriBlogu metin={metin} />)
    const blok = document.querySelector('[data-yeni-seri-blok]') as HTMLElement
    expect(blok).not.toBeNull()
    const etiketler = ['Yeni seri adı', 'Tür', 'Marka', 'Seri tanıtımı', 'Seri kapak fotoğrafı']
    const metni = blok.textContent ?? ''
    const konumlar = etiketler.map((e) => metni.indexOf(e))
    expect(konumlar.every((k) => k >= 0), etiketler.join()).toBe(true)
    expect([...konumlar].sort((a, b) => a - b)).toEqual(konumlar)
    expect(within(blok).getAllByText(/isteğe bağlı/).length).toBeGreaterThanOrEqual(3)
    for (const alan of blok.querySelectorAll('input, select, textarea')) expect(alan.matches(':disabled'), alan.outerHTML.slice(0, 80)).toBe(true)
    expect(blok.querySelector('input[type="file"]')?.matches(':disabled')).toBe(true)
    expect(blok.querySelector('textarea')).not.toBeNull()
    expect(blok.textContent).toContain('Seri sayfasının başında görünür.')
    expect(blok.textContent).toContain('Fotoğraf seç')
  })

  it('X1: alana basınca "Henüz açık değil" görünür, hiçbir yazma yolu çağrılmaz; yeni marka alanı kapalıyken çizilmez', () => {
    render(<YeniSeriBlogu metin={metin} />)
    const blok = document.querySelector('[data-yeni-seri-blok]') as HTMLElement
    expect(blok.textContent).not.toContain('Yeni marka adı')
    expect(within(blok).queryByRole('status')).toBeNull()
    fireEvent.click(blok.querySelector('[data-henuz-bas]') as HTMLElement)
    expect(within(blok).getAllByRole('status')[0]?.textContent).toBe(HAD)
  })

  it('X2: Marka seçicisi `onYeniMarka` verilince AÇIKTIR ve "+ Yeni marka" seçeneği bildirir; verilmezse kapalıdır', () => {
    const ac = vi.fn()
    render(<YeniSeriBlogu metin={metin} onYeniMarka={ac} />)
    const blok = document.querySelector('[data-yeni-seri-blok]') as HTMLElement
    const marka = within(blok).getByLabelText(/^Marka/) as HTMLSelectElement
    expect(marka.disabled).toBe(false)
    fireEvent.change(marka, { target: { value: '+' } })
    expect(ac).toHaveBeenCalledWith(true)
    cleanup()
    render(<YeniSeriBlogu metin={metin} />)
    expect((within(document.querySelector('[data-yeni-seri-blok]') as HTMLElement).getByLabelText(/^Marka/) as HTMLSelectElement).disabled).toBe(true)
  })

  it('X2: Marka "+ Yeni marka" seçilince Yeni marka adı*, katalog notu ve devre dışı "Kataloğa eklenmesini iste" çıkar', () => {
    render(<YeniSeriBlogu metin={metin} yeniMarka />)
    const blok = document.querySelector('[data-yeni-seri-blok]') as HTMLElement
    expect(blok.textContent).toContain('Yeni marka adı')
    expect(blok.textContent).toContain('VentHub bu markayı merkezi kataloğa eklerse')
    const talep = within(blok).getByRole('button', { name: 'Kataloğa eklenmesini iste' }) as HTMLButtonElement
    expect(talep.disabled).toBe(true)
    expect(talep.getAttribute('title')).toBe(HAD)
    // sıra: Marka → Yeni marka adı → not → Seri tanıtımı
    const m = blok.textContent ?? ''
    expect(m.indexOf('Yeni marka adı')).toBeGreaterThan(m.indexOf('Marka'))
    expect(m.indexOf('Yeni marka adı')).toBeLessThan(m.indexOf('Seri tanıtımı'))
  })
})
