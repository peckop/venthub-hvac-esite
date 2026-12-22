import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { SeriUst, type SeriUstProps } from './seri-ust'

afterEach(cleanup)

const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })

const TEMEL: SeriUstProps = {
  dil: 'tr',
  ad: 'Lineo Quiet',
  marka: 'Vortice',
  ustAile: { ad: 'Lineo serisi · 4 ürün', href: '/tr/urunler/vortice-lineo-serisi' },
  iddia: null,
  tanim: 'Sessiz çalışan kanal fanı.',
  kapakFoto: '/foto.webp',
  kapakAlt: 'Lineo Quiet',
  degerler: [
    { e: 'En düşük ses', v: '28 dB(A)' },
    { e: 'Kanal çapı', v: null },
    { e: 'En yüksek debi', v: '1.200 m³/h' },
  ],
  konum: [{ ad: 'Anasayfa', href: '/tr' }, { ad: 'Lineo Quiet' }],
  geri: { ad: 'Ürünler', href: '/tr/urunler' },
  bolumler: [{ id: 'k-modeller', ad: 'Modeller' }],
  perfDugmesi: 'Fan performansı ↓',
  perfHedefi: 'k-performans',
  modellerDugmesi: 'Modeller ↓',
  modellerHedefi: 'k-modeller',
  katalogDugmesi: 'Katalog modu',
  bosDeger: '—',
  metin: METIN,
}

describe('SeriUst: prototipteki PageCover kapağı (TSR-183, SR-19, 21, 23, 28, 30)', () => {
  it('h1 içinde üst etiket (marka · aile bağlantısı ›), seri adı ve alt başlık yer tutucusu', () => {
    render(<SeriUst {...TEMEL} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toContain('Vortice · Lineo serisi · 4 ürün ›')
    expect(h1.textContent).toContain('Lineo Quiet')
    expect(h1.textContent).toContain('—')
    expect(within(h1).getByRole('link', { name: 'Lineo serisi · 4 ürün' }).getAttribute('href')).toBe('/tr/urunler/vortice-lineo-serisi')
  })

  it('aile bağlantısı yokken etikette yalnız marka durur; iddia verilince alt başlık çizilir', () => {
    const ustsuz: SeriUstProps = { ...TEMEL }
    delete ustsuz.ustAile
    render(<SeriUst {...ustsuz} iddia="Sessiz çalışan, karma akışlı kanal fanı" />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(within(h1).queryByRole('link')).toBeNull()
    expect(h1.textContent).toContain('Vortice')
    expect(h1.textContent).not.toContain('›')
    expect(h1.textContent).toContain('Sessiz çalışan, karma akışlı kanal fanı')
  })

  it('düğme sırası: Fan performansı ↓ (bağlantı), Modeller ↓, Katalog modu (devre dışı)', () => {
    const { container } = render(<SeriUst {...TEMEL} />)
    const sira = Array.from(container.querySelectorAll('a[href^="#"], button')).map((e) => e.textContent?.trim())
    const i = sira.indexOf('Fan performansı ↓')
    expect(i).toBeGreaterThanOrEqual(0)
    expect(sira[i + 1]).toBe('Modeller ↓')
    expect(sira[i + 2]).toBe('Katalog modu')
    expect((screen.getByRole('button', { name: 'Katalog modu' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('link', { name: 'Fan performansı ↓' }).getAttribute('href')).toBe('#k-performans')
  })

  it('Fan performansı ↓ bağlantısı varsayılan çapa davranışını engeller, Modeller ↓ hata vermez', () => {
    const kaydir = vi.fn()
    for (const id of ['k-performans', 'k-modeller']) {
      const el = document.createElement('section')
      el.id = id
      el.scrollIntoView = kaydir
      document.body.appendChild(el)
    }
    render(<SeriUst {...TEMEL} />)
    // Bağlantının varsayılan davranışı (adres çapası) engellenir: kaydırmayı DS `bolumeKaydir` yapar (kabuk payı ile).
    expect(fireEvent.click(screen.getByRole('link', { name: 'Fan performansı ↓' }))).toBe(false)
    expect(() => fireEvent.click(screen.getByRole('button', { name: 'Modeller ↓' }))).not.toThrow()
    document.querySelectorAll('section#k-performans, section#k-modeller').forEach((e) => e.remove())
  })

  it('sayı hücreleri: değeri olmayan çizilmez, dolu olanlar üst çizgili hücrede', () => {
    const { container } = render(<SeriUst {...TEMEL} />)
    const hucre = container.querySelectorAll('[data-seri-sayilar] > div')
    expect(hucre.length).toBe(2)
    expect(container.textContent).toContain('28 dB(A)')
    expect(container.textContent).not.toContain('Kanal çapı')
  })

  it('metin yoksa "—" yer tutucusu; sayılar hiç yoksa sayı ızgarası çizilmez', () => {
    const { container } = render(<SeriUst {...TEMEL} tanim={null} degerler={[]} />)
    expect(container.querySelector('[data-seri-sayilar]')).toBeNull()
    expect(container.querySelector('p')?.textContent).toBe('—')
  })

  it('SR-15: bölüm şeridi kapağı saran bir kutunun içinde değil, kapakla aynı kapsayıcının kardeşi (yapışkan şerit kapak geçilince de kalır)', () => {
    const { container } = render(<SeriUst {...TEMEL} />)
    const serit = container.firstElementChild
    const h1 = container.querySelector('h1')
    expect(serit).not.toBeNull()
    expect(h1).not.toBeNull()
    expect(serit?.contains(h1)).toBe(false)
    expect(serit?.querySelector('nav, button')).not.toBeNull()
  })

  it('erişilebilirlik ihlali yok', async () => {
    const { container } = render(<SeriUst {...TEMEL} />)
    expect((await axe(container)).violations).toEqual([])
  })
})
