import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { terimListesi } from '@/lib/katalog/sayfa/terimler'
import { SeriSerit, SeriUst, type SeriUstProps } from './seri-ust'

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
  perfDugmesi: 'Fan performansı ↓',
  perfHedefi: 'k-performans',
  modellerDugmesi: 'Modeller ↓',
  modellerHedefi: 'k-modeller',
  katalogDugmesi: 'Katalog modu',
  metin: METIN,
}

describe('SeriUst: prototipteki PageCover kapağı (TSR-183, SR-19, 21, 23, 28, 30)', () => {
  it('h1 içinde üst etiket (marka · aile bağlantısı ›) ve seri adı; alt başlık verisi yoksa "—" yer tutucusu çizilmez', () => {
    render(<SeriUst {...TEMEL} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toContain('Vortice · Lineo serisi · 4 ürün ›')
    expect(h1.textContent).toContain('Lineo Quiet')
    expect(h1.textContent).not.toContain('—')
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

  it('URN-331 (SR-28): perfDugmesi null ise "Fan performansı ↓" çizilmez, "Modeller ↓" ve "Katalog modu" yerinde kalır', () => {
    const { container } = render(<SeriUst {...TEMEL} perfDugmesi={null} />)
    const sira = Array.from(container.querySelectorAll('a[href^="#"], button')).map((e) => e.textContent?.trim())
    expect(sira).toEqual(['Modeller ↓', 'Katalog modu'])
    expect(container.querySelector('a[href="#k-performans"]')).toBeNull()
  })

  it('URN-331 (SR-30): katalogDugmesi null ise "Katalog modu" çizilmez (devre dışı düğme de yok)', () => {
    const { container } = render(<SeriUst {...TEMEL} katalogDugmesi={null} />)
    const sira = Array.from(container.querySelectorAll('a[href^="#"], button')).map((e) => e.textContent?.trim())
    expect(sira).toEqual(['Fan performansı ↓', 'Modeller ↓'])
    expect(container.textContent).not.toContain('Katalog modu')
  })

  it('URN-331: ikisi de null ise kapakta yalnız "Modeller ↓" kalır (CA ES, Torrette)', () => {
    const { container } = render(<SeriUst {...TEMEL} perfDugmesi={null} katalogDugmesi={null} />)
    const sira = Array.from(container.querySelectorAll('a[href^="#"], button')).map((e) => e.textContent?.trim())
    expect(sira).toEqual(['Modeller ↓'])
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

  it('URN-339 madde 9: metin yoksa paragraf ve "—" çizilmez; dört hücrenin hiçbiri yoksa sayı ızgarası da çizilmez', () => {
    const { container } = render(<SeriUst {...TEMEL} tanim={null} degerler={[]} />)
    expect(container.querySelector('[data-seri-sayilar]')).toBeNull()
    expect(container.querySelector('p')).toBeNull()
    expect(container.textContent).not.toContain('—')
  })

  it('URN-410 ek: metin yoksa prototipteki boş paragrafın kapak boşluğu (14) korunur: yüksekliksiz, gizli yer tutucu; paragraf değil', () => {
    const { container } = render(<SeriUst {...TEMEL} tanim={null} />)
    const yer = container.querySelector('[data-tanim-yok]') as HTMLElement | null
    expect(yer?.tagName).toBe('SPAN')
    expect(yer?.getAttribute('aria-hidden')).toBe('true')
    expect(yer?.style.height).toBe('0px')
    expect(yer?.textContent).toBe('')
    expect(container.querySelector('p')).toBeNull()
    cleanup()
    const dolu = render(<SeriUst {...TEMEL} />)
    expect(dolu.container.querySelector('[data-tanim-yok]')).toBeNull()
  })

  it('URN-339 madde 9: boş ya da yalnız boşluk değer hücresi çizilmez, dolu hücreler kalır (auto-fit ızgara)', () => {
    const { container } = render(
      <SeriUst
        {...TEMEL}
        degerler={[
          { e: 'En düşük ses', v: '28 dB(A)' },
          { e: 'Kanal çapı', v: '  ' },
          { e: 'En yüksek debi', v: '' },
          { e: 'En yüksek basınç', v: '120 Pa' },
        ]}
      />,
    )
    const hucre = container.querySelectorAll('[data-seri-sayilar] > div')
    expect(hucre.length).toBe(2)
    expect(container.textContent).toContain('120 Pa')
    expect(container.textContent).not.toContain('En yüksek debi')
    // URN-426b (2): kutu tabanı kolon-mini−bosluk-6 ve alt sınırı içerik (min-width verilmez: auto = min-content); değer en çok bosluk-12 taşar (bosluk-14 aralığında çakışma yok).
    const serit = container.querySelector('[data-seri-sayilar]') as HTMLElement
    expect(serit.style.display).toBe('flex')
    expect(serit.style.flexWrap).toBe('wrap')
    const kutu = serit.querySelector(':scope > div') as HTMLElement
    expect(kutu.style.flex).toContain('var(--kolon-mini)')
    expect(kutu.style.minWidth).toBe('')
    expect((kutu.querySelector('b') as HTMLElement).style.marginRight).toContain('--bosluk-12')
  })

  it('URN-339 madde 9: dört hücre de doluysa dördü çizilir', () => {
    const { container } = render(
      <SeriUst
        {...TEMEL}
        degerler={[
          { e: 'a', v: '1' },
          { e: 'b', v: '2' },
          { e: 'c', v: '3' },
          { e: 'd', v: '4' },
        ]}
      />,
    )
    expect(container.querySelectorAll('[data-seri-sayilar] > div').length).toBe(4)
  })

  it('URN-339 madde 10 (TSR-217): metinde terim kutusu çıkar; "EC", "karışık akışlı" eş yazımı; rehber bağlantısı rehber adresiyle', () => {
    const terimler = terimListesi('tr', 'Rehberde oku →')
    const { container } = render(<SeriUst {...TEMEL} tanim="EC motorlu, karışık akışlı kanal fanı." terimler={terimler} />)
    expect(screen.getByRole('button', { name: 'EC' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'karışık akışlı' })).toBeTruthy()
    const bag = Array.from(container.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Rehberde oku →')
    expect(bag?.getAttribute('href')).toBe('/tr/bilgi-merkezi/radyal-fan-mi-aksiyel-fan-mi')
  })

  it('URN-339 madde 10: terimler verilmezse metin düz kalır (kutu yok)', () => {
    render(<SeriUst {...TEMEL} tanim="EC motorlu kanal fanı." />)
    expect(screen.queryByRole('button', { name: 'EC' })).toBeNull()
  })

  it('SR-14/15: kapak şerit çizmez (şerit SeriSerit ile ağaçlı yerleşimin dışında çizilir); kapağın kökü kapaktır', () => {
    const { container } = render(<SeriUst {...TEMEL} />)
    expect(container.querySelector('nav')).toBeNull()
    expect(container.querySelector('h1')).not.toBeNull()
  })

  it('SeriSerit: kırıntı satırı ve bölüm çipleri tek şeritte; şerit kapağı (h1) içermez ve yapışkan kapsayıcıya doğrudan kardeş olabilir', () => {
    const { container } = render(
      <SeriSerit
        ad="Lineo Quiet"
        konum={[{ ad: 'Anasayfa', href: '/tr' }, { ad: 'Lineo Quiet' }]}
        geri={{ ad: 'Ürünler', href: '/tr/urunler' }}
        bolumler={[{ id: 'k-modeller', ad: 'Modeller' }]}
        metin={METIN}
      />,
    )
    expect(container.querySelector('h1')).toBeNull()
    expect(screen.getByRole('link', { name: 'Anasayfa' }).getAttribute('href')).toBe('/tr')
    expect(screen.getByRole('button', { name: 'Modeller' })).toBeTruthy()
    // Şeridin üstündeki boşluk kabın dolgusundan geri alınır, alttaki boşluk sütun aralığına göre ayarlanır (tür sayfası kalıbı, SayfaKabi).
    const kok = container.firstElementChild as HTMLElement
    expect(kok.style.marginTop).toBe('calc(-1 * var(--kapak-ust))')
    expect(kok.style.marginBottom).toBe('calc(var(--kapak-ust) - var(--space-block))')
  })

  it('erişilebilirlik ihlali yok', async () => {
    const { container } = render(<SeriUst {...TEMEL} />)
    expect((await axe(container)).violations).toEqual([])
  })
})
