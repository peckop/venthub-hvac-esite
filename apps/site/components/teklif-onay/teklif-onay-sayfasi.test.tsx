import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { Dil } from '@/lib/dil'
import { ONAY_UCLARI_ACIK } from '@/lib/teklif/gonderim'
import type { TeklifOnayGorunumu } from '@/lib/teklif/onay/gorunum'
import type { KabulGirdisi, TeklifOnayEylemleri } from '@/lib/teklif/onay/eylemler'
import { belgeMetniDilden } from './belge-dilden'
import { TeklifOnaySayfasi } from './teklif-onay-sayfasi'
import { BUGUN, GECERLI_SECIM, GIRILMEDI_SECIM, METIN_EN, METIN_TR, ORNEK } from './teklif-onay.fikstur'

/**
 * STS-52 (şartname TSR-200, satırlar TO-1..TO-27): müşteri teklif onay ekranının GÖRÜNÜMÜ. Sayfa gerçek DS bileşenleriyle, gerçek
 * sözlükle çizilir; beklenen metinler düz yazıdır (sözlükten bağımsız): anahtar yanlış bağlanırsa test kırmızı olur. Sunucu uçları
 * YOKTUR: `ONAY_UCLARI_ACIK` kapalıdır ve ağ çağrısı hiç yapılmaz (fetch sahtesi her testte ölçülür).
 */
const adresler = { onBilgi: '/tr/yasal/on-bilgilendirme', mesafeli: '/tr/yasal/mesafeli-satis-sozlesmesi' }

let fetchSahte: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetchSahte = vi.fn()
  vi.stubGlobal('fetch', fetchSahte)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Sahte eylemler: varsayılan hepsi başarılı; teste özel olan `fazla` ile ezilir. */
function eylemSahte(fazla: Partial<TeklifOnayEylemleri> = {}): TeklifOnayEylemleri {
  return {
    kodGonder: async () => ({ tur: 'tamam' }),
    kabulEt: async () => ({ tur: 'tamam' }),
    istekGonder: async () => ({ tur: 'tamam' }),
    reddet: async () => ({ tur: 'tamam' }),
    dosyaYukle: async (dosya) => ({ tur: 'tamam', ad: dosya.name }),
    ...fazla,
  }
}

interface CizSecenegi {
  dil?: Dil
  satisKipiAcik?: boolean
  ucAcik?: boolean
  eylemler?: TeklifOnayEylemleri
  bugun?: string
  /** STS-92: belge önizleme metni verilirse A4 belge çizilir; verilmezse "Henüz açık değil". */
  belge?: boolean
  /** Satıcı künyesi verilmesin (veri sağlayıcı bağlı değil): belge çizilmez. */
  kunyesiz?: boolean
}

/** SINAMA künyesi (gerçek firma değil): belge ancak künye tamamken çizilir. */
const TAM_KUNYE = { unvan: 'Örnek Firma', adres: 'Örnek Mah. 1, İstanbul', vergiDairesi: 'Örnek VD', vkn: '0000000000', mersis: '0000000000000000' }

function ciz(gorunum: Partial<TeklifOnayGorunumu> = {}, secenek: CizSecenegi = {}) {
  const dil = secenek.dil ?? 'tr'
  return render(
    <TeklifOnaySayfasi
      gorunum={{ ...ORNEK, ...gorunum }}
      metin={dil === 'tr' ? METIN_TR : METIN_EN}
      dil={dil}
      bugun={secenek.bugun ?? BUGUN}
      satisKipiAcik={secenek.satisKipiAcik ?? false}
      ucAcik={secenek.ucAcik ?? false}
      eylemler={secenek.eylemler}
      {...(secenek.belge === true ? { belgeMetin: belgeMetniDilden(dil) } : {})}
      {...(secenek.belge === true && secenek.kunyesiz !== true ? { kunye: TAM_KUNYE } : {})}
      adresler={adresler}
    />,
  )
}

const kutu = () => document.querySelector<HTMLElement>('[data-onay-kutu]') as HTMLElement
const hucre = (etiket: string) =>
  Array.from(document.querySelectorAll('[data-ozet-hucre]')).find((h) => h.querySelector('span')?.textContent === etiket) as HTMLElement | undefined
const KAPALI_UYARI = 'Gönderim henüz açık değil'
const kabulAc = () => fireEvent.click(within(kutu()).getByRole('button', { name: 'Teklifi kabul et' }))
const adYaz = (ad: string) => fireEvent.change(within(kutu()).getByLabelText(/Adınız soyadınız/), { target: { value: ad } })

describe('TO-1 / TO-2: portal başlığı ve özet kutusu', () => {
  it('TO-1: solda firma adı, sağda "Teklif · {no}"; site menüsü değil, portal başlığı', () => {
    ciz()
    const baslik = document.querySelector('header[data-parca="MusteriPortalBaslik"]') as HTMLElement
    expect(baslik).not.toBeNull()
    expect(within(baslik).getByText('Örnek Firma').tagName).toBe('STRONG')
    expect(within(baslik).getByText('Teklif · TK20260002')).toBeTruthy()
    expect(baslik.querySelector('nav')).toBeNull()
  })

  it('TO-1: firma adı yoksa boş (başlık çizilir, ad yok)', () => {
    ciz({ firma: null })
    const baslik = document.querySelector('header[data-parca="MusteriPortalBaslik"]') as HTMLElement
    expect(baslik.querySelector('strong')?.textContent ?? '').toBe('')
    expect(within(baslik).getByText('Teklif · TK20260002')).toBeTruthy()
  })

  it('TO-2: özet kutusunun üst çubuğunda "Teklifiniz" ve "Teklif · {no}"', () => {
    ciz()
    const ozet = document.querySelector('section[data-bolum="ozet"]') as HTMLElement
    expect(within(ozet).getByText('Teklifiniz')).toBeTruthy()
    expect(within(ozet).getByText('Teklif · TK20260002')).toBeTruthy()
  })
})

describe('TO-3: özet şeridi', () => {
  it('Genel toplam, Geçerlilik, Tarih hücreleri; cari yoksa Müşteri hücresi çıkmaz; özet parası simge önde "₺14.976,58"', () => {
    ciz()
    expect(hucre('Genel toplam')?.querySelector('strong')?.textContent).toBe('₺14.976,58')
    expect(hucre('Geçerlilik')?.querySelector('strong')?.textContent).toBe('14 gün daha geçerli')
    expect(hucre('Tarih')?.querySelector('strong')?.textContent).toBe('22.12.2026')
    expect(hucre('Müşteri')).toBeUndefined()
  })

  it('cari varsa Müşteri hücresi çıkar (Genel toplam, Geçerlilik, Müşteri, Tarih sırası)', () => {
    ciz({ musteri: 'Acme Mühendislik' })
    expect(hucre('Müşteri')?.querySelector('strong')?.textContent).toBe('Acme Mühendislik')
    const sira = Array.from(document.querySelectorAll('[data-ozet-hucre] span')).map((s) => s.textContent)
    expect(sira).toEqual(['Genel toplam', 'Geçerlilik', 'Müşteri', 'Tarih'])
  })

  it('geçerlilik tarihi yoksa Geçerlilik hücresi çıkmaz', () => {
    ciz({ gecerlilik: null })
    expect(hucre('Geçerlilik')).toBeUndefined()
  })

  it('süre dolmuşsa Geçerlilik hücresi "Geçerlilik süresi doldu"', () => {
    ciz({ gecerlilik: '2026-12-20' })
    expect(hucre('Geçerlilik')?.querySelector('strong')?.textContent).toBe('Geçerlilik süresi doldu')
  })

  it('EN: etiketler İngilizce, para tr-TR ortak biçimde (özet "₺14.976,58")', () => {
    ciz({ musteri: 'Acme' }, { dil: 'en' })
    expect(hucre('Grand total')?.querySelector('strong')?.textContent).toBe('₺14.976,58')
    expect(hucre('Validity')?.querySelector('strong')?.textContent).toBe('Valid for 14 more days')
    expect(hucre('Date')).toBeTruthy()
    expect(hucre('Customer')).toBeTruthy()
  })
})

describe('TO-4 / TO-5: kalemler tablosu', () => {
  it('TO-4: kutu başlığı "Kalemler" ve "3 kalem"', () => {
    ciz()
    const bolum = document.querySelector('section[data-bolum="kalemler"]') as HTMLElement
    expect(within(bolum).getByText('Kalemler')).toBeTruthy()
    expect(within(bolum).getByText('3 kalem')).toBeTruthy()
  })

  it('TO-4: tek kalemde EN "1 item", TR "1 kalem"; kalem yoksa sayı yazılmaz', () => {
    ciz({ kalemler: [ORNEK.kalemler[0]!] }, { dil: 'en' })
    expect(screen.getByText('1 item')).toBeTruthy()
    cleanup()
    ciz({ kalemler: [ORNEK.kalemler[0]!] })
    expect(screen.getByText('1 kalem')).toBeTruthy()
    cleanup()
    ciz({ kalemler: [] })
    expect(document.querySelector('[data-kalem-sayisi]')?.textContent ?? '').toBe('')
  })

  it('TO-5: beş sütun başlığı; satırda ad, açıklama, adet, birim fiyat, iskonto, tutar; para tr-TR sembol sonda', () => {
    ciz()
    const basliklar = Array.from(document.querySelectorAll('thead th')).map((th) => th.textContent)
    expect(basliklar).toEqual(['Ürün', 'Adet', 'Birim fiyat', 'İsk.', 'Tutar'])
    const satirlar = Array.from(document.querySelectorAll('tbody tr[data-kalem]'))
    expect(satirlar).toHaveLength(3)
    const [bir, iki, uc] = satirlar.map((s) => Array.from(s.querySelectorAll('td')).map((td) => td.textContent))
    expect(bir).toEqual(['Kanal tipi fan KT-250EC motorlu', '2', '3.120,12 ₺', '', '6.240,24 ₺'])
    expect(iki).toEqual(['Hava perdesi HP-100', '1', '6.933,60 ₺', '%10', '6.240,24 ₺'])
    // Fiyatsız kalem: fiyat hücresi boş, tutar "0,00 ₺" görünür.
    expect(uc).toEqual(['Hız kontrol anahtarı HK-3', '1', '', '', '0,00 ₺'])
  })

  it('TO-5: iki iskonto "%10 + %5" biçimindedir, ondalık adet virgüllüdür', () => {
    ciz({ kalemler: [{ ...ORNEK.kalemler[0]!, miktar: 2.5, iskontolar: [10, 5] }] })
    const hucreler = Array.from(document.querySelectorAll('tbody tr[data-kalem] td')).map((td) => td.textContent)
    expect(hucreler[1]).toBe('2,5')
    expect(hucreler[3]).toBe('%10 + %5')
  })

  it('TO-5: müşteri yüzü maliyet, kâr, alış ve iç not ASLA çizmez (model dışı alanlar okunmaz)', () => {
    const ustEk = { maliyet: 111111, kar: 222222, alis: 333333, ic_not: 'İÇ-NOT-GIZLI' }
    const kalemEk = { maliyet: 444444, kar: 555555, alis_fiyati: 666666, ic_not: 'KALEM-IC-NOT' }
    const sizdirilan: TeklifOnayGorunumu = { ...ORNEK, ...ustEk, kalemler: ORNEK.kalemler.map((k) => ({ ...k, ...kalemEk })) }
    const { container } = render(<TeklifOnaySayfasi gorunum={sizdirilan} metin={METIN_TR} dil="tr" bugun={BUGUN} satisKipiAcik={false} ucAcik={false} adresler={adresler} />)
    for (const sir of ['111.111', '222.222', '333.333', '444.444', '555.555', '666.666', 'GIZLI', 'KALEM-IC-NOT', '111111', '444444']) {
      expect(container.textContent ?? '', sir).not.toContain(sir)
    }
  })
})

describe('STS-132: kalem adı kısalır, tam ad kaybolmaz', () => {
  const UZUN_AD = 'Dış ortam tipi çift cidarlı yalıtımlı santral gövdesi DKS-1200 EC motorlu'
  const UZUN_ACIKLAMA = 'Isı geri kazanımlı, 0-10V kontrollü, paslanmaz kondens tavası dahil'

  it('ürün adı ve açıklamasının tam metni title özniteliğinde ve DOM metninde (ekran okuyucu) durur', () => {
    ciz({ kalemler: [{ ...ORNEK.kalemler[0]!, ad: UZUN_AD, aciklama: UZUN_ACIKLAMA }] })
    const ad = document.querySelector<HTMLElement>('.to-kalem-ad') as HTMLElement
    const aciklama = document.querySelector<HTMLElement>('.to-kalem-aciklama') as HTMLElement
    expect(ad.getAttribute('title')).toBe(UZUN_AD)
    expect(ad.textContent).toBe(UZUN_AD)
    expect(aciklama.getAttribute('title')).toBe(UZUN_ACIKLAMA)
    expect(aciklama.textContent).toBe(UZUN_ACIKLAMA)
    expect(screen.getByText(UZUN_AD)).toBeTruthy()
  })

  it('özet hücresinin değeri de title taşır (müşteri adı uzunsa üç noktayla kısalır)', () => {
    ciz({ musteri: 'Çok Uzun Unvanlı Havalandırma ve İklimlendirme Sanayi Ticaret Anonim Şirketi' })
    const deger = hucre('Müşteri')?.querySelector('strong')
    expect(deger?.getAttribute('title')).toBe('Çok Uzun Unvanlı Havalandırma ve İklimlendirme Sanayi Ticaret Anonim Şirketi')
  })

  it('tablo beş sütunlu colgroup taşır (1366 sabit düzeni sütun genişliklerini buradan alır)', () => {
    ciz()
    const kolonlar = Array.from(document.querySelectorAll('table.to-tablo > colgroup > col')).map((c) => c.getAttribute('data-kol'))
    expect(kolonlar).toEqual(['ad', 'adet', 'fiyat', 'isk', 'tutar'])
  })

  it('stil dosyası prototip ölçülerini jetonla taşır: kutu başlığı 28, tablo başlığı 26, kalem satırı 43, bölüm aralığı 8, tek satır + üç nokta', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n')
    expect(css).toMatch(/\.to-kutu-ust \{[^}]*height: var\(--bosluk-28\)/)
    expect(css).toMatch(/\.to-tablo th \{[^}]*height: var\(--bosluk-26\)/)
    expect(css).toMatch(/\.to-tablo tr\[data-kalem\] td \{[^}]*height: calc\(var\(--bosluk-44\) - var\(--cizgi-ince\)\)/)
    expect(css).toMatch(/\.to-sol \{[^}]*gap: var\(--bosluk-8\)/)
    expect(css).toMatch(/\.to-kalem-ad \{[^}]*white-space: nowrap;[^}]*overflow: hidden;[^}]*text-overflow: ellipsis/)
  })
})

describe('TO-6: toplamlar', () => {
  it('Ara toplam, KDV, Genel toplam üç çift; tutarlar sembol sonda', () => {
    ciz()
    const toplamlar = document.querySelector('[data-toplamlar]') as HTMLElement
    const ciftler = Array.from(toplamlar.children).map((c) => [c.querySelector('span')?.textContent, c.querySelector('strong')?.textContent])
    expect(ciftler).toEqual([
      ['Ara toplam', '12.480,48 ₺'],
      ['KDV', '2.496,10 ₺'],
      ['Genel toplam', '14.976,58 ₺'],
    ])
  })

  it('hücre = etiket, boşluk, tutar: prototipteki gibi satır içi (375 ölçümü: hücre kendi içinde iki satıra iner)', () => {
    ciz()
    const hucreler = Array.from((document.querySelector('[data-toplamlar]') as HTMLElement).children)
    for (const h of hucreler) {
      expect(Array.from(h.childNodes).map((n) => n.nodeName)).toEqual(['SPAN', '#text', 'STRONG'])
      expect(h.childNodes[1]?.textContent).toBe(' ')
    }
  })

  /* STS-142 (TASARIM 26 Aralık 375): toplamlar satırı 36,37 (iki satır, satır aralığı yok); 1366'da hücreler eşit aralıklı. CSS sözleşmesi: yorumsuz, blok sınırlı. */
  it('stil: sarma ve satır aralığı YOK, hücreler eşit aralıklı, tutar bölünmez, yan dolgu yok (prototip pt-satir-ikili)', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    const blok = /\[data-toplamlar\] \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(blok).toMatch(/display: flex;/)
    expect(blok).toMatch(/justify-content: space-between;/)
    expect(blok).toMatch(/\bgap: var\(--bosluk-8\);/)
    expect(blok).toMatch(/min-height: var\(--bosluk-26\);/)
    expect(blok).not.toMatch(/flex-wrap|row-gap|column-gap|padding/)
    expect(/\[data-toplamlar\] strong \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/white-space: nowrap;/)
  })

  it('stil: sayfa satır yüksekliği 1,3 (prototip .vh-kalip; üst çubuk ve sağ sütun dahil) ve üst çubuk aralığı 10', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(/\n\[data-teklif-onay\] \{([^}]*font-family[^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/line-height: 1\.3;/)
    expect(/\n\[data-teklif-onay\] \{([^}]*font-family[^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/color: hsl\(var\(--text-body\)\);/)
    expect(/\.to-ust \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/gap: var\(--bosluk-10\);/)
  })

  it('USD ve EUR simgeleri: özet şeridinde önde, toplamlar tablosunda sonda (₺ yalnız TRY)', () => {
    ciz({ para: 'USD' })
    expect(hucre('Genel toplam')?.querySelector('strong')?.textContent).toBe('$14.976,58')
    cleanup()
    ciz({ para: 'EUR' })
    expect(hucre('Genel toplam')?.querySelector('strong')?.textContent).toBe('€14.976,58')
  })
})

describe('TO-7 / TO-8: koşullar ve satış sorumlusu', () => {
  it('TO-7: yalnız doldurulan koşul çizilir (sıra: Ödeme, Teslim, Garanti, Montaj, Kur, Genel); boş koşul çizilmez', () => {
    ciz({ kosullar: { genel: 'Fiyatlar 15 gün geçerlidir.', odeme: '%50 peşin', garanti: '2 yıl', kur: '  ' } })
    const bolum = document.querySelector('section[data-bolum="kosullar"]') as HTMLElement
    expect(within(bolum).getByText('Koşullar')).toBeTruthy()
    const satirlar = Array.from(bolum.querySelectorAll('[data-kosul]')).map((s) => [s.children[0]?.textContent, s.children[1]?.textContent])
    expect(satirlar).toEqual([
      ['Ödeme', '%50 peşin'],
      ['Garanti', '2 yıl'],
      ['Genel', 'Fiyatlar 15 gün geçerlidir.'],
    ])
  })

  it('TO-7: Teslim, Montaj ve Kur etiketleri', () => {
    ciz({ kosullar: { teslim: '4 hafta', montaj: 'Dahil', kur: 'Satış günü' } })
    const etiketler = Array.from(document.querySelectorAll('[data-kosul]')).map((s) => s.children[0]?.textContent)
    expect(etiketler).toEqual(['Teslim', 'Montaj', 'Kur'])
  })

  it('TO-7: hiç koşul yoksa kutu çizilmez', () => {
    ciz({ kosullar: {} })
    expect(document.querySelector('section[data-bolum="kosullar"]')).toBeNull()
    cleanup()
    ciz({ kosullar: { odeme: '   ' } })
    expect(document.querySelector('section[data-bolum="kosullar"]')).toBeNull()
  })

  it('TO-8: sorumlu atanmışsa ad ve "Satış sorumlusu"; yoksa kutu yok', () => {
    ciz({ sorumlu: 'Ayşe Yılmaz' })
    const bolum = document.querySelector('section[data-bolum="sorumlu"]') as HTMLElement
    expect(within(bolum).getByText('Ayşe Yılmaz')).toBeTruthy()
    expect(within(bolum).getByText('Satış sorumlusu')).toBeTruthy()
    cleanup()
    ciz({ sorumlu: null })
    expect(document.querySelector('section[data-bolum="sorumlu"]')).toBeNull()
  })

  it('TO-8: EN "Sales representative"', () => {
    ciz({ sorumlu: 'Ayşe Yılmaz' }, { dil: 'en' })
    expect(screen.getByText('Sales representative')).toBeTruthy()
  })
})

describe('TO-9 / TO-10: karar kutusu yerleşimi ve kartı', () => {
  it('TO-9: iç sarmalayıcı sticky top 24 (var(--bosluk-24)); sağ sütun üstten başlar (sütun içinde itme yok)', () => {
    ciz({ sorumlu: 'Ayşe Yılmaz' })
    const yapiskan = kutu().closest('[data-sag-yapiskan]') as HTMLElement
    expect(yapiskan).not.toBeNull()
    expect(yapiskan.style.position).toBe('sticky')
    expect(yapiskan.style.top).toBe('var(--bosluk-24)')
    const sag = yapiskan.closest('[data-sag-sutun]') as HTMLElement
    expect(sag).not.toBeNull()
    expect(sag.style.alignSelf).not.toBe('end')
    expect(sag.style.marginTop).toBe('')
  })

  it('TO-8/TO-9: sorumlu kutusu SAĞ sütunda, karar kutusunun ALTINDA, aynı yapışkan sarmalayıcıda; sol sütunda yok', () => {
    ciz({ sorumlu: 'Ayşe Yılmaz' })
    const sorumlu = document.querySelector('section[data-bolum="sorumlu"]') as HTMLElement
    const yapiskan = document.querySelector('[data-sag-yapiskan]') as HTMLElement
    expect(yapiskan.contains(sorumlu)).toBe(true)
    expect(yapiskan.contains(kutu())).toBe(true)
    expect((document.querySelector('[data-sol-sutun]') as HTMLElement).contains(sorumlu)).toBe(false)
    expect(kutu().compareDocumentPosition(sorumlu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  /* STS-142 (TASARIM kararı, prototip ölçümü): sağ sütunda belge önizleme ve karar kutusu TEK beyaz kartın içinde (pt-kutu); sorumlu kartın dışında, altında. */
  it('STS-142: belge önizleme ve karar kutusu aynı tek kartta; sorumlu kartın DIŞINDA ve altında', () => {
    ciz({ kalemler: ORNEK.kalemler.slice(0, 2), sorumlu: 'Ayşe Yılmaz' }, { belge: true })
    const kart = document.querySelector('[data-sag-kart]') as HTMLElement
    expect(document.querySelectorAll('[data-sag-kart]')).toHaveLength(1)
    expect(kart.contains(kutu())).toBe(true)
    expect(kart.contains(document.querySelector('[data-belge-onizleme]'))).toBe(true)
    const sorumlu = document.querySelector('section[data-bolum="sorumlu"]') as HTMLElement
    expect(kart.contains(sorumlu)).toBe(false)
    expect(kart.compareDocumentPosition(sorumlu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(kart.className).toContain('to-kutu')
    expect((document.querySelector('[data-belge-onizleme]') as HTMLElement).className).not.toContain('to-kutu')
  })

  it('STS-142: stil: kart iç dolgusu 16/18, karar kutusu blokları çerçevesiz ve dolgusuz; 1366 tablo sütunları eşit (sütun genişliği verilmez)', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(/\.to-sag-ic \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/padding: var\(--bosluk-16\) calc\(var\(--to-dolgu-9\) \* 2\);/)
    expect(/\.to-blok \{([^}]*)\}/.exec(css)?.[1] ?? '').not.toMatch(/padding|border|background/)
    expect(css).not.toMatch(/\.to-tablo col\[/)
    expect(/@media \(min-width: 768px\) \{\s*\[data-teklif-onay\] \.to-tablo \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/table-layout: fixed;/)
  })

  it('STS-142: stil: koşul satırı prototip pt-satir-ikili (en az 26, space-between, aralık 8, çizgi) ve sorumlu unvanı soluk 14 px', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    const kosul = /\.to-kosul \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(kosul).toMatch(/justify-content: space-between;/)
    expect(kosul).toMatch(/min-height: var\(--bosluk-26\);/)
    expect(kosul).toMatch(/\bgap: var\(--bosluk-8\);/)
    expect(kosul).not.toMatch(/flex-wrap/)
    expect(/\.to-sorumlu \.to-not \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/color: hsl\(var\(--text-muted\)\)/)
  })

  /* STS-142 (TASARIM kararı): ana ve ikincil düğmeler bu sayfaya özgü (ortak DS Button değil); iletişim bağlantıları düz bağlantı. */
  it('STS-142: kabul, Yazdır / PDF düğmeleri sayfa düğmesidir (to-dugme), iletişim bağlantıları to-iletisim-baglanti', () => {
    ciz({ iletisim: { tel: '+90 212 000 00 00', eposta: 'satis@venthub.com.tr', whatsapp: '+90 212 000 00 00' } })
    const kabul = within(kutu()).getByRole('button', { name: 'Teklifi kabul et' })
    expect(kabul.className).toContain('to-dugme-ana')
    const pdf = within(kutu()).getByRole('button', { name: 'Yazdır / PDF' })
    expect(pdf.className).toContain('to-dugme-ikincil')
    const baglantilar = Array.from(kutu().querySelectorAll('a.to-iletisim-baglanti'))
    expect(baglantilar.map((a) => a.getAttribute('href'))).toEqual(['tel:+902120000000', 'mailto:satis@venthub.com.tr', expect.stringContaining('https://wa.me/')])
  })

  it('STS-142: stil: düğme 44 px, 14 px, 700, tam genişlik; ana ve ikincil (Yazdır / PDF) köşe 4 (prototip, Tasarım ölçümü); bağlantı 44 px lacivert 600', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    const dugme = /\.to-dugme \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(dugme).toMatch(/min-height: var\(--hedef-min\);/)
    expect(dugme).toMatch(/font-size: var\(--size-caption\);/)
    expect(dugme).toMatch(/font-weight: 700;/)
    expect(dugme).toMatch(/width: 100%;/)
    expect(/\.to-dugme-ana \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/border-radius: var\(--bosluk-4\);/)
    expect(/\.to-dugme-ikincil \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/border-radius: var\(--bosluk-4\);/)
    const baglanti = /\.to-iletisim-baglanti \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(baglanti).toMatch(/min-height: var\(--hedef-min\);/)
    expect(baglanti).toMatch(/font-weight: 600;/)
    expect(baglanti).not.toMatch(/font-size/)
  })

  it('STS-144: stil: karar bloğu prototip pt-kutu-blok > div (dikey, aralık 12 her blokta); kabul notu 13 alt boşluklu; blok aralığını geri alan eksi kenar boşluğu ve data-bolum istisnası yok', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    const blok = /\.to-blok \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(blok).toMatch(/flex-direction: column;/)
    expect(blok).toMatch(/gap: var\(--bosluk-12\);/)
    expect(css).not.toMatch(/\.to-blok\[data-bolum\]/)
    expect(css).not.toMatch(/margin-top: calc\(var\(--bosluk-12\) \* -1\)/)
    expect(css).not.toMatch(/\.to-kabul-grup \+ \.to-dugme-ikincil/)
    const grup = /\.to-kabul-grup \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(grup).toMatch(/gap: calc\(var\(--bosluk-12\) \+ var\(--bosluk-2\) \/ 2\);/)
    expect(grup).toMatch(/padding-bottom: calc\(var\(--bosluk-12\) \+ var\(--bosluk-2\) \/ 2\);/)
  })

  it('STS-144: stil: ikincil düğme prototip pt-ikincil-dugme gibi satır içi flex, yatay ve dikey ortalı', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    const dugme = /\.to-dugme \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(dugme).toMatch(/display: inline-flex;/)
    expect(dugme).toMatch(/align-items: center;/)
    expect(dugme).toMatch(/justify-content: center;/)
  })

  it('STS-144: belge kutusunun altında boşluk yok: kutu yüksekliği kâğıda bırakılır (height auto) ve alt iç boşluk verilmez', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    const belge = /\.to-belge \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(belge).toMatch(/height: auto;/)
    expect(belge).not.toMatch(/padding|margin|min-height/)
  })

  it('STS-142: stil: açık kabul formu alanları aralıksız, notlar 13 kenar boşluklu; tüketici onayları aralıksız', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(/\.to-kabul-formu,\s*\[data-teklif-onay\] \.to-tuketici \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/gap: 0;/)
    expect(/\.to-kabul-formu > \.to-not,\s*\[data-teklif-onay\] \.to-tuketici > \.to-not \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/margin: calc\(var\(--bosluk-12\) \+ var\(--bosluk-2\) \/ 2\) 0;/)
  })

  it('STS-142: kabul düğmesi ile notu .to-kabul-grup içinde; kart satırından hemen sonra gelir', () => {
    ciz()
    const grup = kutu().querySelector('.to-kabul-grup') as HTMLElement
    expect(grup.querySelector('button.to-dugme-ana')).not.toBeNull()
    expect(grup.previousElementSibling?.className).toContain('to-kart-satir')
    expect(grup.nextElementSibling?.className).toContain('to-dugme-ikincil')
  })

  it('TO-9: 375 px sıra: karar kutusu kalemlerden SONRA gelir (DOM sırası tek sütunun sırasıdır)', () => {
    ciz()
    const tablo = document.querySelector('table') as HTMLElement
    expect(tablo.compareDocumentPosition(kutu()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const sol = document.querySelector('[data-sol-sutun]') as HTMLElement
    const sag = document.querySelector('[data-sag-sutun]') as HTMLElement
    expect(sol.compareDocumentPosition(sag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('TO-10: kart "Teklif · {no}", "Genel toplam", tutar ve geçerlilik; normal süre uyarı bandı çıkarmaz', () => {
    ciz()
    expect(within(kutu()).getByText('Teklif · TK20260002')).toBeTruthy()
    expect(within(kutu()).getByText('Genel toplam')).toBeTruthy()
    expect(within(kutu()).getByText('₺14.976,58')).toBeTruthy()
    expect(within(kutu()).getByText('14 gün daha geçerli')).toBeTruthy()
    expect(kutu().querySelector('[data-uyari-bandi]')).toBeNull()
  })

  it('TO-10: kalan gün 3 ve altında uyarı bandı (role=alert); 4 gün normal', () => {
    ciz({ gecerlilik: '2026-12-25' })
    const bant = kutu().querySelector('[data-uyari-bandi]') as HTMLElement
    expect(bant.getAttribute('role')).toBe('alert')
    expect(bant.textContent).toContain('3 gün daha geçerli')
    expect(hucre('Geçerlilik')?.getAttribute('data-uyari')).toBe('')
    cleanup()
    ciz({ gecerlilik: '2026-12-26' })
    expect(kutu().querySelector('[data-uyari-bandi]')).toBeNull()
    expect(hucre('Geçerlilik')?.hasAttribute('data-uyari')).toBe(false)
  })

  it('TO-10: süre dolmuşsa uyarı bandı "Geçerlilik süresi doldu"', () => {
    ciz({ gecerlilik: '2026-12-21' })
    expect(kutu().querySelector('[data-uyari-bandi]')?.textContent).toContain('Geçerlilik süresi doldu')
  })

  it('TO-10: kabulden sonra geçerlilik satırı ve uyarı bandı yok', () => {
    ciz({ durum: 'kabul', gecerlilik: '2026-12-20', kabul: { ad: 'Ali Veli', unvan: null, tarih: '2026-12-22', tuketici: false } })
    expect(kutu().querySelector('[data-uyari-bandi]')).toBeNull()
    expect(within(kutu()).queryByText(/geçerli/i)).toBeNull()
    expect(hucre('Geçerlilik')).toBeUndefined()
  })
})

describe('TO-11 / TO-12: kabul düğmesi ve ad alanları', () => {
  it('TO-11: gönderilmiş ve süresi dolmamış teklifte "Teklifi kabul et" ve notu', () => {
    ciz()
    expect(within(kutu()).getByRole('button', { name: 'Teklifi kabul et' })).toBeTruthy()
    expect(within(kutu()).getByText('Kabulünüz adınız ve tarihle kaydedilir, firmaya hemen iletilir.')).toBeTruthy()
  })

  it('TO-11: gönderilmemiş ya da süresi dolmuş teklifte kabul düğmesi yok', () => {
    for (const g of [{ durum: 'taslak' as const }, { durum: 'kayip' as const }, { gecerlilik: '2026-12-21' }]) {
      ciz(g)
      expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
      cleanup()
    }
  })

  it('TO-12: kabul formu: "Adınız soyadınız" zorunlu, "Unvanınız" isteğe bağlı (DS TextField)', () => {
    ciz()
    kabulAc()
    const ad = within(kutu()).getByLabelText(/Adınız soyadınız/) as HTMLInputElement
    expect(ad.required).toBe(true)
    const unvan = within(kutu()).getByLabelText(/Unvanınız/) as HTMLInputElement
    expect(unvan.required).toBe(false)
    expect(kutu().textContent).toContain('isteğe bağlı')
    // Form açılınca kabul düğmesi kalkar.
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
  })

  it('TO-12: ad boşken "Kod gönder" → "Adınızı yazın." alan hatası, ağ çağrısı yok, kapalı uyarısı yok', () => {
    ciz()
    kabulAc()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    expect(within(kutu()).getByText('Adınızı yazın.')).toBeTruthy()
    expect((within(kutu()).getByLabelText(/Adınız soyadınız/) as HTMLInputElement).getAttribute('aria-invalid')).toBe('true')
    expect(within(kutu()).queryByText(KAPALI_UYARI)).toBeNull()
    expect(fetchSahte).not.toHaveBeenCalled()
  })
})

describe('TO-13: tüketici onayları (satış kipine bağlı)', () => {
  it('tüketici ve satış kipi AÇIK: iki onay kutusu, yeni sekmede yasal bağlantılar, cayma notu', () => {
    ciz({ tuketiciMi: true }, { satisKipiAcik: true })
    kabulAc()
    const onay = kutu().querySelector('[data-tuketici-onay]') as HTMLElement
    expect(within(onay).getAllByRole('checkbox')).toHaveLength(2)
    const onBilgi = within(onay).getByRole('link', { name: 'Ön bilgilendirme formunu' })
    expect(onBilgi.getAttribute('href')).toBe(adresler.onBilgi)
    expect(onBilgi.getAttribute('target')).toBe('_blank')
    expect(onBilgi.getAttribute('rel')).toContain('noopener')
    expect(within(onay).getByRole('link', { name: 'Mesafeli satış sözleşmesini' }).getAttribute('href')).toBe(adresler.mesafeli)
    expect(within(onay).getByText(/Teslimden sonra 14 gün içinde gerekçe göstermeden cayma hakkınız vardır/)).toBeTruthy()
  })

  it('satış kipi KAPALI (B2B akışı) ya da alıcı tüketici değilse onaylar çizilmez', () => {
    ciz({ tuketiciMi: true }, { satisKipiAcik: false })
    kabulAc()
    expect(kutu().querySelector('[data-tuketici-onay]')).toBeNull()
    cleanup()
    ciz({ tuketiciMi: false }, { satisKipiAcik: true })
    kabulAc()
    expect(kutu().querySelector('[data-tuketici-onay]')).toBeNull()
  })

  it('iki onay işaretsizken "Kod gönder" → "Devam etmek için iki metni de onaylayın." (role=alert); işaretlenince hata kalkar', () => {
    ciz({ tuketiciMi: true }, { satisKipiAcik: true })
    kabulAc()
    adYaz('Ali Veli')
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    expect(within(kutu()).getByRole('alert').textContent).toBe('Devam etmek için iki metni de onaylayın.')
    expect(within(kutu()).queryByText(KAPALI_UYARI)).toBeNull()
    for (const onayKutusu of within(kutu()).getAllByRole('checkbox')) fireEvent.click(onayKutusu)
    expect(within(kutu()).queryByText('Devam etmek için iki metni de onaylayın.')).toBeNull()
  })
})

describe('TO-14: kod notu, "Kod gönder", "Vazgeç"; uçlar kapalı', () => {
  it('kod notu ve iki düğme; ad dolu (B2B) → "Kod gönder" gönderim kapalı uyarısı verir, ağ çağrısı yok', () => {
    ciz()
    kabulAc()
    expect(within(kutu()).getByText(/tek kullanımlık bir kod göndereceğiz/)).toBeTruthy()
    adYaz('Ali Veli')
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    expect(within(kutu()).getByRole('alert').textContent).toContain(KAPALI_UYARI)
    expect(fetchSahte).not.toHaveBeenCalled()
    // Kod alanı hiç açılmadı: kod henüz gitmedi.
    expect(within(kutu()).queryByLabelText(/Doğrulama kodu/)).toBeNull()
  })

  it('"Vazgeç" formu kapatır ve "Teklifi kabul et" geri gelir', () => {
    ciz()
    kabulAc()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Vazgeç' }))
    expect(within(kutu()).getByRole('button', { name: 'Teklifi kabul et' })).toBeTruthy()
    expect(within(kutu()).queryByLabelText(/Adınız soyadınız/)).toBeNull()
  })
})

describe('TO-15 / TO-16: doğrulama kodu (uçlar AÇIKKEN, sahte eylemlerle); önizleme kodu ASLA', () => {
  /** Sağlayıcı kodu geri verse bile ekran onu YAZMAZ (TO-16): sonuç tipinde alan yoktur, fazladan alan yok sayılır. */
  const kodluSonuc = { tur: 'tamam' as const, kod: '987654' }

  async function kodAsamasi(e: TeklifOnayEylemleri) {
    ciz({}, { ucAcik: true, eylemler: e })
    kabulAc()
    adYaz('Ali Veli')
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    })
  }

  it('TO-15: kod gidince kod alanı (6 hane, yalnız rakam), "Kodu yeniden gönder", "Kabul ediyorum", "Vazgeç"', async () => {
    await kodAsamasi(eylemSahte({ kodGonder: async () => kodluSonuc }))
    const kod = within(kutu()).getByLabelText(/Doğrulama kodu/) as HTMLInputElement
    expect(within(kutu()).getByText('6 haneli kod gönderildi; 10 dakika geçerli.')).toBeTruthy()
    fireEvent.change(kod, { target: { value: '12a34b56789' } })
    expect(kod.value).toBe('123456')
    expect(within(kutu()).getByRole('button', { name: 'Kodu yeniden gönder' })).toBeTruthy()
    expect(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' })).toBeTruthy()
    expect(within(kutu()).getByRole('button', { name: 'Vazgeç' })).toBeTruthy()
  })

  it('TO-16: sağlayıcı kodu geri verse bile ekranda "Önizleme kodu" ya da kodun kendisi ASLA görünmez', async () => {
    await kodAsamasi(eylemSahte({ kodGonder: async () => kodluSonuc }))
    expect(document.body.textContent).not.toContain('987654')
    expect(document.body.textContent).not.toMatch(/Önizleme kodu|Preview code/i)
    expect((within(kutu()).getByLabelText(/Doğrulama kodu/) as HTMLInputElement).value).toBe('')
  })

  it('TO-15: yanlış kod → "Kod yanlış. Yeniden deneyin."; süre/deneme bitince → "Kodun süresi doldu ya da deneme hakkı bitti. Yeni kod isteyin."', async () => {
    const sonuclar = [{ tur: 'kod_yanlis' as const }, { tur: 'kod_sure' as const }]
    await kodAsamasi(eylemSahte({ kabulEt: async () => sonuclar.shift() ?? { tur: 'hata' as const } }))
    fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: '111111' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
    expect(within(kutu()).getByText('Kod yanlış. Yeniden deneyin.')).toBeTruthy()
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
    expect(within(kutu()).getByText('Kodun süresi doldu ya da deneme hakkı bitti. Yeni kod isteyin.')).toBeTruthy()
  })

  it('TO-17: doğru kodla kabul → kabul kutusu; kabul, istek ve ret alanları kalkar', async () => {
    const cagrilar: KabulGirdisi[] = []
    const kabulEt = vi.fn(async (girdi: KabulGirdisi) => {
      cagrilar.push(girdi)
      return { tur: 'tamam' as const }
    })
    await kodAsamasi(eylemSahte({ kabulEt }))
    fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
    // Belge sürümü ve müşterinin gördüğü toplam çağrıyla gider; alıcı türü istemciden GİTMEZ (sunucu kendisi okur).
    expect(kabulEt).toHaveBeenCalledWith(expect.objectContaining({ ad: 'Ali Veli', kod: '123456', surum: ORNEK.surum, gorulenToplam: ORNEK.toplamlar.araToplam }))
    expect(Object.keys(cagrilar[0]!)).not.toContain('tuketici')
    expect(within(kutu()).getByText('Teklifi kabul ettiniz')).toBeTruthy()
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi reddet' })).toBeNull()
  })

  it('STS-144: açık kabul formunda ayrı tutar satırı YOK (prototip); kabul yine sunucuya KDV hariç toplamı gönderir (genel toplamı değil)', async () => {
    const cagrilar: KabulGirdisi[] = []
    const kabulEt = vi.fn(async (girdi: KabulGirdisi) => {
      cagrilar.push(girdi)
      return { tur: 'tamam' as const }
    })
    await kodAsamasi(eylemSahte({ kabulEt }))
    expect(kutu().querySelector('[data-kabul-formu]')).not.toBeNull()
    expect(kutu().querySelector('[data-kdv-haric-toplam]')).toBeNull()
    expect(kutu().textContent).not.toContain('Kabul edeceğiniz tutar')
    fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
    expect(cagrilar[0]?.gorulenToplam).toBe(12480.48)
    expect(cagrilar[0]?.gorulenToplam).not.toBe(ORNEK.toplamlar.genel)
  })

  it('STS-61: sunucu beklemede derse "kabul ettiniz" YAZILMAZ; bilgi kutusu çıkar, kabul/ret düğmeleri kalkar', async () => {
    await kodAsamasi(eylemSahte({ kabulEt: async () => ({ tur: 'beklemede' as const }) }))
    fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
    expect(kutu().querySelector('[data-kabul-beklemede]')?.textContent).toContain('Onayınız alındı. Tutar için satıcı teyidi gerekiyor')
    expect(within(kutu()).queryByText('Teklifi kabul ettiniz')).toBeNull()
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi reddet' })).toBeNull()
  })

  it('STS-61: sürüm uyuşmazlığı (409) → güncel KDV hariç toplam gösterilir, kabul edilmiş SAYILMAZ, form açık kalır', async () => {
    await kodAsamasi(eylemSahte({ kabulEt: async () => ({ tur: 'surum_uyusmadi' as const, guncelToplam: 13000 }) }))
    fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
    expect(kutu().querySelector('[data-surum-uyarisi]')?.textContent).toContain('Güncel KDV hariç toplam: 13.000,00 ₺.')
    expect(within(kutu()).queryByText('Teklifi kabul ettiniz')).toBeNull()
    expect(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' })).toBeTruthy()
  })

  it('STS-72 bugünkü şemayla bozulmaz: sunucu yalnız eski sonuçları (tamam, kod_yanlis, kod_sure, hata) döndürürse yeni bant ve bilgi kutusu hiç çıkmaz, kabul eskisi gibi biter', async () => {
    const kabulEt = vi.fn(async () => ({ tur: 'tamam' as const }))
    await kodAsamasi(eylemSahte({ kabulEt }))
    fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
    expect(within(kutu()).getByText('Teklifi kabul ettiniz')).toBeTruthy()
    expect(kutu().querySelector('[data-surum-uyarisi]')).toBeNull()
    expect(kutu().querySelector('[data-kabul-beklemede]')).toBeNull()
  })

  it('STS-72 bugünkü şemayla bozulmaz: eski hata sonucu (hata) eski bildirimi verir, yeni bant çıkmaz ve form açık kalır', async () => {
    await kodAsamasi(eylemSahte({ kabulEt: async () => ({ tur: 'hata' as const }) }))
    fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
    expect(kutu().querySelector('[data-surum-uyarisi]')).toBeNull()
    expect(kutu().querySelector('[data-kabul-beklemede]')).toBeNull()
    expect(within(kutu()).queryByText('Teklifi kabul ettiniz')).toBeNull()
    expect(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' })).toBeTruthy()
  })

  it('ağ/eylem hatası (eylem reddedilir) → genel hata metni, ham hata görünmez', async () => {
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ kodGonder: () => Promise.reject(new Error('ECONNRESET-HAM')) }) })
    kabulAc()
    adYaz('Ali Veli')
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    })
    expect(within(kutu()).getByRole('alert').textContent).toContain('Bağlantı kurulamadı')
    expect(document.body.textContent).not.toContain('ECONNRESET')
  })

  it('uçlar AÇIK bayrağı verilse de eylemler yoksa kapalı sayılır (kapalı uyarısı, ağ yok)', () => {
    ciz({}, { ucAcik: true, eylemler: undefined })
    kabulAc()
    adYaz('Ali Veli')
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    expect(within(kutu()).getByRole('alert').textContent).toContain(KAPALI_UYARI)
    expect(fetchSahte).not.toHaveBeenCalled()
  })
})

describe('TO-17 / TO-18 / TO-19: kabul, kapalı ve eski sürüm kutuları', () => {
  it('TO-17: kabul edilmiş teklif → VerdictBox "Teklifi kabul ettiniz" + "{ad} · {tarih}. ..." + kopya cümlesi; formlar kalkar', () => {
    ciz({ durum: 'kabul', kabul: { ad: 'Ali Veli', unvan: 'Satın alma müdürü', tarih: '2026-12-22', tuketici: false } })
    const kutuMetni = kutu().textContent ?? ''
    expect(kutuMetni).toContain('Teklifi kabul ettiniz')
    expect(kutuMetni).toContain('Ali Veli · Satın alma müdürü · 22.12.2026. Firma siparişi hazırlayıp sizinle iletişime geçecek.')
    expect(kutuMetni).toContain('Kabul özeti e-posta adresinize gönderildi.')
    expect(kutuMetni).not.toContain('Kabul özeti, ön bilgilendirme formu')
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
    expect(within(kutu()).queryByRole('button', { name: 'Gönder' })).toBeNull()
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi reddet' })).toBeNull()
    // İmzalı yükleme ve yazdır kalır (TO-23).
    expect(within(kutu()).getByText('İmzalı teklifi yükle')).toBeTruthy()
    expect(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' })).toBeTruthy()
  })

  it('TO-17: tüketici kabulünde kopya cümlesi ön bilgilendirme ve sözleşmeyi de anar; siparişe dönmüş teklif de kabul görünür', () => {
    ciz({ durum: 'siparise_dondu', kabul: { ad: 'Ali Veli', unvan: null, tarih: '2026-12-22', tuketici: true } })
    expect(kutu().textContent).toContain('Kabul özeti, ön bilgilendirme formu ve sözleşme e-posta adresinize gönderildi.')
    expect(kutu().textContent).toContain('Ali Veli · 22.12.2026.')
  })

  it('TO-17: kabul kaydı yoksa ad yerine "–"', () => {
    ciz({ durum: 'kabul', kabul: null })
    expect(kutu().textContent).toContain('– ·')
  })

  it('TO-18: kapalı teklif → "Bu teklif işlem almıyor" + "Durumu: {d}. Güncel teklif için firmaya sorun."; durum etiketi sözlükten', () => {
    ciz({ durum: 'taslak' })
    expect(kutu().textContent).toContain('Bu teklif işlem almıyor')
    expect(kutu().textContent).toContain('Durumu: Taslak. Güncel teklif için firmaya sorun.')
    cleanup()
    ciz({ durum: 'kayip' })
    expect(kutu().textContent).toContain('Durumu: Reddedildi.')
  })

  it('TO-18: süresi dolmuş gönderilmiş teklif → "Durumu: Geçerlilik süresi doldu."', () => {
    ciz({ gecerlilik: '2026-12-20' })
    expect(kutu().textContent).toContain('Bu teklif işlem almıyor')
    expect(kutu().textContent).toContain('Durumu: Geçerlilik süresi doldu. Güncel teklif için firmaya sorun.')
  })

  it('TO-18: kapalı kutu role=status (bilgi); kabul/istek/ret alanları yok, imzalı yükleme yok', () => {
    ciz({ durum: 'taslak' })
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi reddet' })).toBeNull()
    expect(within(kutu()).queryByText('İmzalı teklifi yükle')).toBeNull()
    expect(within(kutu()).queryByText('Değişiklik iste')).toBeNull()
    expect(Array.from(kutu().querySelectorAll('[role="status"]')).some((r) => r.textContent?.includes('Bu teklif işlem almıyor'))).toBe(true)
  })

  it('TO-19: eski sürüm → "Bu teklifin yeni sürümü var" + bağlantı artık geçerli değil; "Güncel sürümü aç" yalnız yeni sürüm varsa', () => {
    ciz({ durum: 'eski_surum', yeniSurum: { adres: '/tr/teklif/TK20260003?k=yeni' } })
    expect(kutu().textContent).toContain('Bu teklifin yeni sürümü var')
    expect(kutu().textContent).toContain('Bu bağlantı artık geçerli değil. Güncel sürüm size ayrıca gönderildi.')
    const ac = within(kutu()).getByRole('link', { name: 'Güncel sürümü aç' })
    expect(ac.getAttribute('href')).toBe('/tr/teklif/TK20260003?k=yeni')
    cleanup()
    ciz({ durum: 'eski_surum', yeniSurum: null })
    expect(kutu().textContent).toContain('Bu teklifin yeni sürümü var')
    expect(within(kutu()).queryByRole('link', { name: 'Güncel sürümü aç' })).toBeNull()
  })

  it('TO-19: yeni sürüm bağlantısı yalnız site içi adresten çizilir (dış adres çizilmez)', () => {
    ciz({ durum: 'eski_surum', yeniSurum: { adres: 'https://kotu.example/teklif' } })
    expect(within(kutu()).queryByRole('link', { name: 'Güncel sürümü aç' })).toBeNull()
    cleanup()
    ciz({ durum: 'eski_surum', yeniSurum: { adres: '//kotu.example/teklif' } })
    expect(within(kutu()).queryByRole('link', { name: 'Güncel sürümü aç' })).toBeNull()
  })

  it('TO-19: sekme, satır sonu ve kontrol karakteri taşıyan adres çizilmez (tarayıcı "/\\t/x" yi şemasız dış adrese çevirir)', () => {
    for (const adres of ['/\t/kotu.example', '/\n/kotu.example', '/\r/kotu.example', '/\u0000/kotu.example', '/a\u007fb', '/a b', '\\\\kotu.example', 'javascript:alert(1)']) {
      ciz({ durum: 'eski_surum', yeniSurum: { adres } })
      expect(within(kutu()).queryByRole('link', { name: 'Güncel sürümü aç' }), JSON.stringify(adres)).toBeNull()
      cleanup()
    }
  })
})

describe('STS-105: toplam kalemlerle tutmuyorsa kabul kapanır; yazdırmada belge kırpılmaz', () => {
  it('K2: ara toplam kalem tutarlarıyla tutmuyorsa kabul düğmesi yok, kutu kapalı; tutarken düğme var', () => {
    ciz({})
    expect(within(kutu()).getByRole('button', { name: 'Teklifi kabul et' })).toBeTruthy()
    cleanup()
    ciz({ toplamlar: { ...ORNEK.toplamlar, araToplam: ORNEK.toplamlar.araToplam + 50, genel: ORNEK.toplamlar.genel + 50 } })
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
    expect(kutu().textContent).toContain('Bu teklif işlem almıyor')
  })

  it('STS-142 belge yüksekliği: kutu sığdırılmış kâğıdın boyundadır (height auto), alt sınır, iç kaydırma, 80vh ve üst sınır yok', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const blok = /\[data-teklif-onay\] \.to-belge \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(blok).toMatch(/height:\s*auto;/)
    expect(blok).not.toMatch(/min-height/)
    expect(blok).not.toMatch(/overflow-y/)
    expect(blok).not.toMatch(/80vh/)
    expect(blok).not.toMatch(/(?<![-\w])height:\s*(?!auto)\S/)
    expect(blok).not.toMatch(/max-height/)
  })

  it('K5: stil dosyasında yazdırma kuralı belge kutusunun yüksekliğini ve kaydırmasını kaldırır', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'teklif-onay.css'), 'utf8')
    expect(css).toMatch(/@media print\s*\{\s*\[data-teklif-onay\] \.to-belge\s*\{[^}]*height:\s*auto;[^}]*overflow:\s*visible;/)
  })
})

describe('sağlam sınır: bozuk model kabul düğmesini AÇMAZ', () => {
  it('genel toplam sayı değilse (NaN, sonsuz) kabul düğmesi yok, kutu kapalı; tutar "0,00" diye yazılmaz', () => {
    for (const genel of [Number.NaN, Number.POSITIVE_INFINITY]) {
      ciz({ toplamlar: { ...ORNEK.toplamlar, genel } })
      expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
      expect(kutu().textContent).toContain('Bu teklif işlem almıyor')
      expect(document.body.textContent).not.toContain('NaN')
      cleanup()
    }
  })

  it('dolu ama çözülemeyen geçerlilik tarihi kabul düğmesini açmaz', () => {
    ciz({ gecerlilik: 'yarın' })
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
    expect(kutu().textContent).toContain('Bu teklif işlem almıyor')
  })
})

describe('tüketici kabulünden sonra özet', () => {
  async function kabulEdildi(tuketiciMi: boolean) {
    ciz({ tuketiciMi }, { satisKipiAcik: true, ucAcik: true, eylemler: eylemSahte() })
    kabulAc()
    adYaz('Ali Veli')
    for (const onayKutusu of within(kutu()).queryAllByRole('checkbox')) fireEvent.click(onayKutusu)
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    })
    fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
  }

  it('tüketici: kopya cümlesi ön bilgilendirme ve sözleşmeyi de anar', async () => {
    await kabulEdildi(true)
    expect(kutu().textContent).toContain('Kabul özeti, ön bilgilendirme formu ve sözleşme e-posta adresinize gönderildi.')
  })

  it('tüketici değil: yalnız kabul özeti', async () => {
    await kabulEdildi(false)
    expect(kutu().textContent).toContain('Kabul özeti e-posta adresinize gönderildi.')
    expect(kutu().textContent).not.toContain('ön bilgilendirme formu ve sözleşme e-posta')
  })
})

describe('TO-20: Yazdır / PDF', () => {
  it('her durumda görünür ve window.print çağırır', () => {
    const yazdir = vi.fn()
    vi.stubGlobal('print', yazdir)
    for (const g of [{}, { durum: 'taslak' as const }, { durum: 'kabul' as const }]) {
      ciz(g)
      expect(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' })).toBeTruthy()
      cleanup()
    }
    ciz()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' }))
    expect(yazdir).toHaveBeenCalledTimes(1)
  })

  it('yazdırmadan ÖNCE adresten k (bağlantı belirteci) düşer, sonra geri gelir; başka sorgu ve parça korunur', () => {
    window.history.replaceState(null, '', '/tr/teklif/TK20260002?k=gizli-belirtec&dil=tr#ust')
    let yazdirirkenAdres = ''
    vi.stubGlobal('print', () => {
      yazdirirkenAdres = window.location.pathname + window.location.search + window.location.hash
    })
    ciz()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' }))
    expect(yazdirirkenAdres).toBe('/tr/teklif/TK20260002?dil=tr#ust')
    expect(yazdirirkenAdres).not.toContain('gizli-belirtec')
    expect(window.location.search).toBe('?k=gizli-belirtec&dil=tr')
    window.history.replaceState(null, '', '/')
  })

  it('adreste k yoksa adres değişmez ve yazdırma yine çalışır', () => {
    window.history.replaceState(null, '', '/tr/teklif/TK20260002')
    const yazdir = vi.fn()
    vi.stubGlobal('print', yazdir)
    ciz()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' }))
    expect(yazdir).toHaveBeenCalledTimes(1)
    expect(window.location.pathname + window.location.search).toBe('/tr/teklif/TK20260002')
    window.history.replaceState(null, '', '/')
  })
})

describe('TO-21 / TO-22: değişiklik isteği ve ret (uçlar kapalı)', () => {
  const istekAlani = () => within(kutu()).getByPlaceholderText('Ör. 2. kattaki fanların adedi 6 olsun') as HTMLTextAreaElement

  it('TO-21: başlık, açıklama, alan, "Gönder"; istek boşken "İsteğinizi kutuya yazın." (role=alert), ağ yok', () => {
    ciz()
    expect(within(kutu()).getByRole('heading', { level: 3, name: 'Değişiklik iste' })).toBeTruthy()
    expect(within(kutu()).getByText('Adet, ürün ya da koşul değişikliğini yazın; firma yeni sürüm gönderir.')).toBeTruthy()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Gönder' }))
    expect(within(kutu()).getByRole('alert').textContent).toBe('İsteğinizi kutuya yazın.')
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('TO-21: yazılı istek → "Gönderim henüz açık değil"; ağ çağrısı yok; yazı korunur', () => {
    ciz()
    fireEvent.change(istekAlani(), { target: { value: 'Adedi 6 yapın' } })
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Gönder' }))
    expect(within(kutu()).getByRole('alert').textContent).toContain(KAPALI_UYARI)
    expect(istekAlani().value).toBe('Adedi 6 yapın')
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('TO-21: uçlar AÇIK (sahte eylemle) → "İsteğiniz firmaya iletildi." ve alan kalkar', async () => {
    const istekGonder = vi.fn(async () => ({ tur: 'tamam' as const }))
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ istekGonder }) })
    fireEvent.change(istekAlani(), { target: { value: 'Adedi 6 yapın' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Gönder' }))
    })
    expect(istekGonder).toHaveBeenCalledWith({ metin: 'Adedi 6 yapın', surum: ORNEK.surum, gorulenToplam: ORNEK.toplamlar.araToplam })
    expect(within(kutu()).getByText('İsteğiniz firmaya iletildi.').getAttribute('role')).toBe('status')
    expect(within(kutu()).queryByPlaceholderText('Ör. 2. kattaki fanların adedi 6 olsun')).toBeNull()
  })

  it('STS-61: istek sürüm uyuşmazlığında güncel KDV hariç toplamı gösterir ve "iletildi" DEMEZ', async () => {
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ istekGonder: async () => ({ tur: 'surum_uyusmadi' as const, guncelToplam: 13000 }) }) })
    fireEvent.change(istekAlani(), { target: { value: 'Adedi 6 yapın' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Gönder' }))
    })
    expect(kutu().querySelector('[data-surum-uyarisi]')?.textContent).toContain('13.000,00 ₺')
    expect(within(kutu()).queryByText('İsteğiniz firmaya iletildi.')).toBeNull()
  })

  it('TO-21: kabul edilmiş, kapalı ve süresi dolmuş teklifte istek ve ret bölümü yok', () => {
    for (const g of [{ durum: 'kabul' as const }, { durum: 'taslak' as const }, { gecerlilik: '2026-12-20' }]) {
      ciz(g)
      expect(within(kutu()).queryByText('Değişiklik iste')).toBeNull()
      expect(within(kutu()).queryByText('Ret nedeni (reddederken)')).toBeNull()
      cleanup()
    }
  })

  it('TO-22: ret nedeni boşken "Reddetmek için nedeni kutuya yazın."; yazılıysa kapalı uyarısı ve ağ yok', () => {
    ciz()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Teklifi reddet' }))
    expect(within(kutu()).getByRole('alert').textContent).toBe('Reddetmek için nedeni kutuya yazın.')
    fireEvent.change(within(kutu()).getByLabelText(/Ret nedeni/), { target: { value: 'Bütçe uygun değil' } })
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Teklifi reddet' }))
    expect(within(kutu()).getByRole('alert').textContent).toContain(KAPALI_UYARI)
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('TO-22: uçlar AÇIK (sahte eylemle) → ret çağrılır, neden iletilir', async () => {
    const reddet = vi.fn(async () => ({ tur: 'tamam' as const }))
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ reddet }) })
    fireEvent.change(within(kutu()).getByLabelText(/Ret nedeni/), { target: { value: 'Bütçe uygun değil' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Teklifi reddet' }))
    })
    expect(reddet).toHaveBeenCalledWith({ neden: 'Bütçe uygun değil', surum: ORNEK.surum, gorulenToplam: ORNEK.toplamlar.araToplam })
  })

  it('STS-72 yeni kol: ret sürüm uyuşmazlığında güncel KDV hariç toplam gösterilir ve ret kapanışı çizilmez', async () => {
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ reddet: async () => ({ tur: 'surum_uyusmadi' as const, guncelToplam: 13000 }) }) })
    fireEvent.change(within(kutu()).getByLabelText(/Ret nedeni/), { target: { value: 'Bütçe uygun değil' } })
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Teklifi reddet' }))
    })
    expect(kutu().querySelector('[data-surum-uyarisi]')?.textContent).toContain('13.000,00 ₺')
    expect(within(kutu()).getByRole('button', { name: 'Teklifi reddet' })).toBeTruthy()
  })
})

describe('TO-23: imzalı teklif yükleme', () => {
  it('başlık, "Dosya seç" ve not (prototip her durumda aynı alanı çizer); gönderim açık değilken seçilen dosya alınmaz, kapalı uyarısı görünür, ağ yok', () => {
    ciz()
    expect(within(kutu()).getByText('İmzalı teklifi yükle')).toBeTruthy()
    expect(within(kutu()).getByText('Kaşeli ve imzalı PDF ya da fotoğraf.')).toBeTruthy()
    expect(within(kutu()).getByText('Dosya seç')).toBeTruthy()
    const girdi = kutu().querySelector('input[type="file"]') as HTMLInputElement
    expect(girdi).not.toBeNull()
    expect(girdi.multiple).toBe(false)
    const dosya = new File(['x'], 'teklif-imzali.pdf', { type: 'application/pdf' })
    fireEvent.change(girdi, { target: { files: [dosya] } })
    expect(within(kutu()).getByRole('alert').textContent).toContain(KAPALI_UYARI)
    expect(within(kutu()).queryByText('Yüklendi: teklif-imzali.pdf')).toBeNull()
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('kabulden sonra da görünür; yüklenmiş dosya "Yüklendi: {ad}" der', () => {
    ciz({ durum: 'kabul', imzaliDosyaAdi: 'imzali-teklif.pdf', kabul: { ad: 'Ali', unvan: null, tarih: '2026-12-22', tuketici: false } })
    expect(within(kutu()).getByText('İmzalı teklifi yükle')).toBeTruthy()
    expect(within(kutu()).getByText('Yüklendi: imzali-teklif.pdf')).toBeTruthy()
  })

  it('uçlar AÇIK (sahte eylemle) → DS FileField; seçilen dosya yüklenir ve adı yazılır', async () => {
    const dosyaYukle = vi.fn(async (d: File) => ({ tur: 'tamam' as const, ad: d.name }))
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ dosyaYukle }) })
    const girdi = kutu().querySelector('input[type="file"]') as HTMLInputElement
    expect(girdi).not.toBeNull()
    expect(girdi.multiple).toBe(false)
    const dosya = new File(['x'], 'teklif-imzali.pdf', { type: 'application/pdf' })
    await act(async () => {
      fireEvent.change(girdi, { target: { files: [dosya] } })
    })
    await waitFor(() => expect(dosyaYukle).toHaveBeenCalledWith(dosya))
    expect(within(kutu()).getAllByText('Yüklendi: teklif-imzali.pdf').length).toBeGreaterThan(0)
  })
})

describe('TO-24: iletişim', () => {
  it('telefon, e-posta ve WhatsApp (hazır mesajla) bağlantıları', () => {
    ciz({ iletisim: { tel: '+90 555 000 00 00', eposta: 'satis@ornek.test', whatsapp: '+90 555 000 00 01' } })
    const bolum = document.querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(within(bolum).getByText('Sorunuz mu var?')).toBeTruthy()
    const baglantilar = within(bolum).getAllByRole('link')
    expect(baglantilar.map((a) => a.getAttribute('href'))).toEqual([
      'tel:+905550000000',
      'mailto:satis@ornek.test',
      `https://wa.me/905550000001?text=${encodeURIComponent('TK20260002 numaralı teklif hakkında yazıyorum.')}`,
    ])
    expect(baglantilar.map((a) => a.textContent)).toEqual(['+90 555 000 00 00', 'satis@ornek.test', 'WhatsApp ile yaz'])
  })

  it('firma ayarı yoksa bölüm YİNE çizilir: üç satır da "—" (eksik öğe gizlenmez, numara ve e-posta uydurulmaz)', () => {
    ciz({ iletisim: null })
    const bolum = document.querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(bolum).not.toBeNull()
    expect(within(bolum).getByText('Sorunuz mu var?')).toBeTruthy()
    expect(within(bolum).queryAllByRole('link')).toHaveLength(0)
    expect(within(bolum).getAllByText('—')).toHaveLength(3)
    expect(Array.from(bolum.querySelectorAll('[data-iletisim-satiri]')).map((s) => s.getAttribute('data-iletisim-satiri'))).toEqual(['tel', 'eposta', 'whatsapp'])
    expect(bolum.textContent).not.toMatch(/\d{5}|@|wa\.me/)
  })

  it('kısmi ayarda dolu satır bağlantı, eksik satırlar "—"', () => {
    ciz({ iletisim: { tel: null, eposta: 'satis@ornek.test', whatsapp: null } })
    const bolum = document.querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(within(bolum).getAllByRole('link')).toHaveLength(1)
    expect(within(bolum).getAllByText('—')).toHaveLength(2)
  })

  it('numara rakamsızsa (harf, boş) bağlantı üretilmez, ham değer de yazılmaz: "—"', () => {
    ciz({ iletisim: { tel: 'abc', eposta: null, whatsapp: 'yok' } })
    const bolum = document.querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(within(bolum).queryAllByRole('link')).toHaveLength(0)
    expect(within(bolum).getAllByText('—')).toHaveLength(3)
    expect(bolum.textContent).not.toContain('abc')
  })
})

describe('STS-92 (FARK 1): A4 belge önizlemesi sağ sütunda, karar kutusunun ÜSTÜNDE', () => {
  /* Örnek teklifin 3. kalemi fiyatsızdır → belge çizilmez; belgeli yollar iki fiyatlı kalemle sınanır (toplamlar aynı). */
  const IKI_KALEM = ORNEK.kalemler.slice(0, 2)
  const onizleme = () => document.querySelector<HTMLElement>('[data-belge-onizleme]') as HTMLElement

  it('önizleme alanı sağ sütundaki aynı yapışkan sarmalayıcıda, karar kutusundan ÖNCE gelir; sol sütunda değil', () => {
    ciz({ kalemler: IKI_KALEM, sorumlu: 'Ayşe Yılmaz' }, { belge: true })
    const yapiskan = document.querySelector('[data-sag-yapiskan]') as HTMLElement
    expect(onizleme()).not.toBeNull()
    expect(yapiskan.contains(onizleme())).toBe(true)
    expect((document.querySelector('[data-sol-sutun]') as HTMLElement).contains(onizleme())).toBe(false)
    expect(onizleme().compareDocumentPosition(kutu()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(onizleme().getAttribute('aria-label')).toBe('Teklif belgesi')
  })

  it('belge doğrudan gömülüdür (iframe yok): A4 teklif belgesi ekrandaki numara ve genel toplamla çizilir', () => {
    ciz({ kalemler: IKI_KALEM }, { belge: true })
    expect(onizleme().querySelector('iframe')).toBeNull()
    expect(onizleme().querySelector('.vh-bc-onizle')).not.toBeNull()
    const metin = (onizleme().textContent ?? '').replace(/\s+/g, ' ')
    expect(metin).toContain('TK20260002')
    expect(metin).toContain('14.976,58')
    expect(metin).toContain('Kanal tipi fan KT-250')
    expect(onizleme().querySelector('[data-belge-yok]')).toBeNull()
  })

  it('EN: belge İngilizce çizilir', () => {
    ciz({ kalemler: IKI_KALEM }, { belge: true, dil: 'en' })
    expect((onizleme().textContent ?? '')).toMatch(/Quotation|Quote/)
    expect(onizleme().getAttribute('aria-label')).toBe('Quotation document')
  })

  it('HATA YOLU: belge metni verilmemişse "Henüz açık değil" yazar, belge çizilmez; karar kutusu çalışır', () => {
    ciz()
    expect(onizleme().querySelector('.vh-bc-onizle')).toBeNull()
    expect(within(onizleme()).getByText('Henüz açık değil').hasAttribute('data-belge-yok')).toBe(true)
    expect(within(kutu()).getByRole('button', { name: 'Teklifi kabul et' })).toBeTruthy()
  })

  it('KÜNYE yokken belge çizilmez: "Henüz açık değil" yazar, "Künye eksik" uyarısı müşteri yüzünde HİÇBİR hâlde görünmez', () => {
    ciz({ kalemler: IKI_KALEM }, { belge: true, kunyesiz: true })
    expect(onizleme().querySelector('.vh-bc-onizle')).toBeNull()
    expect(within(onizleme()).getByText('Henüz açık değil')).toBeTruthy()
    expect(document.body.textContent ?? '').not.toMatch(/Künye eksik|gönderilmez/)
  })

  it('HATA YOLU: fiyatı bilinmeyen kalem varsa gerçek yolda belge çizilmez (0 fiyatla yazılmaz), "Henüz açık değil" yazar', () => {
    ciz({}, { belge: true })
    expect(onizleme().querySelector('.vh-bc-onizle')).toBeNull()
    expect(within(onizleme()).getByText('Henüz açık değil')).toBeTruthy()
  })

  it('HATA YOLU: belge sayıları ekrandaki toplamla tutmuyorsa belge çizilmez ("Henüz açık değil"); sahte belge yok', () => {
    ciz({ toplamlar: { araToplam: 12480.48, kdv: 2496.1, genel: 99999 } }, { belge: true })
    expect(onizleme().querySelector('.vh-bc-onizle')).toBeNull()
    expect(within(onizleme()).getByText('Henüz açık değil')).toBeTruthy()
  })

  it('belge müşteri yüzüdür: sorumlu adı ve koşullar görünür, iç alan yok; kapalı teklifte de belge durur', () => {
    ciz({ kalemler: IKI_KALEM, sorumlu: 'Ayşe Yılmaz', kosullar: { odeme: '%50 peşin' }, durum: 'taslak' }, { belge: true })
    const metin = onizleme().textContent ?? ''
    expect(metin).toContain('%50 peşin')
    expect(metin).toContain('Ayşe Yılmaz')
  })

  it('erişilebilirlik: önizleme alanı ve yokluk durumu axe temiz', async () => {
    for (const belge of [true, false]) {
      const { container } = ciz({}, { belge })
      expect((await axe(container)).violations, String(belge)).toEqual([])
      cleanup()
    }
  })
})

describe('TO-26: alt bilgi', () => {
  it('sayfa kendi alt bilgisini ÇİZMEZ (kabuk yok: rota grubu (teklif-onay); telefon alt bilgisi grubun düzeninden gelir, STS-132, bkz. layout.test.tsx)', () => {
    ciz()
    expect(document.querySelector('footer')).toBeNull()
  })
})

describe('TO-27: seçim özeti (SecimKaydi), kalem satırının ALTINDA', () => {
  it('geçerli seçim kaydı kalem satırının hemen altında özet satırı olarak çizilir; sayılar tr-TR', () => {
    const kalemler = [{ ...ORNEK.kalemler[0]!, selection_context: GECERLI_SECIM }, ...ORNEK.kalemler.slice(1)]
    ciz({ kalemler })
    const ilkKalem = document.querySelector('tbody tr[data-kalem]') as HTMLElement
    const altSatir = ilkKalem.nextElementSibling as HTMLElement
    expect(altSatir.hasAttribute('data-secim-satiri')).toBe(true)
    expect(altSatir.querySelector('td')?.getAttribute('colspan')).toBe('5')
    const kayit = altSatir.querySelector('[data-secim-kaydi]') as HTMLElement
    expect(kayit).not.toBeNull()
    expect(kayit.textContent).toContain('Fan eğrisi')
    expect(kayit.textContent).toContain('4.200 m³/h')
    expect(kayit.textContent).toContain('180 Pa')
    expect(kayit.textContent).toContain('4.350 m³/h · 172 Pa')
    expect(kayit.textContent).toContain('Yeter')
    expect(document.querySelectorAll('[data-secim-kaydi]')).toHaveLength(1)
  })

  it('seçim kaydı karar kutusuna GİRMEZ', () => {
    ciz({ kalemler: [{ ...ORNEK.kalemler[0]!, selection_context: GECERLI_SECIM }] })
    expect(kutu().querySelector('[data-secim-kaydi]')).toBeNull()
  })

  it('"girilmedi" kayıt için HİÇBİR ŞEY çizilmez: ne özet ne boş satır', () => {
    const kalemler = ORNEK.kalemler.map((k) => ({ ...k, selection_context: GIRILMEDI_SECIM }))
    ciz({ kalemler })
    expect(document.querySelector('[data-secim-kaydi]')).toBeNull()
    expect(document.querySelector('[data-secim-satiri]')).toBeNull()
    expect(document.querySelectorAll('tbody tr')).toHaveLength(3)
  })

  it("zod'dan geçmeyen kayıt (bilinmeyen anahtar, bozuk tür, fiyat alanı, dize) HİÇBİR ŞEY çizmez", () => {
    const bozuklar: unknown[] = [
      { ...GECERLI_SECIM, fiyat: 100 },
      { ...GECERLI_SECIM, debiM3h: -5 },
      { ...GECERLI_SECIM, yontem: 'bilinmeyen' },
      { ...GECERLI_SECIM, kademe: '<b>x</b>' },
      'metin',
      42,
      [],
      {},
    ]
    for (const ham of bozuklar) {
      ciz({ kalemler: [{ ...ORNEK.kalemler[0]!, selection_context: ham }] })
      expect(document.querySelector('[data-secim-kaydi]'), JSON.stringify(ham)).toBeNull()
      expect(document.querySelector('[data-secim-satiri]'), JSON.stringify(ham)).toBeNull()
      cleanup()
    }
  })

  it('kayıtsız kalem (undefined / null) satır açmaz', () => {
    ciz({ kalemler: [{ ...ORNEK.kalemler[0]!, selection_context: null }, { ...ORNEK.kalemler[1]! }] })
    expect(document.querySelector('[data-secim-satiri]')).toBeNull()
  })

  it('EN: SecimKaydi İngilizce etiketlerle çizilir (binlik ayracı virgül)', () => {
    ciz({ kalemler: [{ ...ORNEK.kalemler[0]!, selection_context: GECERLI_SECIM }] }, { dil: 'en' })
    const kayit = document.querySelector('[data-secim-kaydi]') as HTMLElement
    expect(kayit.textContent).toContain('Fan curve')
    expect(kayit.textContent).toContain('4,200 m³/h')
  })
})

describe('gönderim kapalı: bayrak ve ağ', () => {
  it("ONAY_UCLARI_ACIK kapalıdır (uçlar bu PR'da yok)", () => {
    expect(ONAY_UCLARI_ACIK).toBe(false)
  })

  it('bayrak varsayılanı kapalıdır: ucAcik verilmezse kapalı uyarısı çıkar, fetch hiç çağrılmaz', () => {
    render(<TeklifOnaySayfasi gorunum={ORNEK} metin={METIN_TR} dil="tr" bugun={BUGUN} satisKipiAcik={false} adresler={adresler} />)
    fireEvent.change(within(kutu()).getByLabelText(/Ret nedeni/), { target: { value: 'x' } })
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Teklifi reddet' }))
    expect(within(kutu()).getByRole('alert').textContent).toContain(KAPALI_UYARI)
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('EN kapalı uyarısı "Sending is not open yet"', () => {
    ciz({}, { dil: 'en' })
    fireEvent.change(within(kutu()).getByLabelText(/Reason \(when declining\)/), { target: { value: 'x' } })
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Decline quote' }))
    expect(within(kutu()).getByRole('alert').textContent).toContain('Sending is not open yet')
  })
})

describe('erişilebilirlik (axe)', () => {
  it('normal teklif, uyarı, kabul edilmiş, kapalı, eski sürüm, seçim özetli: ihlal yok', async () => {
    const durumlar: Array<[string, Partial<TeklifOnayGorunumu>]> = [
      ['normal', { kosullar: { odeme: '%50 peşin' }, sorumlu: 'Ayşe Yılmaz', musteri: 'Acme', iletisim: { tel: '+90 555 000 00 00', eposta: 'a@b.test', whatsapp: '+90 555 000 00 01' } }],
      ['uyari', { gecerlilik: '2026-12-24' }],
      ['kabul', { durum: 'kabul', kabul: { ad: 'Ali Veli', unvan: null, tarih: '2026-12-22', tuketici: false } }],
      ['kapali', { durum: 'taslak' }],
      ['eski', { durum: 'eski_surum', yeniSurum: { adres: '/tr/teklif/TK20260003?k=yeni' } }],
      ['secim', { kalemler: [{ ...ORNEK.kalemler[0]!, selection_context: GECERLI_SECIM }] }],
    ]
    for (const [ad, g] of durumlar) {
      const { container } = ciz(g)
      expect((await axe(container)).violations, ad).toEqual([])
      cleanup()
    }
  })

  it('kabul formu açık (tüketici, hata satırlarıyla) ve uyarı açıkken ihlal yok', async () => {
    const { container } = ciz({ tuketiciMi: true }, { satisKipiAcik: true })
    kabulAc()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Teklifi reddet' }))
    expect((await axe(container)).violations).toEqual([])
  })
})
