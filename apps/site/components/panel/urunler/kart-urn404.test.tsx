import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { urunKartiMetniDilden } from '@/app/[lang]/(panel)/panel/urunler/[kod]/metin-dilden'
import type { KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'
import { kartSozluguKur } from '@/lib/panel/urunler/kart-sozluk'
import type { UrunKarti } from '@/lib/panel/urunler/kart-tipleri'
import type { EkleEylemi, KaydetEylemi, YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'

import { KartKabugu, type KartKabuguProps } from './kart-kabugu'
import { AgacSekmesi, AltKutular, GorselSekmesi, IliskiSekmesi, TedarikSekmesi } from './kart-sekme-govdeleri'

/** URN-404: ürün kartı şartname satırları (UK-1, UK-3, UK-5, UK-10, UK-13, UK-15, UK-18, UK-19, UK-22, UK-23). Ağ yok: sunucu eylemleri sahte. */
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => yonlendir, usePathname: () => '/tr/panel/urunler/FAN-1' }))
const yanKip = vi.hoisted(() => ({ kayitBildir: vi.fn<(kod: string) => boolean>(() => true) }))
vi.mock('./yan-kip', async (asil) => ({ ...(await asil<typeof import('./yan-kip')>()), kayitBildir: yanKip.kayitBildir }))

const DAMGA = '2026-12-24T22:15:03.123456+00:00'
const SERI = '22222222-2222-4222-8222-222222222222'
const metin = urunKartiMetniDilden('tr')
const HAD = 'Henüz açık değil'

const kart = (ek: Partial<UrunKarti> = {}): UrunKarti => ({
  id: '33333333-3333-4333-8333-333333333333', sku: 'FAN-1', modelKodu: 'MK-1', adTr: 'Fan 1', adEn: 'Fan EN', kisaAciklamaTr: 'Sessiz', kisaAciklamaEn: null,
  maddeler: { bicim: 'dizi', maddeler: ['A'] }, durum: 'yayinda', teklifModu: false, kdvOrani: 20, kaynak: 'panel', guncelleme: DAMGA, slugEn: 'fan-en',
  aileId: SERI, seriAd: 'Lineo', markaAd: null, gorselSayisi: 2, turAdTr: 'Duvar fanı', turAdEn: 'Wall fan', fiyat: { min: 1250, max: 1250, paraBirimi: 'TRY' },
  teknik: [
    { anahtar: 'debi', deger: { tur: 'sayi', sayi: 1250, birim: 'm3/h' }, ham: [1250, 'm3/h'] },
    { anahtar: 'ozel_x', deger: { tur: 'metin', metin: 'x' }, ham: 'x' },
  ],
  ...ek,
})

const tamam = (): YazmaSonucu => ({ ok: true, islem: 'ekle', sku: 'FAN-9', guncelleme: DAMGA })

function ciz(k: UrunKarti | null, ek: Partial<KartKabuguProps> = {}, formEk: Partial<KartKabuguProps['form']> = {}) {
  const kaydet = vi.fn<KaydetEylemi>(async () => tamam())
  const ekle = vi.fn<EkleEylemi>(async () => tamam())
  const props: KartKabuguProps = {
    baslik: 'Fan 1', alt: 'alt', konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Fan 1' }], yeni: k === null, eylemler: k === null ? ['foyden'] : ['foyden', 'sitede-gor', 'stok-hareket'], metin, ilkSekme: 'genel',
    form: { kart: k, kaynak: k?.kaynak ?? 'panel', dil: 'tr', seriler: [{ deger: SERI, ad: 'Lineo' }], seriDurumu: 'tamam', kaydet, ekle, ...formEk },
    paneller: { gorsel: null, tedarik: null, iliski: null, agac: null, gecmis: null },
    ...ek,
  }
  render(<KartKabugu {...props} />)
  return { kaydet, ekle }
}

const sekme = (ad: RegExp | string): void => void fireEvent.click(screen.getByRole('tab', { name: ad }))

beforeEach(() => {
  yanKip.kayitBildir.mockClear()
  yonlendir.replace.mockReset()
  yonlendir.refresh.mockReset()
})
afterEach(() => cleanup())

describe('UK-18 komşu gezinme', () => {
  it('önceki ve sonraki ürün bağlantısı kart adresine gider; ad etiketi sözlükten', () => {
    ciz(kart(), { komsu: { onceki: { sku: 'FAN-0', ad: 'Fan sıfır' }, sonraki: { sku: 'FAN 2/x', ad: 'Fan iki' } } })
    const onceki = screen.getByRole('link', { name: 'Önceki ürün: Fan sıfır' })
    const sonraki = screen.getByRole('link', { name: 'Sonraki ürün: Fan iki' })
    expect(onceki.getAttribute('href')).toBe('/tr/panel/urunler/FAN-0')
    expect(sonraki.getAttribute('href')).toBe('/tr/panel/urunler/FAN%202%2Fx')
  })

  it('komşu OKUNAMADIYSA "ürün yok" yazılmaz: o yön hiç çizilmez; iki yön de okunamadıysa gezinme satırı çizilmez; okunan yön bağlantı olarak durur', () => {
    ciz(kart(), { komsu: { onceki: null, sonraki: { sku: 'FAN-2', ad: 'Fan iki' }, okunamadi: ['onceki'] } })
    expect(document.querySelector('[data-komsu-yok]')).toBeNull()
    expect(screen.queryByText(/Önceki ürün/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Sonraki ürün: Fan iki' })).toBeTruthy()
    cleanup()
    ciz(kart(), { komsu: { onceki: null, sonraki: null, okunamadi: ['onceki', 'sonraki'] } })
    expect(document.querySelector('[data-komsu]')).toBeNull()
    expect(document.querySelector('[data-komsu-yok]')).toBeNull()
    cleanup()
    // Okuma başarılı ve gerçekten ürün yok: pasif metin çizilir (okunamadi boş).
    ciz(kart(), { komsu: { onceki: null, sonraki: null, okunamadi: [] } })
    expect(document.querySelector('[data-komsu-yok="onceki"]')).not.toBeNull()
  })

  it('komşu yoksa pasif metin (bağlantı yok); yeni üründe komşu çizilmez', () => {
    ciz(kart(), { komsu: { onceki: null, sonraki: null } })
    expect(document.querySelector('[data-komsu-yok="onceki"]')?.getAttribute('title')).toBe('Önceki ürün yok')
    expect(document.querySelector('[data-komsu-yok="sonraki"]')?.getAttribute('title')).toBe('Sonraki ürün yok')
    expect(document.querySelectorAll('[data-komsu-bag]')).toHaveLength(0)
    cleanup()
    ciz(null, { komsu: { onceki: { sku: 'A', ad: 'A' }, sonraki: null } })
    expect(document.querySelector('[data-komsu]')).toBeNull()
  })

  it('değişiklik varken komşu bağlantısı çıkış onayı sorar (HL-11)', () => {
    ciz(kart(), { komsu: { onceki: { sku: 'FAN-0', ad: 'Fan sıfır' }, sonraki: null } })
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 2' } })
    const sor = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const olay = new MouseEvent('click', { bubbles: true, cancelable: true })
    screen.getByRole('link', { name: /Önceki ürün/ }).dispatchEvent(olay)
    expect(sor).toHaveBeenCalledWith(metin['pn.degisti-cik'])
    expect(olay.defaultPrevented).toBe(true)
    sor.mockRestore()
  })
})

describe('UK-5 Sitede gör', () => {
  const bag = (): HTMLElement => screen.getByText('Sitede gör').closest('a, button') as HTMLElement

  it('adres verilmiş, kayıtlı ve değişiklik yokken: yeni sekmede açılan bağlantı', () => {
    ciz(kart(), { sitedeGor: '/tr/urunler/fan-1-p-fan-1' })
    expect(bag().tagName).toBe('A')
    expect(bag().getAttribute('href')).toBe('/tr/urunler/fan-1-p-fan-1')
    expect(bag().getAttribute('target')).toBe('_blank')
    expect(bag().getAttribute('rel')).toContain('noopener')
  })

  it('değişiklik varken, adres yokken (yayında değil ya da vitrin adresi yok) ve yeni üründe pasif', () => {
    ciz(kart(), { sitedeGor: '/tr/urunler/x' })
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 2' } })
    expect((bag() as HTMLButtonElement).disabled).toBe(true)
    cleanup()
    ciz(kart(), { sitedeGor: null })
    expect((bag() as HTMLButtonElement).disabled).toBe(true)
    cleanup()
    ciz(null, { eylemler: ['foyden', 'sitede-gor'], sitedeGor: '/tr/urunler/x' })
    expect((bag() as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('UK-3 özet bandı', () => {
  it('stok adedi gösterilmez (OPS: stok yalnız hareketten); Stok, Yolda, Ayrılmış, Son alış "Henüz açık değil"; satış fiyatı KDV hariç ve dahil', async () => {
    const { OzetBandi } = await import('./kart-sekmeleri')
    render(<OzetBandi kart={kart()} metin={metin} dil="tr" />)
    const bant = document.querySelector('[data-kayit-ozet]') as HTMLElement
    expect(within(bant).getAllByText(HAD)).toHaveLength(4)
    expect(within(bant).getByText('₺1.250')).toBeTruthy()
    expect(within(bant).getByText('KDV hariç · dahil ₺1.500')).toBeTruthy()
  })

  it('fotoğraf önizlemesi: 4:3 ana görsel + küçük görsel şeridi; küçüğe basınca ana görsel değişir; tek görselde şerit yok', async () => {
    const { OzetBandi } = await import('./kart-sekmeleri')
    const g = (n: number) => ({ adres: `https://medya.venthub.com.tr/model/fan-${n}.jpg`, altTr: `Fan ${n}`, altEn: `Fan EN ${n}` })
    render(<OzetBandi kart={kart()} metin={metin} dil="tr" gorsel={{ durum: 'tamam', gorseller: [g(1), g(2), g(3)] }} />)
    const ana = (): HTMLImageElement => document.querySelector('[data-foto-ana]') as HTMLImageElement
    expect(ana().getAttribute('src')).toBe(g(1).adres)
    expect(ana().getAttribute('alt')).toBe('Fan 1')
    expect(ana().getAttribute('width')).toBe('640')
    expect(ana().getAttribute('height')).toBe('480')
    expect(document.querySelectorAll('[data-foto-kucukler] img')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: '3. fotoğraf' }))
    expect(ana().getAttribute('src')).toBe(g(3).adres)
    expect(document.querySelector('[data-foto-kucukler] img[data-secili="evet"]')?.getAttribute('src')).toBe(g(3).adres)
    expect(screen.queryByText(/Bu üründe fotoğraf yok/)).toBeNull()
    cleanup()
    render(<OzetBandi kart={kart()} metin={metin} dil="en" gorsel={{ durum: 'tamam', gorseller: [g(1)] }} />)
    expect(document.querySelector('[data-foto-ana]')?.getAttribute('alt')).toBe('Fan EN 1')
    expect(document.querySelector('[data-foto-kucukler]')).toBeNull()
  })

  it('görsel okunamadıysa fotoğraf çizilmez ve karttaki sayaç görsel var diyorsa "fotoğraf yok" DENMEZ; sayaç 0 ve okuma boşsa not yazılır', async () => {
    const { OzetBandi } = await import('./kart-sekmeleri')
    for (const durum of ['olculemedi', 'yetkisiz'] as const) {
      render(<OzetBandi kart={kart({ gorselSayisi: 2 })} metin={metin} dil="tr" gorsel={{ durum }} />)
      expect(document.querySelector('[data-urun-foto]')).toBeNull()
      expect(screen.queryByText(/Bu üründe fotoğraf yok/)).toBeNull()
      cleanup()
    }
    render(<OzetBandi kart={kart({ gorselSayisi: 0 })} metin={metin} dil="tr" gorsel={{ durum: 'bos' }} />)
    expect(screen.getByText(/Bu üründe fotoğraf yok/)).toBeTruthy()
  })

  it('fiyat aralığı ya da fiyat yoksa "dahil" satırı yazılmaz; fotoğraf yoksa eksik notu', async () => {
    const { OzetBandi } = await import('./kart-sekmeleri')
    render(<OzetBandi kart={kart({ fiyat: { min: 10, max: 20, paraBirimi: 'TRY' }, gorselSayisi: 0 })} metin={metin} dil="tr" />)
    expect(screen.queryByText(/KDV hariç/)).toBeNull()
    expect(screen.getByText(/Bu üründe fotoğraf yok/)).toBeTruthy()
    cleanup()
    render(<OzetBandi kart={kart({ gorselSayisi: 3 })} metin={metin} dil="tr" />)
    expect(screen.queryByText(/Bu üründe fotoğraf yok/)).toBeNull()
  })
})

describe('UK-22 bilgi kutusu', () => {
  const kutu = (): HTMLElement => document.querySelector('[data-sag-kutu]') as HTMLElement

  it('eksik bilgiler sayılır; her satırda Düzelt ilgili sekmeyi açar; tedarik ve GTİP "Henüz açık değil" ve sayıya girmez', () => {
    ciz(kart({ gorselSayisi: 0, teknik: [], fiyat: null }), {}, {})
    const eksik = kutu().querySelector('[data-eksik-sayisi]') as HTMLElement
    expect(eksik.textContent).toBe('3 eksik')
    expect([...kutu().querySelectorAll('li[data-eksik]:not([data-olculemedi])')].map((l) => l.getAttribute('data-eksik'))).toEqual(['gorsel', 'teknik', 'fiyat'])
    for (const id of ['tedarik', 'gtip']) expect(kutu().querySelector(`[data-eksik="${id}"][data-olculemedi]`)?.textContent).toContain(HAD)
    fireEvent.click(within(kutu().querySelector('[data-eksik="teknik"]') as HTMLElement).getByRole('button', { name: 'Düzelt' }))
    expect(screen.getByRole('tab', { name: 'Teknik' }).getAttribute('aria-selected')).toBe('true')
  })

  it('eksik yoksa sayı satırı çizilmez; Tekliflerde üç sayı "Henüz açık değil"', () => {
    ciz(kart())
    expect(kutu().querySelector('[data-eksik-sayisi]')).toBeNull()
    const teklif = kutu().querySelector('[data-kutu="teklif"]') as HTMLElement
    expect(within(teklif).getAllByText(HAD)).toHaveLength(3)
    for (const ad of ['Açık teklif', 'Kazanılan', 'Toplam teklif']) expect(within(teklif).getByText(ad)).toBeTruthy()
  })

  it('Bağlantılar: ilişki sayısı okunduysa yazılır, ağaç ve tedarik "Henüz açık değil"; her biri ilgili sekmeye bağlı', () => {
    ciz(kart(), { iliskiOkuma: { durum: 'tamam', satirlar: [1, 2, 3, 4].map((n) => ({ kod: `K-${n}`, adTr: null, adEn: null, tur: 'aksesuar' as const, sira: n })) } })
    const bag = kutu().querySelector('[data-kutu="bag"]') as HTMLElement
    expect(bag.textContent).toContain('4')
    fireEvent.click(within(bag).getByRole('button', { name: 'İlişkiler' }))
    expect(screen.getByRole('tab', { name: 'İlişkiler' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(within(bag).getByRole('button', { name: 'Ürün ağacı' }))
    expect(screen.getByRole('tab', { name: 'Ürün ağacı' }).getAttribute('aria-selected')).toBe('true')
  })

  it('ilişki: kayıt yok (0) ≠ okunamadı ≠ yetkisiz; okunamadı ve yetkisiz "Henüz açık değil" YAZMAZ (özellik açık), her biri kendi metniyle; yeni üründe kutu yok', () => {
    const iliskiSatiri = (): HTMLElement => kutu().querySelector('[data-bag="iliski"]') as HTMLElement
    ciz(kart(), { iliskiOkuma: { durum: 'bos' } })
    expect(iliskiSatiri().getAttribute('data-durum')).toBe('bos')
    expect(iliskiSatiri().textContent).toContain('0')
    cleanup()
    ciz(kart(), { iliskiOkuma: { durum: 'olculemedi' } })
    expect(iliskiSatiri().getAttribute('data-durum')).toBe('olculemedi')
    expect(iliskiSatiri().textContent).toContain('okunamadı')
    expect(iliskiSatiri().textContent).not.toContain(HAD)
    expect(iliskiSatiri().textContent).not.toMatch(/\d/)
    cleanup()
    ciz(kart(), { iliskiOkuma: { durum: 'yetkisiz' } })
    expect(iliskiSatiri().getAttribute('data-durum')).toBe('yetkisiz')
    expect(iliskiSatiri().textContent).toContain(metin['pk.yetkisiz'] ?? 'yok')
    expect(iliskiSatiri().textContent).not.toContain(HAD)
    expect(iliskiSatiri().textContent).not.toContain('okunamadı')
    cleanup()
    // Hiç verilmezse (okuma yapılmadı) sıfır uydurulmaz: okunamadı sayılır.
    ciz(kart())
    expect(iliskiSatiri().getAttribute('data-durum')).toBe('olculemedi')
    cleanup()
    ciz(null)
    expect(document.querySelector('[data-sag-kutu]')).toBeNull()
  })

  it('teknik ölçütü: türün ilk üç alanı boşsa eksik (başka alanı dolu olsa da); ilk üçten biri doluysa eksik değil; tür çözülemediyse "hiç değer yok"a düşer', () => {
    const eksikler = (): string[] => [...kutu().querySelectorAll('li[data-eksik]:not([data-olculemedi])')].map((l) => l.getAttribute('data-eksik') ?? '')
    ciz(kart(), { teknikIlkUc: ['agirlik', 'guc', 'voltaj'] })
    expect(eksikler()).toEqual(['teknik'])
    cleanup()
    ciz(kart(), { teknikIlkUc: ['agirlik', 'debi', 'voltaj'] })
    expect(eksikler()).toEqual([])
    cleanup()
    ciz(kart(), { teknikIlkUc: null })
    expect(eksikler()).toEqual([])
    cleanup()
    ciz(kart({ teknik: [] }), { teknikIlkUc: null })
    expect(eksikler()).toEqual(['teknik'])
  })
})

describe('UK-13 Satış ve fiyat', () => {
  it('teklif modu ve KDV Genel\'de değil, Satış ve fiyat sekmesindedir; yalnız okunan liste fiyatı yazılır, kalan alanlar "Henüz açık değil"', () => {
    ciz(kart())
    expect(screen.queryByLabelText(/KDV oranı/)).toBeNull()
    sekme('Satış ve fiyat')
    expect((screen.getByLabelText(/KDV oranı/) as HTMLInputElement).value).toBe('20')
    const fiyat = document.querySelector('[data-bolum="fiyat"]') as HTMLElement
    expect(fiyat.textContent).toContain('₺1.250')
    for (const bolum of ['satis', 'fiyat', 'kural']) expect(within(document.querySelector(`[data-bolum="${bolum}"]`) as HTMLElement).getAllByText(HAD).length, bolum).toBeGreaterThan(0)
    for (const ad of ['Teslim', 'En az sipariş', 'Garanti', 'Satış ve fiyat']) expect(screen.getAllByText(ad).length, ad).toBeGreaterThan(0)
  })

  it('KDV hatası Satış ve fiyat sekmesinde, alanın altında görünür; sunucuya gidilmez', () => {
    const { kaydet } = ciz(kart())
    sekme('Satış ve fiyat')
    fireEvent.change(screen.getByLabelText(/KDV oranı/), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: /^Kaydet$/ }))
    expect(screen.getByText('Değer geçerli değil.')).toBeTruthy()
    expect(kaydet).not.toHaveBeenCalled()
    sekme('Genel')
    expect(screen.queryByText('Değer geçerli değil.')).toBeNull()
  })

  it('teklif modu ve KDV birlikte değişince yalnız o iki alan gider', async () => {
    const { kaydet } = ciz(kart())
    sekme('Satış ve fiyat')
    fireEvent.change(screen.getByLabelText(/KDV oranı/), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: /^Kaydet$/ }))
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    expect((kaydet.mock.calls[0] as unknown[])[2]).toEqual({ kdv_orani: 10 })
  })
})

describe('UK-10 Teknik sekmesi', () => {
  const sozluk = kartSozluguKur({
    gruplar: [{ kod: 'performans', etiketTr: 'Performans', etiketEn: 'Performance', sira: 1, yayinda: true }],
    ozellikler: [{ anahtar: 'debi', etiketTr: 'Hava debisi', etiketEn: 'Airflow', grup: 'performans', birim: 'm3/h', sira: 1, yayinda: true }],
    turler: [],
  })

  it('sözlük varsa grup başlığı ve sözlük adı; çözülemeyen anahtar "Diğer" altında ham; ham anahtar notu yazılmaz', () => {
    ciz(kart(), {}, { sozluk })
    sekme('Teknik')
    expect(document.querySelector('[data-not="ham-anahtar"]')).toBeNull()
    expect(document.querySelector('[data-teknik-grup="performans"]')?.textContent).toBe('Performans')
    expect(document.querySelector('[data-teknik="debi"] th')?.textContent).toBe('Hava debisi')
    expect(document.querySelector('[data-teknik-grup="diger"]')?.textContent).toBe('Diğer')
    expect(document.querySelector('[data-teknik="ozel_x"] th')?.textContent).toBe('ozel_x')
  })

  it('düzenleme aynı: değer sözlük adıyla etiketli kutudan yazılır, birim korunur', async () => {
    const { kaydet } = ciz(kart(), {}, { sozluk })
    sekme('Teknik')
    fireEvent.change(screen.getByLabelText('Hava debisi'), { target: { value: '1500,5' } })
    fireEvent.click(screen.getByRole('button', { name: /^Kaydet$/ }))
    await waitFor(() => expect(kaydet).toHaveBeenCalled())
    expect((kaydet.mock.calls[0] as unknown[])[2]).toEqual({ teknik: { debi: [1500.5, 'm3/h'] } })
  })

  it('sözlük okunamadıysa ham anahtar notu yazılır, grup başlığı yok; Ek özellikler pasif ve "Henüz açık değil"', () => {
    ciz(kart(), {}, { sozluk: null })
    sekme('Teknik')
    expect(document.querySelector('[data-not="ham-anahtar"]')).not.toBeNull()
    expect(document.querySelector('[data-teknik-grup]')).toBeNull()
    const ek = document.querySelector('[data-bolum="ek-ozellik"]') as HTMLElement
    expect((within(ek).getByRole('button', { name: '+ Özellik ekle' }) as HTMLButtonElement).disabled).toBe(true)
    expect(ek.textContent).toContain(HAD)
  })
})

describe('UK-7, UK-8, UK-9 Genel sekmesi', () => {
  it('kayıtlı ürün: Tür satırı seri türünden (EN dilinde EN ad); Tip ve Lojistik bölümleri alanlarıyla "Henüz açık değil"', () => {
    ciz(kart())
    expect(document.querySelector('[data-alan="tur"]')?.textContent).toContain('Duvar fanı')
    const tip = document.querySelector('[data-bolum="tip"]') as HTMLElement
    expect(within(tip).getAllByText(HAD)).toHaveLength(2)
    expect(tip.textContent).toContain('Faturalama')
    const loj = document.querySelector('[data-bolum="lojistik"]') as HTMLElement
    expect(within(loj).getAllByText(HAD)).toHaveLength(9)
    for (const ad of ['GTİP', 'Menşei', 'Ağırlık', 'Koli içi', 'Barkod']) expect(loj.textContent, ad).toContain(ad)
  })

  it('tür yoksa "–"; yeni üründe "+ Yeni seri", "+ Yeni marka" ve talep düğmesi pasif, yerinde', () => {
    ciz(kart({ turAdTr: null, turAdEn: null }))
    expect(document.querySelector('[data-alan="tur"]')?.textContent).toContain('–')
    cleanup()
    ciz(null)
    const yeniSeri = document.querySelector('[data-yeni-seri-marka]') as HTMLElement
    const dugmeler = within(yeniSeri).getAllByRole('button') as HTMLButtonElement[]
    expect(dugmeler.map((d) => d.textContent)).toEqual(['+ Yeni seri', '+ Yeni marka', 'Kataloğa eklenmesini iste'])
    for (const d of dugmeler) {
      expect(d.disabled).toBe(true)
      expect(d.getAttribute('title')).toBe(HAD)
    }
  })
})

describe('UK-19 ?ad= ve yan kipi (yeni ürün)', () => {
  const doldur = (): void => {
    fireEvent.change(screen.getByLabelText(/^Seri/), { target: { value: SERI } })
    fireEvent.change(screen.getAllByLabelText(/Model kodu/)[0] as HTMLElement, { target: { value: 'fan-9' } })
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 9' } })
  }

  it('`?ad=` model adını doldurur ve bu bir değişiklik sayılmaz', () => {
    ciz(null, {}, { ilkAd: 'lineo fan' })
    expect((screen.getAllByLabelText(/Model adı/)[0] as HTMLInputElement).value).toBe('lineo fan')
    expect(screen.getByRole('status').textContent).toBe('Yeni kayıt · kaydedilmedi')
  })

  it('yan kipte kayıttan sonra açan sayfaya ileti istenir ve adres yan kipi korur', async () => {
    const { ekle } = ciz(null, {}, { yan: true })
    doldur()
    fireEvent.click(screen.getByRole('button', { name: /^Kaydet$/ }))
    await waitFor(() => expect(ekle).toHaveBeenCalled())
    await waitFor(() => expect(yonlendir.replace).toHaveBeenCalledWith('/tr/panel/urunler/FAN-9?yan=1'))
    expect(yanKip.kayitBildir).toHaveBeenCalledWith('FAN-9')
  })

  it('tam sayfada (yan kipi yok) ileti istenmez ve adres yan eki taşımaz', async () => {
    const { ekle } = ciz(null)
    doldur()
    fireEvent.click(screen.getByRole('button', { name: /^Kaydet$/ }))
    await waitFor(() => expect(ekle).toHaveBeenCalled())
    await waitFor(() => expect(yonlendir.replace).toHaveBeenCalledWith('/tr/panel/urunler/FAN-9'))
    expect(yanKip.kayitBildir).not.toHaveBeenCalled()
  })
})

describe('sekme gövdeleri (UK-11, UK-14, UK-15, UK-16, UK-23, UK-24)', () => {
  const satirlar: KartIliskiOkuma = {
    durum: 'tamam',
    satirlar: [
      { kod: 'KLP-1', adTr: 'Klape bir', adEn: 'Damper one', tur: 'aksesuar', sira: 0 },
      { kod: 'KMD-2', adTr: null, adEn: null, tur: 'uyumsuz', sira: 0 },
    ],
  }

  it('İlişkiler: ad, kod, tür ve "Aç" bağlantısı (kart adresi); Kaldır ve ekleme kutusu pasif; yazma çağrısı yok', () => {
    render(<IliskiSekmesi iliski={satirlar} metin={metin} dil="tr" />)
    const satir = document.querySelector('[data-iliski="KLP-1"]') as HTMLElement
    expect(satir.textContent).toContain('Klape bir')
    expect(satir.textContent).toContain('Aksesuar')
    expect(within(satir).getByRole('link', { name: /Aç/ }).getAttribute('href')).toBe('/tr/panel/urunler/KLP-1')
    expect(document.querySelector('[data-iliski="KMD-2"]')?.textContent).toContain('KMD-2')
    const dugmeler = screen.getAllByRole('button') as HTMLButtonElement[]
    expect(dugmeler.length).toBeGreaterThanOrEqual(5)
    for (const d of dugmeler) expect(d.disabled, d.textContent ?? '').toBe(true)
  })

  it('İlişkiler: kayıt yok ≠ okunamadı ≠ yetkisiz (HL-3, HL-4)', () => {
    const goster = (iliski: KartIliskiOkuma): string => {
      cleanup()
      render(<IliskiSekmesi iliski={iliski} metin={metin} dil="tr" />)
      return document.body.textContent ?? ''
    }
    expect(goster({ durum: 'bos' })).toContain('İlişkili ürün yok.')
    expect(goster({ durum: 'olculemedi' })).toContain('okunamadı')
    expect(goster({ durum: 'olculemedi' })).not.toContain('İlişkili ürün yok.')
    expect(goster({ durum: 'yetkisiz' })).toContain('yetkiniz yok')
  })

  it('Alt kutular: altı kutu sırayla; Birlikte kullanılan ilişkilerden (Uyumsuz hariç) okunur, kalan beşi "Henüz açık değil"', () => {
    render(<AltKutular iliski={satirlar} metin={metin} dil="tr" />)
    const idler = [...document.querySelectorAll('[data-alt-kutu]')].map((e) => e.getAttribute('data-alt-kutu'))
    expect(idler).toEqual(['ub', 'satis', 'depo', 'ilgili', 'hareket', 'alis'])
    const ilgili = document.querySelector('[data-alt-kutu="ilgili"]') as HTMLElement
    expect(ilgili.textContent).toContain('Klape bir')
    expect(ilgili.textContent).not.toContain('KMD-2')
    for (const id of ['ub', 'satis', 'depo', 'hareket', 'alis']) expect(document.querySelector(`[data-alt-kutu="${id}"]`)?.textContent, id).toContain(HAD)
    expect(screen.getByRole('heading', { name: 'Son 5 teklif ve sipariş' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Alış fiyatı geçmişi' })).toBeTruthy()
  })

  it('Alt kutular: kartın altında çizilir, yeni üründe çizilmez', () => {
    ciz(kart(), { altKutular: <AltKutular iliski={{ durum: 'bos' }} metin={metin} dil="tr" /> })
    expect(document.querySelector('[data-alt-kutular]')).not.toBeNull()
    cleanup()
    ciz(null, { altKutular: <AltKutular iliski={{ durum: 'bos' }} metin={metin} dil="tr" /> })
    expect(document.querySelector('[data-alt-kutular]')).toBeNull()
  })

  it('Görseller ve belgeler, Tedarik ve Ürün ağacı: yerinde, düğmeler pasif, her biri "Henüz açık değil"', () => {
    for (const govde of [
      <GorselSekmesi key="g" metin={metin} dil="tr" />,
      <TedarikSekmesi key="t" kart={kart()} metin={metin} dil="tr" />,
      <AgacSekmesi key="a" metin={metin} dil="tr" />,
    ]) {
      cleanup()
      render(govde)
      expect(document.body.textContent).toContain(HAD)
      for (const d of screen.getAllByRole('button') as HTMLButtonElement[]) expect(d.disabled, d.textContent ?? '').toBe(true)
    }
  })

  it('Tedarik özeti: satış fiyatı okunur, alış fiyatı ve marj "Henüz açık değil"', () => {
    render(<TedarikSekmesi kart={kart()} metin={metin} dil="tr" />)
    const ozet = document.querySelector('[data-kayit-ozet]') as HTMLElement
    expect(within(ozet).getByText('₺1.250')).toBeTruthy()
    expect(within(ozet).getAllByText(HAD)).toHaveLength(2)
  })
})
