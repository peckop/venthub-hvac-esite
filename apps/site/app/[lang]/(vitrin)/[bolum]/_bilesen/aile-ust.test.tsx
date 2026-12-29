import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { terimListesi } from '@/lib/katalog/sayfa/terimler'
import { AileUst, type AileUstProps } from './aile-ust'

afterEach(cleanup)

const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })

const TEMEL: AileUstProps = {
  dil: 'tr',
  etiket: 'Vortice · Lineo serisi · 4 ürün',
  ad: 'Lineo',
  iddia: null,
  tanim: 'Sessiz çalışan kanal fanı.',
  fotolar: [],
  anaIndis: -1,
  sayaclar: [
    { e: 'En düşük ses', v: '28 dB(A)' },
    { e: 'En yüksek debi', v: '1.200 m³/h' },
  ],
  seriler: [],
  modellerDugmesi: 'Modeller ↓',
  performansDugmesi: null,
  katalogDugmesi: null,
  metin: METIN,
}

describe('AileUst: kapak ile seri kartları tek kap (URN-370)', () => {
  it('seri bağlantı kartları kapakla AYNI kabın içinde: sayfa akışının bölüm boşluğu (56) kapak ile kartlar arasına girmez, kartlar kapaktan 16 px aşağıdadır (prototip Aile.dc.html:21)', () => {
    const { container } = render(<AileUst {...TEMEL} seriler={[{ href: '/tr/x', ad: 'Lineo', kisa: null }]} />)
    expect(container.children).toHaveLength(1)
    const kap = container.firstElementChild as HTMLElement
    expect(kap.querySelector('[data-aile-seri-kartlari]')).not.toBeNull()
    expect(kap.querySelector('header')).not.toBeNull()
  })
})

describe('AileUst: kapak (URN-339 madde 9 ve 10, TSR-217)', () => {
  it('madde 9: değeri boş sayaç çizilmez, dolu olanlar kalır; ızgara auto-fit', () => {
    const { container } = render(
      <AileUst
        {...TEMEL}
        sayaclar={[
          { e: 'En düşük ses', v: '28 dB(A)' },
          { e: 'Kanal çapı', v: null },
          { e: 'En yüksek debi', v: '  ' },
          { e: 'En yüksek basınç', v: '120 Pa' },
        ]}
      />,
    )
    expect(container.querySelectorAll('[data-seri-sayilar] > div').length).toBe(2)
    expect(container.textContent).toContain('120 Pa')
    expect(container.textContent).not.toContain('Kanal çapı')
    // URN-426b (2): kutu tabanı kolon-mini−bosluk-6 ve alt sınırı içerik (min-width verilmez: auto = min-content); değer en çok bosluk-12 taşar (bosluk-14 aralığında çakışma yok).
    const serit = container.querySelector('[data-seri-sayilar]') as HTMLElement
    expect(serit.style.display).toBe('flex')
    expect(serit.style.flexWrap).toBe('wrap')
    const kutu = serit.querySelector(':scope > div') as HTMLElement
    expect(kutu.style.flex).toContain('var(--kolon-mini)')
    expect(kutu.style.minWidth).toBe('')
    expect((kutu.querySelector('b') as HTMLElement).style.marginRight).toContain('--bosluk-12')
  })

  it('madde 9: dört sayacın hiçbiri dolu değilse bölüm çizilmez; "—" yer tutucusu da yok', () => {
    const { container } = render(
      <AileUst
        {...TEMEL}
        sayaclar={[
          { e: 'a', v: null },
          { e: 'b', v: '' },
          { e: 'c', v: null },
          { e: 'd', v: ' ' },
        ]}
      />,
    )
    expect(container.querySelector('[data-seri-sayilar]')).toBeNull()
    expect(container.textContent).not.toContain('—')
  })

  it('madde 9: dört sayaç da doluysa dördü çizilir', () => {
    const { container } = render(
      <AileUst
        {...TEMEL}
        sayaclar={[
          { e: 'a', v: '1' },
          { e: 'b', v: '2' },
          { e: 'c', v: '3' },
          { e: 'd', v: '4' },
        ]}
      />,
    )
    expect(container.querySelectorAll('[data-seri-sayilar] > div').length).toBe(4)
  })

  it('madde 10: aile cümlesinde terim kutusu çıkar ("EC") ve rehber bağlantısı rehber adresiyle gelir ("dB(A)")', () => {
    const { container } = render(<AileUst {...TEMEL} tanim="EC motorlu, 28 dB(A) sessiz fan." terimler={terimListesi('tr', 'Rehberde oku →')} />)
    expect(screen.getByRole('button', { name: 'EC' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'dB(A)' })).toBeTruthy()
    const bag = Array.from(container.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Rehberde oku →')
    expect(bag?.getAttribute('href')).toBe('/tr/bilgi-merkezi/sessiz-fan-nasil-secilir')
  })

  it('madde 10: EN kapakta EC kutusu çıkar, rehber yazısı EN yok olduğundan bağlantı da çıkmaz', () => {
    const { container } = render(<AileUst {...TEMEL} dil="en" tanim="EC motor, mixed flow impeller." terimler={terimListesi('en', 'Read the guide →')} />)
    expect(screen.getByRole('button', { name: 'EC' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'mixed flow' })).toBeTruthy()
    expect(container.querySelector('a')).toBeNull()
  })
})
