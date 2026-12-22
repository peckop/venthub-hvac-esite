import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { BilgiMerkeziGovdesi, type BilgiMerkeziGovdesiProps, type BilgiMerkeziYazi } from './bilgi-merkezi-govdesi'
import { BM_LISTE_ANAHTARLARI, BM_SERIT_ANAHTARLARI, bmMetinKur } from './bilgi-merkezi-ortak'

/** TSR-169 parça 1: Bilgi Merkezi liste gövdesi. Metin gerçek sözlükten süzülür (yalnız test; gövde sözlük almaz). */
function suz(dil: 'tr' | 'en', anahtarlar: readonly string[]): Record<string, string> {
  const S: Readonly<Record<string, string>> = sozluk(dil)
  const sonuc: Record<string, string> = {}
  for (const a of anahtarlar) { const d = S[a]; if (d !== undefined) sonuc[a] = d }
  return sonuc
}

afterEach(() => cleanup())

const Y = (kimlik: string, konu: string, konuAd: string, ek: Partial<BilgiMerkeziYazi> = {}): BilgiMerkeziYazi => ({
  kimlik, ad: 'Yazı ' + kimlik, ozet: 'Özet ' + kimlik, konu, konuAd, okumaDk: 12, href: '/tr/bilgi-merkezi/' + kimlik, ...ek,
})

const hazir: BilgiMerkeziGovdesiProps = {
  dil: 'TR',
  mobil: false,
  anasayfaHref: '/tr',
  metin: suz('tr', BM_LISTE_ANAHTARLARI),
  serit: suz('tr', BM_SERIT_ANAHTARLARI),
  yazilar: [
    Y('demir', 'verimlilik', 'Verimlilik', { gorsel: '/x/demir.png' }),
    Y('mutfak', 'konfor', 'Konfor'),
    Y('plug', 'verimlilik', 'Verimlilik', { ozet: 'Plug fan nedir', okumaDk: undefined }),
    Y('patlayici', 'guvenlik', 'Güvenlik'),
  ],
}

const kartlar = (c: HTMLElement) => [...c.querySelectorAll<HTMLAnchorElement>('[data-vh-bilgi] a[href^="/tr/bilgi-merkezi/"]')]
const cipler = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('[role="group"] button')]

describe('konusu tanımsız yazı (URN-204)', () => {
  it('konu adı boş yazı için boş çip çizilmez; yazı "Tümü" altında yine listelenir', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} yazilar={[Y('a', 'verimlilik', 'Verimlilik'), Y('b', '', '')]} />)
    expect(cipler(container).map((c) => c.textContent)).toEqual(expect.not.arrayContaining(['']))
    expect(cipler(container)).toHaveLength(2)
    expect(kartlar(container)).toHaveLength(2)
  })
})

describe('Bilgi Merkezi sözlük anahtarları', () => {
  it('çizilen anahtarların hepsi iki dilde sözlükte var (ds.bm-liste-alt, ds.bm-ara, ds.bm-bos URN-204\'te site-ek\'e eklendi)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const s = sozluk(dil) as Readonly<Record<string, string>>
      expect(BM_LISTE_ANAHTARLARI.filter((a) => s[a] === undefined), dil).toEqual([])
    }
  })
  it('eksik anahtar ⟦anahtar⟧, yer tutucular dolar', () => {
    const A = bmMetinKur({ 'a.b': '{n} yazı' })
    expect(A('a.b', { n: 3 })).toBe('3 yazı')
    expect(A('yok')).toBe('⟦yok⟧')
  })
})

describe('BilgiMerkeziGovdesi (liste)', () => {
  it('tam bir h1, test kancaları, kart başına bir bağlantı, verilen sıra, ⟦ yok', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} />)
    const h1 = container.querySelectorAll('h1')
    expect(h1).toHaveLength(1)
    expect(h1[0]?.textContent).toBe('Bilgi Merkezi')
    const kok = container.querySelector('[data-vh-bilgi]')
    expect(kok?.getAttribute('data-screen-label')).toBe('Bilgi Merkezi')
    expect(kok?.getAttribute('lang')).toBe('tr')
    expect(kartlar(container).map((a) => a.getAttribute('href'))).toEqual([
      '/tr/bilgi-merkezi/demir', '/tr/bilgi-merkezi/mutfak', '/tr/bilgi-merkezi/plug', '/tr/bilgi-merkezi/patlayici',
    ])
    expect(container.textContent).not.toContain('⟦')
    expect(container.textContent).not.toContain('undefined')
  })
  it('başlık altı satırı ve yazı sayısı; kart okuma süresi yalnız verilince, tarih çizilmez', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} />)
    expect(container.textContent).toContain('Havalandırma ürünlerini seçerken')
    expect(container.textContent).toContain('4 yazı')
    expect(container.textContent).toContain('12 dk okuma')
    expect(container.textContent?.match(/dk okuma/g)).toHaveLength(3)
  })
  it('yeni sözlük anahtarı varsa eskisinin önüne geçer (EN yanlış cümleye düşmez)', () => {
    const metin = { ...hazir.metin, 'ds.bm-liste-alt': 'Yeni alt satır', 'ds.bm-ara': 'Yazılarda ara (yeni)' }
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} metin={metin} />)
    expect(container.textContent).toContain('Yeni alt satır')
    expect(container.textContent).not.toContain('Havalandırma ürünlerini seçerken')
    expect(container.querySelector('input')?.getAttribute('placeholder')).toBe('Yazılarda ara (yeni)')
  })
  it('konu çipleri: Tümü + ilk görünme sırası; seçim süzer, yeniden basınca kalkar; aria-pressed', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} />)
    expect(cipler(container).map((b) => (b.textContent ?? '').replace('✓', '').trim())).toEqual(['Tümü', 'Verimlilik', 'Konfor', 'Güvenlik'])
    const verimlilik = cipler(container)[1] as HTMLButtonElement
    fireEvent.click(verimlilik)
    expect(kartlar(container).map((a) => a.getAttribute('href'))).toEqual(['/tr/bilgi-merkezi/demir', '/tr/bilgi-merkezi/plug'])
    expect(cipler(container)[1]?.getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).toContain('2 yazı')
    expect(container.querySelector('section[aria-label="Verimlilik"]')).not.toBeNull()
    fireEvent.click(cipler(container)[1] as HTMLButtonElement)
    expect(kartlar(container)).toHaveLength(4)
    expect(container.querySelector('section[aria-label="Tüm yazılar"]')).not.toBeNull()
  })
  it('arama: ızgara süzülür, öneri satırının alt satırı yalnız konu adı, "undefined" aranamaz', async () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} />)
    const girdi = container.querySelector('input') as HTMLInputElement
    fireEvent.change(girdi, { target: { value: 'plug' } })
    await waitFor(() => expect(container.querySelectorAll('[role="option"]').length).toBeGreaterThanOrEqual(1))
    expect(kartlar(container).filter((a) => a.getAttribute('role') !== 'option')).toHaveLength(1)
    const secenekler = [...container.querySelectorAll('[role="option"]')]
    expect(secenekler.map((s) => s.textContent).join('|')).not.toContain('undefined')
    expect(secenekler[0]?.textContent).toContain('Verimlilik')
    fireEvent.change(girdi, { target: { value: 'undefined' } })
    await waitFor(() => expect(container.querySelector('[role="status"]')).not.toBeNull())
    expect(container.querySelectorAll('[data-vh-bilgi] a[href^="/tr/bilgi-merkezi/"]:not([role="option"])')).toHaveLength(0)
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Eşleşme yok')
  })
  it('süzgeçte sıfır: eşleşme yok kutusu, ızgara ve sayı satırı yok', async () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} />)
    fireEvent.change(container.querySelector('input') as HTMLInputElement, { target: { value: 'zzzz' } })
    await waitFor(() => expect(container.querySelector('[role="status"]')).not.toBeNull())
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Yazımı denetleyin')
    expect(container.querySelector('section[aria-label]')).toBeNull()
    expect(container.textContent).not.toMatch(/\d+ yazı/)
  })
  it('veri hiç yok (EN kökü dahil): boş durum çizilir, çip yalnız Tümü, tek h1, ızgara yok', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} dil="EN" metin={suz('en', BM_LISTE_ANAHTARLARI)} serit={suz('en', BM_SERIT_ANAHTARLARI)} yazilar={[]} />)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(container.querySelector('h1')?.textContent).toBe('Knowledge Centre')
    expect(cipler(container).map((b) => (b.textContent ?? '').replace('✓', '').trim())).toEqual(['All'])
    expect(container.querySelector('[role="status"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-vh-bilgi] a[href^="/"]')).toHaveLength(0)
    expect(container.querySelector('[data-vh-bilgi]')?.getAttribute('lang')).toBe('en')
    expect(container.textContent).not.toContain('⟦')
  })
  it('yazıya özgü boş metin (ds.bm-bos) varsa etiketsiz o yazılır', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} metin={{ ...hazir.metin, 'ds.bm-bos': 'Henüz yazı yok.' }} yazilar={[]} />)
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Henüz yazı yok.')
    expect(container.textContent).not.toContain('Eşleşme yok')
  })
  it('EN: sayı ve okuma metni İngilizce', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} dil="EN" metin={suz('en', BM_LISTE_ANAHTARLARI)} serit={suz('en', BM_SERIT_ANAHTARLARI)} />)
    expect(container.textContent).toContain('4 articles')
    expect(container.textContent).toContain('12 min read')
  })
  it('fotoğrafı olmayan kartta görsel kutusu yok, olanda tek görsel; h1 mobil almaz (prototip aynen)', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} yazilar={[hazir.yazilar[1] as BilgiMerkeziYazi]} />)
    expect(container.querySelectorAll('[data-vh-bilgi] img')).toHaveLength(0)
    cleanup()
    const foto = render(<BilgiMerkeziGovdesi {...hazir} yazilar={[hazir.yazilar[0] as BilgiMerkeziYazi]} />)
    expect(foto.container.querySelectorAll('[data-vh-bilgi] img')).toHaveLength(1)
  })
  it('telefon bayrağı işaretlenir; sayfa kabı mevcut yan boşluk sınıfını taşır', () => {
    const { container } = render(<BilgiMerkeziGovdesi {...hazir} mobil />)
    expect(container.querySelector('[data-vh-bilgi]')?.getAttribute('data-mob')).toBe('1')
    expect(container.querySelector('main')?.className).toContain('px-bosluk-16')
  })
})
