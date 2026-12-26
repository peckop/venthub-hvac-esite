import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ArticleBody, type ArticleBlok } from './ArticleBody'
import { BrandStory } from './BrandStory'
import { FAQ } from './FAQ'
import { otoBaglanti } from './otoBaglanti'
import { TermText } from './TermText'

/** TSR-111, Dalga 2 `content`: sunucu çıktısında içerik, davranış, erişilebilirlik, adres şeması, hydrate. */
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const METIN: Record<string, string> = { 'ds.kl-tamam': '{n} / {N} tamam', 't.temizle': 'Temizle', 't.buyut': 'Büyüt', 't.kapat': 'Kapat' }
const BAGLANTI = [{ id: 'kanal', ad: 'kanal fanı', href: '/kanal-fanlari' }]

async function hidrat(oge: React.ReactElement): Promise<string[]> {
  const kap = document.createElement('div')
  kap.innerHTML = renderToString(oge)
  document.body.appendChild(kap)
  const hatalar: string[] = []
  const hata = vi.spyOn(console, 'error').mockImplementation((...a) => { hatalar.push(a.join(' ')) })
  let kok: ReturnType<typeof hydrateRoot> | undefined
  await act(async () => { kok = hydrateRoot(kap, oge, { onRecoverableError: (e) => { hatalar.push(String(e)) } }) })
  await act(async () => { kok?.unmount() })
  hata.mockRestore()
  kap.remove()
  return hatalar
}

it("'use client' yalnız durum ya da olay kullanan dosyada; dangerouslySetInnerHTML yok", () => {
  const beklenen: Record<string, boolean> = { 'ArticleBody.tsx': false, 'ArticleEtkilesim.tsx': true, 'BrandStory.tsx': false, 'FAQ.tsx': true, 'TermText.tsx': true, 'otoBaglanti.tsx': false, 'satirIci.tsx': false }
  for (const [ad, istemci] of Object.entries(beklenen)) {
    const kaynak = readFileSync(path.join(__dirname, ad), 'utf8')
    expect(/^\s*['"]use client['"]/.test(kaynak), ad).toBe(istemci)
    expect(kaynak.includes('dangerouslySetInnerHTML'), ad).toBe(false)
  }
})

describe('otoBaglanti', () => {
  it('adı ilk geçtiği yerde, ekiyle birlikte gerçek bağlantı yapar; kendine bağlanmaz', () => {
    const { container } = render(<p>{otoBaglanti('Kanal fanı serisi ve kanal fanı', { baglantilar: BAGLANTI })}</p>)
    const a = container.querySelectorAll('a')
    expect(a).toHaveLength(1)
    expect(a[0]?.getAttribute('href')).toBe('/kanal-fanlari')
    expect(a[0]?.textContent).toContain('Kanal fanı serisi')
    expect(container.textContent).toBe('Kanal fanı serisi ve kanal fanı')
    expect(otoBaglanti('kanal fanı', { baglantilar: BAGLANTI, haric: 'kanal' })).toBe('kanal fanı')
  })
  it('kötü şemalı adres bağlanmaz', () => {
    expect(otoBaglanti('x fanı', { baglantilar: [{ id: 'x', ad: 'x fanı', href: 'javascript:alert(1)' }] })).toBe('x fanı')
  })
})

describe('FAQ', () => {
  const sorular = [{ soru: 'Soru bir?', cevap: 'Cevap bir: kanal fanı.\n- madde a\n- madde b' }, { soru: 'Soru iki?', cevap: 'Cevap iki.' }, { soru: 'Boş', cevap: '' }]
  it('cevaplar sunucu çıktısında; cevapsız soru çizilmez; hydrate hatasız', async () => {
    const oge = <FAQ baslik="SSS" sorular={sorular} baglantilar={BAGLANTI} />
    const html = renderToString(oge)
    expect(html).toContain('Cevap iki.')
    expect(html).toContain('href="/kanal-fanlari"')
    expect(html).not.toContain('Boş')
    expect(await hidrat(oge)).toEqual([])
  })
  it('açılıp kapanır, tekAcik ötekini kapatır; axe ihlali yok', async () => {
    const { container } = render(<FAQ baslik="SSS" sorular={sorular} tekAcik ilkAcik />)
    const [bir, iki] = screen.getAllByRole('button')
    expect(bir?.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(iki!)
    expect(bir?.getAttribute('aria-expanded')).toBe('false')
    expect(iki?.getAttribute('aria-expanded')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('TermText', () => {
  const terimler = [{ terim: 'EC', tanim: 'Elektronik komütasyonlu motor.', href: '/rehber/ec', hrefMetin: 'Rehberde oku' }]
  it('tanım kapalıyken de sunucu çıktısında; kelime içi eşleşmez', async () => {
    const oge = <TermText metin="Böylece EC motor" terimler={terimler} />
    expect(renderToString(oge)).toContain('Elektronik komütasyonlu motor.')
    expect(await hidrat(oge)).toEqual([])
    render(oge)
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })
  it('açılır, Esc ile kapanır ve odak düğmeye döner; kapalıyken bağlantı sekmede değil; axe ihlali yok', async () => {
    const { container } = render(<TermText as="p" metin="EC motor" terimler={terimler} />)
    const d = screen.getByRole('button', { name: 'EC' })
    const bag = container.querySelector('a')!
    expect(bag.getAttribute('tabindex')).toBe('-1')
    fireEvent.click(d)
    expect(d.getAttribute('aria-expanded')).toBe('true')
    expect(bag.getAttribute('tabindex')).toBeNull()
    bag.focus()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(d.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(d)
    expect((await axe(container)).violations).toEqual([])
  })
  it('açık tanım kutusu 330 px (prototip: içerik 300 + dolgu 30; Tasarım 23 Aralık ölçümü)', () => {
    const { container } = render(<TermText as="p" metin="EC motor" terimler={terimler} />)
    fireEvent.click(screen.getByRole('button', { name: 'EC' }))
    const kutu = container.querySelector('[role="tooltip"]') as HTMLElement
    expect(kutu.getAttribute('style')).toContain('330px')
    expect(kutu.getAttribute('style')).not.toContain('300px')
    // jsdom iç içe min()/calc()'ı bozar; 375'te 80vw = 300 olduğundan genişlik vw'ye dolgu payı eklenerek (calc(80vw + 30px)) tam 330 kalır: kaynak dizgesi.
    expect(readFileSync(path.join(__dirname, 'TermText.tsx'), 'utf8')).toContain("width: 'min(330px, calc(80vw + 30px))'")
  })
  it('boş metinde çizilmez', () => {
    const { container } = render(<TermText metin="" />)
    expect(container.firstChild).toBeNull()
  })
})

describe('BrandStory', () => {
  const paragraf = [{ m: 'Kuruluş öyküsü </script><b>x</b>', k: ['https://www.ornek.com/a'] }, { m: 'Kaynaksız', k: [] }]
  const kilometre = [{ y: '1954', m: 'Kuruldu', k: ['javascript:alert(1)'] }]
  it('kaynaksız öğe çizilmez, JSON-LD kaçışlı ve geçerli, kötü kaynak bağlanmaz; axe ihlali yok', async () => {
    const oge = <BrandStory baslik="Marka" ad="Vortice" kurulus="1954" paragraf={paragraf} kilometre={kilometre} kaynakBaslik="Kaynaklar" />
    const html = renderToString(oge)
    expect(html).not.toContain('</script><b>')
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain('Kaynaksız')
    const { container } = render(oge)
    const ld = JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!) as { name: string; foundingDate: string }
    expect(ld.name).toBe('Vortice')
    expect(ld.foundingDate).toBe('1954')
    expect((await axe(container)).violations).toEqual([])
  })
  it('kaynaklar varsayılan kapalı, kaynakAcik ile açık başlar (MRK-31)', () => {
    const p = [{ m: 'Kuruluş öyküsü', k: ['https://www.ornek.com/a'] }]
    const kapali = render(<BrandStory baslik="Marka" kaynakBaslik="Kaynaklar" paragraf={p} />)
    expect(kapali.getByRole('button', { name: /Kaynaklar/ }).getAttribute('aria-expanded')).toBe('false')
    kapali.unmount()
    const acik = render(<BrandStory baslik="Marka" kaynakBaslik="Kaynaklar" paragraf={p} kaynakAcik />)
    expect(acik.getByRole('button', { name: /Kaynaklar/ }).getAttribute('aria-expanded')).toBe('true')
  })
  it('hiç kaynaklı öğe yoksa bölüm çizilmez', () => {
    const { container } = render(<BrandStory baslik="Marka" kaynakBaslik="Kaynaklar" paragraf={[{ m: 'x', k: [] }]} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('ArticleBody', () => {
  const bloklar: ArticleBlok[] = [
    { t: 'kisaca', baslik: 'Kısaca', li: [{ x: 'Sessizlik [1]', bolum: 'ses' }] },
    { t: 'h3', x: 'Başlık' },
    { t: 'p', x: '**Kalın** metin [1] ve [seri](vh:seri/lineo), [kötü](vh:yok/x) <img src=x onerror=alert(1)>' },
    { t: 'ul', li: [['Baş', 'madde']] },
    { t: 'ol', li: ['ilk'] },
    { t: 'tablo', baslik: 'Tablo', b: ['Seri', 'Debi'], s: [['Lineo', '250'], ['Diğer', '300']] },
    { t: 'bag' },
  ]
  const oge = <ArticleBody bloklar={bloklar} vhAdres={{ 'vh:seri/lineo': '/seri/lineo' }} satirBaglari={{ Lineo: '/seri/lineo' }} ilgili={[{ ad: 'Fan', href: '/fan' }]} metin={METIN} />
  it('gövde sunucu çıktısında; ham HTML metin kalır; bağlantılar gerçek; axe ihlali yok', async () => {
    const html = renderToString(oge)
    expect(html).toContain('madde')
    expect(html).toContain('&lt;img')
    const { container } = render(oge)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByRole('link', { name: 'seri' }).getAttribute('href')).toBe('/seri/lineo')
    expect(screen.queryByRole('link', { name: 'kötü' })).toBeNull()
    expect(screen.getByRole('link', { name: /Lineo/ }).getAttribute('href')).toBe('/seri/lineo')
    expect(screen.getByRole('link', { name: /Sessizlik/ }).getAttribute('href')).toBe('#ses')
    expect(screen.getByRole('link', { name: /Fan/ }).getAttribute('href')).toBe('/fan')
    expect(container.querySelector('sup')?.textContent).toBe('[1]')
    expect((await axe(container)).violations).toEqual([])
  })
  it('tablo hücreleri içerik kutusu modelinde: minWidth 110/140 px padding hariç (prototip bundle.js:29736-29800, 375 px tablo genişliği 468,2)', () => {
    const { container } = render(oge)
    const hucreler = [...container.querySelectorAll('td')] as HTMLElement[]
    expect(hucreler.length).toBeGreaterThan(0)
    for (const td of hucreler) expect(td.style.boxSizing).toBe('content-box')
    expect(hucreler[0]?.style.minWidth).toBe('110px')
    expect(hucreler[1]?.style.minWidth).toBe('140px')
  })
  it('kontrol listesi sayar ve temizlenir', async () => {
    const { container } = render(<ArticleBody bloklar={[{ t: 'kl', li: ['bir', 'iki'] }]} metin={METIN} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'bir' }))
    expect(screen.getByText('1 / 2 tamam')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Temizle' }))
    expect(screen.getByText('0 / 2 tamam')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
  it('ayar, cetvel ve yol blokları seçimle güncellenir; axe ihlali yok; hydrate hatasız', async () => {
    const etkilesim: ArticleBlok[] = [
      { t: 'ayar', baslik: 'Ayar', b: ['Nokta', 'Debi', 'Güç', 'Ses'], s: [['A', '100', '10', '20'], ['B', '200', '30', '40']], ilk: 'ilk yazı', fark: '{ad} sonrası +{d}' },
      { t: 'cetvel', baslik: 'Cetvel', b: ['Mekân'], s: [['Oda', 'uyku', '25', '30'], ['Ofis', 'iş', '35', '40']] },
      { t: 'yol', baslik: 'Yol', kesit: '/kesit.png', kesitAd: 'Kesit', kademeAd: 'Kademe', kademeler: ['1', '2'], ogeler: [{ id: 'emis', ad: 'Emiş', lp: [20, 30] }, { id: 'ufleme', ad: 'Üfleme', lp: [25, 35] }] },
    ]
    const bilesen = <ArticleBody bloklar={etkilesim} metin={METIN} />
    expect(await hidrat(bilesen)).toEqual([])
    const { container } = render(bilesen)
    fireEvent.change(screen.getByRole('slider', { name: 'Nokta' }), { target: { value: '1' } })
    expect(container.textContent).toContain('A sonrası +100')
    fireEvent.click(screen.getByRole('button', { name: 'Ofis' }))
    expect(container.textContent).toContain('Ofis · iş')
    fireEvent.click(screen.getAllByRole('button', { name: 'Emiş' })[0]!)
    expect(screen.getAllByRole('button', { name: 'Emiş' })[0]!.getAttribute('aria-pressed')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
  })
  it('şema görseli tam ekran açılır', () => {
    render(<ArticleBody bloklar={[{ t: 'gorsel', src: '/s.png', alt: 'Şema' }]} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: 'Büyüt: Şema' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
