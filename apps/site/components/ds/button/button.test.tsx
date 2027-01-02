import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { OlcuBaglam } from '../shell/KiyasBaglam'
import { AcKapaOk, Button, CompareButton, ExpandRow, QuoteRequestButton } from './index'

/**
 * Düğme grubu duman testi (TSR-105): her dışa aktarım örnek proplarla hatasız çizilir, axe 0 ihlal.
 * jsdom kontrastı ve CSS değişkenlerini ölçmez; görünüş (renk, boy) burada sınanmaz.
 */
afterEach(cleanup)

const METIN = {
  't.karsilastir-2': 'Karşılaştır',
  'ds.karsilastirmadan-cikar': 'Karşılaştırmadan çıkar',
  't.teklif-listesine-ekle': 'Teklif listesine ekle',
  'ds.teklif-listesinde': 'Teklif listesinde',
  't.sepete-ekle': 'Sepete ekle',
  'ds.sepette': 'Sepette',
  'qr.listeye-eklendi': 'Listeye eklendi',
  'qr.sepete-eklendi': 'Sepete eklendi',
}

describe('Button', () => {
  it.each(['ana', 'cerceveli', 'sade', 'baglanti'] as const)('tur %s: adlı düğme çizer, tıklamayı iletir, axe 0 ihlal', async (tur) => {
    const tikla = vi.fn()
    const { container } = render(<Button tur={tur} onClick={tikla}>Teklif iste</Button>)
    fireEvent.click(screen.getByRole('button', { name: 'Teklif iste' }))
    expect(tikla).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it('kapat ve sil: erişilebilir ad children metninden gelir, tarayıcı ipucu (title) yok', async () => {
    const { container } = render(
      <>
        <Button tur="kapat" title="ipucu">Kapat</Button>
        <Button tur="sil">Sepetten çıkar</Button>
      </>,
    )
    const kapat = screen.getByRole('button', { name: 'Kapat' })
    expect(kapat.getAttribute('title')).toBeNull()
    expect(kapat.hasAttribute('data-vh-kapat')).toBe(true)
    expect(screen.getByRole('button', { name: 'Sepetten çıkar' }).querySelector('svg')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('ikon: yalnız ortak davranış (data-vh-ikon, aria-label çağırandan), disabled iletilir', async () => {
    const tikla = vi.fn()
    const { container } = render(<Button tur="ikon" aria-label="Ara" disabled onClick={tikla}>★</Button>)
    const dugme = screen.getByRole('button', { name: 'Ara' })
    expect(dugme.hasAttribute('data-vh-ikon')).toBe(true)
    expect((dugme as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(dugme)
    expect(tikla).not.toHaveBeenCalled()
    expect((await axe(container)).violations).toEqual([])
  })

  it('href verilirse bağlantı çizer; disabled iken düğmeye döner', async () => {
    const { container, rerender } = render(<Button href="/tr/teklif">Teklif iste</Button>)
    expect(screen.getByRole('link', { name: 'Teklif iste' }).getAttribute('href')).toBe('/tr/teklif')
    expect((await axe(container)).violations).toEqual([])
    rerender(<Button href="/tr/teklif" disabled>Teklif iste</Button>)
    expect(screen.queryByRole('link')).toBeNull()
    expect((screen.getByRole('button', { name: 'Teklif iste' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('CompareButton', () => {
  it('ad sözlükten ve ürün adından kurulur; seçili durum aria-checked ile bildirilir, axe 0 ihlal', async () => {
    const tikla = vi.fn()
    const { container, rerender } = render(<CompareButton metin={METIN} urunAd="Lineo 100 Q" onClick={tikla} />)
    const kutu = screen.getByRole('checkbox', { name: 'Lineo 100 Q · Karşılaştır' })
    expect(kutu.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(kutu)
    expect(tikla).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
    rerender(<CompareButton metin={METIN} secili yazili />)
    const secili = screen.getByRole('checkbox', { name: 'Karşılaştırmadan çıkar' })
    expect(secili.getAttribute('aria-checked')).toBe('true')
    expect(secili.textContent).toBe('Karşılaştırmadan çıkar')
    expect((await axe(container)).violations).toEqual([])
  })

  it('eksik sözlük anahtarı ⟦anahtar⟧ olarak çizilir, Türkçeye düşülmez', () => {
    render(<CompareButton metin={{ baska: 'x' }} />)
    expect(screen.getByRole('checkbox', { name: '⟦t.karsilastir-2⟧' })).toBeTruthy()
  })
})

describe('AcKapaOk', () => {
  it('açıkken oku 180 derece çevirir, ekran okuyucudan gizlidir', () => {
    const { container, rerender } = render(<AcKapaOk acik={false} />)
    expect(container.querySelector('span')?.getAttribute('aria-hidden')).toBe('true')
    expect((container.querySelector('svg') as SVGElement).style.transform).toBe('none')
    rerender(<AcKapaOk acik />)
    expect((container.querySelector('svg') as SVGElement).style.transform).toBe('rotate(180deg)')
  })
})

describe('ExpandRow', () => {
  it('sss: kendi durumunu tutar, kapalıyken de gövde DOM\'da ve inert, açılınca inert kalkar', async () => {
    const { container } = render(<ExpandRow baslik="Soru" no="01">Cevap metni</ExpandRow>)
    const dugme = screen.getByRole('button', { name: /Soru/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('Cevap metni')).toBeTruthy()
    expect(container.querySelector('[inert]')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    expect(container.querySelector('[inert]')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('denetimli: onDegisim çağrılır, açık durum çağırandan gelir', () => {
    const degis = vi.fn()
    const { rerender } = render(<ExpandRow baslik="Soru" acik={false} onDegisim={degis}>Cevap</ExpandRow>)
    const dugme = screen.getByRole('button', { name: /Soru/ })
    fireEvent.click(dugme)
    expect(degis).toHaveBeenCalledWith(true)
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    rerender(<ExpandRow baslik="Soru" acik onDegisim={degis}>Cevap</ExpandRow>)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
  })

  it('baslikSeviye düğmeyi başlık içine alır', async () => {
    const { container } = render(<ExpandRow baslik="Başlık" baslikSeviye={3}>İçerik</ExpandRow>)
    expect(screen.getByRole('heading', { level: 3 }).querySelector('button')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('liste (fotoğrafsız ve boş fotoğraflı) ve kucuk (koyu) kipleri çizilir', async () => {
    const { container, rerender } = render(<ExpandRow tur="liste" baslik="Radyal fanlar" alt="43 model" gorsel={null}>Liste</ExpandRow>)
    expect(screen.getByText('43 model')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    rerender(<ExpandRow tur="liste" baslik="Radyal fanlar">Liste</ExpandRow>)
    expect(screen.getByRole('button', { name: /Radyal fanlar/ })).toBeTruthy()
    rerender(<ExpandRow tur="kucuk" koyu baslik="Kaynaklar">Kaynak listesi</ExpandRow>)
    const dugme = screen.getByRole('button', { name: /Kaynaklar/ })
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
  })
})

describe('QuoteRequestButton', () => {
  it('ikon: teklif ve sepet adı sözlükten + ürün adı; listede ✓ ve aria-pressed', async () => {
    const { container, rerender } = render(<QuoteRequestButton metin={METIN} urunAd="Lineo 100 Q" />)
    expect(screen.getByRole('button', { name: 'Teklif listesine ekle · Lineo 100 Q' }).getAttribute('aria-pressed')).toBe('false')
    expect((await axe(container)).violations).toEqual([])
    rerender(<QuoteRequestButton metin={METIN} urunAd="Lineo 100 Q" kip="satis" fiyatVar />)
    expect(screen.getByRole('button', { name: 'Sepete ekle · Lineo 100 Q' })).toBeTruthy()
    rerender(<QuoteRequestButton metin={METIN} urunAd="Lineo 100 Q" kip="satis" fiyatVar listede />)
    const dugme = screen.getByRole('button', { name: 'Sepette · Lineo 100 Q' })
    expect(dugme.getAttribute('aria-pressed')).toBe('true')
    expect(dugme.textContent).toContain('✓')
    expect((await axe(container)).violations).toEqual([])
  })

  it('satış kipinde fiyatsız ürün sepete değil teklife gider', () => {
    render(<QuoteRequestButton metin={METIN} kip="satis" fiyatVar={false} />)
    expect(screen.getByRole('button', { name: 'Teklif listesine ekle' })).toBeTruthy()
  })

  it('etiket verilirse listeye eklemeyen eylem yazıyı ezer; mobil bağlamda 36 px görünür', () => {
    render(
      <OlcuBaglam.Provider value>
        <QuoteRequestButton metin={METIN} etiket="Teklif iste" />
      </OlcuBaglam.Provider>,
    )
    expect(screen.getByRole('button', { name: 'Teklif iste' }).style.width).toBe('36px')
  })

  it('etiket boyutu: yazıyı çizer, tıklayınca onClick çağrılır ve "eklendi" durumu bildirilir', async () => {
    const tikla = vi.fn()
    const { container } = render(<QuoteRequestButton metin={METIN} boyut="etiket" onClick={tikla} />)
    const dugme = screen.getByRole('button', { name: 'Teklif listesine ekle' })
    fireEvent.click(dugme)
    expect(tikla).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toBe('Listeye eklendi')
    expect((await axe(container)).violations).toEqual([])
  })

  it('eklendiGoster=false (TSR-166): yalnız onClick çağrılır, "eklendi" durumu ve ✓ çıkmaz', () => {
    const tikla = vi.fn()
    render(<QuoteRequestButton metin={METIN} boyut="etiket" etiket="Teklif iste" eklendiGoster={false} onClick={tikla} />)
    fireEvent.click(screen.getByRole('button', { name: 'Teklif iste' }))
    expect(tikla).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
    expect(document.body.textContent).not.toContain('✓')
  })

  it('tıklanıp hemen kaldırılınca 1,4 sn zamanlayıcı kalmaz (CI "window is not defined", #3499)', () => {
    vi.useFakeTimers()
    try {
      const { unmount } = render(<QuoteRequestButton metin={METIN} boyut="etiket" />)
      fireEvent.click(screen.getByRole('button', { name: 'Teklif listesine ekle' }))
      expect(vi.getTimerCount()).toBeGreaterThan(0)
      unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
