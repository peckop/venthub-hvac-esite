import { cleanup, fireEvent, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { YaziGovdesi, type YaziGovdesiProps } from './yazi-govdesi'
import { YAZI_ISKELET_ANAHTARLARI, YAZI_SERIT_ANAHTARLARI, yaziBolumOzeti, yaziGirisiniBol, yaziOkunanlariOku } from './yazi-ortak'

/** TSR-169 parça 2: yazı iskeleti. Metin gerçek sözlükten süzülür (yalnız test; gövde sözlük almaz). */
function suz(dil: 'tr' | 'en', anahtarlar: readonly string[]): Record<string, string> {
  const S: Readonly<Record<string, string>> = sozluk(dil)
  const sonuc: Record<string, string> = {}
  for (const a of anahtarlar) { const d = S[a]; if (d !== undefined) sonuc[a] = d }
  return sonuc
}

beforeEach(() => {
  window.localStorage.clear()
  window.scrollBy = () => undefined
})
afterEach(() => cleanup())

const UC_CUMLE = 'Birinci cümle burada [1]. İkinci cümle de burada. Üçüncü cümle düşmemeli [2]. Dördüncü cümle de kalmalı.'
const hazir: YaziGovdesiProps = {
  dil: 'TR',
  mobil: false,
  anasayfaHref: '/tr',
  kokHref: '/tr/bilgi-merkezi',
  kod: 'fan-secimi',
  ad: 'Fan nasıl seçilir?',
  konuAd: 'Verimlilik',
  metin: suz('tr', YAZI_ISKELET_ANAHTARLARI),
  serit: suz('tr', YAZI_SERIT_ANAHTARLARI),
  giris: [UC_CUMLE, 'İkinci paragraf aynen kalır.'],
  bolumler: [
    { id: 'b0', ad: 'Debi nedir', bloklar: [{ t: 'p', x: 'Debi hava miktarıdır. Saatte m³ ile ölçülür.' }, { t: 'p', x: 'GİZLİ-METİN-BİR' }] },
    { id: 'b1', ad: 'Basınç', bloklar: [{ t: 'ul', li: ['Statik basınç düşer. Ayrıntı sonra.', 'GİZLİ-METİN-İKİ'] }] },
    { id: 'b2', ad: 'Ses', bloklar: [{ t: 'h3', x: 'Alt başlık' }] },
  ],
  kisaSn: 40,
  tamamiDk: 11,
  kaynakSayisi: 5,
  teklifHref: '/tr/teklif',
  ilgili: [{ ad: 'Lineo Quiet', href: '/tr/urunler/lineo' }],
}

const yan = (c: HTMLElement) => [...c.querySelectorAll<HTMLAnchorElement>('a[data-vh-yan-satir]')]

describe('Yazı iskeleti yardımcıları', () => {
  it('giriş bölme: ilk iki cümle düz yazı, kalan cümleler ve sonraki paragraflar orijinal işaretlemeyle (BM-95)', () => {
    const g = yaziGirisiniBol([UC_CUMLE, 'İkinci paragraf **kalın** aynen.'])
    expect(g.cevap).toBe('Birinci cümle burada.')
    expect(g.cevapAlt).toBe('İkinci cümle de burada.')
    expect(g.okunacak).toBe('Birinci cümle burada. İkinci cümle de burada.')
    expect(g.kalan).toEqual(['Üçüncü cümle düşmemeli [2]. Dördüncü cümle de kalmalı.', 'İkinci paragraf **kalın** aynen.'])
  })
  it('tek cümle, boş giriş', () => {
    expect(yaziGirisiniBol(['Tek cümle.'])).toMatchObject({ cevap: 'Tek cümle.', cevapAlt: '', kalan: [] })
    expect(yaziGirisiniBol([])).toEqual({ cevap: '', cevapAlt: '', okunacak: '', kalan: [] })
  })
  it('bölüm özeti: ilk paragrafın ilk cümlesi; paragraf yoksa ilk liste öğesi; yoksa boş', () => {
    expect(yaziBolumOzeti([{ t: 'p', x: 'Debi **hava** [1] miktarıdır. Sonra.' }])).toBe('Debi hava miktarıdır.')
    expect(yaziBolumOzeti([{ t: 'ul', li: [['Statik', 'basınç düşer. Ayrıntı.']] }])).toBe('Statik: basınç düşer.')
    expect(yaziBolumOzeti([{ t: 'tablo' }])).toBe('')
  })
  it('okundu kaydı: bozuk kayıt ve bilinmeyen kimlik süzülür', () => {
    expect(yaziOkunanlariOku('["b0","x"]', ['b0', 'b1'])).toEqual(['b0'])
    expect(yaziOkunanlariOku('{bozuk', ['b0'])).toEqual([])
    expect(yaziOkunanlariOku('', ['b0'])).toEqual([])
  })
  it('çizilen anahtarlar TR ve EN sözlükte var (eksik 0)', () => {
    const tr = sozluk('tr') as Readonly<Record<string, string>>
    const en = sozluk('en') as Readonly<Record<string, string>>
    expect(YAZI_ISKELET_ANAHTARLARI.filter((a) => tr[a] === undefined)).toEqual([])
    expect(YAZI_ISKELET_ANAHTARLARI.filter((a) => en[a] === undefined)).toEqual([])
  })
})

describe('YaziGovdesi', () => {
  it('ilk görünen başlık h1 ve tek; kancalar ve dil işareti; ⟦ ve undefined yok', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(container.querySelector('h1')?.textContent).toBe('Fan nasıl seçilir?')
    expect(container.querySelector('h1,h2,h3')?.tagName).toBe('H1')
    const kok = container.querySelector('article[data-vh-yazi]')
    expect(kok?.getAttribute('data-screen-label')).toBe('Yazı')
    expect(kok?.getAttribute('lang')).toBe('tr')
    expect(container.querySelector('[data-vh-yazi-pano]')).not.toBeNull()
    expect(container.textContent).not.toContain('⟦')
    expect(container.innerHTML).not.toContain('⟦')
    expect(container.textContent).not.toContain('undefined')
  })
  it('künye: üç çip, değerler props, yazar ve tarih yok; verilmeyen çip çizilmez', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    expect([...container.querySelectorAll('[data-vh-kunye] li')].map((l) => l.textContent)).toEqual(['40 sn kısa', '11 dk tamamı', '5 kaynak'])
    cleanup()
    const az = render(<YaziGovdesi {...hazir} kisaSn={undefined} kaynakSayisi={undefined} />)
    expect([...az.container.querySelectorAll('[data-vh-kunye] li')].map((l) => l.textContent)).toEqual(['11 dk tamamı'])
    cleanup()
    const hic = render(<YaziGovdesi {...hazir} kisaSn={undefined} tamamiDk={undefined} kaynakSayisi={undefined} />)
    expect(hic.container.querySelector('[data-vh-kunye]')).toBeNull()
  })
  it('kısa cevap: kutuda ilk iki cümle (atıfsız), kalan cümleler kutudan sonra ayrı paragraf, giriş metni kaybolmaz (hüküm 11)', () => {
    const { container } = render(<YaziGovdesi {...hazir} kisacaYuva={<div data-testid="kisaca">Kısaca yuvası</div>} />)
    const kutu = container.querySelector('[data-vh-yazi-kisa]') as HTMLElement
    expect(kutu.getAttribute('aria-label')).toBe('Kısa cevap')
    expect(kutu.textContent).toContain('Birinci cümle burada.')
    expect(kutu.textContent).toContain('İkinci cümle de burada.')
    expect(kutu.textContent).not.toContain('Üçüncü')
    const devam = container.querySelector('[data-vh-giris-devam]') as HTMLElement
    expect(devam.textContent).toContain('Üçüncü cümle düşmemeli')
    expect(devam.textContent).toContain('Dördüncü cümle de kalmalı.')
    expect(devam.textContent).toContain('İkinci paragraf aynen kalır.')
    const sira = [kutu, devam, container.querySelector('[data-testid="kisaca"]') as HTMLElement]
    expect(sira[0]!.compareDocumentPosition(sira[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(sira[1]!.compareDocumentPosition(sira[2]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('bölüm kartları: no, h3, özet data-nosnippet, Devamını oku; tam metin hidden kapta DOM\'da (hüküm 12)', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    const kartlar = [...container.querySelectorAll<HTMLElement>('article[id^="b"]')]
    expect(kartlar.map((k) => k.id)).toEqual(['b0', 'b1', 'b2'])
    expect(container.querySelectorAll('h2')).toHaveLength(1)
    expect(container.querySelectorAll('article[id^="b"] h3').length).toBeGreaterThanOrEqual(3)
    expect(kartlar[0]?.textContent).toContain('01')
    expect(kartlar[0]?.querySelector('p[data-nosnippet]')?.textContent).toBe('Debi hava miktarıdır.')
    expect(kartlar[1]?.querySelector('p[data-nosnippet]')?.textContent).toBe('Statik basınç düşer.')
    expect(kartlar[2]?.querySelector('p[data-nosnippet]')).toBeNull()
    for (const k of kartlar) expect(k.querySelector('[data-vh-tam]')?.hasAttribute('hidden')).toBe(true)
    expect(kartlar[0]?.querySelector('[data-vh-tam]')?.textContent).toContain('GİZLİ-METİN-BİR')
    expect(kartlar[1]?.querySelector('[data-vh-tam]')?.textContent).toContain('GİZLİ-METİN-İKİ')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
  it('sunucu HTML: panel kapalıyken bölüm tam metinleri ve girişin kalanı bulunur, ⟦ yok (hüküm 12)', () => {
    const html = renderToString(<YaziGovdesi {...hazir} />)
    expect(html).toContain('GİZLİ-METİN-BİR')
    expect(html).toContain('GİZLİ-METİN-İKİ')
    expect(html).toContain('Dördüncü cümle de kalmalı.')
    expect(html).not.toContain('⟦')
    expect(html).toContain('data-vh-tam')
  })
  it('yan liste: satır sayısı = bölüm, #id bağı, ilk etkin yok; basınca etkin ve aria-current; teklif tek dolu eylem', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    const satirlar = yan(container)
    expect(satirlar.map((a) => a.getAttribute('href'))).toEqual(['#b0', '#b1', '#b2'])
    expect(container.querySelector('aside')?.getAttribute('aria-label')).toBe('İçindekiler')
    expect(container.querySelector('aside')?.textContent).toContain('01')
    fireEvent.click(satirlar[1] as HTMLElement)
    expect(yan(container).map((a) => a.getAttribute('aria-current'))).toEqual([null, 'true', null])
    const teklif = [...container.querySelectorAll('aside a')].filter((a) => a.textContent === 'Teklif iste')
    expect(teklif).toHaveLength(1)
    expect(teklif[0]?.getAttribute('href')).toBe('/tr/teklif')
  })
  it('Devamını oku: panel açılır (NN · ad), okundu işaretlenir, sayaç ve Baştan; Sonraki son bölümde Kapat; kayıt yerel', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    const dugme = [...container.querySelectorAll('article#b0 button')].find((b) => b.textContent?.includes('Devamını oku')) as HTMLElement
    fireEvent.click(dugme)
    const pencere = document.querySelector('[role="dialog"]') as HTMLElement
    expect(pencere.textContent).toContain('01 · Debi nedir')
    expect(pencere.textContent).toContain('Sonraki: Basınç')
    expect(pencere.textContent).toContain('Lineo Quiet')
    expect(JSON.parse(window.localStorage.getItem('vh-yazi-okunan:fan-secimi') ?? '[]')).toEqual(['b0'])
    expect(container.querySelector('aside')?.textContent).toContain('✓ 1 / 3 okundu')
    expect(container.querySelector('aside [aria-label="Okundu"]')?.textContent).toBe('✓')
    const sonraki = [...pencere.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Sonraki')) as HTMLElement
    fireEvent.click(sonraki)
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('02 · Basınç')
    const sifirla = [...container.querySelectorAll('aside button')].find((b) => b.textContent === 'Baştan') as HTMLElement
    fireEvent.click(sifirla)
    expect(window.localStorage.getItem('vh-yazi-okunan:fan-secimi')).toBeNull()
    expect(container.querySelector('aside')?.textContent).not.toContain('okundu')
  })
  it('telefon: yan liste, sayaç ve Teklif iste yok; sayfada dolu kiremit düğme yok (hüküm 21); h1 yine tek', () => {
    const { container } = render(<YaziGovdesi {...hazir} mobil />)
    expect(container.querySelector('aside')).toBeNull()
    expect(container.textContent).not.toContain('Teklif iste')
    expect(container.querySelector('article[data-vh-yazi]')?.getAttribute('data-mob')).toBe('1')
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })
  it('EN: üstte yalnız-Türkçe notu, gövde lang="tr" kalır', () => {
    const { container } = render(<YaziGovdesi {...hazir} dil="EN" metin={suz('en', YAZI_ISKELET_ANAHTARLARI)} serit={suz('en', YAZI_SERIT_ANAHTARLARI)} />)
    const not = container.querySelector('p[role="note"]')
    expect(not?.textContent).toBe('This article is currently available in Turkish only.')
    expect(not?.getAttribute('lang')).toBe('en')
    expect(container.querySelector('article[data-vh-yazi]')?.getAttribute('lang')).toBe('tr')
    expect(container.textContent).not.toContain('⟦')
    expect(container.innerHTML).not.toContain('⟦')
  })
  it('boş yollar: bölümsüz yazıda kısa cevap, yan liste ve kart ızgarası yok; başlık yine h1', () => {
    const { container } = render(<YaziGovdesi {...hazir} bolumler={[]} giris={[]} />)
    expect(container.querySelector('[data-vh-yazi-kisa]')).toBeNull()
    expect(container.querySelector('aside')).toBeNull()
    expect(container.querySelectorAll('article[id^="b"]')).toHaveLength(0)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })
  it('sesli okuma: destek yoksa not, varsa aria-pressed anahtar düğmesi (açılır/kapanır)', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    expect(container.querySelector('[data-vh-yazi-kisa] button')).toBeNull()
    expect(container.querySelector('[data-vh-yazi-kisa]')?.textContent).toContain('desteklemiyor')
    cleanup()
    const konusulan: string[] = []
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { cancel: () => undefined, speak: (u: { text: string }) => { konusulan.push(u.text) } } })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: function Utterance(this: { text: string }, t: string) { this.text = t } })
    try {
      const acik = render(<YaziGovdesi {...hazir} />)
      const d = acik.container.querySelector('[data-vh-yazi-kisa] button') as HTMLElement
      expect(d.getAttribute('aria-pressed')).toBe('false')
      fireEvent.click(d)
      expect(d.getAttribute('aria-pressed')).toBe('true')
      expect(konusulan).toEqual(['Birinci cümle burada. İkinci cümle de burada.'])
      fireEvent.click(d)
      expect(d.getAttribute('aria-pressed')).toBe('false')
    } finally {
      Reflect.deleteProperty(window, 'speechSynthesis')
      Reflect.deleteProperty(window, 'SpeechSynthesisUtterance')
    }
  })
})
