import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ustSayfayiOku } from '@/components/kabuk/geri-kaydi'
import { sozluk } from '@/i18n'
import { UygulamaAlaniGovdesi, type UygulamaAlaniGovdesiProps } from './uygulama-alani-govdesi'
import { UygulamaAlanlariGovdesi, type UygulamaAlanlariGovdesiProps } from './uygulama-alanlari-govdesi'
import { UA_ALAN_ANAHTARLARI, UA_LISTE_ANAHTARLARI, UA_SERIT_ANAHTARLARI, uaMetinKur } from './uygulama-alanlari-ortak'

/** TSR-168: Uygulama alanları sunum gövdeleri. Metin gerçek sözlükten süzülür (yalnız test; gövde sözlük almaz). */
function suz(dil: 'tr' | 'en', anahtarlar: readonly string[]): Record<string, string> {
  const S: Readonly<Record<string, string>> = sozluk(dil)
  const sonuc: Record<string, string> = {}
  for (const a of anahtarlar) { const d = S[a]; if (d !== undefined) sonuc[a] = d }
  return sonuc
}

afterEach(() => cleanup())

const KARO = (kimlik: string, ek: Partial<UygulamaAlanlariGovdesiProps['karolar'][number]> = {}) => ({ kimlik, ad: 'Ad ' + kimlik, href: '/tr/uygulama-alanlari/' + kimlik, ...ek })

const liste: UygulamaAlanlariGovdesiProps = {
  dil: 'TR',
  mobil: false,
  anasayfaHref: '/tr',
  metin: suz('tr', UA_LISTE_ANAHTARLARI),
  serit: suz('tr', UA_SERIT_ANAHTARLARI),
  karolar: [
    KARO('konut', { bolumler: ['Banyo ve tuvalet', 'Mutfak ve kanal'], seriSayisi: 3, modelSayisi: 2121, simge: '/x/konut.svg' }),
    KARO('otopark', { bolumler: [], seriSayisi: 2, modelSayisi: 10 }),
    KARO('bos'),
  ],
}

describe('Uygulama alanları sözlük anahtarları', () => {
  it('çizilen her anahtar TR ve EN sözlükte var (eksik anahtar raporu)', () => {
    const tr = sozluk('tr') as Readonly<Record<string, string>>
    const en = sozluk('en') as Readonly<Record<string, string>>
    const hepsi = [...UA_LISTE_ANAHTARLARI, ...UA_ALAN_ANAHTARLARI, ...UA_SERIT_ANAHTARLARI]
    expect(hepsi.filter((a) => tr[a] === undefined)).toEqual([])
    expect(hepsi.filter((a) => en[a] === undefined)).toEqual([])
  })
  it('eksik anahtar ⟦anahtar⟧, yer tutucular dolar', () => {
    const A = uaMetinKur({ 'a.b': '{n} adet' })
    expect(A('a.b', { n: 2 })).toBe('2 adet')
    expect(A('yok')).toBe('⟦yok⟧')
  })
})

describe('UygulamaAlanlariGovdesi (liste)', () => {
  it('tam bir h1, karo başına bir bağlantı, sırası verilen sıra', () => {
    const { container } = render(<UygulamaAlanlariGovdesi {...liste} />)
    const h1 = container.querySelectorAll('h1')
    expect(h1).toHaveLength(1)
    expect(h1[0]?.textContent).toBe('Uygulama alanları')
    const baglantilar = [...container.querySelectorAll<HTMLAnchorElement>('[data-vh-ual] a[href]')]
    expect(baglantilar.map((a) => a.getAttribute('href'))).toEqual(['/tr/uygulama-alanlari/konut', '/tr/uygulama-alanlari/otopark', '/tr/uygulama-alanlari/bos'])
    expect(container.querySelector('[data-vh-ual]')?.getAttribute('lang')).toBe('tr')
    expect(container.textContent).not.toContain('⟦')
  })
  it('alt satır bölümleri " · " ile birleştirir, sayı satırı TR biçimiyle yazılır', () => {
    const { container } = render(<UygulamaAlanlariGovdesi {...liste} />)
    expect(container.textContent).toContain('Banyo ve tuvalet · Mutfak ve kanal')
    expect(container.textContent).toContain('3 seri · 2.121 model')
  })
  it('EN: sayı biçimi ve metin İngilizce', () => {
    const { container } = render(<UygulamaAlanlariGovdesi {...liste} dil="EN" metin={suz('en', UA_LISTE_ANAHTARLARI)} serit={suz('en', UA_SERIT_ANAHTARLARI)} />)
    expect(container.querySelector('h1')?.textContent).toBe('Applications')
    expect(container.textContent).toContain('3 series · 2,121 models')
    expect(container.querySelector('[data-vh-ual]')?.getAttribute('lang')).toBe('en')
  })
  it('EN tekil (URN-233, kural 4): yalnız 1 seri ve 1 model iken "1 series · 1 model"; 1 seri çok modelde "1 series · 5 models"; TR her durumda "{s} seri · {n} model"', () => {
    const enProps = { ...liste, dil: 'EN' as const, metin: suz('en', UA_LISTE_ANAHTARLARI), serit: suz('en', UA_SERIT_ANAHTARLARI) }
    const yaz = (props: UygulamaAlanlariGovdesiProps, s: number, n: number) => {
      const { container } = render(<UygulamaAlanlariGovdesi {...props} karolar={[KARO('x', { seriSayisi: s, modelSayisi: n })]} />)
      const metin = container.textContent ?? ''
      cleanup()
      return metin
    }
    expect(yaz(enProps, 1, 1)).toContain('1 series · 1 model')
    expect(yaz(enProps, 1, 1)).not.toContain('1 models')
    expect(yaz(enProps, 1, 5)).toContain('1 series · 5 models')
    expect(yaz(enProps, 3, 4)).toContain('3 series · 4 models')
    expect(yaz(liste, 1, 1)).toContain('1 seri · 1 model')
    expect(yaz(liste, 1, 5)).toContain('1 seri · 5 model')
  })
  it('sıfır seri ya da sıfır model: sayı satırı çizilmez ("0 seri · 0 model" boş kutusu yok)', () => {
    for (const [s, n] of [[0, 0], [0, 3], [2, 0]] as const) {
      const { container } = render(<UygulamaAlanlariGovdesi {...liste} karolar={[KARO('x', { seriSayisi: s, modelSayisi: n })]} />)
      expect(container.textContent).not.toMatch(/\d+ seri|\d+ series/)
      cleanup()
    }
  })
  it('boş değerde alt satır ve sayı satırı çizilmez (K7); simge yoksa kutu yok', () => {
    const { container } = render(<UygulamaAlanlariGovdesi {...liste} karolar={[KARO('bos')]} />)
    expect(container.textContent).not.toContain('seri')
    expect(container.querySelectorAll('[data-vh-ual] img')).toHaveLength(0)
  })
  it('simge alt="" ile çizilir', () => {
    const { container } = render(<UygulamaAlanlariGovdesi {...liste} />)
    const img = container.querySelector('[data-vh-ual] img')
    expect(img?.getAttribute('alt')).toBe('')
    expect(img?.getAttribute('src')).toBe('/x/konut.svg')
  })
  it('telefon da masaüstü karosu çizer, prototipteki gibi (UA-39)', () => {
    const masa = render(<UygulamaAlanlariGovdesi {...liste} mobil={false} karolar={[liste.karolar[0]!]} />)
    expect(masa.container.querySelector('[data-vh-ual] img')?.getAttribute('width')).toBe('48')
    expect(masa.container.querySelector('[data-vh-ual]')?.getAttribute('data-mob')).toBe('0')
    cleanup()
    const tel = render(<UygulamaAlanlariGovdesi {...liste} mobil karolar={[liste.karolar[0]!]} />)
    expect(tel.container.querySelector('[data-vh-ual] img')?.getAttribute('width')).toBe('48')
    expect(tel.container.querySelector('[data-vh-ual]')?.getAttribute('data-mob')).toBe('1')
  })
  it('0 karo: yalnız başlık, hata iletisi yok', () => {
    const { container } = render(<UygulamaAlanlariGovdesi {...liste} karolar={[]} />)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(container.querySelectorAll('[data-vh-ual] a[href]')).toHaveLength(0)
  })
  it('sayfa kabı mevcut yan boşluk sınıfını taşır; test kancaları yerinde', () => {
    const { container } = render(<UygulamaAlanlariGovdesi {...liste} />)
    expect(container.querySelector('main')?.className).toContain('px-bosluk-16')
    expect(container.querySelector('section[data-screen-label="Uygulama alanları"]')).not.toBeNull()
  })
})

const SERI = (slug: string, n: number) => ({ slug, ad: 'Seri ' + slug, marka: 'Vortice', modelSayisi: n, foto: null, href: '/tr/urunler/' + slug })
const BOLUMLER = [
  { id: 'a-b1', baslik: 'Bölüm bir', turler: ['Fan'], seriler: [SERI('s1', 3), SERI('s2', 1)] },
  { id: 'a-bos', baslik: 'Boş bölüm', seriler: [] },
  { id: 'a-b2', baslik: 'Bölüm iki', seriler: [SERI('s3', 2)] },
]
const HIKAYE = { ust: 'Ofis', baslik: 'Temiz hava', metin: 'Metin gövdesi', gorsel: null }
const KARTLAR = [
  { kimlik: 'banyo', ad: 'Banyo', alt: 'Nemi çözün.', href: '/tr/uygulama-alanlari/banyo-havalandirmasi' },
  { kimlik: 'siginak', ad: 'Sığınak', href: '/tr/urunler/siginak' },
]
const alan: UygulamaAlaniGovdesiProps = {
  dil: 'TR',
  tur: 'mekan',
  ad: 'Banyo',
  mobil: false,
  anasayfaHref: '/tr',
  kokHref: '/tr/uygulama-alanlari',
  metin: suz('tr', UA_ALAN_ANAHTARLARI),
  serit: suz('tr', UA_SERIT_ANAHTARLARI),
}
const basliklar = (c: HTMLElement) => [...c.querySelectorAll('h1,h2')].map((h) => h.tagName + ':' + h.textContent)

describe('UygulamaAlaniGovdesi: bina', () => {
  it('hikâyesiz bina: PageCover h1 (UYGULAMA ALANI etiketi), bölüm h2, mekân kartları ve tek dolu düğme', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} tur="bina" ad="Konut" mekanKartlari={KARTLAR} teklifHref="/tr/teklif-iste" />)
    expect(basliklar(container)).toEqual(['H1:Konut', 'H2:Konut: havalandırılan mekânlar'])
    expect(container.textContent).toContain('Uygulama alanı')
    const kartlar = [...container.querySelectorAll<HTMLAnchorElement>('section[data-screen-label="Bina türü · mekânlar"] a[href]')]
    expect(kartlar.map((a) => a.getAttribute('href'))).toContain('/tr/uygulama-alanlari/banyo-havalandirmasi')
    expect(kartlar.map((a) => a.getAttribute('href'))).toContain('/tr/teklif-iste')
    expect(container.textContent).toContain('Nemi çözün.')
  })
  it('hikâyeli bina: hikâye başlığı h1 (görünüş aynı), kapak yok; görselsiz kutuda "Mekân fotoğrafı"', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} tur="bina" ad="Ofis ve ticari alan" hikaye={HIKAYE} mekanKartlari={KARTLAR} />)
    expect(basliklar(container)).toEqual(['H1:Temiz hava', 'H2:Ofis ve ticari alan: havalandırılan mekânlar'])
    expect(container.textContent).toContain('Mekân fotoğrafı')
    expect(container.querySelector('header[data-vh-kapak]')).toBeNull()
  })
  it('bina sayfasında ürün bölümü ve seri kartı çizilmez (UA-97); teklifHref yoksa düğme yok', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} tur="bina" ad="Konut" mekanKartlari={KARTLAR} bolumler={BOLUMLER} />)
    expect(container.querySelector('section[id]')).toBeNull()
    expect(container.querySelectorAll('a[href="/tr/teklif-iste"]')).toHaveLength(0)
  })
  it('EN: bölüm başlığı İngilizce, TR kalıntısı ve ⟦ yok', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} dil="EN" tur="bina" ad="Residential" metin={suz('en', UA_ALAN_ANAHTARLARI)} serit={suz('en', UA_SERIT_ANAHTARLARI)} mekanKartlari={KARTLAR} teklifHref="/en/request-quote" />)
    expect(basliklar(container)).toEqual(['H1:Residential', 'H2:Residential: spaces to ventilate'])
    expect(container.textContent).toContain('Request a quote')
    expect(container.textContent).not.toContain('⟦')
  })
  it('mekân kartı odak halkası ve hover sınıfını taşır', () => {
    const masa = render(<UygulamaAlaniGovdesi {...alan} tur="bina" ad="Konut" mekanKartlari={KARTLAR} />)
    const a = masa.container.querySelector('section[data-screen-label="Bina türü · mekânlar"] a')
    expect(a?.className).toContain('focus-visible:outline')
    expect(a?.className).toContain('hover:border-border-control')
  })
  it('UA-85/89/90 (prototip esas): bina bölümü içeriğe daralır (width:100% yok, max 1060, margin 0 auto) ve yan boşluk her ölçüde 40', () => {
    for (const mobil of [false, true]) {
      const { container } = render(<UygulamaAlaniGovdesi {...alan} tur="bina" ad="Konut" mekanKartlari={KARTLAR} mobil={mobil} />)
      const bolum = container.querySelector('section[data-screen-label="Bina türü · mekânlar"]') as HTMLElement
      expect(bolum.style.width).toBe('')
      expect(bolum.style.maxWidth).toBe('1060px')
      expect(bolum.style.margin).toBe('0px auto')
      expect(bolum.style.padding).toBe('var(--bosluk-32) var(--bosluk-40) var(--bosluk-64)')
      expect(bolum.parentElement?.className).toContain('flex-col')
      cleanup()
    }
  })
  it('kart yoksa bölüm çizilmez', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} tur="bina" ad="Konut" mekanKartlari={[]} />)
    expect(container.querySelector('section[data-screen-label="Bina türü · mekânlar"]')).toBeNull()
    expect(basliklar(container)).toEqual(['H1:Konut'])
  })
})

describe('UygulamaAlaniGovdesi: mekân', () => {
  it('hikâyesiz mekân: kapak ve hikâye yok, ilk bölüm başlığı h1, serisiz bölüm DOM\'da yok', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} bolumler={BOLUMLER} />)
    expect(basliklar(container)).toEqual(['H1:Bölüm bir', 'H2:Bölüm iki'])
    expect(container.querySelector('#a-bos')).toBeNull()
    expect(container.querySelector('#a-b1')).not.toBeNull()
    expect(container.querySelector('header[data-vh-kapak]')).toBeNull()
    expect(container.textContent).not.toContain('Mekân fotoğrafı')
  })
  it('hikâyeli mekân: hikâye h1, bölümler h2', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} hikaye={HIKAYE} bolumler={BOLUMLER} />)
    expect(basliklar(container)).toEqual(['H1:Temiz hava', 'H2:Bölüm bir', 'H2:Bölüm iki'])
  })
  it('seri kartı bağlantıları ve bölüm başlığı altı tür satırı', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} bolumler={BOLUMLER} />)
    const hrefler = [...container.querySelectorAll<HTMLAnchorElement>('#a-b1 a[href]')].map((a) => a.getAttribute('href'))
    expect(hrefler).toEqual(expect.arrayContaining(['/tr/urunler/s1', '/tr/urunler/s2']))
    expect(container.querySelector('#a-b1')?.textContent).toContain('Fan')
  })
  it('hikâyesiz ve bölümsüz mekân: h1 çıkmaz, çökmez (UA-133, raporda)', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} bolumler={[]} />)
    expect(container.querySelectorAll('h1')).toHaveLength(0)
    expect(container.querySelector('[data-vh-uygulama-alani]')).not.toBeNull()
  })
  it('konum: Uygulama alanları bağlantılı; telefonda geri okunu şerit değil başlık taşır, üst sayfa kök adrese kayıtlıdır (SR-12)', () => {
    const masa = render(<UygulamaAlaniGovdesi {...alan} bolumler={BOLUMLER} />)
    expect(masa.container.querySelector('a[href="/tr/uygulama-alanlari"]')).not.toBeNull()
    cleanup()
    const tel = render(<UygulamaAlaniGovdesi {...alan} bolumler={BOLUMLER} mobil />)
    expect(tel.container.querySelector('a[href="/tr/uygulama-alanlari"]')).toBeNull()
    expect(ustSayfayiOku()?.href).toBe('/tr/uygulama-alanlari')
    expect(tel.container.querySelector('[data-vh-uygulama-alani]')?.getAttribute('data-mob')).toBe('1')
  })
  it('tam hikâye görselle: kapaksız tam kip, h1', () => {
    const { container } = render(<UygulamaAlaniGovdesi {...alan} hikaye={{ ...HIKAYE, tam: true, gorsel: 'https://medya.venthub.com.tr/mekan/bina-girisi.webp' }} bolumler={BOLUMLER} />)
    expect(basliklar(container)[0]).toBe('H1:Temiz hava')
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('Banyo')
  })
})

/** Kabul turu A, 375'te +9 px üst boşluk: telefonda çizilmeyen şeridin sarmalayıcısı sütun boşluğunu tüketmez; ilk çocuk doğrudan içeriktir. */
describe('UA sayfaları: telefonda boş şerit sarmalayıcısı yok', () => {
  const ilkCocuk = (c: HTMLElement) => c.querySelector('main > div')?.firstElementChild ?? null

  it('liste: telefonda ilk çocuk içerik bloğu; masaüstünde şerit sarmalayıcısı kalır', () => {
    const tel = render(<UygulamaAlanlariGovdesi {...liste} mobil />)
    expect(ilkCocuk(tel.container)?.hasAttribute('data-vh-ual')).toBe(true)
    cleanup()
    const masa = render(<UygulamaAlanlariGovdesi {...liste} />)
    expect(ilkCocuk(masa.container)?.hasAttribute('data-vh-ual')).toBe(false)
  })

  it('alan sayfası: telefonda ilk çocuk içerik bloğu (geri kaydı yerinde); masaüstünde şerit sarmalayıcısı kalır', () => {
    const tel = render(<UygulamaAlaniGovdesi {...alan} bolumler={BOLUMLER} mobil />)
    expect(ilkCocuk(tel.container)?.hasAttribute('data-vh-uygulama-alani')).toBe(true)
    expect(ustSayfayiOku()?.href).toBe('/tr/uygulama-alanlari')
    cleanup()
    const masa = render(<UygulamaAlaniGovdesi {...alan} bolumler={BOLUMLER} />)
    expect(ilkCocuk(masa.container)?.hasAttribute('data-vh-uygulama-alani')).toBe(false)
  })
})
