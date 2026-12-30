import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DataTable, YanKap } from '@/components/ds/data/DataTable'
import { sozluk } from '@/i18n'

import { IstemciListe } from './istemci-liste'
import { ListeSayfasi } from './liste-sayfasi'
import type { ListeSutunu } from './tipler'

/**
 * Teklifler liste kalıbı farkları (TSR-307, kabul ölçümü K1-K5): her seçenek VERİLMEYİNCE bugünkü hâl, verilince yeni hâl.
 * Düzen ölçümü tarayıcıdadır (müdür ölçer); burada seçeneklerin yapı ve stil sözleşmesi sınanır.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/tr/panel/deneme',
}))

const metin = sozluk('tr') as Record<string, string>

interface Satir {
  id: string
  ad: string
  tur: string
}
const sutunlar: ListeSutunu<Satir>[] = [
  { id: 'ad', ad: 'Ad', metin: (k) => k.ad, hucre: (k) => k.ad, esnek: true },
  { id: 'tur', ad: 'Tür', metin: (k) => k.tur, hucre: (k) => k.tur },
]
const uret = (n: number): Satir[] => Array.from({ length: n }, (_, i) => ({ id: `id${i}`, ad: `Kayıt ${i}`, tur: 'Fan' }))
const ortak = { ad: 'tsr307-deneme', etiket: 'Deneme listesi', sutunlar, kimlik: (k: Satir) => k.id, secimKurali: 'kal' as const, metin, dil: 'tr' as const, bos: 'Kayıt yok' }

const genislik = (w: number): void => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
  window.dispatchEvent(new Event('resize'))
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  genislik(1366)
  document.documentElement.dataset.gorsel = '2'
})
afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.gorsel
  genislik(1024)
})

const sagIsareti = <span data-test-sag="">Grupla · Önizleme</span>
const sonra = (a: Element, b: Element): boolean => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0

describe('K1 dikey ritim', () => {
  it('aracAraligi="siki": araç satırı alt kenar boşluğu −12 (20 → 8); varsayılan ve dar değişmez', () => {
    const ust = (k: HTMLElement): HTMLElement => k.querySelector('[data-liste-ust-satir]') as HTMLElement
    expect(ust(render(<IstemciListe {...ortak} kayitlar={uret(3)} />).container).style.marginBottom).toBe('')
    cleanup()
    expect(ust(render(<IstemciListe {...ortak} kayitlar={uret(3)} aracAraligi="dar" />).container).style.marginBottom).toBe('calc(-1 * var(--bosluk-4))')
    cleanup()
    expect(ust(render(<IstemciListe {...ortak} kayitlar={uret(3)} aracAraligi="siki" />).container).style.marginBottom).toBe('calc(-1 * var(--bosluk-12))')
    cleanup()
    genislik(375)
    expect(ust(render(<IstemciListe {...ortak} kayitlar={uret(3)} aracAraligi="siki" />).container).style.marginBottom).toBe('')
  })

  it('aracAraligi="siki": durum şeridi üstü −12 (ızgara → şerit 20 → 8); verilmeyince auto', () => {
    const serit = (k: HTMLElement): HTMLElement => k.querySelector('[data-liste-durum]') as HTMLElement
    expect(serit(render(<IstemciListe {...ortak} kayitlar={uret(3)} />).container).style.margin.startsWith('auto ')).toBe(true)
    cleanup()
    expect(serit(render(<IstemciListe {...ortak} kayitlar={uret(3)} aracAraligi="siki" />).container).style.margin.startsWith('calc(-1 * var(--bosluk-12)) ')).toBe(true)
  })

  it('ListeSayfasi icerikAraligi="siki": başlık bloğu → içerik 8 (blok alt boşluğu 0 + akış 8); verilmeyince 8 + 16', () => {
    const olc = (c: HTMLElement): { gap: string; alt: string } => {
      const main = c.querySelector('main#icerik') as HTMLElement
      const blok = (c.querySelector('[data-liste-baslik]') as HTMLElement).parentElement as HTMLElement
      return { gap: main.style.gap, alt: blok.style.marginBottom }
    }
    expect(olc(render(<ListeSayfasi depoKapsami={null} baslik="Teklifler">{null}</ListeSayfasi>).container)).toEqual({ gap: 'var(--bosluk-16)', alt: 'var(--bosluk-8)' })
    cleanup()
    expect(olc(render(<ListeSayfasi depoKapsami={null} baslik="Teklifler" icerikAraligi="siki">{null}</ListeSayfasi>).container)).toEqual({ gap: 'var(--bosluk-8)', alt: '0px' })
  })

  it('ListeSayfasi icerikAraligi telefonda etkisizdir', () => {
    genislik(375)
    const c = render(<ListeSayfasi depoKapsami={null} baslik="Teklifler" icerikAraligi="siki">{null}</ListeSayfasi>).container
    expect((c.querySelector('main#icerik') as HTMLElement).style.gap).toBe('var(--bosluk-16)')
  })

  it('telefonBaslikAraligi="dar": alt yazısız başlıkta ‹ oku 4 px yukarı taşar (kap 40); alt yazı varsa taşmaz', () => {
    genislik(375)
    const kirinti = { adres: '/tr/panel', ad: 'Panel', geriAd: 'Geri' }
    const ok = (c: HTMLElement): HTMLElement => c.querySelector('a[aria-label="Geri"]') as HTMLElement
    expect(ok(render(<ListeSayfasi depoKapsami={null} baslik="Teklifler" kirinti={kirinti} telefonBaslikAraligi="dar">{null}</ListeSayfasi>).container).style.marginTop).toBe('calc(-1 * var(--bosluk-4))')
    cleanup()
    expect(ok(render(<ListeSayfasi depoKapsami={null} baslik="Teklifler" alt="12 kayıt" kirinti={kirinti} telefonBaslikAraligi="dar">{null}</ListeSayfasi>).container).style.marginTop).toBe('')
  })
})

describe('K2 araç satırı sırası', () => {
  const konumlar = (c: HTMLElement): { sag: Element; gorunum: Element; kaydet: Element; sutun: Element } => ({
    sag: c.querySelector('[data-test-sag]') as Element,
    gorunum: c.querySelector('[role="tablist"]') as Element,
    kaydet: screen.getByRole('button', { name: /olarak kaydet/ }),
    sutun: c.querySelector('[data-lt-sutun]') as Element,
  })

  it('varsayılan: sağ yuva en sonda (Sütunlar düğmesinden sonra)', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(3)} aracSag={sagIsareti} />)
    const k = konumlar(container)
    expect(sonra(k.gorunum, k.kaydet)).toBe(true)
    expect(sonra(k.sutun, k.sag)).toBe(true)
  })

  it('aracSagYeri="gorunumden-sonra": sağ yuva görünüm anahtarından hemen sonra, Görünümü kaydet ve Sütunlar ondan sonra', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(3)} aracSag={sagIsareti} aracSagYeri="gorunumden-sonra" />)
    const k = konumlar(container)
    expect(sonra(k.gorunum, k.sag)).toBe(true)
    expect(sonra(k.sag, k.kaydet)).toBe(true)
    expect(sonra(k.kaydet, k.sutun)).toBe(true)
    // Yuva yalnız bir kez çizilir.
    expect(container.querySelectorAll('[data-test-sag]').length).toBe(1)
  })

  it('sutunYalnizTabloda: Sütunlar düğmesi Tablo görünümünde var, Kart görünümünde yok; verilmeyince Kart\'ta da var', () => {
    const kartaGec = (): void => {
      fireEvent.click(screen.getByRole('tab', { name: 'Kart' }))
    }
    const var1 = render(<IstemciListe {...ortak} kayitlar={uret(3)} sutunYalnizTabloda />)
    expect(var1.container.querySelector('[data-lt-sutun]')).not.toBeNull()
    kartaGec()
    expect(var1.container.querySelector('[data-lt-sutun]')).toBeNull()
    cleanup()
    localStorage.clear()
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    kartaGec()
    expect(yok.container.querySelector('[data-lt-sutun]')).not.toBeNull()
  })
})

describe('K3 sütun tabanı', () => {
  const sutunDt = (taban?: string) => [
    { id: 'no', ad: 'No', genislik: 'var(--kolon-mini)' },
    { id: 'cari', ad: 'Cari', genislik: 'var(--kolon-kart)', esnek: true },
    { id: 'tutar', ad: 'Tutar', hiza: 'sag' as const, genislik: 'var(--sutun-tutar-en)', ...(taban === undefined ? {} : { taban }) },
  ]
  const satirlar = [{ id: 'a', hucreler: { no: 'T1', cari: 'Firma', tutar: '₺10,00' } }]
  const minler = (c: HTMLElement): string[] => [...c.querySelectorAll('thead th')].map((t) => (t as HTMLElement).style.minWidth)

  it('icerikGore tabloda taban en az genişlik olur; verilmeyince genislik (bugünkü)', () => {
    const yok = render(<DataTable sutunlar={sutunDt()} satirlar={satirlar} icerikGore metin={metin} />)
    expect(minler(yok.container)).toEqual(['var(--kolon-mini)', 'var(--kolon-kart)', 'var(--sutun-tutar-en)'])
    cleanup()
    const var1 = render(<DataTable sutunlar={sutunDt('var(--sutun-kisa)')} satirlar={satirlar} icerikGore metin={metin} />)
    expect(minler(var1.container)).toEqual(['var(--kolon-mini)', 'var(--kolon-kart)', 'var(--sutun-kisa)'])
  })

  it('sabit düzende (icerikGore yok) taban etkisizdir: genişlik jetonu kalır', () => {
    const { container } = render(<DataTable sutunlar={sutunDt('var(--sutun-kisa)')} satirlar={satirlar} metin={metin} />)
    const ths = [...container.querySelectorAll('thead th')] as HTMLElement[]
    expect(ths[2]?.style.width).toBe('var(--sutun-tutar-en)')
    expect(ths[2]?.style.minWidth).toBe('')
  })
})

describe('K4 kart görünümü', () => {
  const kartSatir = { id: 'a', hucreler: { no: 'T1', cari: 'Firma' }, panoKart: { no: 'TKL-1', musteri: 'Firma', tutar: '₺10,00' } }

  it('panoKart ızgarası satır yüksekliğini üretilmiş CSS`ten alır (grid-auto-rows:1fr alanı satırlara paylaştırır; prototip Kart 134,5/182)', () => {
    const { container } = render(
      <DataTable kip="kart" sutunlar={[{ id: 'no', ad: 'No' }, { id: 'cari', ad: 'Cari' }]} satirlar={[kartSatir]} metin={metin} />,
    )
    expect((container.querySelector('.vh-kart-izgara') as HTMLElement).style.gridAutoRows).toBe('')
  })

  it('telefonAraSarar: telefonda arama kabı tam genişlik (alt satıra süzgeç ve ⋯ iner); verilmeyince bugünkü taban', () => {
    genislik(375)
    const arama = (k: HTMLElement): string => (k.querySelector('[data-vh-ara]') as HTMLElement).style.flex
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    const bugun = arama(yok.container)
    cleanup()
    const var1 = render(<IstemciListe {...ortak} kayitlar={uret(3)} telefonAraSarar />)
    expect(bugun).toContain('var(--kolon-mini)')
    expect(arama(var1.container)).toContain('100%')
  })

  it('baslikEylemTelefon={false}: telefonda başlık eylem yuvası çizilmez; verilmeyince baslikEylem telefonda da çizilir', () => {
    genislik(375)
    const eylem = <button type="button">CSV</button>
    const yok = render(<ListeSayfasi depoKapsami={null} baslik="Teklifler" baslikEylem={eylem}>{null}</ListeSayfasi>)
    expect(yok.container.querySelector('[data-baslik-eylem]')).not.toBeNull()
    cleanup()
    const var1 = render(<ListeSayfasi depoKapsami={null} baslik="Teklifler" baslikEylem={eylem} baslikEylemTelefon={false}>{null}</ListeSayfasi>)
    expect(var1.container.querySelector('[data-baslik-eylem]')).toBeNull()
    cleanup()
    genislik(1366)
    const masa = render(<ListeSayfasi depoKapsami={null} baslik="Teklifler" baslikEylem={eylem} baslikEylemTelefon={false}>{null}</ListeSayfasi>)
    expect(masa.container.querySelector('[data-baslik-eylem]')).not.toBeNull()
  })
})

describe('K5 pano rayı', () => {
  it('YanKap rayKirp: ray mutlak konumlu kutuda (yüksekliğe katkısı 0, satırın yüksekliğine kırpılır); varsayılan display:contents', () => {
    const ray = <aside data-test-ray="">Ray</aside>
    const normal = render(<YanKap sol={ray}><div>Gövde</div></YanKap>)
    expect((normal.container.querySelector('[data-yan-ray]') as HTMLElement).style.display).toBe('contents')
    cleanup()
    const kirpik = render(<YanKap sol={ray} rayKirp><div>Gövde</div></YanKap>)
    const kap = kirpik.container.querySelector('[data-yan-ray]') as HTMLElement
    expect(kap.style.display).toBe('')
    expect(kap.style.position).toBe('relative')
    expect((kap.firstElementChild as HTMLElement).style.position).toBe('absolute')
    expect(kap.querySelector('[data-test-ray]')).not.toBeNull()
  })
  it('telefonHaplar: telefonda gorunum bloğu yatay hap şeridi olur (★ kayıtlılar yinelenmez); verilmeyince çizilmez', () => {
    genislik(375)
    const tikla = vi.fn()
    const bloklar = [{ id: 'gorunum', baslik: 'Görünümler', ogeler: [{ id: 'tum', ad: 'Tümü', n: 3, secili: true, onClick: tikla }, { id: 'acik', ad: 'Açık teklif', n: 2, onClick: tikla }, { id: 'k:1', ad: '★ Benim', onClick: tikla }] }]
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(3)} suzgecBlokDuzeni={(v) => [...v, ...bloklar]} />)
    expect(yok.container.querySelectorAll('[data-lt-sayac]').length).toBe(0)
    cleanup()
    const var1 = render(<IstemciListe {...ortak} kayitlar={uret(3)} suzgecBlokDuzeni={(v) => [...v, ...bloklar]} telefonHaplar />)
    const haplar = [...var1.container.querySelectorAll('[data-lt-sayac]')]
    expect(haplar.map((h) => h.textContent)).toEqual(['Tümü3', 'Açık teklif2'])
    expect(haplar[0]?.getAttribute('aria-selected')).toBe('true')
    fireEvent.click(haplar[1] as HTMLElement)
    expect(tikla).toHaveBeenCalledTimes(1)
    delete document.documentElement.dataset.gorsel
  })
})
