import { readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'

import { hata } from '@/lib/hesap/ortak'
import type { HesapSiparisi } from '@/lib/hesap/siparis'

import { hesapMetniDilden } from './dilden-metin'
import { GenelBakis } from './genel-bakis'
import { siparisDestekAdresi, siparisDurumAnahtari, siparisTarihi, siparisTutari } from './siparis-ortak'
import { Siparisler, type SiparisGorunumu } from './siparisler'

/**
 * Siparişlerim ve "Son siparişiniz" (ALT-392 PR3, K1). Beklenen DAVRANIŞ prototipten (Hesap.dc `siparisler`, `sonSip`; döküm C1, C5, D5) elle yazılmıştır:
 * tutar ve tarih örnekleri elle çözülmüş sabitlerdir (kodun formülü yeniden hesaplanmaz).
 */

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

afterEach(cleanup)

function siparis(ek: Partial<HesapSiparisi> = {}): HesapSiparisi {
  return {
    id: 'o-1',
    order_number: 'W-1001',
    status: 'confirmed',
    payment_status: 'paid',
    total_amount: 1500,
    currency: 'TRY',
    tracking_number: '123456',
    tracking_url: 'https://kargo.example.test/izle/123456',
    kargo_firmasi: 'Örnek Kargo',
    adres: { adres: 'Örnek Mah. 1. Sok. No 1', ilce: 'Kadıköy', il: 'İstanbul' },
    created_at: '2026-12-20T10:00:00Z',
    kalemler: [{ id: 'k-1', order_id: 'o-1', product_name: 'Örnek ürün', product_sku: 'SKU-1', quantity: 2, unit_price: 600 }],
    ...ek,
  }
}

const ciz = (siparisler: SiparisGorunumu[], ek: { dil?: 'tr' | 'en'; urunlerHref?: string | null; destekHref?: string | null } = {}) =>
  render(
    <Siparisler
      metin={hesapMetniDilden(ek.dil ?? 'tr')}
      dil={ek.dil ?? 'tr'}
      siparisler={{ tur: 'tamam', siparisler, toplam: siparisler.length }}
      urunlerHref={ek.urunlerHref === undefined ? '/tr/urunler' : ek.urunlerHref}
      yenileHref="/tr/hesap?sekme=siparisler"
      destekHref={ek.destekHref}
    />,
  )

describe('siparisDurumAnahtari · yalnız prototipin durum adları (ham DB değeri ekrana gitmez)', () => {
  it.each([
    ['pending', 'pending', 'ck.d-odeme'],
    ['confirmed', 'paid', 'ck.d-hazir'],
    ['processing', 'paid', 'ck.d-hazir'],
    ['shipped', 'paid', 'js.Kargoda'],
    ['delivered', 'paid', 'sk.a-teslim'],
    ['cancelled', 'paid', 'bl.d-iptal'],
    ['cancelled', 'refunded', 'bl.d-iptal'],
    ['refunded', 'refunded', 'sy.d-refunded'],
    ['pending', 'failed', 'sy.o-failed'],
    ['confirmed', 'refunded', 'sy.o-refunded'],
    ['confirmed', 'partial_refunded', 'sy.o-partial_refunded'],
  ])('%s + %s → %s', (durum, odeme, beklenen) => {
    expect(siparisDurumAnahtari(durum, odeme)).toBe(beklenen)
  })

  it.each([
    ['pending', null],
    ['confirmed', 'pending'],
    ['bilinmeyen', 'paid'],
    ['', ''],
  ])('prototipte karşılığı olmayan birleşim %s + %s → null (etiket uydurulmaz)', (durum, odeme) => {
    expect(siparisDurumAnahtari(durum, odeme)).toBeNull()
  })
})

describe('siparisTarihi ve siparisTutari · elle çözülmüş örnekler', () => {
  it('tarih: 20.12.2026 (TR), 20/12/2026 (EN); saat dilimi İstanbul (UTC 21:30 ertesi güne geçer); geçersiz değer boş', () => {
    expect(siparisTarihi('2026-12-20T10:00:00Z', 'tr')).toBe('20.12.2026')
    expect(siparisTarihi('2026-12-20T10:00:00Z', 'en')).toBe('20/12/2026')
    expect(siparisTarihi('2026-12-20T21:30:00Z', 'tr')).toBe('21.12.2026')
    expect(siparisTarihi('degil', 'tr')).toBe('')
  })

  it('tutar: TRY ₺ ve yerel ayraç (TR nokta-virgül, EN virgül-nokta); başka para birimi ISO kodlu; bozuk kod düz yazılır', () => {
    expect(siparisTutari(1500, 'TRY', 'tr')).toBe('₺1.500,00')
    expect(siparisTutari(275.5, 'TRY', 'tr')).toBe('₺275,50')
    expect(siparisTutari(1500, 'TRY', 'en')).toBe('₺1,500.00')
    expect(siparisTutari(10, 'EUR', 'en')).toBe('€10.00')
    expect(siparisTutari(10, 'ZZZZZZ', 'en')).toBe('10.00 ZZZZZZ')
  })
})

describe('Siparişlerim · dolu hâl', () => {
  it('satır başlığı "no · tarih · durum · toplam"; durum prototipin adıdır; gövde kalem, adres, kargo ve izleme bağlantısı taşır', () => {
    ciz([siparis()])
    const satir = screen.getByRole('button', { name: /W-1001/ })
    expect(satir.textContent).toBe('W-100120.12.2026 · Hazırlanıyor · ₺1.500,00')
    fireEvent.click(satir)
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    expect(kart.textContent).toContain('Örnek ürün · 2 × ₺600,00')
    expect(kart.textContent).toContain('Örnek Mah. 1. Sok. No 1 · Kadıköy · İstanbul')
    expect(kart.textContent).toContain('Kargo: Örnek Kargo · takip no 123456')
    expect(within(kart).getByRole('link', { name: T('hf.kargo-izle') }).getAttribute('href')).toBe('https://kargo.example.test/izle/123456')
  })

  it('en yeni önce sırası servisten gelir; her sipariş kendi kalemlerini gösterir', () => {
    ciz([
      siparis({ id: 'o-2', order_number: 'W-1002', kalemler: [{ id: 'k-2', order_id: 'o-2', product_name: 'İkinci', product_sku: null, quantity: 1, unit_price: 50 }] }),
      siparis(),
    ])
    const dugmeler = screen.getAllByRole('button').map((d) => d.textContent ?? '')
    expect(dugmeler[0]).toContain('W-1002')
    expect(dugmeler[1]).toContain('W-1001')
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    expect(kart.textContent).toContain('İkinci · 1 × ₺50,00')
  })

  it('adres, kargo ve izleme yoksa o satırlar ÇİZİLMEZ (prototip); eşlenemeyen durumda durum parçası atılır, ham değer görünmez', () => {
    ciz([siparis({ status: 'bilinmeyen', tracking_number: null, tracking_url: null, kargo_firmasi: null, adres: null })])
    const satir = screen.getByRole('button', { name: /W-1001/ })
    expect(satir.textContent).toBe('W-100120.12.2026 · ₺1.500,00')
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    expect(kart.textContent).not.toMatch(/shipped|confirmed|paid|Kargo:/)
    expect(kart.textContent).not.toContain('Kadıköy')
    expect(kart.querySelectorAll('a')).toHaveLength(0)
  })

  it.each([
    ['javascript:', 'javascript:alert(1)'],
    ['http', 'http://kargo.example.test/izle'],
    ['göreli', '/izle/1'],
  ])('güvensiz izleme adresi (%s) bağlantı olarak ÇİZİLMEZ, kargo satırı kalır', (_ad, adres) => {
    ciz([siparis({ tracking_url: adres })])
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    expect(kart.querySelectorAll('a')).toHaveLength(0)
    expect(kart.textContent).toContain('Kargo: Örnek Kargo')
  })

  it('çizilmeyenler: (adres yoksa) Bu sipariş için destek; kodlu kalem yoksa Tekrar sepete ekle de yok (yarım düğme yok); fatura bağlantısı yoksa Faturayı indir de yok', () => {
    ciz([siparis({ kalemler: [{ id: 'k-1', order_id: 'o-1', product_name: 'Kodsuz', product_sku: null, quantity: 2, unit_price: 600 }], tracking_url: null })])
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    for (const yok of ['hf.tekrar', 'hs.sip-destek', 'hf.fatura-indir']) expect(kart.textContent).not.toContain(T(yok))
    expect(kart.querySelectorAll('button')).toHaveLength(1) // yalnız satırın aç-kapa düğmesi
  })

  it('HT-16 alan boş: bugünkü üretim (sayfa faturaUrl vermez) → "Faturayı indir" HİÇ çizilmez, pasif düğme ya da "Henüz açık değil" yazısı da yok (prototip: faturaVar yoksa çizilmez)', () => {
    ciz([siparis()], { destekHref: '/tr/destek' })
    fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    expect(within(kart).queryByText('Faturayı indir')).toBeNull()
    expect(kart.textContent).not.toContain('Henüz açık değil')
  })

  it('HT-16 alan dolu: gerçek bağlantı (https), prototip sırası Tekrar, Faturayı indir, Kargoyu izle, Destek', () => {
    ciz([{ ...siparis(), faturaUrl: 'https://fatura.example.test/e-arsiv/W-1001.pdf' }], { destekHref: '/tr/destek' })
    fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    expect(T('hf.fatura-indir')).toBe('Faturayı indir')
    const fatura = within(kart).getByRole('link', { name: 'Faturayı indir' })
    expect(fatura.getAttribute('href')).toBe('https://fatura.example.test/e-arsiv/W-1001.pdf')
    const sirali = [within(kart).getByRole('button', { name: T('hf.tekrar') }), fatura, within(kart).getByRole('link', { name: T('hf.kargo-izle') }), within(kart).getByRole('link', { name: T('hs.sip-destek') })]
    for (let i = 0; i < sirali.length - 1; i++) expect((sirali[i] as HTMLElement).compareDocumentPosition(sirali[i + 1] as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it.each([['javascript:alert(1)'], ['http://fatura.example.test/a.pdf'], ['/yerel/fatura.pdf'], ['data:text/html,x'], ['https://kullanici:parola@fatura.example.test/a.pdf'], ['  '], ['']])(
    'HT-16 geçersiz fatura bağlantısı (%s) → düğme çizilmez',
    (ham) => {
      ciz([{ ...siparis(), faturaUrl: ham }])
      fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))
      expect(within(screen.getByRole('region', { name: 'Siparişlerim' })).queryByText('Faturayı indir')).toBeNull()
    },
  )

  it('HT-16 (EN): fatura bağlantısı doluyken düğme İngilizcedir', () => {
    ciz([{ ...siparis(), faturaUrl: 'https://fatura.example.test/a.pdf' }], { dil: 'en' })
    fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))
    expect(within(screen.getByRole('region', { name: /My orders/ })).getByRole('link', { name: 'Download invoice' })).toBeTruthy()
  })

  it('kalemin adı boşsa SKU, o da yoksa boş ad (ekran bozulmaz)', () => {
    ciz([siparis({ kalemler: [{ id: 'k-1', order_id: 'o-1', product_name: ' ', product_sku: 'SKU-7', quantity: 1, unit_price: 10 }] })])
    expect(screen.getByRole('region', { name: 'Siparişlerim' }).textContent).toContain('SKU-7 · 1 × ₺10,00')
  })

  it('kargo firması boşsa boş değerli "Kargo:" etiketi ÇİZİLMEZ; yalnız "takip no {no}" yazılır (prototipten bilinçli sapma); firma varsa tam biçim', () => {
    ciz([siparis({ kargo_firmasi: null })])
    fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    expect(kart.textContent).toContain('takip no 123456')
    expect(kart.textContent).not.toContain('Kargo:')
    cleanup()
    ciz([siparis({ kargo_firmasi: 'Örnek Kargo' })])
    expect(screen.getByRole('region', { name: 'Siparişlerim' }).textContent).toContain('Kargo: Örnek Kargo · takip no 123456')
  })

  it('EN: tarih ve tutar İngilizce biçimde, durum İngilizce prototip adı', () => {
    ciz([siparis()], { dil: 'en' })
    expect(screen.getByRole('button', { name: /W-1001/ }).textContent).toBe('W-100120/12/2026 · Preparing · ₺1,500.00')
  })

  it('axe: ihlal yok (açık ve kapalı)', async () => {
    const { container } = ciz([siparis(), siparis({ id: 'o-2', order_number: 'W-1002', tracking_number: null })])
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(screen.getAllByRole('button')[0] as HTMLElement)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('Siparişlerim · boş ve hata hâli (okunamadı ≠ kayıt yok)', () => {
  it('sipariş yok: BosDurum ("Henüz siparişiniz yok" + Ürün gruplarına git); urunlerHref yoksa bağlantı çizilmez', () => {
    ciz([])
    expect(screen.getByRole('heading', { level: 2, name: T('hs.sip-bos') })).toBeTruthy()
    expect(screen.getByRole('link', { name: T('hs.gruplara') }).getAttribute('href')).toBe('/tr/urunler')
    cleanup()
    ciz([], { urunlerHref: null })
    expect(screen.getByRole('heading', { level: 2, name: T('hs.sip-bos') })).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('okuma hatası: hata iletisi ve "tekrar dene"; "Henüz siparişiniz yok" DEMEZ', () => {
    render(<Siparisler metin={metin} dil="tr" siparisler={hata('ag_hatasi')} urunlerHref="/tr/urunler" yenileHref="/tr/hesap?sekme=siparisler" />)
    expect(screen.getByText(T('hesap.hata.ag'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap?sekme=siparisler')
    expect(screen.queryByText(T('hs.sip-bos'))).toBeNull()
  })

  it('okuma hatası ve yenileme adresi yoksa bağlantı çizilmez', () => {
    render(<Siparisler metin={metin} dil="tr" siparisler={hata('yetki_yok')} urunlerHref={null} />)
    expect(screen.getByText(T('hesap.hata.yetki_yok'))).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('Genel bakış · "Son siparişiniz" (HT-7)', () => {
  const genel = (sonSiparis: HesapSiparisi | null, siparisSayisi: number | null) =>
    render(<GenelBakis metin={metin} dil="tr" siparisSayisi={siparisSayisi} sonSiparis={sonSiparis} adresSayisi={0} />)

  it('prototip biçimi: h2 "Son siparişiniz"; satır "Sipariş ya da talep no. W-1001", alt satır "tarih · durum · kargo", sağda tutar, › ve Siparişlerim bağlantısı', () => {
    genel(siparis(), 1)
    expect(screen.getByRole('heading', { level: 2, name: T('hf.son') })).toBeTruthy()
    const satir = within(screen.getByRole('heading', { level: 2, name: T('hf.son') }).closest('section') as HTMLElement).getByRole('link')
    expect(satir.getAttribute('href')).toBe('?sekme=siparisler')
    expect(satir.textContent).toBe(`${T('hs.sipno')} W-100120.12.2026 · Hazırlanıyor · Kargo: Örnek Kargo · takip no 123456₺1.500,00›`)
  })

  it('firma yoksa Son siparişiniz alt satırında "Kargo:" etiketi yok, yalnız takip no', () => {
    genel(siparis({ kargo_firmasi: null }), 1)
    const satir = within(screen.getByRole('heading', { level: 2, name: T('hf.son') }).closest('section') as HTMLElement).getByRole('link')
    expect(satir.textContent).toContain('20.12.2026 · Hazırlanıyor · takip no 123456')
    expect(satir.textContent).not.toContain('Kargo:')
  })

  it('sayı gerçek toplamdır: liste 1 satır olsa da toplam 150 ise kart 150 der', () => {
    genel(siparis(), 150)
    expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=siparisler"]')?.textContent).toContain('150')
  })

  it('kargo yoksa ve durum eşlenemiyorsa alt satırda yalnız tarih; boş parça atılır', () => {
    genel(siparis({ status: 'bilinmeyen', tracking_number: null }), 1)
    const satir = within(screen.getByRole('heading', { level: 2, name: T('hf.son') }).closest('section') as HTMLElement).getByRole('link')
    expect(satir.textContent).toBe(`${T('hs.sipno')} W-100120.12.2026₺1.500,00›`)
  })

  it('sipariş yoksa (ya da okunamadıysa) bölüm HİÇ çizilmez; sayı kartı 0 ya da "–"', () => {
    genel(null, 0)
    expect(screen.queryByRole('heading', { name: T('hf.son') })).toBeNull()
    expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=siparisler"]')?.textContent).toContain('0')
    cleanup()
    genel(null, null)
    expect(screen.queryByRole('heading', { name: T('hf.son') })).toBeNull()
    expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=siparisler"]')?.textContent).toContain(T('hesap.sayi.okunamadi'))
  })
})

describe('375 px: sipariş satırı tek özet (prototip D5)', () => {
  it('hesap.css telefonda katlanan gövdeyi gizler (data-siparis-satir > div) ve satır düğmesini bırakır', () => {
    const css = readFileSync(path.resolve(__dirname, '..', '..', 'app', '[lang]', '(vitrin)', 'hesap', 'hesap.css'), 'utf8').replace(/\r\n/g, '\n')
    expect(css).toMatch(/@media \(max-width: 767px\) \{\n\s*\[data-siparis-satir\] > div \{\n\s*display: none;/)
    ciz([siparis()])
    const kok = document.querySelector('[data-siparis-satir]') as HTMLElement
    // Kök çocukları: düğme + katlanan gövde div'i (CSS yalnız div'i gizler).
    expect([...kok.children].map((c) => c.tagName)).toEqual(['BUTTON', 'DIV'])
  })
})

describe('Bu sipariş için destek (prototip hs.sip-destek)', () => {
  it('siparisDestekAdresi: ilk kalemin kodu ve KULLANICIYA GÖRÜNEN sipariş numarası adrese girer, veritabanı kimliği değil', () => {
    expect(siparisDestekAdresi('/tr/destek', 'W-1001', 'SKU-1')).toBe('/tr/destek?model=SKU-1&siparis=W-1001')
    expect(siparisDestekAdresi('/en/support', 'W-1001', null)).toBe('/en/support?siparis=W-1001')
  })

  it('siparisDestekAdresi: destek sayfasının kalıbına uymayan değer yazılmaz (bağlantı yine destek sayfasına gider); adres yoksa null', () => {
    expect(siparisDestekAdresi('/tr/destek', 'W_1001 x', 'SKU 1')).toBe('/tr/destek')
    expect(siparisDestekAdresi('/tr/destek', 'W-1001', 'A'.repeat(41))).toBe('/tr/destek?siparis=W-1001')
    expect(siparisDestekAdresi('/tr/destek', 'W-1001&x=1', 'SKU-1')).toBe('/tr/destek?model=SKU-1')
    expect(siparisDestekAdresi(null, 'W-1001', 'SKU-1')).toBeNull()
    expect(siparisDestekAdresi(undefined, 'W-1001', 'SKU-1')).toBeNull()
    expect(siparisDestekAdresi('', 'W-1001', 'SKU-1')).toBeNull()
  })

  it('açık gövdede "Bu sipariş için destek" bağlantısı sipariş no ve model ile destek sayfasına gider; adres yoksa ÇİZİLMEZ', () => {
    ciz([siparis()], { destekHref: '/tr/destek' })
    fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))
    const baglanti = screen.getByRole('link', { name: 'Bu sipariş için destek' })
    expect(baglanti.getAttribute('href')).toBe('/tr/destek?model=SKU-1&siparis=W-1001')
    cleanup()
    ciz([siparis()], { destekHref: null })
    fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))
    expect(screen.queryByRole('link', { name: 'Bu sipariş için destek' })).toBeNull()
  })

  it('EN: bağlantı İngilizce prototip adıyla', () => {
    ciz([siparis()], { dil: 'en', destekHref: '/en/support' })
    fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))
    expect(screen.getByRole('link', { name: 'Support for this order' }).getAttribute('href')).toBe('/en/support?model=SKU-1&siparis=W-1001')
  })
})
