import { cleanup, fireEvent, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import { sozluk } from '@/i18n'
import { YaziGovdesi, type YaziGovdesiProps } from './yazi-govdesi'
import { yaziOneCikanTablo } from './yazi-blok-parcalari'
import { YAZI_ISKELET_ANAHTARLARI, YAZI_SERIT_ANAHTARLARI, YAZI_SIRADA_ANAHTARLARI } from './yazi-ortak'

const itme = vi.fn<(adres: string) => void>()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: (a: string) => itme(a) }) }))

/** TSR-169 parça 3: gövde blokları, SSS, kaynaklar, not, "Sırada ne var?". Metin gerçek sözlükten süzülür (yalnız test). */
function suz(dil: 'tr' | 'en', anahtarlar: readonly string[]): Record<string, string> {
  const S: Readonly<Record<string, string>> = sozluk(dil)
  const sonuc: Record<string, string> = {}
  for (const a of anahtarlar) { const d = S[a]; if (d !== undefined) sonuc[a] = d }
  return sonuc
}

beforeEach(() => {
  window.localStorage.clear()
  window.scrollBy = () => undefined
  itme.mockClear()
})
afterEach(() => cleanup())

const TABLO = { t: 'tablo', b: ['Tür', 'Ses'], s: [['Radyal [1]', '45 dB'], ['Aksiyel', '50 dB']] }
const hazir: YaziGovdesiProps = {
  dil: 'TR',
  mobil: false,
  anasayfaHref: '/tr',
  kokHref: '/tr/bilgi-merkezi',
  kod: 'fan',
  ad: 'Fan nasıl seçilir?',
  metin: suz('tr', [...YAZI_ISKELET_ANAHTARLARI, ...YAZI_SIRADA_ANAHTARLARI]),
  serit: suz('tr', YAZI_SERIT_ANAHTARLARI),
  giris: ['Birinci cümle. İkinci cümle.'],
  bolumler: [
    { id: 'b0', ad: 'Giriş bölümü', bloklar: [{ t: 'p', x: 'Düz bölüm. Ayrıntı.' }] },
    { id: 'b1', ad: 'Karşılaştırma', bloklar: [{ t: 'p', x: 'Tabloya bak. [Lineo](vh:aile/lineo)' }, TABLO, { t: 'ol', li: ['Bir', 'İki'] }] },
    { id: 'b2', ad: 'İkinci tablo', bloklar: [{ t: 'p', x: 'Başka.' }, { t: 'tablo', b: ['A'], s: [['X']] }] },
  ],
  kisaca: [{ x: 'Birinci madde [1].' }, { x: 'İkinci madde.' }],
  sss: [
    { soru: 'Fan nedir?', bloklar: [{ t: 'p', x: 'CEVAP-BİR [2]' }] },
    { soru: 'Ses?', bloklar: [{ t: 'p', x: 'CEVAP-İKİ' }, { t: 'ul', li: ['madde'] }] },
  ],
  kaynaklar: [{ t: 'ol', li: ['EN 1234, Fan standardı', 'https://ornek.example/belge'] }],
  not: [{ t: 'p', x: 'Bu yazı genel mühendislik bilgisi verir; **projeye özel** hesabın yerini tutmaz.' }, { t: 'p', x: 'İkinci not paragrafı.' }],
  sirada: {
    baslik: 'Sırada ne var?',
    basaDon: 'Başa dön',
    satirBaslik: 'Yazıda geçen seriler',
    satirlar: Array.from({ length: 8 }, (_, i) => ({ ad: 'Seri ' + (i + 1), href: '/tr/urunler/s' + (i + 1) })),
    rehberler: { ad: 'Öteki rehberler →', alt: 'Seçim ve kurulum rehberleri.', href: '/tr/bilgi-merkezi' },
    liste: { ad: 'Teklif listesine git ({n} ürün)', alt: 'Listenizi gönderin.' },
  },
}

describe('Gövde blokları: Kısaca ve öne çıkan tablo', () => {
  it('Kısaca: başlık, düz özet maddeleri, atıf numarası silinir; madde yoksa kutu yok', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    const kutu = container.querySelector('[data-vh-kisaca]') as HTMLElement
    expect(kutu.textContent).toContain('Kısaca')
    expect(kutu.textContent).toContain('Birinci madde.')
    expect(kutu.textContent).not.toContain('[1]')
    expect(kutu.querySelectorAll('a')).toHaveLength(0)
    cleanup()
    const yok = render(<YaziGovdesi {...hazir} kisaca={undefined} />)
    expect(yok.container.querySelector('[data-vh-kisaca]')).toBeNull()
  })
  it('öne çıkan tablo: ilk tablolu bölümün adı üst etiket, yalnız ilk tablo; bölümün paragrafı çıkmaz', () => {
    expect(yaziOneCikanTablo(hazir.bolumler)?.bolumAd).toBe('Karşılaştırma')
    expect(yaziOneCikanTablo([{ ad: 'x', bloklar: [{ t: 'p', x: 'y' }] }])).toBeNull()
    const { container } = render(<YaziGovdesi {...hazir} />)
    const bolum = container.querySelector('[data-vh-yazi-tablo]') as HTMLElement
    expect(bolum.querySelector('span')?.textContent).toBe('Karşılaştırma')
    expect(bolum.querySelectorAll('table')).toHaveLength(1)
    expect(bolum.textContent).not.toContain('Tabloya bak')
    expect(bolum.textContent).toContain('45 dB')
    expect(bolum.querySelector('[role="region"]')?.getAttribute('tabindex')).toBe('0')
  })
  it('tablo satır bağı Ürün çözücüsünden: eşleşen ilk hücre bağlanır, eşleşmeyen düz kalır', () => {
    const { container } = render(<YaziGovdesi {...hazir} satirBaglari={{ 'Radyal [1]': '/tr/urunler/radyal' }} />)
    const tablo = container.querySelector('[data-vh-yazi-tablo]') as HTMLElement
    expect([...tablo.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/tr/urunler/radyal'])
  })
  it('sıra: kısa cevap, Kısaca, tablo, bölüm kartları', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    const sira = ['[data-vh-yazi-kisa]', '[data-vh-kisaca]', '[data-vh-yazi-tablo]', 'article#b0'].map((s) => container.querySelector(s) as HTMLElement)
    for (let i = 0; i < sira.length - 1; i++) expect((sira[i] as HTMLElement).compareDocumentPosition(sira[i + 1] as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('Gövde blokları: bağlantılar (vh:) ve bloklar', () => {
  it('vh: bağlantı Ürün adresiyle bağlanır, çözülemeyen düz yazı kalır; ham vh: adresi sızmaz', () => {
    const cozulen = render(<YaziGovdesi {...hazir} vhAdres={{ 'vh:aile/lineo': '/tr/urunler/lineo' }} />)
    const tam = cozulen.container.querySelector('article#b1 [data-vh-tam]') as HTMLElement
    expect([...tam.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toContain('/tr/urunler/lineo')
    cleanup()
    const yok = render(<YaziGovdesi {...hazir} />)
    const tam2 = yok.container.querySelector('article#b1 [data-vh-tam]') as HTMLElement
    expect(tam2.querySelectorAll('a')).toHaveLength(0)
    expect(tam2.textContent).toContain('Lineo')
    expect(yok.container.innerHTML).not.toContain('href="vh:')
  })
  it('sıralı liste numaraları 01, 02', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    const tam = container.querySelector('article#b1 [data-vh-tam]') as HTMLElement
    expect(tam.textContent).toContain('01')
    expect(tam.textContent).toContain('02')
  })
})

describe('SSS, kaynaklar, not', () => {
  it('sıra SSS → Kaynaklar → Not; SSS h2 ve soru, cevaplar kapalıyken de DOM\'da; kaynak adresleri düz metin', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    const sss = container.querySelector('#y-sss') as HTMLElement
    const kaynak = container.querySelector('#y-kaynak') as HTMLElement
    const not = [...container.querySelectorAll('[role="status"]')].find((x) => x.textContent?.includes('Bu yazı genel')) as HTMLElement
    expect(sss.querySelector('h2')?.textContent).toBe('Sık sorulan sorular')
    expect(sss.textContent).toContain('Fan nedir?')
    expect(sss.textContent).toContain('CEVAP-BİR')
    expect(sss.textContent).toContain('CEVAP-İKİ')
    expect(sss.querySelectorAll('[aria-expanded="true"]')).toHaveLength(0)
    expect(sss.compareDocumentPosition(kaynak) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // URN-285: uzun kaynak adresi telefonda sayfayı yatay taşırıyordu (375 yerine 725 px; jsdom genişlik ölçemez, bu yüzden kural kendisi kapıdır).
    // URN-410: prototipte uzun adres SARMAZ (satır kırma kuralı yok); taşmayı bölümün kendisi değil gövdesi yatay kaydırarak karşılar, satır kırma zorlanmaz.
    expect(kaynak.style.overflowWrap).toBe('')
    expect(kaynak.style.minWidth).toBe('0px')
    const kaynakGovdesi = kaynak.querySelector('ol')?.parentElement as HTMLElement
    expect(kaynakGovdesi.style.overflowX).toBe('auto')
    expect(kaynak.compareDocumentPosition(not) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(kaynak.querySelector('h2')?.textContent).toBe('Kaynaklar')
    expect(kaynak.textContent).toContain('01')
    expect(kaynak.textContent).toContain('EN 1234, Fan standardı')
    expect(kaynak.querySelectorAll('a')).toHaveLength(0)
    expect(not.textContent).toContain('Not')
    expect(not.textContent).toContain('İkinci not paragrafı.')
  })
  it('FAQPage işaretlemesi yok (BM-154); sütun en çok 880 px token', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    expect(container.innerHTML).not.toContain('FAQPage')
    expect((container.querySelector('[data-vh-yazi-son]') as HTMLElement).style.maxWidth).toBe('var(--yazi-okuma-dar)')
  })
  it('boş yollar: SSS, kaynak ve not yoksa bölümler ve başlıkları çizilmez; cevapsız soru çizilmez', () => {
    const { container } = render(<YaziGovdesi {...hazir} sss={[{ soru: 'Boş?', bloklar: [] }]} kaynaklar={[]} not={[]} />)
    expect(container.querySelector('#y-sss')).toBeNull()
    expect(container.querySelector('#y-kaynak')).toBeNull()
    expect(container.querySelector('[data-vh-yazi-son]')).toBeNull()
    expect(container.textContent).not.toContain('Sık sorulan sorular')
  })
  it('sunucu HTML: SSS cevabı, kaynaklar, not ve Kısaca metinde; ⟦ yok', () => {
    const html = renderToString(<YaziGovdesi {...hazir} />)
    for (const s of ['CEVAP-BİR', 'CEVAP-İKİ', 'EN 1234, Fan standardı', 'İkinci not paragrafı.', 'Birinci madde.']) expect(html).toContain(s)
    expect(html).not.toContain('⟦')
  })
  it('çizilen anahtarlar TR ve EN sözlükte var (eksik 0)', () => {
    const tr = sozluk('tr') as Readonly<Record<string, string>>
    const en = sozluk('en') as Readonly<Record<string, string>>
    const hepsi = [...YAZI_ISKELET_ANAHTARLARI, ...YAZI_SIRADA_ANAHTARLARI]
    expect(hepsi.filter((a) => tr[a] === undefined)).toEqual([])
    expect(hepsi.filter((a) => en[a] === undefined)).toEqual([])
  })
})

describe('Sırada ne var', () => {
  const bos = () => undefined
  const liste: KabukListesi = {
    urunler: [{ sku: 'A', ad: 'A', adet: 1 }, { sku: 'B', ad: 'B', adet: 1 }],
    ekle: bos, onAdet: bos, onSil: bos, onGeriKoy: bos, onTemizle: bos, onAc: bos, iller: [],
  }
  it('liste boşken teklif kartı yok, "Öteki rehberler" her zaman var; en çok 6 fotoğrafsız seri satırı', () => {
    const { container } = render(<YaziGovdesi {...hazir} />)
    const bant = container.querySelector('[data-vh-sonraki]') as HTMLElement
    expect(bant.querySelector('h2')?.textContent).toBe('Sırada ne var?')
    expect(bant.textContent).toContain('Başa dön')
    expect(bant.textContent).not.toContain('Teklif listesine git')
    expect(bant.textContent).toContain('Öteki rehberler')
    expect(bant.textContent).toContain('Yazıda geçen seriler')
    expect(bant.textContent).toContain('Seri 6')
    expect(bant.textContent).not.toContain('Seri 7')
    expect(bant.querySelectorAll('img')).toHaveLength(0)
    expect(bant.textContent).not.toContain('Baktığınız')
    fireEvent.click([...bant.querySelectorAll('button')].find((b) => b.textContent?.includes('Seri 2')) as HTMLElement)
    expect(itme).toHaveBeenLastCalledWith('/tr/urunler/s2')
    fireEvent.click([...bant.querySelectorAll('button')].find((b) => b.textContent?.includes('Öteki rehberler')) as HTMLElement)
    expect(itme).toHaveBeenLastCalledWith('/tr/bilgi-merkezi')
  })
  it('listede ürün varsa "Teklif listesine git (2 ürün)" kartı ilk sırada', () => {
    const { container } = render(<KabukListeBaglam.Provider value={liste}><YaziGovdesi {...hazir} /></KabukListeBaglam.Provider>)
    const kartlar = [...(container.querySelector('[data-vh-sonraki]') as HTMLElement).querySelectorAll('button')].map((b) => b.textContent ?? '').filter((t) => !t.includes('Başa dön'))
    expect(kartlar[0]).toContain('Teklif listesine git (2 ürün)')
  })
  it('seri yoksa satır başlığı çizilmez; sirada verilmezse bant yok', () => {
    const { container } = render(<YaziGovdesi {...hazir} sirada={hazir.sirada ? { ...hazir.sirada, satirlar: [] } : undefined} />)
    expect(container.textContent).not.toContain('Yazıda geçen seriler')
    cleanup()
    const yok = render(<YaziGovdesi {...hazir} sirada={undefined} />)
    expect(yok.container.querySelector('[data-vh-sonraki]')).toBeNull()
  })
})

describe('OPS ek maddeleri', () => {
  it('(1) bölümsüz yazıda kısa cevap kutusu yok ama girişin TAMAMI düz paragraf olarak sayfada (ilk iki cümle kaybolmaz)', () => {
    const giris = ['Birinci cümle. İkinci cümle. Üçüncü cümle.', 'İkinci paragraf.']
    const { container } = render(<YaziGovdesi {...hazir} bolumler={[]} giris={giris} />)
    expect(container.querySelector('[data-vh-yazi-kisa]')).toBeNull()
    const devam = container.querySelector('[data-vh-giris-devam]') as HTMLElement
    expect(devam.textContent).toContain('Birinci cümle.')
    expect(devam.textContent).toContain('İkinci cümle.')
    expect(devam.textContent).toContain('Üçüncü cümle.')
    expect(devam.textContent).toContain('İkinci paragraf.')
    expect(devam.querySelectorAll('p')).toHaveLength(2)
    const html = renderToString(<YaziGovdesi {...hazir} bolumler={[]} giris={giris} />)
    expect(html).toContain('Birinci cümle.')
    expect(html).toContain('İkinci cümle.')
  })
  it('(1) bölümlü yazıda kutuda iki cümle, devamda yalnız kalanı (çift yazım yok)', () => {
    const { container } = render(<YaziGovdesi {...hazir} giris={['Birinci cümle. İkinci cümle. Üçüncü cümle.']} />)
    expect((container.querySelector('[data-vh-giris-devam]') as HTMLElement).textContent).toBe('Üçüncü cümle.')
  })
  it('(2) bölüm tam metni gizli kapta ve panelde iki kez çizilir; ArticleBody id basmaz: çift id yok (panel kapalı ve açık)', () => {
    const bloklu: YaziGovdesiProps = {
      ...hazir,
      bolumler: [
        { id: 'b0', ad: 'Karışık', bloklar: [{ t: 'p', x: 'Düz.' }, TABLO, { t: 'ol', li: ['Bir'] }, { t: 'ul', li: ['x'] }, { t: 'h3', x: 'Alt' }, { t: 'kl', li: ['Madde'] }] },
        { id: 'b1', ad: 'İkinci', bloklar: [{ t: 'p', x: 'Başka.' }] },
      ],
    }
    const ciftler = (): string[] => {
      const say = new Map<string, number>()
      for (const e of document.querySelectorAll('[id]')) say.set(e.id, (say.get(e.id) ?? 0) + 1)
      return [...say].filter(([, n]) => n > 1).map(([id]) => id)
    }
    const { container } = render(<YaziGovdesi {...bloklu} />)
    expect(ciftler()).toEqual([])
    fireEvent.click([...container.querySelectorAll('article#b0 button')].find((b) => b.textContent?.includes('Devamını oku')) as HTMLElement)
    const pencere = document.querySelector('[role="dialog"]') as HTMLElement
    expect(pencere.textContent).toContain('Düz.')
    expect(container.querySelector('article#b0 [data-vh-tam]')?.textContent).toContain('Düz.')
    expect(ciftler()).toEqual([])
    expect(pencere.querySelectorAll('[id^="b"]')).toHaveLength(0)
  })
})
