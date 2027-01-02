import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { QuotePanelUrun } from '@/components/ds/shell/QuotePanel'
import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import type { Dil } from '@/lib/dil'
import { sepetMetniDilden } from './dilden-metin'
import { SepetGovdesi, type SepetAdresleri } from './sepet-govdesi'

/**
 * URN-353 (şartname SE-1..SE-22): sepet gövdesi gerçek DS bileşenleri ve gerçek sözlükle çizilir. Beklenen metinler düz yazıdır (sözlükten bağımsız):
 * anahtar yanlış bağlanırsa test kırmızı olur. Liste, kabuğun bağlamıdır (`KabukListeBaglam`): işlemler bağlam işlevlerine gider (tek depo).
 */
const ADRES: Record<Dil, SepetAdresleri> = {
  tr: { anasayfa: '/tr', urunler: '/tr/urunler', teklifIste: '/tr/teklif-iste', odeme: '/tr/odeme' },
  en: { anasayfa: '/en', urunler: '/en/products', teklifIste: '/en/request-quote', odeme: '/en/checkout' },
}

const FIYATLI: QuotePanelUrun = { sku: 'NIC-11901', ad: 'Nicotra Radyal Fan', kod: 'NIC-11901', adet: 2, fiyat: 6306.63 }
const FIYATSIZ: QuotePanelUrun = { sku: 'VRT-30134', ad: 'Vortice Duvar Fanı', kod: 'VRT-30134', adet: 1 }

function listeKur(urunler: QuotePanelUrun[], fazla: Partial<KabukListesi> = {}): KabukListesi {
  return {
    urunler,
    ekle: vi.fn(),
    onAdet: vi.fn(),
    onSil: vi.fn(),
    onGeriKoy: vi.fn(),
    onTemizle: vi.fn(),
    onAc: vi.fn(),
    iller: [],
    ...fazla,
  }
}

async function ciz(dil: Dil, kip: 'teklif' | 'satis', liste: KabukListesi | null, ek: { teklifSkulari?: ReadonlySet<string>; adresler?: SepetAdresleri } = {}) {
  const govde = (
    <SepetGovdesi
      kip={kip}
      dil={dil}
      metin={sepetMetniDilden(dil)}
      adresler={ek.adresler ?? ADRES[dil]}
      {...(ek.teklifSkulari === undefined ? {} : { teklifSkulari: ek.teklifSkulari })}
    />
  )
  const sonuc = render(liste === null ? govde : <KabukListeBaglam.Provider value={liste}>{govde}</KabukListeBaglam.Provider>)
  // Liste tarayıcıda okunur: boş durum bir sonraki görevde çizilir.
  await act(async () => {
    await new Promise((coz) => setTimeout(coz, 5))
  })
  return sonuc
}

afterEach(() => cleanup())

describe('sepet gövdesi: teklif kipi (bugünkü şalter, SE-1, SE-14, SE-15)', () => {
  it('dolu TR: "Teklif listesi" başlığı, ürün sayısı ve adet, "Teklif iste" ana düğmesi teklif sayfasına gider; sipariş düğmesi yok', async () => {
    const { container } = await ciz('tr', 'teklif', listeKur([FIYATLI, FIYATSIZ]))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Teklif listesi')
    expect(screen.getByText('2 ürün · 3 adet')).toBeTruthy()
    const teklifIste = screen.getByRole('link', { name: 'Teklif iste' })
    expect(teklifIste.getAttribute('href')).toBe('/tr/teklif-iste')
    expect(screen.getByText('Bu mağaza şu an teklifle çalışıyor; sipariş verilemez. Ürünleri teklif listesine ekleyip teklif isteyebilirsiniz.')).toBeTruthy()
    expect(screen.queryByText(/Siparişi tamamla/)).toBeNull()
    expect(screen.queryByText('Sepet')).toBeNull()
    expect(container.querySelector('[data-kip="teklif"]')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Alışverişe devam et' }).getAttribute('href')).toBe('/tr/urunler')
  })

  it('dolu EN: başlık, düğmeler ve not İngilizce', async () => {
    await ciz('en', 'teklif', listeKur([FIYATLI, FIYATSIZ]))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Quote list')
    expect(screen.getByText('2 products · 3 pcs')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Request a quote' }).getAttribute('href')).toBe('/en/request-quote')
    expect(screen.getByRole('link', { name: 'Continue shopping' }).getAttribute('href')).toBe('/en/products')
  })

  it('konum şeridi: Anasayfa bağlantısı ve bulunulan sayfa (SE-22)', async () => {
    await ciz('tr', 'teklif', listeKur([FIYATLI]))
    expect(screen.getByRole('link', { name: 'Anasayfa' }).getAttribute('href')).toBe('/tr')
  })
})

describe('sepet gövdesi: satırlar (SE-5..SE-10)', () => {
  it('fiyatlı satır: ad, "KOD · ₺birim fiyat" ve satır tutarı (adet × fiyat)', async () => {
    await ciz('tr', 'teklif', listeKur([FIYATLI]))
    expect(screen.getByRole('button', { name: 'Nicotra Radyal Fan' })).toBeTruthy()
    expect(screen.getByText('NIC-11901 · ₺6.306,63')).toBeTruthy()
    // 6306,63 × 2 = 12613,26 (satır tutarı); ara toplam aynı tutardır
    const satir = document.querySelector('[data-sepet-satir]') as HTMLElement
    expect(within(satir).getByText('₺12.613,26')).toBeTruthy()
    expect(document.querySelector('[data-sepet-ara]')?.textContent).toBe('₺12.613,26')
  })

  it('EN para yazımı: virgül binlik, nokta ondalık', async () => {
    await ciz('en', 'teklif', listeKur([FIYATLI]))
    expect(document.querySelector('[data-sepet-ara]')?.textContent).toBe('₺12,613.26')
  })

  it('fiyatsız satır "—" değil "Fiyat sorulur" / "Price on request" (kalın değil), toplama girmez (SE-10)', async () => {
    await ciz('tr', 'teklif', listeKur([FIYATLI, FIYATSIZ]))
    const fiyatsiz = document.querySelector('[data-sepet-tutar="fiyatsiz"]') as HTMLElement
    expect(fiyatsiz.textContent).toBe('Fiyat sorulur')
    expect(fiyatsiz.style.fontWeight).toBe('400')
    expect(document.querySelector('[data-sepet-ara]')?.textContent).toBe('₺12.613,26')
    cleanup()
    await ciz('en', 'teklif', listeKur([FIYATSIZ]))
    expect((document.querySelector('[data-sepet-tutar="fiyatsiz"]') as HTMLElement).textContent).toBe('Price on request')
  })

  it('toplam uyarısı: n=1 tekil, n≥2 çoğul, n=0 çizilmez; role=status YOK (TASARIM kararı 22 Aralık)', async () => {
    await ciz('tr', 'teklif', listeKur([FIYATLI]))
    expect(document.querySelector('[data-sepet-fiyatsiz]')).toBeNull()
    cleanup()
    await ciz('tr', 'teklif', listeKur([FIYATLI, FIYATSIZ]))
    const not = document.querySelector('[data-sepet-fiyatsiz]') as HTMLElement
    expect(not.textContent).toBe('Fiyatsız 1 kalem toplama dahil değildir.')
    expect(not.getAttribute('role')).toBeNull()
    cleanup()
    await ciz('tr', 'teklif', listeKur([FIYATSIZ, { ...FIYATSIZ, sku: 'VRT-30135', kod: 'VRT-30135' }]))
    expect(document.querySelector('[data-sepet-fiyatsiz]')?.textContent).toBe('Fiyatsız 2 kalem toplama dahil değildir.')
    cleanup()
    await ciz('en', 'teklif', listeKur([FIYATSIZ]))
    expect(document.querySelector('[data-sepet-fiyatsiz]')?.textContent).toBe('1 item without a price is not included in the total.')
    cleanup()
    await ciz('en', 'teklif', listeKur([FIYATSIZ, { ...FIYATSIZ, sku: 'VRT-30135', kod: 'VRT-30135' }]))
    expect(document.querySelector('[data-sepet-fiyatsiz]')?.textContent).toBe('2 items without a price are not included in the total.')
  })

  it('uyarı toplam bloğunun HEMEN ALTINDA: ara toplam satırından sonra, kargo notundan önce', async () => {
    await ciz('tr', 'teklif', listeKur([FIYATSIZ]))
    const ara = (document.querySelector('[data-sepet-ara]') as HTMLElement).parentElement as HTMLElement
    expect(ara.nextElementSibling?.hasAttribute('data-sepet-fiyatsiz')).toBe(true)
  })

  it('adet değişimi, kaldır ve ürün adı bağlam işlevlerine gider (tek depo, panel de günceller)', async () => {
    const liste = listeKur([FIYATLI])
    await ciz('tr', 'teklif', liste)
    fireEvent.click(screen.getByRole('button', { name: /Adedi artır/ }))
    expect(liste.onAdet).toHaveBeenCalledWith('NIC-11901', 3)
    fireEvent.click(screen.getByRole('button', { name: /Kaldır/ }))
    expect(liste.onSil).toHaveBeenCalledWith('NIC-11901')
    fireEvent.click(screen.getByRole('button', { name: 'Nicotra Radyal Fan' }))
    expect(liste.onAc).toHaveBeenCalledWith('NIC-11901')
  })

  it('adet 1 iken azaltma kapalıdır (en az 1; silmek için Kaldır)', async () => {
    await ciz('tr', 'teklif', listeKur([FIYATSIZ]))
    expect((screen.getByRole('button', { name: /Adedi azalt/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('sepet gövdesi: boş ve yükleniyor (SE-3, SE-4)', () => {
  it('boş: "Sepetiniz boş." + "Ürün gruplarına git" ürün gruplarına; özet ve satır yok', async () => {
    await ciz('tr', 'teklif', listeKur([]))
    expect(screen.getByText('Sepetiniz boş.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ürün gruplarına git' }).getAttribute('href')).toBe('/tr/urunler')
    expect(document.querySelector('[data-sepet-satir]')).toBeNull()
    expect(screen.queryByText('Sipariş özeti')).toBeNull()
    expect(screen.getByText('0 ürün · 0 adet')).toBeTruthy()
  })

  it('boş EN', async () => {
    await ciz('en', 'teklif', listeKur([]))
    expect(screen.getByText('Your basket is empty.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Browse product groups' }).getAttribute('href')).toBe('/en/products')
    expect(screen.getByText('0 products · 0 pcs')).toBeTruthy()
  })

  it('kabuk bağlamı yoksa (sağlayıcısız) çökmez, boş durum çizer', async () => {
    await ciz('tr', 'teklif', null)
    expect(screen.getByText('Sepetiniz boş.')).toBeTruthy()
  })

  it('liste okunmadan önce (ilk çizim) "Sepetiniz boş." çizilmez: yer tutucu', () => {
    const { container } = render(
      <KabukListeBaglam.Provider value={listeKur([])}>
        <SepetGovdesi kip="teklif" dil="tr" metin={sepetMetniDilden('tr')} adresler={ADRES.tr} />
      </KabukListeBaglam.Provider>,
    )
    expect(screen.queryByText('Sepetiniz boş.')).toBeNull()
    expect(container.querySelector('[data-sepet-yukleniyor]')).not.toBeNull()
  })
})

describe('sepet gövdesi: satış kipi (yalnız şalter AÇIKKEN çizilir, SE-1, SE-14, SE-15)', () => {
  it('"Sepet" başlığı, kargo notu ve "Siparişi tamamla →" ödeme sayfasına BAĞLANTI (istek üretmez)', async () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sepet')
    expect(screen.getByText('KDV ve kargo ödeme adımında gösterilir.')).toBeTruthy()
    const tamamla = screen.getByRole('link', { name: 'Siparişi tamamla →' })
    expect(tamamla.getAttribute('href')).toBe('/tr/odeme')
    expect(screen.queryByText('Teklif iste')).toBeNull()
    fireEvent.click(tamamla)
    expect(fetchSahte).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('EN satış kipi', async () => {
    await ciz('en', 'satis', listeKur([FIYATLI]))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Basket')
    expect(screen.getByText('VAT and shipping are shown at checkout.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Complete order →' }).getAttribute('href')).toBe('/en/checkout')
  })

  it('ödeme adresi yoksa "Siparişi tamamla" PASİF (bağlantı değil düğme)', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]), { adresler: { ...ADRES.tr, odeme: null } })
    expect(screen.queryByRole('link', { name: /Siparişi tamamla/ })).toBeNull()
    expect((screen.getByRole('button', { name: /Siparişi tamamla/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('ödeme adresi yoksa pasif düğmenin yanında KALICI "Henüz açık değil" yazar (A-18; sahte başarı yok); iki dilde', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]), { adresler: { ...ADRES.tr, odeme: null } })
    expect(screen.getByText('Henüz açık değil')).toBeTruthy()
    cleanup()
    await ciz('en', 'satis', listeKur([FIYATLI]), { adresler: { ...ADRES.en, odeme: null } })
    expect(screen.getByText('Not available yet')).toBeTruthy()
  })

  it('önizleme karşılaştırması: aynı dolu sepet (fiyatsız kalem) üç hâlde: teklif kipi, satış kipi + ödeme adresi yok, satış kipi + adres var', async () => {
    const liste = () => listeKur([FIYATSIZ])
    // 1) Teklif kipi (bugün): "Teklif listesi", "Teklif iste" bağlantısı, "Fiyat sorulur", HAD yok.
    const teklif = await ciz('tr', 'teklif', liste())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Teklif listesi')
    expect(screen.getByRole('link', { name: 'Teklif iste' }).getAttribute('href')).toBe('/tr/teklif-iste')
    expect(screen.getByText('Fiyat sorulur')).toBeTruthy()
    expect(screen.queryByText('Henüz açık değil')).toBeNull()
    expect(screen.queryByText(/Siparişi tamamla/)).toBeNull()
    teklif.unmount()
    // 2) Satış kipi, ödeme sayfası adresi yok: "Sepet", pasif "Siparişi tamamla →" + kalıcı "Henüz açık değil", "Fiyat sorulur", ara toplam ₺0,00 + uyarı.
    const adressiz = await ciz('tr', 'satis', liste(), { adresler: { ...ADRES.tr, odeme: null } })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sepet')
    expect((screen.getByRole('button', { name: 'Siparişi tamamla →' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Henüz açık değil')).toBeTruthy()
    expect(screen.getByText('Fiyat sorulur')).toBeTruthy()
    expect(adressiz.container.querySelector('[data-sepet-ara]')?.textContent).toBe('₺0,00')
    expect(screen.getByText('Fiyatsız 1 kalem toplama dahil değildir.')).toBeTruthy()
    adressiz.unmount()
    // 3) Satış kipi, adres var: etkin bağlantı, HAD yok.
    await ciz('tr', 'satis', liste())
    expect(screen.getByRole('link', { name: 'Siparişi tamamla →' }).getAttribute('href')).toBe('/tr/odeme')
    expect(screen.queryByText('Henüz açık değil')).toBeNull()
  })

  it('ödeme adresi varken ve teklif kipinde "Henüz açık değil" YAZILMAZ', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    expect(screen.queryByText('Henüz açık değil')).toBeNull()
    cleanup()
    await ciz('tr', 'teklif', listeKur([FIYATLI]), { adresler: { ...ADRES.tr, odeme: null } })
    expect(screen.queryByText('Henüz açık değil')).toBeNull()
  })

  it('teklif bayraklı kalem sepete değil "Teklif listesi" bölümüne düşer; sepet sayısı ve toplam onu saymaz (SE-17, SE-18)', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI, FIYATSIZ]), { teklifSkulari: new Set(['VRT-30134']) })
    expect(screen.getByText('1 ürün · 2 adet')).toBeTruthy()
    const bolum = document.querySelector('[data-sepet-teklif]') as HTMLElement
    expect(within(bolum).getByRole('heading', { level: 2 }).textContent).toBe('Teklif listesi')
    expect(within(bolum).getByText('Bu ürünler teklifle satılır; fiyat ve teslim süresi teklifte bildirilir.')).toBeTruthy()
    expect(within(bolum).getByText('Vortice Duvar Fanı')).toBeTruthy()
    expect(within(bolum).getByRole('link', { name: 'Teklif iste' }).getAttribute('href')).toBe('/tr/teklif-iste')
    expect(document.querySelectorAll('[data-sepet-satir]').length).toBe(1)
    expect(document.querySelector('[data-sepet-fiyatsiz]')).toBeNull()
  })

  it('yalnız teklif bayraklı kalem varsa sepet kartı ve özet çizilmez, boş durum da çizilmez', async () => {
    await ciz('tr', 'satis', listeKur([FIYATSIZ]), { teklifSkulari: new Set(['VRT-30134']) })
    expect(screen.queryByText('Sipariş özeti')).toBeNull()
    expect(screen.queryByText('Sepetiniz boş.')).toBeNull()
    expect(document.querySelector('[data-sepet-teklif]')).not.toBeNull()
  })

  it('teklif kipinde teklif bayrağı yok sayılır: bütün kalemler listededir', async () => {
    await ciz('tr', 'teklif', listeKur([FIYATLI, FIYATSIZ]), { teklifSkulari: new Set(['VRT-30134']) })
    expect(document.querySelectorAll('[data-sepet-satir]').length).toBe(2)
    expect(document.querySelector('[data-sepet-teklif]')).toBeNull()
  })

  it('ürün adresi biliniyorsa ürün adı gerçek bağlantıdır; düz tık kabuğun onAc yolundan gider, değiştiricili tık tarayıcıya kalır (STS-103)', async () => {
    const onAc = vi.fn()
    const liste = listeKur([FIYATLI], { onAc, urunAdresi: (sku) => (sku === 'NIC-11901' ? '/tr/urun/nicotra-radyal-fan-p-nic-11901' : undefined) })
    await ciz('tr', 'teklif', liste)
    const baglanti = screen.getByRole('link', { name: 'Nicotra Radyal Fan' })
    expect(baglanti.getAttribute('href')).toBe('/tr/urun/nicotra-radyal-fan-p-nic-11901')
    expect(fireEvent.click(baglanti)).toBe(false)
    expect(onAc).toHaveBeenCalledWith('NIC-11901')
    onAc.mockClear()
    expect(fireEvent.click(baglanti, { ctrlKey: true })).toBe(true)
    expect(fireEvent.click(baglanti, { button: 1 })).toBe(true)
    expect(onAc).not.toHaveBeenCalled()
  })

  it('ürün adresi yoksa ürün adı eski düğme davranışında kalır (onAc çağrılır)', async () => {
    const onAc = vi.fn()
    await ciz('tr', 'teklif', listeKur([FIYATLI], { onAc }))
    expect(screen.queryByRole('link', { name: 'Nicotra Radyal Fan' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Nicotra Radyal Fan' }))
    expect(onAc).toHaveBeenCalledWith('NIC-11901')
  })

  it('teklif bölümündeki kalemin adı da bağlantıdır (prototip satır 23)', async () => {
    await ciz('tr', 'satis', listeKur([FIYATSIZ], { urunAdresi: () => '/tr/urun/vortice-p-vrt-30134' }), { teklifSkulari: new Set(['VRT-30134']) })
    const bolum = document.querySelector('[data-sepet-teklif]') as HTMLElement
    expect(within(bolum).getByRole('link', { name: 'Vortice Duvar Fanı' }).getAttribute('href')).toBe('/tr/urun/vortice-p-vrt-30134')
  })

  it('kupon sepette YOKTUR (SE-19: kupon ödeme adım 4)', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    expect(screen.queryByText(/kupon/i)).toBeNull()
  })
})

describe('sepet gövdesi: erişilebilirlik (axe)', () => {
  it.each([
    ['tr', 'teklif'],
    ['en', 'teklif'],
    ['tr', 'satis'],
    ['en', 'satis'],
  ] as const)('%s %s dolu', async (dil, kip) => {
    const { container } = await ciz(dil, kip, listeKur([FIYATLI, FIYATSIZ]), { teklifSkulari: new Set(['VRT-30134']) })
    expect((await axe(container)).violations).toEqual([])
  })

  it('boş', async () => {
    const { container } = await ciz('tr', 'teklif', listeKur([]))
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('sepet gövdesi: sayfa kabı ve liste başlığı (STS-71, prototip 1366)', () => {
  it('içerik sütunu 1200 px sabitlenmez: kap --icerik-max tokenına bağlıdır; boş, dolu teklif ve dolu satış kipinde aynı', async () => {
    for (const [kip, liste] of [['teklif', listeKur([])], ['teklif', listeKur([FIYATLI, FIYATSIZ])], ['satis', listeKur([FIYATLI, FIYATSIZ])]] as const) {
      const { container, unmount } = await ciz('tr', kip, liste)
      const kap = container.querySelector<HTMLElement>('[data-vh-sepet]')
      expect(kap?.style.maxWidth, `${kip} kapı`).toBe('var(--icerik-max)')
      unmount()
    }
  })

  it('teklif kipinde satırların üstünde GÖRÜNÜR ikinci bir "Teklif listesi" başlığı yoktur (prototip Sepet.dc.html:42); liste adı yalnız ekran okuyucuya (sr-only h2)', async () => {
    const { container } = await ciz('tr', 'teklif', listeKur([FIYATLI, FIYATSIZ]))
    const h2ler = Array.from(container.querySelectorAll('h2')).filter((h) => h.textContent === 'Teklif listesi')
    expect(h2ler.length).toBe(1)
    expect(h2ler[0]?.className).toContain('sr-only')
    expect(container.querySelector('[data-sepet-teklif]')).toBeNull()
  })
})
