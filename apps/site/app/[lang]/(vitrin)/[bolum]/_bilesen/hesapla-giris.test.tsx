import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hesaplaGirisGovdesi } from './hesapla-giris'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }))

/** TSR-331, HS3-84 (giriş), HS3-82 (`?arac=` üreten kaynak satır yok), HS3-71/72 (satır erişilebilirliği). */
afterEach(() => cleanup())

describe('Hesapla giriş ekranı', () => {
  it('TR: tek h1, beş kart başlığı + adım başlığı (6 h2), 4 bağlantı, 6 "Hazırlanıyor" ve bağlantısız', () => {
    render(hesaplaGirisGovdesi('tr'))
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Neyi çözmek istiyorsunuz?')
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(6)
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(5)
    const kartlar = document.querySelector<HTMLElement>('.ha-giris-kartlar')
    expect(kartlar).not.toBeNull()
    const baglantilar = within(kartlar as HTMLElement).getAllByRole('link')
    expect(baglantilar.map((a) => a.getAttribute('href'))).toEqual(['/tr/hesapla/oda-icin-fan', '/tr/hesapla/otopark', '/tr/hesapla/jet-fan', '/tr/hesapla/hava-perdesi'])
    const bekleyen = (kartlar as HTMLElement).querySelectorAll('.ha-giris-bekle')
    expect(bekleyen).toHaveLength(6)
    for (const b of Array.from(bekleyen)) {
      expect(b.closest('a, button')).toBeNull()
      expect(b.textContent).toContain('Hazırlanıyor')
      expect(b.getAttribute('aria-disabled')).toBeNull()
      expect(b.getAttribute('tabindex')).toBeNull()
    }
  })

  it('iki satırlı bağlantının erişilebilir adı virgülle birleşir (HS3-71); eksik anahtar ve NaN yok', () => {
    render(hesaplaGirisGovdesi('tr'))
    expect(screen.getByRole('link', { name: 'Jet fan, Ölçüden hızlı hesap, tünel dahil' })).toBeTruthy()
    for (const dil of ['tr', 'en'] as const) {
      const html = renderToStaticMarkup(hesaplaGirisGovdesi(dil))
      expect(html).not.toContain('⟦')
      expect(html).not.toContain('NaN')
    }
    expect(screen.getByRole('link', { name: 'Otopark kat planı, Fanları plan üstünde yerleştirin' }).getAttribute('href')).toBe('/tr/hesapla/otopark')
  })

  it('EN: adresler İngilizce, adım başlığı büyük harfle başlar', () => {
    render(hesaplaGirisGovdesi('en'))
    const adresler = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    for (const h of ['/en/calculate/room-fan', '/en/calculate/jet-fan', '/en/calculate/air-curtain', '/en/calculate/car-park']) expect(adresler).toContain(h)
    expect(screen.getByRole('heading', { level: 3, name: /^2\. Drawing$/ })).toBeTruthy()
  })
})

describe('adres yazımı (HS3-30, HS3-82)', () => {
  const kok = path.join(process.cwd())
  const dosyalar = (dizin: string): string[] =>
    readdirSync(dizin, { withFileTypes: true }).flatMap((d) => {
      if (d.name === 'node_modules' || d.name === '.next') return []
      const yol = path.join(dizin, d.name)
      if (d.isDirectory()) return dosyalar(yol)
      return /\.(ts|tsx)$/.test(d.name) && !/\.test\.|\.fikstur\./.test(d.name) ? [yol] : []
    })

  it('kaynakta "?arac=" üreten satır yok (araç adresi rota tablosundan)', () => {
    const uyanlar: string[] = []
    for (const d of ['app', 'components', 'lib']) {
      for (const yol of dosyalar(path.join(kok, d))) {
        const icerik = readFileSync(yol, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
        if (/[?&]arac=/.test(icerik)) uyanlar.push(path.relative(kok, yol))
      }
    }
    // Eski sorgulu adresi araca çeviren tek yer: hesapla-hedefi yalnız "arac" anahtarını OKUR (yazmaz); girdi dizgisi yazılı değildir.
    expect(uyanlar).toEqual([])
  })
})
