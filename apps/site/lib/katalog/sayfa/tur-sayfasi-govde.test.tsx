import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { TurBulunamadi, TurGovdesi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/tur-govdesi'
import { sozluk } from '@/i18n'
import type { KokGrubu } from './icerik'
import type { TurModeli, TurSayfasi } from './tur-sayfasi'

/**
 * Ürün türü gövdesi (TR-30…TR-109) gerçek bileşenlerle çizilir; yalnız `next/navigation` sahte. Adlar TR ve EN için AYRI verilir:
 * EN çıktıda TR ad yoksa "EN'de Türkçe kalıntı" (EK-1b: durum satırı, grup adı, "öteki türler" başlığı ve çip) kapanmıştır.
 */
const sahte = vi.hoisted(() => ({ arama: new URLSearchParams(), it: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: sahte.it }),
  useSearchParams: () => sahte.arama,
}))

beforeEach(() => {
  sahte.arama = new URLSearchParams()
  window.localStorage.clear()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.matchMedia = (q: string): MediaQueryList => ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function modeli(sku: string, seriSlug: string, seri: string, o: Partial<TurModeli> = {}): TurModeli {
  return {
    sku, ad: `Model ${sku}`, seri, seriSlug,
    adlar: { tr: `Model ${sku}`, en: `Model ${sku} EN` },
    adresler: { tr: `/tr/urunler/model-${sku}-p-${sku}`, en: `/en/products/model-${sku}-p-${sku}` },
    degerler: [{ v: '100', birim: 'm³/h' }, { v: null }, { v: '40', birim: 'dB(A)' }],
    kartDegerleri: [{ k: 'debi', v: '100', birim: 'm³/h' }], gorseller: [], suz: { seri: seriSlug, motor: 'AC' }, bul: {}, debi: 100,
    olcu: { debi: 100, basinc: null, ses: 40, cap: null }, ...o,
  }
}

function veri(ad: string, seriAdlari: [string, string]): TurSayfasi {
  const modeller = [modeli('A1', 's1', seriAdlari[0]), modeli('A2', 's1', seriAdlari[0], { suz: { seri: 's1', motor: 'EC' } }), modeli('B1', 's2', seriAdlari[1])]
  return {
    ad, adres: '/tr/urunler/banyo-fanlari', modelSayisi: 3,
    seriler: [{ slug: 's1', ad: seriAdlari[0], modelSayisi: 2 }, { slug: 's2', ad: seriAdlari[1], modelSayisi: 1, href: '/tr/urunler/vortice-vario-serisi' }],
    seriGruplari: [
      { anahtar: 's1', ad: seriAdlari[0], kisaAd: seriAdlari[0], modelSayisi: 2, seriSayisi: 1, seriSluglari: ['s1'] },
      { anahtar: 's2', ad: seriAdlari[1], kisaAd: seriAdlari[1], href: '/tr/urunler/vortice-vario-serisi', modelSayisi: 1, seriSayisi: 1, seriSluglari: ['s2'] },
    ],
    modeller, sutunlar: ['debi', 'basinc', 'ses'],
    fark: { kolonlar: [{ kisa: seriAdlari[0], tam: seriAdlari[0] }, { kisa: seriAdlari[1], tam: seriAdlari[1] }], satirlar: [{ tur: 'model', degerler: ['2', '1'] }, { tur: 'debi', degerler: ['100', '100'] }] },
    ozet: { cap: null, debi: '100', basinc: null, motor: 'AC · EC' }, kapakFoto: null, sss: [],
  }
}

const GRUPLAR = (grup: string, tur: string, otesi: string): KokGrubu[] => [
  {
    slug: 'g', ad: grup, href: '/tr/urunler/konut', modelSayisi: 4,
    turler: [
      { slug: 't1', ad: tur, href: '/tr/urunler/banyo-fanlari', modelSayisi: 3, seriler: [] },
      { slug: 't2', ad: otesi, href: '/tr/urunler/somine-ve-baca-fanlari', modelSayisi: 1, seriler: [] },
    ],
  },
]

describe('TurGovdesi (TR)', () => {
  it('tek h1, yalnız tür adı (masaüstünde PageTitle, telefonda PageCover); alt satır "3 model · 2 ürün"', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const h1ler = screen.getAllByRole('heading', { level: 1 })
    expect(h1ler.map((h) => h.textContent)).toEqual(['Banyo Fanları'])
    expect(screen.getAllByText('3 model · 2 ürün').length).toBeGreaterThan(0)
  })

  it('Seriler kartları ve Seriler arasındaki fark çizilir; Modeller katlı ve kapalı başlar (satırlar DOM\'da)', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    expect(screen.getByText(sozluk('tr')['ds.tur-seri-fark'])).toBeTruthy()
    const baslik = screen.getByRole('button', { name: /Modeller/ })
    expect(baslik.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('#k-modeller [inert]')).not.toBeNull()
  })

  it('seri kartı kökünde data-etkin="cerceve" (EK-2: hover kenarı Tasarım kuralından); adsız düğme yok (EK-1f)', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    expect(document.querySelectorAll('li > [data-etkin="cerceve"]').length).toBeGreaterThanOrEqual(2)
    const adsiz = screen.getAllByRole('button').filter((d) => (d.getAttribute('aria-label') ?? d.textContent ?? '').trim() === '')
    expect(adsiz).toEqual([])
  })

  it('TR-52/53, TR-63: üst aile kartı "n ürün" çipi ve üst aile sayfasıyla; tek serili kartta çip yok; fark tablosunda "Ürünler" satırı ilk satır', () => {
    const v = veri('Banyo Fanları', ['Punto', 'Vario'])
    const gruplu: TurSayfasi = {
      ...v,
      seriGruplari: [
        { anahtar: 'u1', ad: 'Vortice Punto', kisaAd: 'Punto', href: '/tr/urunler/vortice-punto-serisi', modelSayisi: 2, seriSayisi: 2, seriSluglari: ['s1', 's3'] },
        { anahtar: 's2', ad: 'Vario', kisaAd: 'Vario', href: '/tr/urunler/vortice-vario-serisi', modelSayisi: 1, seriSayisi: 1, seriSluglari: ['s2'] },
      ],
      fark: { kolonlar: [{ kisa: 'Punto', tam: 'Vortice Punto' }, { kisa: 'Vario', tam: 'Vario' }], satirlar: [{ tur: 'seri', degerler: ['2', '1'] }, { tur: 'model', degerler: ['2', '1'] }] },
    }
    render(<TurGovdesi dil="tr" veri={gruplu} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const kartlar = Array.from(document.querySelectorAll('#k-seriler li'))
    expect(kartlar).toHaveLength(2)
    expect(kartlar[0]?.textContent).toContain('2 ürün')
    expect(kartlar[0]?.querySelector('a')?.getAttribute('href')).toBe('/tr/urunler/vortice-punto-serisi')
    expect(kartlar[1]?.textContent).not.toContain('ürün')
    const fark = document.querySelector('#k-fark') as HTMLElement
    const satirlar = within(fark).getAllByRole('row').map((r) => r.textContent ?? '')
    expect(satirlar[1]).toMatch(/^Ürünler/)
    expect(satirlar[2]).toMatch(/^Modeller/)
  })

  it('TR-49/52/53: telefon dalı üst aile gruplamasını KULLANMAZ, her seri ayrı kart (prototip UrunTuru mobil dalı); masaüstü gruplu kalır', () => {
    const v = veri('Banyo Fanları', ['Punto', 'Vario'])
    const gruplu: TurSayfasi = {
      ...v,
      seriGruplari: [{ anahtar: 'u1', ad: 'Vortice Punto', kisaAd: 'Punto', href: '/tr/urunler/vortice-punto-serisi', modelSayisi: 3, seriSayisi: 2, seriSluglari: ['s1', 's2'] }],
    }
    render(<TurGovdesi dil="tr" veri={gruplu} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const telefon = document.querySelectorAll('#tur-seriler-bolum li')
    expect(telefon).toHaveLength(gruplu.seriler.length)
    expect(telefon.length).toBeGreaterThan(1)
    for (const li of Array.from(telefon)) expect(li.textContent).not.toContain('2 ürün')
    // Masaüstü bölümü grupludur: tek üst aile kartı.
    expect(document.querySelectorAll('#k-seriler li')).toHaveLength(1)
  })

  it('URN-410: telefon kartları veri sırasıyla ve konum adıyla (tur_sira), masaüstü model sayısı sırasıyla çizilir', () => {
    const v = veri('Banyo Fanları', ['Punto', 'Vario'])
    // Masaüstü sırası model sayısına göre (Punto 2 model önde), telefon sırası tur_sira'ya göre (Vario 10 önde); ad tür adı eklenmeden konum adıdır.
    const sirali: TurSayfasi = {
      ...v,
      seriler: [
        { slug: 's1', ad: 'Punto Banyo Fanları', konumAd: 'Vortice Punto', modelSayisi: 2, turSira: 90, giris: 1 },
        { slug: 's2', ad: 'Vario Banyo Fanları', konumAd: 'Vortice Vario', modelSayisi: 1, turSira: 10, giris: 0, href: '/tr/urunler/vortice-vario-serisi' },
      ],
    }
    render(<TurGovdesi dil="tr" veri={sirali} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const telefon = Array.from(document.querySelectorAll('#tur-seriler-bolum li')).map((li) => li.textContent ?? '')
    expect(telefon[0]).toContain('Vortice Vario')
    expect(telefon[1]).toContain('Vortice Punto')
    for (const t of telefon) expect(t).not.toContain('Banyo Fanları')
    const masaustu = Array.from(document.querySelectorAll('#k-seriler li')).map((li) => li.textContent ?? '')
    expect(masaustu[0]).toContain('Punto')
    expect(masaustu[1]).toContain('Vario')
  })

  it('"Sırada ne var?": grubun öteki türü ve grup bağlantısı', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const bant = document.querySelector('[data-vh-sonraki]') as HTMLElement
    expect(within(bant).getByText('Baktığınız: Banyo Fanları. Buradan devam edebilirsiniz.')).toBeTruthy()
    expect(within(bant).getByText(/Şömine/)).toBeTruthy()
    expect(within(bant).getByText('Konut grubundaki öteki türler')).toBeTruthy()
  })

  it('URN-410 masaüstü: 4 px üst dolgu başlıkta değil, ağaç ile içeriği taşıyan satırdadır (ağaç başlıkla aynı y\'de); telefonda dolgu yok', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.closest('[class*="md:pt-bosluk-4"]')).not.toBeNull()
    let ata: HTMLElement | null = h1
    while (ata !== null && ata.getAttribute('id') !== 'icerik') {
      expect(['', '0px'], 'başlık zincirinde üst kenar boşluğu yok').toContain(ata.style.marginTop)
      ata = ata.parentElement
    }
  })

  it('URN-410 telefon: görünüm düğmesi ile liste arası 12 (prototip UrunTuru.dc satır 32), masaüstünde 16', async () => {
    const telefon = (eslesir: boolean) => {
      window.matchMedia = (q: string): MediaQueryList => ({ matches: eslesir, media: q, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false })
    }
    telefon(true)
    const { unmount } = render(
      <OlcuBaglam.Provider value>
        <TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />
      </OlcuBaglam.Provider>,
    )
    const kap = document.querySelector('#k-modeller > div') as HTMLElement
    expect(kap.style.gap).toBe('var(--bosluk-12)')
    unmount()
    telefon(false)
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    expect((document.querySelector('#k-modeller > div:not(:first-child)') as HTMLElement).style.gap).toBe('var(--bosluk-16)')
  })

  it('?seri= adresi seriyi seçer: şerit görünür, sunucu yedeği değil gerçek uç', () => {
    sahte.arama = new URLSearchParams('seri=s2')
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const modeller = document.querySelector('#k-modeller') as HTMLElement
    // Seri seçiliyken Modeller başlığı katlı değildir (açık) ve sayı o serinin modelidir (bulgu 4: "193 model" kalıyordu).
    expect(within(modeller).getByRole('heading', { level: 2, name: /Modeller/ })).toBeTruthy()
    expect(within(modeller).getAllByText('1 model').length).toBeGreaterThan(0)
    expect(within(modeller).queryByText('3 model')).toBeNull()
    expect(within(modeller).queryByRole('button', { name: /Modeller/ })).toBeNull()
    expect(screen.getByText(`${sozluk('tr')['t.seri-sayfasi']} →`, { exact: false })).toBeTruthy()
  })
})

describe('TurGovdesi: düzeltme turu (doğrulayıcı şartlı onay)', () => {
  const GR = GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')
  const ac = () => fireEvent.click(screen.getByRole('button', { name: /Modeller/ }))
  const depo = () => JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]') as { sku: string; adet: number; ad_tr: string | null; ad_en: string | null }[]

  it('Kart görünümü: "Motor seç" kartları süzer (EC seçilince yalnız EC modeli kalır; Liste ile aynı küme)', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GR} agac={null} />)
    ac()
    expect(screen.getByRole('button', { name: sozluk('tr')['t.kart'], pressed: true })).toBeTruthy()
    expect(screen.getAllByText('Model A1').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${sozluk('tr')['t.motor-3']}`) }))
    fireEvent.click(screen.getByRole('checkbox', { name: /EC/ }))
    expect(screen.queryByText('Model A1')).toBeNull()
    expect(screen.queryByText('Model B1')).toBeNull()
    expect(screen.getAllByText('Model A2').length).toBeGreaterThan(0)
  })

  it('"Teklif listesine ekle" kabuğun liste deposuna yazar: Kart ve Liste görünümünde, iki dilin adı ve adresiyle', () => {
    render(
      <TeklifKabugu dil="tr" adresler={{ karsilastir: '/tr/karsilastir' }}>
        <TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GR} agac={null} />
      </TeklifKabugu>,
    )
    ac()
    const kartEkle = screen.getAllByRole('button', { name: /Teklif listesine ekle/ })[0]
    if (kartEkle === undefined) throw new Error('Kart görünümünde Teklif listesine ekle düğmesi yok')
    act(() => kartEkle.click())
    expect(depo()).toHaveLength(1)
    expect(depo()[0]).toMatchObject({ adet: 1, ad_tr: expect.stringMatching(/^Model /), ad_en: expect.stringMatching(/ EN$/) })
    expect(JSON.stringify(depo()[0])).toContain('/tr/urunler/model-')
    window.localStorage.clear()
    fireEvent.click(screen.getByRole('button', { name: sozluk('tr')['t.liste'] }))
    const listeEkle = screen.getAllByRole('button', { name: /Teklif listesine ekle/ })[0]
    if (listeEkle === undefined) throw new Error('Liste görünümünde Teklif listesine ekle düğmesi yok')
    act(() => listeEkle.click())
    expect(depo()).toHaveLength(1)
    expect(depo()[0]).toMatchObject({ adet: 1, ad_en: expect.stringMatching(/ EN$/) })
    expect(JSON.stringify(depo()[0])).toContain('/en/products/model-')
  })

  it('sayfa değişince Modeller başına kaydırılır (TR-84)', () => {
    const cok = Array.from({ length: 30 }, (_, i) => modeli(`K${String(i).padStart(2, '0')}`, 's1', 'Punto'))
    const v: TurSayfasi = { ...veri('Banyo Fanları', ['Punto', 'Vario']), modeller: cok, modelSayisi: 30 }
    render(<TurGovdesi dil="tr" veri={v} gruplar={GR} agac={null} />)
    ac()
    fireEvent.click(screen.getByRole('button', { name: sozluk('tr')['ds.sonraki-sayfa'] }))
    expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled()
    expect(screen.queryByText('Model K00')).toBeNull()
  })

  it('SSS cevabındaki seri adı seri sayfasına bağlanır (TR-98)', () => {
    const v: TurSayfasi = { ...veri('Banyo Fanları', ['Punto', 'Vario']), sss: [{ soru: 'Hangi seri sessiz?', cevap: 'Vario serisi sessizdir.' }] }
    render(<TurGovdesi dil="tr" veri={v} gruplar={GR} agac={null} />)
    fireEvent.click(screen.getByText('Hangi seri sessiz?'))
    const sss = document.querySelector('#k-sss') as HTMLElement
    expect(within(sss).getByRole('link', { name: 'Vario serisi' }).getAttribute('href')).toBe('/tr/urunler/vortice-vario-serisi')
  })
})

describe('TurGovdesi: yaprak kök (URN-339, grup ile tür aynı sayfa)', () => {
  const YAPRAK = (ad: string): KokGrubu[] => [
    { slug: 'nem', ad, href: '/tr/urunler/nem-alma-cihazlari', modelSayisi: 3, turler: [{ slug: 'nem', ad, href: '/tr/urunler/nem-alma-cihazlari', modelSayisi: 3, seriler: [] }] },
  ]
  const yaprakVeri = (): TurSayfasi => {
    const modeller = [modeli('N1', 'nem', 'Vortice Deumido Nem Alma Cihazları'), modeli('N2', 'nem', 'Vortice Deumido Nem Alma Cihazları'), modeli('N3', 'nem', 'Vortice Deumido Nem Alma Cihazları')]
    return {
      ad: 'Nem Alma Cihazları', adres: '/tr/urunler/nem-alma-cihazlari', modelSayisi: 3,
      seriler: [{ slug: 'nem', ad: 'Vortice Deumido Nem Alma Cihazları', kisaAd: 'Deumido', modelSayisi: 3 }],
      seriGruplari: [{ anahtar: 'nem', ad: 'Vortice Deumido Nem Alma Cihazları', kisaAd: 'Deumido', modelSayisi: 3, seriSayisi: 1, seriSluglari: ['nem'] }],
      modeller, sutunlar: ['debi', 'basinc', 'ses'], fark: null,
      ozet: { cap: null, debi: '100', basinc: null, motor: 'AC' }, kapakFoto: null, sss: [],
    }
  }

  it('kırıntıda tür adı TEK kez (grup halkası yok); kırıntı bağlantıları yalnız Anasayfa ve Ürünler', () => {
    render(<TurGovdesi dil="tr" veri={yaprakVeri()} gruplar={YAPRAK('Nem Alma Cihazları')} agac={null} />)
    const urunler = screen.getAllByRole('link', { name: sozluk('tr')['tx.e_urunler'] ?? '' })[0] as HTMLElement
    const konum = urunler.closest('nav') as HTMLElement
    expect(konum).not.toBeNull()
    expect(konum.textContent?.split('Nem Alma Cihazları').length).toBe(2)
    expect(within(konum).queryByRole('link', { name: 'Nem Alma Cihazları' })).toBeNull()
  })

  it('seri kartı adı DB ad_tr ile birebir ("Vortice Deumido Nem Alma Cihazları": marka öneki atılmaz, kısa ad Deumido kart başlığı olmaz)', () => {
    render(<TurGovdesi dil="tr" veri={yaprakVeri()} gruplar={YAPRAK('Nem Alma Cihazları')} agac={null} />)
    const kartlar = Array.from(document.querySelectorAll('#k-seriler li'))
    expect(kartlar).toHaveLength(1)
    expect(kartlar[0]?.textContent).toContain('Vortice Deumido Nem Alma Cihazları')
  })

  it('"Sırada ne var?": kendi sayfasına dönen grup kartı ve "öteki türler" satırı yok', () => {
    render(<TurGovdesi dil="tr" veri={yaprakVeri()} gruplar={YAPRAK('Nem Alma Cihazları')} agac={null} />)
    // Öteki tür ve grup kartı yok, liste kartı da boş listede gizli: bant hiç çizilmez; çizilirse bu iki metin yine olmamalı.
    expect(document.body.textContent).not.toMatch(/grubundaki öteki türler/)
    expect(document.querySelector('[data-vh-sonraki]')?.textContent ?? '').not.toContain('Nem Alma Cihazları grubu')
  })
})

describe('TurGovdesi (EN): tekil sayaçlar', () => {
  it('tek seri ve tek model: "1 product" / "1 model" (çoğul "1 products" çıkmaz)', () => {
    const v = veri('Bathroom Fans', ['Punto', 'Vario'])
    const tek: TurSayfasi = { ...v, modelSayisi: 1, seriler: [{ slug: 's2', ad: 'Vario', modelSayisi: 1, href: '/en/products/vortice-vario-series' }], modeller: [modeli('B1', 's2', 'Vario')] }
    render(<TurGovdesi dil="en" veri={tek} gruplar={GRUPLAR('Residential', 'Bathroom Fans', 'Chimney Fans')} agac={null} />)
    expect(screen.getAllByText('1 model · 1 product').length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/\b1 (models|products)\b/)
  })
})

describe('TurGovdesi (EN): Türkçe kalıntı yok (EK-1b)', () => {
  it('durum satırı, grup adı, öteki türler başlığı ve çip İngilizce adlarla gelir', () => {
    render(<TurGovdesi dil="en" veri={veri('Bathroom Fans', ['Punto', 'Vario'])} gruplar={GRUPLAR('Residential Ventilation Products', 'Bathroom Fans', 'Chimney Fans')} agac={null} />)
    const bant = document.querySelector('[data-vh-sonraki]') as HTMLElement
    const metin = bant.textContent ?? ''
    expect(metin).toContain('Bathroom Fans')
    expect(metin).toContain('Residential Ventilation Products')
    expect(metin).toContain('Chimney Fans')
    for (const tr of ['Banyo Fanları', 'Konut Havalandırma', 'Şömine', 'Baktığınız', 'öteki']) expect(document.body.textContent ?? '', tr).not.toContain(tr)
  })
})

describe('TurGovdesi: "Seçiminiz" paneli (URN-259, TR-32…TR-46)', () => {
  const GR = GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')
  const panelli = (): TurSayfasi => {
    const v = veri('Banyo Fanları', ['Punto', 'Vario'])
    const [a1, a2, b1] = v.modeller
    if (a1 === undefined || a2 === undefined || b1 === undefined) throw new Error('fikstür')
    return { ...v, modeller: [{ ...a1, bul: { motor: 'AC', ses: 'a' } }, { ...a2, bul: { motor: 'EC', ses: 'a' } }, { ...b1, bul: { motor: 'AC', ses: 'b' } }] }
  }
  const ac = () => fireEvent.click(screen.getByRole('button', { name: /Modeller/ }))
  const panel = () => document.querySelector('section[aria-label="' + sozluk('tr')['ds.kosul-secim'] + '"]') as HTMLElement | null

  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('başlık "Seçiminiz", etiket "Koşullar"; çipler "etiket · n" ve sayıya göre azalan (AC 2, EC 1; sessiz 2, orta 1)', () => {
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    const p = panel()
    if (p === null) throw new Error('panel yok')
    expect(within(p).getByText(sozluk('tr')['ds.kosul-ince'])).toBeTruthy()
    const m = sozluk('tr')
    const adlar = within(p).getAllByRole('button').map((d) => d.textContent)
    // TR-32…46 (prototip `adayCip`): YALNIZ değer ayıran sorular çip olur; ayırmayan sorular (faz, kontrol, ATEX, kimyasal, sıcaklık, ısıtıcı, cihaz, koruma, çap) için
    // yer tutucu çip YOK (kabul ölçümünde 7 fazla devre dışı çip vardı). İş seçimi yokken "Seçimi kaldır" ve "← Seçiminize dön" de yok.
    expect(adlar).toEqual(['AC · 2', m['ds.bul-motor-EC'] + ' · 1', m['ds.bul-ses-a'] + ' · 2', m['ds.bul-ses-b'] + ' · 1'])
    expect(within(p).queryByText(m['ds.kosul-don'])).toBeNull()
    expect(within(p).queryByRole('button', { name: '✕ ' + m['ds.bul-kaldir'] })).toBeNull()
    for (const d of within(p).getAllByRole('button')) expect((d as HTMLButtonElement).disabled).toBe(false)
  })

  it('iş seçimi varken (b=is.<kod>) "Seçimi kaldır" ve "← Seçiminize dön" çizilir (prototip donVar)', () => {
    sahte.arama = new URLSearchParams('b=is.banyo')
    window.history.replaceState(null, '', '/?b=is.banyo')
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    const p = panel() as HTMLElement
    const m = sozluk('tr')
    expect(within(p).getByRole('button', { name: '✕ ' + m['ds.bul-kaldir'] })).toBeTruthy()
    expect(within(p).getByText(m['ds.kosul-don'])).toBeTruthy()
  })

  it('URN-317: b=is.<kod> bu türü hedefliyorsa Modeller listesi işe uyan SKU\'lara iner; iş bu türde yoksa yalnız teknik tercihler süzer (prototip isUyan)', () => {
    const v = panelli()
    const [a1, a2, b1] = v.modeller
    if (a1 === undefined || a2 === undefined || b1 === undefined) throw new Error('fikstür')
    sahte.arama = new URLSearchParams('b=is.banyo')
    window.history.replaceState(null, '', '/?b=is.banyo')
    render(<TurGovdesi dil="tr" veri={{ ...v, isSkular: { banyo: [a2.sku, b1.sku] } }} gruplar={GR} agac={null} />)
    expect(screen.queryByText('Model A1')).toBeNull()
    expect(screen.getAllByText('Model A2').length).toBeGreaterThan(0)
    cleanup()
    render(<TurGovdesi dil="tr" veri={{ ...v, isSkular: { duman: [a2.sku] } }} gruplar={GR} agac={null} />)
    expect(screen.getAllByText('Model A1').length).toBeGreaterThan(0)
  })

  it('URN-319 K3: kökten gelen #marka=<ad> parçası marka süzgecini seçili açar, Modeller açılır; olmayan marka yok sayılır', () => {
    const v = panelli()
    const [a1, a2, b1] = v.modeller
    if (a1 === undefined || a2 === undefined || b1 === undefined) throw new Error('fikstür')
    const markali: TurSayfasi = { ...v, modeller: [{ ...a1, marka: 'Vortice', suz: { ...a1.suz, marka: 'Vortice' } }, { ...a2, marka: 'Vortice', suz: { ...a2.suz, marka: 'Vortice' } }, { ...b1, marka: 'Seat', suz: { ...b1.suz, marka: 'Seat' } }] }
    window.history.replaceState(null, '', '/#marka=seat')
    render(<TurGovdesi dil="tr" veri={markali} gruplar={GR} agac={null} />)
    expect(screen.getAllByText('Model B1').length).toBeGreaterThan(0)
    expect(screen.queryByText('Model A1')).toBeNull()
    cleanup()
    window.history.replaceState(null, '', '/#marka=yok')
    render(<TurGovdesi dil="tr" veri={markali} gruplar={GR} agac={null} />)
    ac()
    expect(screen.getAllByText('Model A1').length).toBeGreaterThan(0)
  })

  it('URN-322 (prototip turGor): ?b=is.<iş> varken seri kartları ve fark tablosu çizilmez, Modeller açık, seri çipleri çıkar; tek başına teknik tercih görünümü değiştirmez; Seçimi kaldır varsayılana döner', () => {
    const m = sozluk('tr')
    sahte.arama = new URLSearchParams('b=is.banyo')
    window.history.replaceState(null, '', '/?b=is.banyo')
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    expect(screen.queryByText(m['ds.tur-seri-fark'])).toBeNull()
    expect(screen.getAllByText('Model A1').length).toBeGreaterThan(0)
    expect(screen.getByText(/Punto · 2/)).toBeTruthy()
    fireEvent.click(within(panel() as HTMLElement).getByRole('button', { name: '✕ ' + m['ds.bul-kaldir'] }))
    expect(screen.getByText(m['ds.tur-seri-fark'])).toBeTruthy()
    cleanup()
    sahte.arama = new URLSearchParams('b=~motor.AC')
    window.history.replaceState(null, '', '/?b=~motor.AC')
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    expect(screen.getByText(m['ds.tur-seri-fark'])).toBeTruthy()
  })

  it('çip seçilince adrese b yazılır, çip "✕ AC" olur, Modeller listesi süzülür; ✕ ile kalkınca her şey geri gelir', () => {
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    ac()
    expect(screen.getAllByText('Model A2').length).toBeGreaterThan(0)
    fireEvent.click(within(panel() as HTMLElement).getByRole('button', { name: sozluk('tr')['ds.bul-motor-EC'] + ' · 1' }))
    expect(new URLSearchParams(window.location.search).get('b')).toBe('~motor.EC')
    expect(within(panel() as HTMLElement).getByRole('button', { name: /✕ EC/ })).toBeTruthy()
    expect(screen.queryByText('Model A1')).toBeNull()
    expect(screen.queryByText('Model B1')).toBeNull()
    expect(screen.getAllByText('Model A2').length).toBeGreaterThan(0)
    fireEvent.click(within(panel() as HTMLElement).getByRole('button', { name: /✕ EC/ }))
    expect(new URLSearchParams(window.location.search).has('b')).toBe(false)
    expect(screen.getAllByText('Model A1').length).toBeGreaterThan(0)
  })

  it('"Seçimi kaldır" b adresini temizler, "← Seçiminize dön" Ürünler köküne seçimle gider (iş seçimi bağı URN-258 birleşince)', () => {
    sahte.arama = new URLSearchParams('b=is.banyo~motor.EC')
    window.history.replaceState(null, '', '/?b=is.banyo~motor.EC')
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    fireEvent.click(screen.getByText(sozluk('tr')['ds.kosul-don']))
    // Aynı siteden gelinmediği için Ürünler köküne seçimle gider (rota tablosundan), adres sessiz kalmaz.
    expect(sahte.it).toHaveBeenCalledTimes(1)
    expect(String(sahte.it.mock.calls[0]?.[0])).toMatch(/^\/tr\/urunler\?b=/)
    window.history.replaceState(null, '', '/?b=is.banyo~motor.AC')
    cleanup()
    sahte.arama = new URLSearchParams('b=is.banyo~motor.AC')
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    fireEvent.click(within(panel() as HTMLElement).getByRole('button', { name: '✕ ' + sozluk('tr')['ds.bul-kaldir'] }))
    expect(new URLSearchParams(window.location.search).has('b')).toBe(false)
  })

  it('adresteki b açılışta uygulanır: iki koşul birlikte süzer ve ikisi de kaldırılabilir çip olarak durur', () => {
    sahte.arama = new URLSearchParams('b=~motor.AC~ses.b')
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    ac()
    const p = panel() as HTMLElement
    expect(within(p).getByRole('button', { name: /✕ AC/ })).toBeTruthy()
    expect(within(p).getByRole('button', { name: (ad) => ad.includes('✕ ' + sozluk('tr')['ds.bul-ses-b']) })).toBeTruthy()
    expect(screen.getAllByText('Model B1').length).toBeGreaterThan(0)
    expect(screen.queryByText('Model A1')).toBeNull()
  })

  it('telefonda panel çizilmez (TR-32)', () => {
    window.matchMedia = (q: string): MediaQueryList => ({
      matches: true, media: q, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined,
      addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
    })
    render(<TurGovdesi dil="tr" veri={panelli()} gruplar={GR} agac={null} />)
    expect(panel()).toBeNull()
  })

  it('EN: başlık ve çip etiketleri İngilizce sözlükten', () => {
    render(<TurGovdesi dil="en" veri={panelli()} gruplar={GRUPLAR('Residential', 'Bathroom Fans', 'Chimney Fans')} agac={null} />)
    const p = document.querySelector('section[aria-label="' + sozluk('en')['ds.kosul-secim'] + '"]') as HTMLElement
    expect(within(p).getByText(sozluk('en')['ds.kosul-ince'])).toBeTruthy()
    expect(within(p).getByRole('button', { name: sozluk('en')['ds.bul-ses-a'] + ' · 2' })).toBeTruthy()
  })
})

describe('TurBulunamadi (EK-1d: sessiz boş sayfa yok)', () => {
  it('h1 ve "Ürünler" çıkış bağlantısı çizilir', () => {
    render(<TurBulunamadi dil="tr" agac={null} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(sozluk('tr')['ds.konum-404'])
    const cikis = screen.getByRole('link', { name: sozluk('tr')['tx.e_urunler'] })
    expect(cikis.getAttribute('href')).toBe('/tr/urunler')
  })
  it('EN çıkış adresi /en/products', () => {
    render(<TurBulunamadi dil="en" agac={null} />)
    expect(screen.getByRole('link', { name: sozluk('en')['tx.e_urunler'] }).getAttribute('href')).toBe('/en/products')
  })
})

describe('TurGovdesi: ham anahtar kapısı (URN-288)', () => {
  it('⟦ yok: görünür metin, aria-label, title ve alt dahil (innerHTML); iki dil, masaüstü ve telefon', () => {
    for (const dil of ['tr', 'en'] as const) {
      for (const mobil of [false, true]) {
        render(
          <OlcuBaglam.Provider value={mobil}>
            <TurGovdesi dil={dil} veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />
          </OlcuBaglam.Provider>,
        )
        const html = document.body.innerHTML
        const i = html.indexOf('⟦')
        expect(i === -1 ? '' : html.slice(Math.max(0, i - 80), i + 60), `${dil} ${mobil ? 'mobil' : 'masaüstü'}`).toBe('')
        cleanup()
      }
    }
  })
})
