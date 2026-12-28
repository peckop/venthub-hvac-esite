import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { BelgeOnizle } from './BelgeOnizle'
import { EFatura, type EFaturaVeri } from './EFatura'
import { METIN, SATICI } from './ornek.fikstur'

afterEach(cleanup)

const metinsiz = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const hucreler = (el: Element) => [...el.querySelectorAll('.vh-bc-kalemler tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent))
const ALICI = { unvan: 'Örnek Alıcı Ltd. Şti.', vergiDairesi: 'Örnek', vkn: '0000000000', adres: 'Örnek adres' }

const FATURA: EFaturaVeri = {
  no: 'FTR1', tarih: '2026-09-14', vade: '2026-10-14', para: 'TRY', odeme: 'Havale / EFT', satici: { ...SATICI, banka: [{ banka: 'Örnek Bankası', iban: 'TR00', para: 'TRY' }] }, alici: ALICI,
  eBelge: { tip: 'efatura_ticari', ettn: 'ornek-ettn' },
  bagliBelgeler: [{ tur: 'irsaliye', no: 'IRS1', tarih: '2026-09-13' }, { tur: 'siparis', no: 'SP1' }],
  kalemler: [
    { kod: 'A', ad: 'Hizmet', miktar: 1, birim: 'iş', fiyat: 18500, kdv: 20, tevkifatKod: '603', tevkifatOran: '7/10' },
    { kod: 'B', ad: 'Parça', miktar: 2, fiyat: 100, kdv: 0 },
  ],
}

describe('e-fatura görünümü', () => {
  it('tevkifat ve sıfır KDV: satır ile toplam tutarlı, yazıyla tutar', () => {
    const { container } = render(<EFatura veri={FATURA} metin={METIN} />)
    const s = metinsiz(container)
    expect(container.querySelector('h1')?.textContent).toBe('e-Fatura')
    expect(s).toContain('e-Fatura · ticari · TICARIFATURA · TEVKIFAT')
    expect(hucreler(container)[0]!.slice(2)).toEqual(['1 iş', '18.500,00', '%20', '3.700,00', '18.500,00'])
    expect(s).toContain('KDV tevkifatı 603 · 7/10 · Makine')
    expect(s).toContain('KDV %0 · istisna kodu eksik')
    expect(s).toContain('Mal hizmet toplam tutarı18.700,00')
    expect(s).toContain('Vergiler dahil toplam22.400,00')
    expect(s).toContain('Tevkif edilen KDV− 2.590,00')
    expect(s).toContain('Ödenecek tutar19.810,00')
    expect(s).toContain('Ondokuzbinsekizyüzon Türk lirası, sıfır kuruş.')
    expect(s).toContain('Örnek Bankası · TR00 · TRY')
    expect(s).toContain('IRS1')
  })

  it('entegratör toplamı kazanır; yabancı para sonekli ve TL karşılığı; internet satışında iade bölümü', () => {
    const { container } = render(
      <EFatura
        veri={{ ...FATURA, para: 'EUR', kur: 40, odeme: 'Kredi kartı', eBelge: { tip: 'earsiv' }, toplam: { ara: 100, iskonto: 0, kdv: [{ oran: '20', tutar: 20 }], genel: 120, yerelPara: 4800 }, internet: { web: 'https://example.com', iade: true, mal: false, gonderimTarihi: '2026-09-15' } }}
        metin={METIN}
      />,
    )
    const s = metinsiz(container)
    expect(s).toContain('Ödenecek tutar120,00 EUR')
    expect(s).toContain('4.800,00 TRY')
    expect(s).toContain('Yüzyirmi avro, sıfır sent.')
    expect(s).toContain('İfa tarihi')
    expect(s).not.toContain('Taşıyan')
    expect(s).not.toContain('Örnek Bankası')
    expect(container.querySelector('[data-iade-bolumu]')).not.toBeNull()
  })

  it('geçersiz tutar tire; İngilizcede Türkçe yazı yok; kâğıtta ETTN ve kare kod yok', () => {
    const { container, rerender } = render(<EFatura veri={{ ...FATURA, eBelge: { tip: 'kagit' }, kalemler: [{ ad: 'x', miktar: 1, fiyat: NaN, kdv: 20 }] }} metin={METIN} />)
    expect(metinsiz(container)).toContain('Ödenecek tutar—')
    expect(metinsiz(container)).not.toContain('ETTN')
    expect(container.querySelector('.vh-bc-kare')).toBeNull()
    rerender(<EFatura veri={FATURA} metin={METIN} dil="en" />)
    expect(metinsiz(container)).not.toContain('Türk lirası')
    expect(metinsiz(container)).toContain('19,810.00')
  })

  it('erişilebilir', async () => {
    const { container } = render(<EFatura veri={FATURA} metin={METIN} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

const mesaj = (data: unknown, origin = window.location.origin, source: MessageEventSource | null = window.parent) =>
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }))
  })

describe('belge önizleme', () => {
  it('veri yoksa ve gömme değilse kayıt yok, bilinmeyen tür ayrı mesaj', () => {
    const { container, rerender } = render(<BelgeOnizle metin={METIN} />)
    expect(metinsiz(container)).toContain(METIN['bg.on-kayit-yok'])
    rerender(<BelgeOnizle metin={METIN} tur="bilinmeyen" veri={{}} />)
    expect(metinsiz(container)).toContain(METIN['bg.on-tur-yok'])
  })

  it('türe göre belgeyi basar; taslak filigranı', () => {
    const { container } = render(<BelgeOnizle metin={METIN} tur="fatura" veri={FATURA} taslak="bagsiz" />)
    expect(container.querySelector('h1')?.textContent).toBe('e-Fatura')
    expect(metinsiz(container)).toContain(METIN['bg.on-filigran'])
    expect(metinsiz(container)).toContain(METIN['bg.on-not-bagsiz'])
  })

  it('VE-149: dar pencerede A4 kâğıt ekrana göre küçülür (CSS zoom), sığıyorsa dokunulmaz, yazdırmada CSS 1 yapar', () => {
    const kagitGen = 794
    const gen = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(kagitGen)
    const pencere = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(390)
    try {
      const { container } = render(<BelgeOnizle metin={METIN} tur="fatura" veri={FATURA} />)
      const kagit = container.querySelector<HTMLElement>('.vh-bc-kagit, .pt-sayfa')
      expect(Number(kagit?.style.zoom)).toBeCloseTo((390 - 2) / kagitGen, 5)
      pencere.mockReturnValue(1280)
      window.dispatchEvent(new Event('resize'))
      expect(kagit?.style.zoom).toBe('')
      pencere.mockReturnValue(100)
      window.dispatchEvent(new Event('resize'))
      expect(Number(kagit?.style.zoom)).toBeCloseTo(0.3, 5)
    } finally {
      gen.mockRestore()
      pencere.mockRestore()
    }
    const css = readFileSync(resolve(__dirname, '../../../styles/belge-cikti.css'), 'utf8')
    expect(css).toMatch(/@media print[\s\S]*?\.vh-bc-onizle \.vh-bc-kagit[^{]*\{\s*zoom:\s*1\s*!important/)
  })

  it('TSR-306: masa (`vh-bc-masa`) varsa ölçek kâğıda değil masaya, dolgu dahil uygulanır (prototipin doc-page davranışı: kâğıt 322 px, dolgu da küçülür)', () => {
    const gen = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(794)
    const kap = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('vh-bc-sarmal') ? 344 : 0
    })
    try {
      const { container } = render(
        <div className="vh-bc-sarmal">
          <section className="vh-bc-masa" style={{ paddingLeft: '24px', paddingRight: '24px' }}>
            <BelgeOnizle metin={METIN} tur="fatura" veri={FATURA} />
          </section>
        </div>,
      )
      const masa = container.querySelector<HTMLElement>('.vh-bc-masa')
      const kagit = container.querySelector<HTMLElement>('.vh-bc-kagit, .pt-sayfa')
      expect(Number(masa?.style.zoom)).toBeCloseTo((344 - 2) / (794 + 48), 5)
      expect(kagit?.style.zoom).toBe('')
    } finally {
      gen.mockRestore()
      kap.mockRestore()
    }
  })

  it('TSR-306: masa başka öğelerle aynı flex satırındaysa ölçü üst kabın değil masanın KENDİ payıdır (üst kap 900, masa 600 → kâğıt küçülür, taşmaz)', () => {
    const gen = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(794)
    const kap = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('vh-bc-sarmal') ? 900 : 0
    })
    const kutu = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: this.classList.contains('vh-bc-masa') ? 600 : 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect
    })
    try {
      const { container } = render(
        <div className="vh-bc-sarmal">
          <section className="vh-bc-masa" style={{ paddingLeft: '24px', paddingRight: '24px' }}>
            <BelgeOnizle metin={METIN} tur="fatura" veri={FATURA} />
          </section>
        </div>,
      )
      const masa = container.querySelector<HTMLElement>('.vh-bc-masa')
      expect(Number(masa?.style.zoom)).toBeCloseTo((600 - 2) / (794 + 48), 5)
    } finally {
      gen.mockRestore()
      kap.mockRestore()
      kutu.mockRestore()
    }
  })

  it('STS-92: sığdırma pencereye DEĞİL önizleme kabının genişliğine bakar (dar bir sütuna doğrudan gömülü önizleme)', () => {
    const gen = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(794)
    const pencere = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1280)
    const kap = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('vh-bc-onizle') ? 360 : 0
    })
    try {
      const { container } = render(<BelgeOnizle metin={METIN} tur="fatura" veri={FATURA} />)
      const kagit = container.querySelector<HTMLElement>('.vh-bc-kagit, .pt-sayfa')
      expect(Number(kagit?.style.zoom)).toBeCloseTo((360 - 2) / 794, 5)
      kap.mockImplementation(() => 0)
      window.dispatchEvent(new Event('resize'))
      expect(kagit?.style.zoom).toBe('')
    } finally {
      gen.mockRestore()
      pencere.mockRestore()
      kap.mockRestore()
    }
  })

  it('TSR-263: pay verilince kâğıdın iki yanında pay kadar boşluk kalır (282,33 kap, 16 pay → ~0,315), pay yokken eski zoom', () => {
    const gen = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(794)
    const pencere = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1366)
    const kap = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('vh-bc-onizle') ? 282.33 : 0
    })
    try {
      const payli = render(<BelgeOnizle metin={METIN} tur="fatura" veri={FATURA} pay={16} />)
      const kagitPayli = payli.container.querySelector<HTMLElement>('.vh-bc-kagit, .pt-sayfa')
      const zoom = Number(kagitPayli?.style.zoom)
      expect(zoom).toBeCloseTo((282.33 - 32) / 794, 5)
      expect(zoom).toBeGreaterThan(0.314)
      expect(zoom).toBeLessThan(0.316)
      payli.unmount()
      const payliYok = render(<BelgeOnizle metin={METIN} tur="fatura" veri={FATURA} />)
      const kagitEski = payliYok.container.querySelector<HTMLElement>('.vh-bc-kagit, .pt-sayfa')
      expect(Number(kagitEski?.style.zoom)).toBeCloseTo((282.33 - 2) / 794, 5)
    } finally {
      gen.mockRestore()
      pencere.mockRestore()
      kap.mockRestore()
    }
  })

  it('gömmede hazır bildirir, yalnız üst sayfanın aynı kökenli mesajını alır', () => {
    const gonder = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {})
    const { container } = render(<BelgeOnizle metin={METIN} gom />)
    expect(gonder).toHaveBeenCalledWith({ tip: 'vh-belge-hazir' }, window.location.origin)
    mesaj({ tip: 'vh-belge-veri', tur: 'fatura', veri: FATURA }, 'https://example.org')
    mesaj({ tip: 'vh-belge-veri', tur: 'fatura', veri: FATURA }, window.location.origin, null)
    expect(container.querySelector('h1')).toBeNull()
    mesaj({ tip: 'vh-belge-veri', tur: 'fatura', veri: JSON.stringify(FATURA) })
    expect(container.querySelector('h1')?.textContent).toBe('e-Fatura')
    gonder.mockRestore()
  })

  it('bozuk veri çökmez, tür hatası mesajı basar', () => {
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container, rerender } = render(<BelgeOnizle metin={METIN} tur="fatura" veri={{}} />)
    expect(metinsiz(container)).toContain(METIN['bg.on-veri-bozuk'])
    rerender(<BelgeOnizle metin={METIN} tur="fatura" veri="{bozuk" />)
    expect(metinsiz(container)).toContain(METIN['bg.on-kayit-yok'])
    hata.mockRestore()
  })

  it('yazdir bayrağı bir kez yazdırır', () => {
    vi.useFakeTimers()
    const bas = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<BelgeOnizle metin={METIN} tur="fatura" veri={FATURA} yazdir />)
    act(() => void vi.advanceTimersByTime(5000))
    expect(bas).toHaveBeenCalledTimes(1)
    bas.mockRestore()
    vi.useRealTimers()
  })
})
