import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ToastBaglam } from '@/components/ds/shell/KiyasBaglam'
import { urunKartiMetniDilden } from '@/app/[lang]/(panel)/panel/urunler/[kod]/metin-dilden'
import type { KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'
import { kartSozluguKur } from '@/lib/panel/urunler/kart-sozluk'
import type { UrunKarti } from '@/lib/panel/urunler/kart-tipleri'
import type { EkleEylemi, KaydetEylemi, YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'

import { KartKabugu, type KartKabuguProps } from './kart-kabugu'
import { AgacSekmesi, AltKutular, GecmisSekmesi, GorselSekmesi, IliskiSekmesi, TedarikSekmesi } from './kart-sekme-govdeleri'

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
  maddeler: { bicim: 'dizi', maddeler: ['A'] }, durum: 'yayinda', teklifModu: false, kdvOrani: 20, teslimGun: null, kaynak: 'panel', guncelleme: DAMGA, slugEn: 'fan-en',
  aileId: SERI, seriAd: 'Lineo', markaAd: null, gorselSayisi: 2, turAdTr: 'Duvar fanı', turAdEn: 'Wall fan', fiyat: { min: 1250, max: 1250, paraBirimi: 'TRY' },
  teknik: [
    { anahtar: 'debi', deger: { tur: 'sayi', sayi: 1250, birim: 'm3/h' }, ham: [1250, 'm3/h'] },
    { anahtar: 'ozel_x', deger: { tur: 'metin', metin: 'x' }, ham: 'x' },
  ],
  ...ek,
})

const tostGoster = vi.fn()
const tamam = (): YazmaSonucu => ({ ok: true, islem: 'ekle', sku: 'FAN-9', guncelleme: DAMGA })

/** Seri seçicisinde (DS özel listbox) "+ Yeni seri" satırını açıp seçer. */
function yeniSeriSec(seri: HTMLElement): void {
  fireEvent.click(seri)
  fireEvent.click(screen.getByRole('option', { name: '+ Yeni seri' }))
}

function ciz(k: UrunKarti | null, ek: Partial<KartKabuguProps> = {}, formEk: Partial<KartKabuguProps['form']> = {}) {
  const kaydet = vi.fn<KaydetEylemi>(async () => tamam())
  const ekle = vi.fn<EkleEylemi>(async () => tamam())
  const props: KartKabuguProps = {
    baslik: 'Fan 1', alt: 'alt', konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Fan 1' }], yeni: k === null, eylemler: k === null ? ['foyden'] : ['foyden', 'sitede-gor', 'stok-hareket'], metin, ilkSekme: 'genel',
    form: { kart: k, kaynak: k?.kaynak ?? 'panel', dil: 'tr', seriler: [{ deger: SERI, ad: 'Lineo' }], seriDurumu: 'tamam', kaydet, ekle, ...formEk },
    paneller: { gorsel: null, tedarik: null, iliski: null, agac: null, gecmis: null },
    ...ek,
  }
  render(
    <ToastBaglam.Provider value={{ goster: tostGoster }}>
      <KartKabugu {...props} />
    </ToastBaglam.Provider>,
  )
  return { kaydet, ekle }
}

const sekme = (ad: RegExp | string): void => void fireEvent.click(screen.getByRole('tab', { name: ad }))
/** Komut şeridi grup sekmesi (liste O-57/O-58): "Düzenle" arkadadır, "Paylaş" açılışta seçilidir. */
const grupSec = (ad: 'Düzenle' | 'Paylaş'): void => void fireEvent.click(within(screen.getByRole('tablist', { name: 'Belge eylemleri' })).getByRole('tab', { name: ad }))

beforeEach(() => {
  yanKip.kayitBildir.mockClear()
  yonlendir.replace.mockReset()
  yonlendir.refresh.mockReset()
  tostGoster.mockReset()
})
afterEach(() => cleanup())

describe('UK-18 komşu gezinme', () => {
  it('sayaç "sıra / toplam" iki düğmenin arasında çizilir; sayaç verisi yoksa hiç çizilmez', () => {
    ciz(kart(), { komsu: { onceki: { sku: 'FAN-0', ad: 'Fan sıfır' }, sonraki: { sku: 'FAN-2', ad: 'Fan iki' }, sayac: { sira: 5, toplam: 1306 } } })
    const kutu = document.querySelector('[data-komsu]') as HTMLElement
    expect(kutu.querySelector('[data-komsu-sayac]')?.textContent).toBe('5 / 1306')
    const siralama = [...kutu.children].map((e) => e.getAttribute('data-komsu-bag') ?? e.getAttribute('data-komsu-sayac') ?? '?')
    expect(siralama).toEqual(['onceki', '', 'sonraki'])
    cleanup()
    ciz(kart(), { komsu: { onceki: null, sonraki: { sku: 'FAN-2', ad: 'Fan iki' } } })
    expect(document.querySelector('[data-komsu-sayac]')).toBeNull()
  })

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
  const bag = (): HTMLElement => {
    grupSec('Düzenle')
    return screen.getByText('Sitede gör').closest('a, button') as HTMLElement
  }

  it('adres verilmiş, kayıtlı ve değişiklik yokken: yeni sekmede açılan bağlantı', () => {
    ciz(kart(), { sitedeGor: '/tr/urunler/fan-1-p-fan-1' })
    expect(bag().tagName).toBe('A')
    expect(bag().getAttribute('href')).toBe('/tr/urunler/fan-1-p-fan-1')
    expect(bag().getAttribute('target')).toBe('_blank')
    expect(bag().getAttribute('rel')).toContain('noopener')
  })

  it('adres yokken (yayında değil ya da vitrin adresi yok) pasif; değişiklik varken ve yeni üründe görünmez (şablon `!degisti`, kayıt kodu yok)', () => {
    ciz(kart(), { sitedeGor: '/tr/urunler/x' })
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 2' } })
    expect(screen.queryByText('Sitede gör')).toBeNull()
    expect(screen.queryByText('Stok hareketi ekle')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Değişiklikleri geri al' }))
    expect(bag().tagName).toBe('A')
    cleanup()
    ciz(kart(), { sitedeGor: null })
    // Arka ucu olmayan komut etkin görünür; basınca "Henüz açık değil" bildirimi çıkar.
    expect(bag().tagName).toBe('BUTTON')
    expect((bag() as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(bag())
    expect(tostGoster).toHaveBeenCalledWith({ metin: HAD })
    cleanup()
    ciz(null, { eylemler: ['foyden', 'sitede-gor'], sitedeGor: '/tr/urunler/x' })
    expect(screen.queryByText('Sitede gör')).toBeNull()
  })
})

describe('düzen (şablon PanelUrun.dc.html): içerik sütunu, sağ sütun, üst eylemler, komşu simgeleri', () => {
  const sirada = (...adlar: string[]): boolean => {
    const dugmeler = [...document.querySelectorAll('[data-kart-eylemler] a, [data-kart-eylemler] button')].map((d) => d.textContent?.trim() ?? '')
    const yer = adlar.map((a) => dugmeler.indexOf(a))
    return yer.every((y, i) => y >= 0 && (i === 0 || y > (yer[i - 1] ?? -1)))
  }

  it('sekme şeridi İÇERİK sütunundadır (sağ bilgi kutusunun solunda, sayfanın tamamında değil); sağ sütunda üç kutu', () => {
    ciz(kart(), {}, {})
    const ana = document.querySelector('[data-kart-ana]') as HTMLElement
    const sag = document.querySelector('[data-kart-sag-sutun]') as HTMLElement
    const sekmeSeridi = document.querySelector('[data-urun-sekme]') as HTMLElement
    expect(ana.contains(sekmeSeridi)).toBe(true)
    expect(sekmeSeridi.closest('[data-urun-sag]')).not.toBeNull()
    expect(sag.contains(sekmeSeridi)).toBe(false)
    expect(ana.contains(sag)).toBe(false)
    expect(sag.querySelector('[data-sag-kutu]')).not.toBeNull()
    for (const k of ['eksik', 'teklif', 'bag']) expect(sag.querySelector(`[data-kutu="${k}"]`), k).not.toBeNull()
    // Sekme gövdesi `data-kayit-govde` kapsamındadır (alan yüksekliği ve etiket jetonları buradan gelir) ve sekme şeridiyle aynı sütundadır.
    expect(document.querySelector('[data-urun-sag] [data-kayit-govde] [role="tabpanel"]')).not.toBeNull()
  })

  it('yeni üründe sağ sütun yoktur; içerik sütunu tek başınadır', () => {
    ciz(null)
    expect(document.querySelector('[data-kart-sag-sutun]')).toBeNull()
    expect(document.querySelector('[data-kart-ana] [data-urun-sekme]')).not.toBeNull()
  })

  it('bölüm başlıkları h2, alt başlık h3 değil: Genel sekmesindeki hiçbir bölüm başlığı h3 olarak çizilmez', () => {
    ciz(kart())
    const govde = document.querySelector('[data-kayit-govde]') as HTMLElement
    expect(within(govde).getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(4)
    expect(within(govde).queryAllByRole('heading', { level: 3 })).toHaveLength(0)
  })

  it('komut şeridi iki grup sekmesi taşır (O-57/O-58): Düzenle arkada, Paylaş açılışta seçili; Paylaş = Kaydet, Föyden doldur; Düzenle = Sitede gör, Stok hareketi ekle', () => {
    ciz(kart(), { sitedeGor: '/tr/urunler/x' })
    const sekmeler = within(screen.getByRole('tablist', { name: 'Belge eylemleri' })).getAllByRole('tab')
    expect(sekmeler.map((s) => s.textContent)).toEqual(['Düzenle', 'Paylaş'])
    expect(sekmeler.map((s) => s.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    expect(sekmeler.map((s) => s.style.fontWeight)).toEqual(['500', '700'])
    expect(sirada('Kaydet', 'Föyden doldur (PDF)')).toBe(true)
    expect(screen.queryByText('Sitede gör')).toBeNull()
    expect(screen.queryByText('Stok hareketi ekle')).toBeNull()
    expect(screen.getByRole('tabpanel', { name: 'Paylaş' })).toBeTruthy()
    // Tasarım ölçümü (29 Ara, URN-425 tur 2): komut kabı sekme şeridinin 4 px altında başlar (üst boşluk dışarıda), 36 px yüksekliktedir; Kaydet (32) kabın içinde ortalanır (+2).
    const kap = screen.getByRole('tabpanel', { name: 'Paylaş' })
    expect([kap.style.margin, kap.style.padding, kap.style.minHeight, kap.style.alignItems]).toEqual(['var(--bosluk-4) 0 0', '', 'var(--kontrol-36)', 'center'])
    grupSec('Düzenle')
    expect(sekmeler.map((s) => s.getAttribute('aria-selected'))).toEqual(['true', 'false'])
    expect(sirada('Sitede gör', 'Stok hareketi ekle')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
    expect(screen.queryByText('Föyden doldur (PDF)')).toBeNull()
    grupSec('Paylaş')
    expect(sirada('Kaydet', 'Föyden doldur (PDF)')).toBe(true)
  })

  it('şerit yüksekliği 68,8 px (O-55: 28 sekme satırı + 40 komut satırı); sekme seçimi yerel durumdur: değişiklik ve Vazgeç grubu bozmaz; Vazgeç yalnız değişince, değişince Sitede gör ve Stok hareketi gizlenir', () => {
    ciz(kart(), { sitedeGor: '/tr/urunler/x' })
    const serit = document.querySelector('[data-kart-eylemler]') as HTMLElement
    expect(serit.style.height).toBe('68.8px')
    expect(screen.queryByRole('button', { name: 'Değişiklikleri geri al' })).toBeNull()
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 2' } })
    expect(serit.getAttribute('data-kart-grup')).toBe('paylas')
    expect(sirada('Kaydet', 'Föyden doldur (PDF)', 'Değişiklikleri geri al')).toBe(true)
    grupSec('Düzenle')
    expect(screen.queryByText('Sitede gör')).toBeNull()
    expect(sirada('Değişiklikleri geri al')).toBe(true)
    expect(serit.getAttribute('data-kart-grup')).toBe('duzenle')
  })

  it('açıklama satırı yeni üründe 68ch ile sınırlıdır (şablon PanelShell alt yazısı), kayıtlıda sınır yoktur (prototip tek satır); durum yazısı şeridin sağ ucundadır (müdür ölçümü, yeni ürün)', () => {
    ciz(null)
    expect((document.querySelector('[data-kart-alt]') as HTMLElement).style.maxWidth).toBe('68ch')
    cleanup()
    ciz(kart(), { konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Lineo', href: '/tr/panel/urunler?seri=1' }, { ad: 'Fan 1' }] })
    expect((document.querySelector('[data-kart-alt]') as HTMLElement).style.maxWidth).toBe('none')
    cleanup()
    ciz(null)
    expect((document.querySelector('[data-kart-durum]') as HTMLElement).style.marginLeft).toBe('auto')
    expect(within(document.querySelector('[data-kart-durum]') as HTMLElement).getByRole('status').textContent).toBe('Yeni kayıt · kaydedilmedi')
  })

  it('katalog (UNOPIM) ürününde ve yeni üründe grup tek: sekme satırı yok, komutlar doğrudan durur; yükseklik sabitlenmez', () => {
    ciz(kart({ kaynak: 'unopim' }), { sitedeGor: '/tr/urunler/x', eylemler: ['sitede-gor', 'stok-hareket'] })
    expect(screen.queryByRole('tablist', { name: 'Belge eylemleri' })).toBeNull()
    expect(sirada('Kaydet', 'Sitede gör', 'Stok hareketi ekle')).toBe(true)
    expect((document.querySelector('[data-kart-eylemler]') as HTMLElement).style.height).toBe('')
    cleanup()
    ciz(null)
    expect(screen.queryByRole('tablist', { name: 'Belge eylemleri' })).toBeNull()
  })

  it('Föyden doldur ve Stok hareketi ekle (arka ucu yok): basınca "Henüz açık değil" bildirimi', () => {
    ciz(kart(), { sitedeGor: '/tr/urunler/x' })
    fireEvent.click(screen.getByRole('button', { name: /Föyden doldur/ }))
    expect(tostGoster).toHaveBeenCalledWith({ metin: HAD })
    grupSec('Düzenle')
    fireEvent.click(screen.getByRole('button', { name: /Stok hareketi ekle/ }))
    expect(tostGoster).toHaveBeenCalledTimes(2)
  })

  it('yeni üründe eylemler: Kaydet, Föyden doldur (PDF); Vazgeç yalnız değişince', () => {
    ciz(null)
    const adlar = [...document.querySelectorAll('[data-kart-eylemler] button')].map((d) => d.textContent?.trim())
    expect(adlar).toEqual(['Kaydet', 'Föyden doldur (PDF)'])
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 9' } })
    expect(sirada('Kaydet', 'Föyden doldur (PDF)', 'Değişiklikleri geri al')).toBe(true)
  })

  it('komşu gezinme sağ üstte iki simge düğmedir (‹ ›), başlık satırının içinde; erişilebilir ad komşunun adını taşır', () => {
    ciz(kart(), { komsu: { onceki: { sku: 'FAN-0', ad: 'Fan sıfır' }, sonraki: { sku: 'FAN-2', ad: 'Fan iki' } } })
    const baslik = document.querySelector('header') as HTMLElement
    const komsu = baslik.querySelector('[data-komsu]') as HTMLElement
    expect(komsu).not.toBeNull()
    expect(komsu.textContent).toBe('‹›')
    expect(komsu.querySelector('[data-komsu-bag="onceki"]')?.getAttribute('aria-label')).toBe('Önceki ürün: Fan sıfır')
    expect(komsu.querySelector('[data-komsu-bag="sonraki"]')?.getAttribute('aria-label')).toBe('Sonraki ürün: Fan iki')
    // Eski "‹ Önceki kayıt" metin bağlantıları artık yok.
    expect(screen.queryByText(/Önceki kayıt/)).toBeNull()
  })
})

describe('dar ekran (375): alt yapışkan çubuk, yatay taşma yok', () => {
  const genislik = (w: number): void => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
  }
  afterEach(() => genislik(1024))

  it('eylemler alt çubukta (position:fixed, alt gezinmenin üstünde): ⋯ menüsü + Kaydet; üst eylem satırı çizilmez', () => {
    genislik(375)
    ciz(kart(), { sitedeGor: '/tr/urunler/x' })
    const cubuk = document.querySelector('[data-kart-alt-cubuk]') as HTMLElement
    expect(cubuk).not.toBeNull()
    expect(cubuk.style.position).toBe('fixed')
    // Şablon: sayfa altına tam genişlikte şerit; alt gezinme (z 49) şeridin üstünde yüzer, bu yüzden alt dolgu gezinme yüksekliğini taşır.
    expect(cubuk.style.left).toBe('0px')
    expect(cubuk.style.right).toBe('0px')
    expect(cubuk.style.bottom).toBe('0px')
    expect(cubuk.style.justifyContent).toBe('flex-end')
    expect(cubuk.getAttribute('style')).toContain('var(--alt-cubuk)')
    // F8: kabuk şeridinde paddingTop `--bosluk-6` (PanelShell mobil), alt dolgu alt gezinme + 12 + 20 (= 32) + güvenli alan; çubuk 146,8 (8 üstte 148,8 idi), düğmeler yerinde.
    expect(cubuk.getAttribute('style')).toContain('padding: var(--bosluk-6) var(--bosluk-16) calc(var(--alt-cubuk) + var(--bosluk-32)')
    expect(within(cubuk).getByRole('button', { name: 'Kaydet' })).toBeTruthy()
    expect(document.querySelector('[data-kart-eylemler=""]')).toBeNull()
    // Kaydet yalnız bir kez (alt çubukta).
    expect(screen.getAllByRole('button', { name: 'Kaydet' })).toHaveLength(1)
    const diger = within(cubuk).getByRole('button', { name: 'Diğer işlemler' })
    expect(diger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(diger)
    const menu = within(cubuk).getByRole('menu')
    expect(within(menu).getByText('Sitede gör').closest('a')?.getAttribute('href')).toBe('/tr/urunler/x')
    // Arka ucu olmayan komut etkin görünür, basınca "Henüz açık değil" bildirimi çıkar.
    fireEvent.click(within(menu).getByText('Stok hareketi ekle').closest('button') as HTMLButtonElement)
    expect(tostGoster).toHaveBeenCalledWith({ metin: HAD })
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(within(cubuk).queryByRole('menu')).toBeNull()
  })

  it('geniş ekranda alt çubuk yoktur; telefonda düzen tek sütundur ve etiket yanda kalır (şablon: 375 px\'te de etiket sol, kutu 190 px)', () => {
    ciz(kart())
    expect(document.querySelector('[data-kart-alt-cubuk]')).toBeNull()
    genislik(375)
    cleanup()
    ciz(kart())
    const duzen = document.querySelector('[data-kart-duzen]') as HTMLElement
    // Düzen şablondaki gibi ızgara: ≥ 1100 px'te içerik + 280 px sağ sütun, altında tek sütun (sağ sütun içeriğin altına iner); telefonda daraltma düğmesi yok.
    expect(duzen.style.display).toBe('grid')
    expect(duzen.style.gridTemplateColumns).toBe('minmax(0, 1fr)')
    // 375'te "Kayıtlı" durumu kendi grid satırını almaz (Tasarım ölçümü: 24 aralık ikiye katlanmasın): sağ sütun 3. satırdadır.
    expect((document.querySelector('[data-kart-sag-sutun]') as HTMLElement).style.gridRow).toBe('3')
    expect(document.querySelector('[data-panel-kutu-daralt]')).toBeNull()
    // Şablonda telefonda da etiket yanda (`--alan-yon: row`, ölçüm 375: etiket x 33, kutu x 153 genişlik 190); "etiket üste" ezmesi YOK.
    expect([...document.querySelectorAll('style')].some((s) => s.textContent?.includes('--alan-yon:column') === true)).toBe(false)
  })

  it('fotoğraf önizlemesi taşmaz: ızgara sütunu minmax(0, 1fr), görsel minWidth 0 ve maxWidth %100', async () => {
    const { OzetFoto } = await import('./kart-sekmeleri')
    render(<OzetFoto kart={kart()} metin={metin} dil="tr" gorsel={{ durum: 'tamam', gorseller: [{ adres: 'https://medya.venthub.com.tr/model/fan-1.jpg', altTr: 'Fan', altEn: null }] }} />)
    const ana = document.querySelector('[data-foto-ana]') as HTMLImageElement
    expect(ana.style.maxWidth).toBe('100%')
    expect(ana.style.minWidth).toBe('0px')
    expect((ana.parentElement as HTMLElement).style.gridTemplateColumns).toBe('minmax(0, 1fr)')
  })
})

describe('UK-3 özet bandı', () => {
  it('stok adedi gösterilmez (OPS: stok yalnız hareketten); Stok, Yolda, Ayrılmış, Son alış "Henüz açık değil"; satış fiyatı KDV hariç ve dahil', async () => {
    const { OzetBandi } = await import('./kart-sekmeleri')
    render(<OzetBandi kart={kart()} metin={metin} dil="tr" />)
    const bant = document.querySelector('[data-kayit-ozet]') as HTMLElement
    expect(within(bant).getAllByText(HAD)).toHaveLength(4)
    expect(within(bant).getByText('₺1.250')).toBeTruthy()
    // Şablonun son durumu: Satış fiyatı / tutar / görünür "KDV hariç · dahil ₺ tutar" (üç satır).
    expect(within(bant).getByText('Satış fiyatı')).toBeTruthy()
    expect(within(bant).getByText('KDV hariç · dahil ₺1.500')).toBeTruthy()
    // Beş küçük kutu tek `flex-wrap` satırında; kutu dolgusu 8/12, değer 20 px.
    const kutular = bant.querySelectorAll('[data-ozet-kutu]')
    expect(kutular).toHaveLength(5)
    expect((kutular[0] as HTMLElement).style.padding).toBe('var(--bosluk-8) var(--bosluk-12)')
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
    fireEvent.click(within(kutu().querySelector('[data-eksik="teknik"]') as HTMLElement).getByRole('button', { name: /Düzelt/ }))
    expect(screen.getByRole('tab', { name: 'Teknik' }).getAttribute('aria-selected')).toBe('true')
  })

  it('şablon InfoBox kart kipi: üç ayrı küçük kart, başlık düğmesiyle katlanır (▾ / ▸), satırda ad ve değer, basılır satırda "→"', () => {
    ciz(kart({ teknik: [] }))
    const kartlar = [...kutu().querySelectorAll('[data-bilgi-kart]')]
    expect(kartlar.map((k) => k.getAttribute('data-bilgi-kart'))).toEqual(['eksik', 'teklif', 'bag'])
    expect((kartlar[0] as HTMLElement).style.padding).toBe('var(--bilgi-kart-dolgu, var(--bosluk-10) var(--bosluk-12))')
    const teklif = kartlar[1] as HTMLElement
    const baslik = within(teklif).getByRole('button', { name: /Tekliflerde/ })
    expect(baslik.getAttribute('aria-expanded')).toBe('true')
    expect(within(teklif).getAllByText(HAD)).toHaveLength(3)
    fireEvent.click(baslik)
    expect(baslik.getAttribute('aria-expanded')).toBe('false')
    expect(within(teklif).queryByText(HAD)).toBeNull()
    fireEvent.click(baslik)
    expect(within(teklif).getAllByText(HAD)).toHaveLength(3)
    const duzelt = within(kartlar[0] as HTMLElement).getByRole('button', { name: /Düzelt/ })
    expect(duzelt.textContent).toContain('→')
  })

  it('kayıt kartı tek beyaz kart: stok kutuları + sekme şeridi + gövde `data-urun-sag` içinde, zemin ve kenar jetonlardan', () => {
    ciz(kart())
    const sag = document.querySelector('[data-urun-sag]') as HTMLElement
    expect(sag.style.border).toContain('--kayit-kart-kenar')
    expect(sag.style.padding).toContain('--kayit-kart-dolgu')
    expect(sag.querySelector('[data-urun-sekme]')).not.toBeNull()
    expect(sag.querySelector('[data-kayit-govde]')).not.toBeNull()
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
    fireEvent.click(within(bag).getByRole('button', { name: /^İlişkiler/ }))
    expect(screen.getByRole('tab', { name: 'İlişkiler' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(within(bag).getByRole('button', { name: /^Ürün ağacı/ }))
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
    // Okunan liste fiyatı KAPALI girdide gösterilir (yazma Fiyatlar ekranının işi); yazma yolu olmayan alanlar kapalı girdi + "Henüz açık değil".
    const fiyat = document.querySelector('[data-bolum="satis"] [data-alan="fiyat"]') as HTMLElement
    const fiyatKutusu = within(fiyat).getByDisplayValue('₺1.250') as HTMLInputElement
    expect(fiyatKutusu.disabled).toBe(true)
    // OPS (URN-404): alan şablondaki gibi BOŞ ve altı çizilidir, "Henüz açık değil" alanın içine yazılmaz (yer tutucu yok); yalnız basınca alanın altında görünür.
    for (const bolum of ['satis', 'kural']) {
      const kapali = [...(document.querySelector(`[data-bolum="${bolum}"]`) as HTMLElement).querySelectorAll<HTMLInputElement>('[data-alan-kapali] input')]
      expect(kapali.length, bolum).toBeGreaterThan(0)
      for (const k of kapali) {
        expect(k.disabled, bolum).toBe(true)
        expect(k.getAttribute('placeholder') ?? '', bolum).not.toBe(HAD)
      }
    }
    for (const ad of ['Teslim', 'En az sipariş', 'Garanti', 'Satış ve fiyat']) expect(screen.getAllByText(ad).length, ad).toBeGreaterThan(0)
  })

  it('şablon sırası (S-2..S-47): Stok · Teslim · En az sipariş; Birim ... Bakım; Seri takipli · Garanti; Fiyat · Para birimi · Girilen fiyat; not', () => {
    ciz(kart())
    sekme('Satış ve fiyat')
    const bolum = document.querySelector('[data-bolum="satis"]') as HTMLElement
    expect(bolum.querySelector('h2')?.textContent).toBe('Satış ve fiyat')
    expect(bolum.style.gap).toBe('var(--bosluk-14)')
    const etiketler = [...bolum.querySelectorAll('[data-alan-kapali], [data-kume-kapali]')].map((k) => (k.textContent ?? '').trim())
    // URN-409: Teslim artık YAZILIR (kapalı alan değil); sırası ayrıca denetlenir (Stok ile En az sipariş arasında).
    const stokKumesi = bolum.querySelector('[data-alan-grup="stok"]') as HTMLElement
    expect([...stokKumesi.children].map((c) => c.getAttribute('data-alan') ?? (c.textContent ?? '').slice(0, 5))[1]).toBe('teslim_gun')
    const sira = ['Stok', 'En az sipariş', 'Birim', 'Stok birimi çarpanı', 'Alış birimi', 'Alış birimi çarpanı', 'Kademeli iskonto', 'Bakım periyodu', 'Seri takipli', 'Garanti', 'Fiyat', 'Para birimi', 'Girilen fiyat']
    let onceki = -1
    for (const ad of sira) {
      // Etiket "Ad:" biçimindedir (onay kutusunda ":" yok); ardışık sıra aranır (her etiket öncekinden sonra).
      const i = etiketler.findIndex((e, j) => j > onceki && (e.includes(`${ad}:`) || e.endsWith(`${ad} (mal kabul ve irsaliyede her adete seri no)Henüz açık değil`)))
      expect(i, ad).toBeGreaterThan(onceki)
      onceki = i
    }
    // Stok seçici (Var · Yok · Adet) ve Seri takipli onay kutusu kapalı kümede; "Stok adedi" yalnız Adet seçiliyken çizilir (stok durumu okunmadı: seçili yok, alan yok).
    for (const ad of ['Var', 'Yok', 'Adet']) expect(within(bolum).getByRole('tab', { name: ad }).getAttribute('aria-selected'), ad).toBe('false')
    expect(bolum.textContent).not.toContain('Stok adedi')
    for (const kume of bolum.querySelectorAll<HTMLElement>('[data-kume-kapali]')) expect(kume.querySelector('fieldset')?.disabled).toBe(true)
    expect(within(bolum).getByRole('checkbox', { name: /Seri takipli/ }).matches(':disabled')).toBe(true)
    // K-5: fiyat notu sözcüğü iki kez yazmaz.
    expect(bolum.textContent).toContain('Fiyatlar sayfasıyla aynı kayıttır.')
    expect(bolum.textContent).not.toContain('Fiyat Fiyatlar')
  })

  it('K-1, K-2 taşınmadı: her alan kendi kabında (etiket 96 + aralık 24 + denetim), girdi kabı 120/160 ile sınırlı; yedi alan tek 120 px kolona çökmez', () => {
    ciz(kart())
    sekme('Satış ve fiyat')
    const bolum = document.querySelector('[data-bolum="satis"]') as HTMLElement
    const kabi = (ad: string): HTMLElement => {
      const kapali = [...bolum.querySelectorAll<HTMLElement>('[data-alan-kapali], [data-kume-kapali]')].find((k) => (k.textContent ?? '').trimStart().startsWith(ad) || k.querySelector('label')?.textContent?.startsWith(ad))
      return (kapali as HTMLElement).parentElement as HTMLElement
    }
    const sayi = 'calc(var(--bosluk-96) + var(--bosluk-24) + var(--alan-sayi))'
    for (const ad of ['En az sipariş', 'Garanti']) expect([kabi(ad).style.width, kabi(ad).style.getPropertyValue('--ayar-kontrol-max')], ad).toEqual([sayi, 'var(--alan-sayi)'])
    const teslim = document.getElementById('pk-teslim') as HTMLElement
    // Teslim günü: "gün" girdinin dışında solda; denetim bir birim payı (8) dar → girdi ~78 (diğer sayı alanları --alan-sayi kalır).
    const teslimDenetim = 'calc(var(--alan-sayi) - var(--bosluk-40) - var(--cizgi-ince))'
    expect([teslim.style.width, teslim.style.getPropertyValue('--ayar-kontrol-max')]).toEqual([`calc(var(--bosluk-96) + var(--bosluk-24) + ${teslimDenetim})`, teslimDenetim])
    expect(kabi('Fiyat').style.width).toBe('calc(var(--bosluk-96) + var(--bosluk-24) + var(--alan-tutar))')
    for (const ad of ['Stok birimi çarpanı', 'Alış birimi çarpanı', 'Kademeli iskonto', 'Bakım periyodu']) {
      expect([kabi(ad).style.width, kabi(ad).style.getPropertyValue('--ayar-kontrol-max')], ad).toEqual(['calc(var(--bosluk-96) + var(--bosluk-24) + var(--kolon-genis))', 'var(--alan-sayi)'])
    }
    // Hiçbir kap `--alan-sayi` genişliğinin TEK başına (120 px) kolonu olmaz.
    for (const k of bolum.querySelectorAll<HTMLElement>('[style]')) expect(k.style.width, 'tek 120 px kolon').not.toBe('var(--alan-sayi)')
    // Birim ... Bakım grubu ayrı satırdır, Seri takipli ve Garanti sonraki satırdadır.
    const gruplar = [...bolum.querySelectorAll('[data-alan-grup]')].map((g) => g.getAttribute('data-alan-grup'))
    expect(gruplar).toEqual(['stok', 'birim', 'takip'])
    expect(bolum.querySelector('[data-alan-grup="takip"]')?.textContent).toContain('Garanti')
  })

  it('para birimi ve KDV: kartta okunan liste fiyatının birimi (TRY) seçili, KDV hariç seçili; fiyat okunmadıysa (null) hiçbir seçenek seçili gelmez; seçiciler kapalı', () => {
    const secili = (ad: string): string[] => {
      const bolum = document.querySelector('[data-bolum="satis"]') as HTMLElement
      return [...bolum.querySelectorAll<HTMLElement>('[role="radio"], [role="tab"], button')].filter((b) => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent ?? '').filter((t) => (ad === 'para' ? ['TL', 'USD', 'EUR'].includes(t) : t.startsWith('KDV')))
    }
    ciz(kart())
    sekme('Satış ve fiyat')
    expect(secili('para')).toEqual(['TL'])
    expect(secili('kdv')).toEqual(['KDV hariç'])
    cleanup()
    ciz(kart({ fiyat: null }))
    sekme('Satış ve fiyat')
    expect(secili('para')).toEqual([])
    expect(secili('kdv')).toEqual([])
    cleanup()
    ciz(kart({ fiyat: { min: 5, max: 5, paraBirimi: 'EUR' } }))
    sekme('Satış ve fiyat')
    expect(secili('para')).toEqual(['EUR'])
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

  it('sözlük varsa grup başlığı ve sözlük adı; adı olmayan anahtar ("ozel_x") ekrana ÇIKMAZ, yalnız not yazılır (OPS, URN-423); UnoPIM ürününde ad/değer satırı', () => {
    ciz(kart(), {}, { sozluk })
    sekme('Teknik')
    expect(document.querySelector('[data-teknik-grup="performans"] > span')?.textContent).toBe('Performans')
    expect(document.querySelector('[data-teknik="debi"] label')?.textContent).toContain('Hava debisi')
    // Ham anahtar hiçbir yerde görünmez: ne satır, ne "Ek özellikler"/"Diğer" grubu, ne metin.
    expect(document.querySelector('[data-teknik="ozel_x"]')).toBeNull()
    expect(document.querySelector('[data-teknik-grup="ek"]')).toBeNull()
    expect(document.querySelector('[data-teknik-grup="diger"]')).toBeNull()
    expect(document.body.textContent).not.toContain('ozel_x')
    expect(document.querySelector('[data-not="ham-anahtar"]')).not.toBeNull()
    cleanup()
    ciz(kart({ kaynak: 'unopim' }), {}, { sozluk, kaynak: 'unopim' })
    sekme('Teknik')
    // Merkezi katalog ürünü: düz salt-okunur liste ("VentHub kataloğundan gelir; firmada değiştirilmez."), grup başlığı, giriş kutusu ve "Özellik ekle" yok.
    const salt = document.querySelector('[data-pk-salt="teknik"]') as HTMLElement
    expect(salt.textContent).toContain('VentHub kataloğundan gelir; firmada değiştirilmez.')
    expect(salt.textContent).toContain('Hava debisi')
    expect(salt.textContent).toContain('1250 m3/h') // şablon: binlik ayraç yok
    expect(document.querySelector('[data-teknik-grup]')).toBeNull()
    expect(document.querySelector('[data-bolum="ek-ozellik"]')).toBeNull()
    expect(salt.querySelector('input')).toBeNull()
    expect(document.body.textContent).not.toContain('ozel_x')
  })

  describe('URN-423: türün liste sütunları (kart_kolonlari) sırası ve "listede görünür"', () => {
    const oz = (anahtar: string, etiketTr: string, grup: string, sira: number, birim: string | null = null) => ({ anahtar, etiketTr, etiketEn: etiketTr, grup, birim, sira, yayinda: true })
    const s = kartSozluguKur({
      gruplar: [
        { kod: 'performans', etiketTr: 'Performans', etiketEn: 'Performance', sira: 1, yayinda: true },
        { kod: 'elektrik', etiketTr: 'Elektrik', etiketEn: 'Electrical', sira: 2, yayinda: true },
      ],
      ozellikler: [oz('debi', 'Hava debisi', 'performans', 1, 'm3/h'), oz('basinc', 'Basınç', 'performans', 2, 'Pa'), oz('guc', 'Güç', 'elektrik', 1, 'W'), oz('gerilim', 'Gerilim', 'elektrik', 2, 'V')],
      turler: [],
    })
    const teknik = [
      { anahtar: 'debi', deger: { tur: 'sayi' as const, sayi: 1250, birim: 'm3/h' }, ham: [1250, 'm3/h'] },
      { anahtar: 'basinc', deger: { tur: 'sayi' as const, sayi: 80, birim: 'Pa' }, ham: [80, 'Pa'] },
      { anahtar: 'guc', deger: { tur: 'sayi' as const, sayi: 90, birim: 'W' }, ham: [90, 'W'] },
      { anahtar: 'ozel_x', deger: { tur: 'metin' as const, metin: 'x' }, ham: 'x' },
    ]
    const sirasi = (): string[] => [...document.querySelectorAll('[data-teknik]')].map((e) => e.getAttribute('data-teknik') ?? '')

    it('kendi ürününde: sütundaki dolu alanlar sütun sırasıyla (gruplar arası dahil), kalan sözlük sırasıyla; adı olmayan anahtar çizilmez; sütunda olmayan değer uydurulmaz; bayrak yalnız sütundaki alanda', () => {
      // Sütun sırası guc, debi (gerilim sütunda ama kartta değeri YOK: satır çizilmez).
      ciz(kart({ teknik }), {}, { sozluk: s, listeKolonlari: ['guc', 'debi', 'gerilim'] })
      sekme('Teknik')
      expect(sirasi()).toEqual(['guc', 'debi', 'basinc'])
      expect([...document.querySelectorAll('[data-teknik-grup]')].map((e) => e.getAttribute('data-teknik-grup'))).toEqual(['elektrik', 'performans'])
      expect(document.querySelector('[data-teknik="gerilim"]')).toBeNull()
      const etiket = (a: string): string => document.querySelector(`[data-teknik="${a}"] label`)?.textContent ?? ''
      // Tasarım prototip ölçümü: etikette "listede görünür" soneki YOK (yalnız bölüm alt yazısında).
      expect(etiket('guc')).not.toContain('listede görünür')
      expect(etiket('debi')).not.toContain('listede görünür')
      expect(etiket('basinc')).not.toContain('listede görünür')
      expect(document.querySelector('[data-teknik="ozel_x"]')).toBeNull()
    })

    it('sütun listesi yoksa sıra sözlük sırasıdır ve hiçbir satırda "listede görünür" yazmaz', () => {
      ciz(kart({ teknik }), {}, { sozluk: s })
      sekme('Teknik')
      expect(sirasi()).toEqual(['debi', 'basinc', 'guc'])
      expect(document.body.textContent).not.toContain('listede görünür')
    })

    it('merkezi katalog ürününde: sütun sırası (etikette listede görünür soneki yok); adı olmayan anahtar çizilmez; sütunda olmayan değer uydurulmaz', () => {
      ciz(kart({ kaynak: 'unopim', teknik }), {}, { sozluk: s, kaynak: 'unopim', listeKolonlari: ['guc', 'debi', 'gerilim'] })
      sekme('Teknik')
      const metni = (document.querySelector('[data-pk-salt="teknik"]') as HTMLElement).textContent ?? ''
      const yerler = ['Güç90 W', 'Hava debisi1250 m3/h', 'Basınç80 Pa'].map((p) => metni.indexOf(p))
      expect(yerler.every((y) => y >= 0), JSON.stringify(yerler)).toBe(true)
      expect([...yerler].sort((a, b) => a - b)).toEqual(yerler)
      expect(metni).not.toContain('Gerilim')
      expect(metni).not.toContain('ozel_x')
    })
  })

  it('merkezi katalog: satırlar sözlük sirasına göre, gruba bakılmadan; eşitlikte verideki sıra; güç 1000 ve üstü kW (bir ondalık), altı W; doğru "Var"; boş değer çizilmez', () => {
    const oz = (anahtar: string, etiketTr: string, grup: string, sira: number, birim: string | null = null) => ({ anahtar, etiketTr, etiketEn: etiketTr, grup, birim, sira, yayinda: true })
    const s = kartSozluguKur({
      gruplar: [
        { kod: 'elektrik', etiketTr: 'Elektrik', etiketEn: 'Electrical', sira: 1, yayinda: true },
        { kod: 'performans', etiketTr: 'Performans', etiketEn: 'Performance', sira: 2, yayinda: true },
      ],
      ozellikler: [oz('isitma_w', 'Isıtma gücü', 'performans', 42), oz('debi', 'Nominal debi', 'performans', 11, 'm³/h'), oz('gerilim', 'Besleme gerilimi', 'elektrik', 11, 'V'), oz('faz', 'Faz', 'elektrik', 10), oz('motor_w', 'Motor gücü', 'performans', 50), oz('guc2_w', 'Yedek güç', 'performans', 51), oz('sessiz', 'Sessiz', 'performans', 60), oz('bos', 'Boş', 'performans', 61)],
      turler: [],
    })
    const teknik = [
      { anahtar: 'isitma_w', deger: { tur: 'sayi' as const, sayi: 6000, birim: null }, ham: 6000 },
      { anahtar: 'gerilim', deger: { tur: 'sayi' as const, sayi: 380, birim: 'V' }, ham: 380 },
      { anahtar: 'debi', deger: { tur: 'sayi' as const, sayi: 4000, birim: 'm³/h' }, ham: 4000 },
      { anahtar: 'faz', deger: { tur: 'sayi' as const, sayi: 3, birim: null }, ham: 3 },
      { anahtar: 'motor_w', deger: { tur: 'sayi' as const, sayi: 1500, birim: null }, ham: 1500 },
      { anahtar: 'guc2_w', deger: { tur: 'sayi' as const, sayi: 750.5, birim: null }, ham: 750.5 },
      { anahtar: 'sessiz', deger: { tur: 'evet' as const }, ham: true },
    ]
    ciz(kart({ kaynak: 'unopim', teknik }), {}, { sozluk: s, kaynak: 'unopim' })
    sekme('Teknik')
    const salt = document.querySelector('[data-pk-salt="teknik"]') as HTMLElement
    const metni = salt.textContent ?? ''
    const sira = ['Faz3', 'Besleme gerilimi380 V', 'Nominal debi4000 m³/h', 'Isıtma gücü6 kW', 'Motor gücü1,5 kW', 'Yedek güç750,5 W', 'SessizVar']
    let onceki = -1
    for (const parca of sira) {
      const i = metni.indexOf(parca)
      expect(i, parca).toBeGreaterThan(onceki)
      onceki = i
    }
    expect(metni).not.toContain('Boş')
  })

  it('sözlükteki her anahtarın adı varsa ham anahtar notu yazılmaz', () => {
    ciz(kart({ teknik: [{ anahtar: 'debi', deger: { tur: 'sayi', sayi: 1250, birim: 'm3/h' }, ham: [1250, 'm3/h'] }] }), {}, { sozluk })
    sekme('Teknik')
    expect(document.querySelector('[data-not="ham-anahtar"]')).toBeNull()
  })

  it('düzenleme aynı: değer sözlük adıyla etiketli kutudan yazılır, birim korunur', async () => {
    const { kaydet } = ciz(kart(), {}, { sozluk })
    sekme('Teknik')
    fireEvent.change(screen.getByLabelText(/^Hava debisi/), { target: { value: '1500,5' } })
    fireEvent.click(screen.getByRole('button', { name: /^Kaydet$/ }))
    await waitFor(() => expect(kaydet).toHaveBeenCalled())
    expect((kaydet.mock.calls[0] as unknown[])[2]).toEqual({ teknik: { debi: [1500.5, 'm3/h'] } })
  })

  it('sözlük okunamadıysa hiçbir değer adsız çizilmez: not yazılır, grup ve satır yok; "+ Özellik ekle" yerinde, basınca "Henüz açık değil" bildirimi', () => {
    ciz(kart(), {}, { sozluk: null })
    sekme('Teknik')
    expect(document.querySelector('[data-not="ham-anahtar"]')).not.toBeNull()
    expect(document.querySelector('[data-teknik-grup]')).toBeNull()
    expect(document.querySelector('[data-teknik]')).toBeNull()
    expect(document.body.textContent).not.toMatch(/\bdebi\b|ozel_x/)
    const ek = document.querySelector('[data-bolum="ek-ozellik"]') as HTMLElement
    expect(ek.textContent).not.toContain(HAD)
    fireEvent.click(within(ek).getByRole('button', { name: '+ Özellik ekle' }))
    expect(tostGoster).toHaveBeenCalledWith({ metin: HAD })
  })

  it('şablon sırası (T-1..T-5, T-66): başlık + alt yazı, TEK kart; kartta grup başlığı, sarılan alan satırı (16 × 20), sayı alanı --alan-tutar kabında, "+ Özellik ekle" aynı kartın sonunda', () => {
    ciz(kart(), {}, { sozluk })
    sekme('Teknik')
    const bolum = document.querySelector('[data-bolum="teknik"]') as HTMLElement
    expect(bolum.querySelector('h2')?.textContent).toBe('Teknik değerler')
    expect(bolum.textContent).toContain('Alanlar ürün türüne göre gelir.')
    expect(bolum.style.gap).toBe('var(--bosluk-14)')
    const grup = bolum.querySelector('[data-teknik-grup="performans"]') as HTMLElement
    const satir = grup.lastElementChild as HTMLElement
    expect([satir.style.flexWrap, satir.style.gap]).toEqual(['wrap', 'var(--bosluk-16) var(--bosluk-20)'])
    const kap = grup.querySelector('[data-teknik="debi"]') as HTMLElement
    expect([kap.style.flex, kap.style.width]).toEqual(['0 0 auto', 'var(--alan-tutar)'])
    const ek = bolum.querySelector('[data-bolum="ek-ozellik"]') as HTMLElement
    expect(ek.parentElement).toBe(grup.parentElement) // aynı kart gövdesi: ayrı bir bölüm kartı değil
    expect(Boolean(grup.compareDocumentPosition(ek) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
  })

  it('yeni üründe (tür seçilmedi) tek satır "Önce seri ya da tür seçin; alanlar türe göre açılır." (TY-3) ve "+ Özellik ekle" (TY-4)', () => {
    ciz(null)
    sekme('Teknik')
    const bolum = document.querySelector('[data-bolum="teknik"]') as HTMLElement
    expect(bolum.textContent).toContain('Önce seri ya da tür seçin; alanlar türe göre açılır.')
    expect(bolum.textContent).not.toContain('katalogda teknik değer girilmemiş')
    expect(within(bolum).getByRole('button', { name: '+ Özellik ekle' })).toBeTruthy()
  })
})

describe('UK-7, UK-8, UK-9 Genel sekmesi', () => {
  it('kayıtlı ürün: Temel bilgilerde Seri (elle eklenen üründe seçilir, URN-430), Model adı, Model kodu + ek satır; Tip ve Lojistik bölümleri alanlarıyla "Henüz açık değil"', () => {
    ciz(kart())
    // Şablon G-3..G-8: Model kodu girdi görünümünde ama KAPALI (güncellemede değişmez). URN-430: elle eklenen (panel) üründe Seri seçilebilir; seçilen serinin Tür ve Markası özet olarak altında durur.
    expect(document.querySelector('[data-seri-ozet] [data-alan="tur"]')).not.toBeNull()
    expect(document.querySelector('[data-seri-ozet] [data-alan="marka"]')).not.toBeNull()
    expect(document.querySelector('[data-alan="sku"]')).toBeNull()
    const seri = document.querySelector('[data-alan="aile_id"] input') as HTMLInputElement
    const kod = document.querySelector('[data-alan="model_kodu"] input') as HTMLInputElement
    expect([seri.value, seri.disabled]).toEqual(['Lineo', false])
    expect([kod.value, kod.disabled]).toEqual(['MK-1', true])
    expect(document.querySelector('[data-alan="model_kodu"]')?.textContent).toContain('Benzersiz olmalı. Excel aktarımında satırı bu kod eşler.')
    expect(screen.queryByRole('button', { name: /Kodu değiştir/ })).toBeNull()
    // Alanlar GİRDİ görünümündedir ama yazma yolu olmadığından KAPALI ve "Henüz açık değil" yazar.
    const tip = document.querySelector('[data-bolum="tip"]') as HTMLElement
    const kapaliKutular = (kok: HTMLElement): HTMLInputElement[] => [...kok.querySelectorAll<HTMLInputElement>('[data-alan-kapali] input, [data-alan-kapali] select')]
    const tipKutulari = kapaliKutular(tip)
    expect(tipKutulari).toHaveLength(2)
    for (const k of tipKutulari) {
      expect(k.disabled).toBe(true)
      expect(k.getAttribute('placeholder') ?? '').not.toBe(HAD)
    }
    // "Henüz açık değil" alanın içinde değil: ekran okuyucuya görünmez not olarak durur, alana basılınca görünür.
    const ilkAlan = tip.querySelector('[data-alan-kapali]') as HTMLElement
    const not = ilkAlan.querySelector('[data-henuz-not]') as HTMLElement
    expect(not.textContent).toBe(HAD)
    expect(not.getAttribute('role')).toBeNull()
    fireEvent.click(ilkAlan.querySelector('[data-henuz-bas]') as HTMLElement)
    expect(within(ilkAlan).getByRole('status').textContent).toBe(HAD)
    expect(tip.textContent).toContain('Faturalama')
    expect(within(tip).getByLabelText(/^Ürün tipi/)).toBeTruthy()
    const loj = document.querySelector('[data-bolum="lojistik"]') as HTMLElement
    const lojKutulari = kapaliKutular(loj)
    expect(lojKutulari).toHaveLength(9)
    for (const k of lojKutulari) {
      expect(k.disabled).toBe(true)
      expect(k.getAttribute('placeholder') ?? '').not.toBe(HAD)
    }
    for (const ad of ['GTİP', 'Menşei', 'Ağırlık', 'Koli içi', 'Barkod']) expect(within(loj).getAllByLabelText(new RegExp(`^${ad}`)).length, ad).toBeGreaterThan(0)
  })

  it('yeni üründe "+ Yeni seri" Seri seçicisinin İLK seçeneğidir (şablon `deger: \'+\'`), ayrı satır/düğme yoktur; seçilince blok Seri alanının altında açılır, alanları KAPALIDIR ve basınca "Henüz açık değil" der', () => {
    ciz(null)
    expect(document.querySelector('[data-yeni-seri-marka]')).toBeNull()
    expect(screen.queryByRole('button', { name: '+ Yeni seri' })).toBeNull()
    expect(screen.queryByRole('button', { name: '+ Yeni marka' })).toBeNull()
    const seri = screen.getByLabelText(/^Seri/) as HTMLInputElement
    // Tasarım ölçümü: boş tıklamada liste açılır; "+ Yeni seri" İLK, "Daha fazla ara…" SON (DS özel listbox, TSR-307).
    fireEvent.click(seri)
    const secenekler = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(secenekler[0]).toBe('+ Yeni seri')
    expect(secenekler).toContain('Lineo')
    expect(secenekler[secenekler.length - 1]).toBe('Daha fazla ara…')
    fireEvent.keyDown(seri, { key: 'Escape' })
    expect(screen.queryByText('Kataloğa eklenmesini iste')).toBeNull()
    expect(document.querySelector('[data-yeni-seri-blok]')).toBeNull()
    // "+ Yeni seri" seçilince: Yeni seri adı*, Tür*, Marka, Seri tanıtımı, Seri kapak fotoğrafı; Seri alanının hemen altında.
    yeniSeriSec(seri)
    const blok = document.querySelector('[data-yeni-seri-blok]') as HTMLElement
    expect(blok).not.toBeNull()
    expect(blok.previousElementSibling?.getAttribute('data-alan')).toBe('aile_id')
    expect(within(blok).queryByLabelText(/Yeni marka adı/)).toBeNull()
    // Seri değeri "+" form değerine GİRMEZ (kaydedilecek seri kimliği yok): Kaydet pasif kalır.
    expect((screen.getAllByRole('button', { name: 'Kaydet' })[0] as HTMLButtonElement).disabled).toBe(true)
    for (const k of blok.querySelectorAll<HTMLInputElement>('input, textarea')) if (k.getAttribute('role') !== 'combobox' && k.tagName !== 'SELECT') expect(k.matches(':disabled'), k.getAttribute('aria-label') ?? k.type).toBe(true)
    fireEvent.click(blok.querySelector('[data-henuz-bas]') as HTMLElement)
    expect(within(blok).getAllByRole('status').some((e) => e.textContent === HAD)).toBe(true)
    // Blok açıkken değişiklik sayılmaz (yalnız görünüm durumu).
    expect(screen.getAllByRole('status').map((e) => e.textContent)).toContain('Yeni kayıt · kaydedilmedi')
    // Var olan seri seçilince blok kapanır.
    fireEvent.change(seri, { target: { value: 'Lineo' } })
    expect(document.querySelector('[data-yeni-seri-blok]')).toBeNull()
  })

  it('blokta Marka seçicisinin seçeneği "+ Yeni marka": seçilince marka adı, katalog notu ve devre dışı talep düğmesi görünür; seri değişince kapanır', () => {
    ciz(null)
    const seri = screen.getByLabelText(/^Seri/) as HTMLInputElement
    yeniSeriSec(seri)
    const blok = document.querySelector('[data-yeni-seri-blok]') as HTMLElement
    const marka = within(blok).getByLabelText(/^Marka/) as HTMLInputElement | HTMLSelectElement
    expect(marka.matches(':disabled')).toBe(false)
    fireEvent.change(marka, { target: { value: '+' } })
    expect(within(blok).getByLabelText(/Yeni marka adı/)).toBeTruthy()
    expect(blok.textContent).toContain('VentHub bu markayı merkezi kataloğa eklerse')
    expect(screen.getByRole('button', { name: 'Kataloğa eklenmesini iste' }).hasAttribute('disabled')).toBe(true)
    // Seri "+ Yeni seri"den çıkınca blok ve yeni marka durumu kapanır; yeniden açılınca marka kapalı başlar.
    fireEvent.change(seri, { target: { value: 'Lineo' } })
    expect(document.querySelector('[data-yeni-seri-blok]')).toBeNull()
    yeniSeriSec(seri)
    expect(within(document.querySelector('[data-yeni-seri-blok]') as HTMLElement).queryByLabelText(/Yeni marka adı/)).toBeNull()
  })

  it('kayıtlı ürün kartında "+ Yeni seri" seçeneği ve blok çizilmez', () => {
    ciz(kart())
    expect(document.querySelector('[data-yeni-seri-marka]')).toBeNull()
    expect(document.querySelector('[data-yeni-seri-blok]')).toBeNull()
  })
})

describe('UK-19 ?ad= ve yan kipi (yeni ürün)', () => {
  const doldur = (): void => {
    fireEvent.change(screen.getByLabelText(/^Seri/), { target: { value: 'Lineo' } }) /* F4: Seri aranır combobox; adı yazınca seçilir */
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

  it('İlişkiler satırı (I-6..I-13): ad kalın, kodu altında; tür kapalı seçicide seçili; "Aç" bağlantısı (kart adresi); Kaldır görünür ve basınca "Henüz açık değil" der; ekleme kutusu kapalı', () => {
    const goster = vi.fn()
    render(
      <ToastBaglam.Provider value={{ goster }}>
        <IliskiSekmesi iliski={satirlar} metin={metin} dil="tr" />
      </ToastBaglam.Provider>,
    )
    const satir = document.querySelector('[data-iliski="KLP-1"]') as HTMLElement
    const ad = satir.querySelector('b') as HTMLElement
    expect(ad.textContent).toBe('Klape bir')
    expect(ad.nextElementSibling?.textContent).toBe('KLP-1')
    const tur = within(satir).getByRole('combobox', { name: 'İlişki' }) as HTMLSelectElement
    expect(tur.value).toBe('aksesuar')
    expect(tur.matches(':disabled')).toBe(true)
    expect(within(satir).getByRole('link', { name: /Aç/ }).getAttribute('href')).toBe('/tr/panel/urunler/KLP-1')
    expect((document.querySelector('[data-iliski="KMD-2"] b') as HTMLElement).textContent).toBe('KMD-2')
    expect((within(document.querySelector('[data-iliski="KMD-2"]') as HTMLElement).getByRole('combobox', { name: 'İlişki' }) as HTMLSelectElement).value).toBe('uyumsuz')
    // Kaldır: şablondaki gibi etkin görünür, yazma yolu yok: basınca ortak bildirim. Ekleme kutusu (ProductQuickAdd karşılığı) kapalı girdi.
    const kaldir = within(satir).getByRole('button', { name: /Kaldır/ }) as HTMLButtonElement
    expect(kaldir.disabled).toBe(false)
    fireEvent.click(kaldir)
    expect(goster).toHaveBeenCalledWith({ metin: HAD })
    const ekleKutusu = document.querySelector('[data-urun-ekle]') as HTMLElement
    for (const d of within(ekleKutusu).getAllByRole('button') as HTMLButtonElement[]) expect(d.matches(':disabled'), d.textContent ?? '').toBe(true)
    const ekle = screen.getByRole('combobox', { name: 'İlişkili ürün ekle' }) as HTMLInputElement
    expect(ekle.matches(':disabled')).toBe(true)
    expect(ekle.getAttribute('placeholder') ?? '').not.toBe(HAD)
    fireEvent.click(ekleKutusu.querySelector('[data-henuz-bas]') as HTMLElement)
    expect(within(ekleKutusu).getByRole('status').textContent).toBe(HAD)
  })

  it('İlişkiler: satırlar arası boşluk yok (her satır kendi iç boşluğu ve alt çizgisiyle, şablon); boş not gövde renginde (IY-6)', () => {
    render(<IliskiSekmesi iliski={satirlar} metin={metin} dil="tr" />)
    const liste = document.querySelector('[data-iliski]')?.parentElement as HTMLElement
    expect(liste.style.gap).toBe('')
    cleanup()
    render(<IliskiSekmesi iliski={{ durum: 'bos' }} metin={metin} dil="tr" />)
    const bos = screen.getByText('İlişkili ürün yok.') as HTMLElement
    expect(bos.style.color).toBe('hsl(var(--text-body))')
    expect(bos.style.fontSize).toBe('var(--size-body-small)')
  })

  it('Geçmiş (H-1..H-3): başlık, alt yazı ve tek not; çerçeveli kart yok; okuma yolu olmadığından "Henüz açık değil" (kayıt yok denmez)', () => {
    render(<GecmisSekmesi metin={metin} />)
    const kok = document.querySelector('[data-urun-gecmis]') as HTMLElement
    expect(screen.getByRole('heading', { name: 'Geçmiş' })).toBeTruthy()
    expect(kok.textContent).toContain('Bu ürün kartında kim, ne zaman, hangi alanı değiştirdi (eski → yeni).')
    const not = within(kok).getByRole('status') as HTMLElement
    expect(not.textContent).toBe(HAD)
    expect(not.style.color).toBe('hsl(var(--text-body))')
    expect(kok.textContent).not.toContain('henüz kayıtlı değişiklik yok')
    expect(kok.style.gap).toBe('var(--bosluk-14)')
  })

  it('Ürün ağacı ve Tedarik notları gövde renginde (AY-6, DY-12); Ağaç bölümü şablondaki sırada: başlık, alt yazı, ekleme kutusu, not', () => {
    render(<AgacSekmesi metin={metin} dil="tr" />)
    const kok = document.querySelector('[data-sekme-yok] section') as HTMLElement
    const sira = [...kok.children].map((e) => (e.tagName === 'P' ? 'not' : e.querySelector('[data-urun-ekle]') !== null || e.hasAttribute('data-urun-ekle') ? 'ekle' : e.querySelector('h2') !== null ? 'baslik' : '?'))
    expect(sira).toEqual(['baslik', 'ekle', 'not'])
    const not = kok.querySelector(':scope > p') as HTMLElement
    expect(not.textContent).toBe(HAD)
    expect(not.style.color).toBe('hsl(var(--text-body))')
    cleanup()
    render(<TedarikSekmesi kart={kart()} metin={metin} dil="tr" />)
    expect((screen.getByText('Tedarikçi yok. Eklenince alış fiyatı ve kâr oranı görünür.') as HTMLElement).style.color).toBe('hsl(var(--text-body))')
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

  it('Alt bölümler: şablonda her biri YALNIZ verisi varken çizilir; Birlikte kullanılan ilişkilerden (Uyumsuz hariç) okunur, veri kaynağı olmayan beş bölüm ÇİZİLMEZ ("Henüz açık değil" kutusu da yok)', () => {
    render(<AltKutular iliski={satirlar} metin={metin} dil="tr" />)
    const idler = [...document.querySelectorAll('[data-alt-kutu]')].map((e) => e.getAttribute('data-alt-kutu'))
    expect(idler).toEqual(['ilgili'])
    const ilgili = document.querySelector('[data-alt-kutu="ilgili"]') as HTMLElement
    expect(ilgili.textContent).toContain('Klape bir')
    expect(ilgili.textContent).not.toContain('KMD-2')
    expect(ilgili.textContent).not.toContain(HAD)
    expect(screen.getByRole('heading', { name: 'Birlikte kullanılan ürünler' })).toBeTruthy()
    for (const ad of ['Son 5 teklif ve sipariş', 'Son 12 ay satış', 'Depolara göre stok', 'Son stok hareketleri', 'Alış fiyatı geçmişi']) expect(screen.queryByRole('heading', { name: ad }), ad).toBeNull()
  })

  it('Alt bölümler: ilişki yoksa (ya da yalnız Uyumsuz varsa) hiçbir şey çizilmez; okunamadı ve yetkisiz hata olarak çizilir (sessiz geçilmez)', () => {
    for (const iliski of [{ durum: 'bos' }, { durum: 'tamam', satirlar: [{ kod: 'KMD-2', adTr: null, adEn: null, tur: 'uyumsuz', sira: 0 }] }] as const) {
      cleanup()
      render(<AltKutular iliski={iliski} metin={metin} dil="tr" />)
      expect(document.querySelector('[data-alt-kutular]'), iliski.durum).toBeNull()
    }
    cleanup()
    render(<AltKutular iliski={{ durum: 'olculemedi' }} metin={metin} dil="tr" />)
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
    cleanup()
    render(<AltKutular iliski={{ durum: 'yetkisiz' }} metin={metin} dil="tr" />)
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
  })

  it('Alt bölüm kartın içinde, sekme gövdesinin dışında (içerik sütununun altında) çizilir; yeni üründe çizilmez', () => {
    ciz(kart(), { altKutular: <AltKutular iliski={satirlar} metin={metin} dil="tr" /> })
    const altKutular = document.querySelector('[data-alt-kutular]') as HTMLElement
    expect(altKutular).not.toBeNull()
    expect(altKutular.closest('[data-kart-ana]')).not.toBeNull()
    expect(altKutular.closest('[role="tabpanel"]')).toBeNull()
    cleanup()
    ciz(null, { altKutular: <AltKutular iliski={satirlar} metin={metin} dil="tr" /> })
    expect(document.querySelector('[data-alt-kutular]')).toBeNull()
  })

  it('Görseller ve belgeler (kendi ürünü) ve Ürün ağacı: yerinde, düğmeler ve ekleme kutuları pasif, her biri "Henüz açık değil"', () => {
    for (const govde of [
      <GorselSekmesi key="g" metin={metin} dil="tr" />,
      <AgacSekmesi key="a" metin={metin} dil="tr" />,
    ]) {
      cleanup()
      render(govde)
      expect(document.body.textContent).toContain(HAD)
      for (const d of screen.queryAllByRole('button') as HTMLButtonElement[]) expect(d.matches(':disabled'), d.textContent ?? '').toBe(true)
      for (const t of screen.queryAllByRole('textbox') as HTMLInputElement[]) expect(t.disabled, t.getAttribute('placeholder') ?? '').toBe(true)
    }
  })

  it('Görseller sekmesi okunan fotoğrafları gösterir (şablon `gorselSalt`); okunamadıysa ızgara çizilmez', () => {
    const g = (n: number) => ({ adres: `https://medya.venthub.com.tr/model/fan-${n}.jpg`, altTr: `Fan ${n}`, altEn: null })
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" gorsel={{ durum: 'tamam', gorseller: [g(1), g(2)] }} />)
    expect(document.querySelectorAll('[data-gorsel-liste] img')).toHaveLength(2)
    cleanup()
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" gorsel={{ durum: 'olculemedi' }} />)
    expect(document.querySelector('[data-gorsel-liste]')).toBeNull()
  })

  it('URN-423: Görseller okunamadı ≠ yetkisiz ≠ görsel yok; hata yerinde yazılır, "fotoğraf yok" denmez; yazma yolu hâlâ kapalı', () => {
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" gorsel={{ durum: 'olculemedi' }} />)
    const okunamadi = document.querySelector('[data-bolum="gorsel"] [role="alert"]') as HTMLElement
    expect(okunamadi.textContent).toContain('okunamadı')
    expect(okunamadi.textContent).toContain('Fotoğraf yok demek değil')
    expect(document.querySelector('[data-gorsel-bos]')).toBeNull()
    cleanup()
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" gorsel={{ durum: 'yetkisiz' }} />)
    expect((document.querySelector('[data-bolum="gorsel"] [role="alert"]') as HTMLElement).textContent).toBe('Bu ürünü görme yetkiniz yok.')
    cleanup()
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" gorsel={{ durum: 'bos' }} />)
    expect(document.querySelector('[data-bolum="gorsel"] [role="alert"]')).toBeNull()
    expect(document.querySelector('[data-gorsel-bos]')).not.toBeNull()
  })

  it('URN-423: sekiz görselden fazlası Görseller sekmesinde hepsi listelenir; merkezi özet gerçek sayıyı yazar', () => {
    const hepsi = Array.from({ length: 11 }, (_, i) => ({ adres: `https://medya.venthub.com.tr/model/fan-${i + 1}.jpg`, altTr: `Fan ${i + 1}`, altEn: null }))
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" gorsel={{ durum: 'tamam', gorseller: hepsi }} />)
    expect(document.querySelectorAll('[data-gorsel-liste] img')).toHaveLength(11)
    cleanup()
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" merkezi gorsel={{ durum: 'tamam', gorseller: hepsi }} />)
    expect(document.querySelector('[data-gorsel-ozet]')?.textContent).toBe('11 fotoğraf · 0 belge')
    expect(document.querySelectorAll('[data-gorsel-izgara] img')).toHaveLength(11)
  })

  it('URN-423: merkezi üründe görsel okunamadıysa özet çizilmez ve hata yazılır', () => {
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" merkezi gorsel={{ durum: 'olculemedi' }} />)
    expect(document.querySelector('[data-gorsel-ozet]')).toBeNull()
    expect((document.querySelector('[data-pk-salt="gorsel"] [role="alert"]') as HTMLElement).textContent).toContain('Fotoğraf yok demek değil')
  })

  it('Görseller (kendi ürünü, B-1..B-23): Fotoğraf ekle alanı kapalı; sıralı satırlar (sıra no, ilk satırda "Ana fotoğraf", ↑ ilk satırda ve ↓ son satırda devre dışı); Belgeler bölümü Görsellerden 20 sonra; düğmeler basınca "Henüz açık değil" der', () => {
    const goster = vi.fn()
    const g = (n: number) => ({ adres: `https://medya.venthub.com.tr/model/fan-${n}.jpg`, altTr: `Fan ${n}`, altEn: null })
    render(
      <ToastBaglam.Provider value={{ goster }}>
        <GorselSekmesi metin={metin} dil="tr" ad="Fan" gorsel={{ durum: 'tamam', gorseller: [g(1), g(2)] }} />
      </ToastBaglam.Provider>,
    )
    const kok = document.querySelector('[data-sekme-yok]') as HTMLElement
    expect(kok.style.gap).toBe('var(--kayit-bolum-ara, var(--bosluk-20))')
    const basliklar = [...kok.querySelectorAll('h2')].map((h) => h.textContent)
    expect(basliklar).toEqual(['Görseller', 'Belgeler'])
    expect(kok.textContent).toContain('İlk fotoğraf kartlarda ve listede görünür. Sırayı oklarla değiştirin.')
    expect(kok.textContent).toContain('JPG ya da PNG; beyaz ya da şeffaf zemin.')
    expect(kok.textContent).toContain('Teknik föy, CE belgesi, sertifika ya da kılavuz.')
    expect(screen.getByText('Fotoğraf seç')).toBeTruthy()
    expect(screen.getByText('PDF seç')).toBeTruthy()
    for (const girdi of kok.querySelectorAll<HTMLInputElement>('input[type="file"]')) expect(girdi.matches(':disabled')).toBe(true)
    const satirlar = [...document.querySelectorAll('[data-gorsel-liste] > li')] as HTMLElement[]
    expect(satirlar.map((s) => s.firstElementChild?.textContent)).toEqual(['1', '2'])
    expect(satirlar[0]?.textContent).toContain('Ana fotoğraf')
    expect(satirlar[1]?.textContent).not.toContain('Ana fotoğraf')
    const yukari = (s: HTMLElement) => within(s).getByRole('button', { name: 'Yukarı' }) as HTMLButtonElement
    const asagi = (s: HTMLElement) => within(s).getByRole('button', { name: 'Aşağı' }) as HTMLButtonElement
    expect([yukari(satirlar[0] as HTMLElement).disabled, asagi(satirlar[0] as HTMLElement).disabled]).toEqual([true, false])
    expect([yukari(satirlar[1] as HTMLElement).disabled, asagi(satirlar[1] as HTMLElement).disabled]).toEqual([false, true])
    fireEvent.click(asagi(satirlar[0] as HTMLElement))
    fireEvent.click(within(satirlar[1] as HTMLElement).getByRole('button', { name: 'Kaldır' }))
    expect(goster).toHaveBeenCalledTimes(2)
    expect(goster).toHaveBeenCalledWith({ metin: HAD })
  })

  it('Tedarik özeti: satış fiyatı okunur, alış fiyatı ve marj "–" (şablon); "Henüz açık değil" yalnız Tedarikçi ekle\'ye basınca bildirim olur', () => {
    const goster = vi.fn()
    render(
      <ToastBaglam.Provider value={{ goster }}>
        <TedarikSekmesi kart={kart()} metin={metin} dil="tr" />
      </ToastBaglam.Provider>,
    )
    const ozet = document.querySelector('[data-kayit-ozet]') as HTMLElement
    expect(within(ozet).getByText('₺1.250')).toBeTruthy()
    expect(within(ozet).getAllByText('–')).toHaveLength(2)
    expect(document.body.textContent).not.toContain(HAD)
    expect(document.body.textContent).toContain('Tedarikçi yok. Eklenince alış fiyatı ve kâr oranı görünür.')
    fireEvent.click(screen.getByRole('button', { name: 'Tedarikçi ekle' }))
    expect(goster).toHaveBeenCalledWith({ metin: HAD })
  })

  it('Görseller (merkezi katalog ürünü): "VentHub kataloğundan gelir" notu, "{g} fotoğraf · {b} belge" özeti ve küçük resimler; ekleme düğmesi yok', () => {
    const adres = 'https://medya.venthub.com.tr/model/fan-1.jpg'
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" merkezi gorsel={{ durum: 'tamam', gorseller: [{ adres, altTr: 'Fan 1', altEn: null }] }} />)
    const salt = document.querySelector('[data-pk-salt="gorsel"]') as HTMLElement
    expect(salt.textContent).toContain('VentHub kataloğundan gelir; firmada değiştirilmez.')
    expect(salt.querySelector('[data-gorsel-ozet]')?.textContent).toBe('1 fotoğraf · 0 belge')
    expect(salt.querySelectorAll('[data-gorsel-izgara] img')).toHaveLength(1)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    cleanup()
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" merkezi gorsel={{ durum: 'olculemedi' }} />)
    expect(document.querySelector('[data-gorsel-ozet]')).toBeNull()
  })
})

describe('URN-404 1/5 ortak kabuk (TASARIM listesi 0.2, 9.1): ölçülen değerler', () => {
  const genislik = (w: number): void => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
  }
  afterEach(() => genislik(1024))

  it('sayfa kenar boşluğu masaüstünde 12 üst, 24 yan, 40 alt; telefonda 10 üst, 16 yan (liste 9.1: x=24 / x=16)', () => {
    ciz(kart())
    const main = document.querySelector('main[data-sayfa="urun-karti"]') as HTMLElement
    expect([main.style.paddingTop, main.style.paddingRight, main.style.paddingBottom, main.style.paddingLeft]).toEqual(['var(--bosluk-12)', 'var(--bosluk-24)', 'var(--bosluk-40)', 'var(--bosluk-24)'])
    cleanup()
    genislik(375)
    ciz(kart())
    const dar = document.querySelector('main[data-sayfa="urun-karti"]') as HTMLElement
    expect([dar.style.paddingTop, dar.style.paddingRight, dar.style.paddingLeft, dar.style.paddingBottom]).toEqual(['var(--bosluk-10)', 'var(--bosluk-16)', 'var(--bosluk-16)', 'calc(var(--bosluk-40) + var(--hedef-min) + var(--bosluk-32) + var(--hedef-min) + var(--bosluk-20))'])
  })

  it('başlık satırı: seri adından sonra " /" ayırıcısı (PanelShell `h.ad + \' /\'`, F11: Tasarım ölçümü h1 x 284,3 ↔ 295,6); ayraç bağlantının adına girmez; h1 başlık yazısı jetonlarını taşır', () => {
    ciz(kart(), { konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Lineo', href: '/tr/panel/urunler?seri=1' }, { ad: 'Fan 1' }] })
    const nav = document.querySelector('nav[aria-label]') as HTMLElement
    expect(nav.textContent).toContain('Lineo /')
    expect(screen.getByRole('link', { name: 'Lineo' })).toBeTruthy()
    const h1 = screen.getByRole('heading', { level: 1 })
    expect([h1.style.fontFamily, h1.style.letterSpacing]).toEqual(['var(--font-baslik)', 'var(--sayfa-baslik-aralik, -0.025em)'])
  })

  it('komut satırı: alt çizgi yok (O-55); pasif Kaydet 0,45 opaklıkta ve yazı rengini korur (O-60); Föyden doldur simgeli, Sitede gör yalnız yazı (O-67, X7-2)', () => {
    ciz(kart(), { sitedeGor: '/tr/urunler/x' })
    const satir = document.querySelector('[data-kart-eylemler]') as HTMLElement
    // Tasarım 1604/1366 ölçümü (28 Aralık): komut satırı altında 0,83 px ince çizgi VAR (eski O-55 geçersiz).
    expect(satir.style.borderBottom).toBe('var(--cizgi-ince) solid hsl(var(--border-hairline))')
    const kaydet = within(satir).getByRole('button', { name: 'Kaydet' }) as HTMLButtonElement
    expect(kaydet.disabled).toBe(true)
    expect(kaydet.style.opacity).toBe('0.45')
    expect(kaydet.style.color).toBe('hsl(var(--text-strong))')
    expect(within(satir).getByText('Föyden doldur (PDF)').closest('button')?.querySelector('svg')).not.toBeNull()
    // Föyden doldur etkin görünür (O-66: opaklık yok).
    expect((within(satir).getByText('Föyden doldur (PDF)').closest('button') as HTMLButtonElement).style.opacity).toBe('')
    grupSec('Düzenle')
    expect(within(satir).getByText('Sitede gör').closest('a')?.querySelector('svg')).toBeNull()
  })

  it('sağ sütun çizgisizdir (O-69: kenar yok); daraltma düğmesinin yuvarlağı 22 px (O-73)', () => {
    ciz(kart())
    const sag = document.querySelector('[data-kart-sag-sutun]') as HTMLElement
    expect(sag.style.borderLeft).toBe('')
    expect(sag.style.paddingLeft).toBe('var(--bosluk-16)')
    const yuvarlak = document.querySelector('[data-panel-kutu-daralt] span') as HTMLElement
    expect(yuvarlak.style.width).toBe('var(--bosluk-22)')
    expect(yuvarlak.style.height).toBe('var(--bosluk-22)')
  })

  it('telefon: Stok tek bilgi kartı köşe 8, öteki özet kutuları köşe 6 (OB-8, OB-9)', async () => {
    genislik(375)
    const { OzetBandi } = await import('./kart-sekmeleri')
    render(<OzetBandi kart={kart()} metin={metin} dil="tr" />)
    const kutular = document.querySelectorAll<HTMLElement>('[data-ozet-kutu]')
    expect(kutular[0]?.style.borderRadius).toBe('var(--radius-kart)')
    expect(kutular[1]?.style.borderRadius).toBe('var(--radius-dugme)')
  })

  it('telefon (Tasarım #3929 madde 4): Stok kartı ayrı blok (şablon `data-bk38`), altındaki üçlü satırla arası sütun aralığı 20 (`--kayit-bolum-ara`); kutular arası 8 kalır', async () => {
    genislik(375)
    const { OzetBandi } = await import('./kart-sekmeleri')
    render(<OzetBandi kart={kart()} metin={metin} dil="tr" />)
    const kok = document.querySelector('[data-kayit-ozet]') as HTMLElement
    expect(kok.style.flexDirection).toBe('column')
    expect(kok.style.gap).toBe('var(--kayit-bolum-ara, var(--bosluk-20))')
    const [stok, oteki] = Array.from(kok.children) as HTMLElement[]
    expect(stok?.querySelectorAll('[data-ozet-kutu]')).toHaveLength(1)
    expect(stok?.textContent).toContain('Stok')
    expect(oteki?.querySelectorAll('[data-ozet-kutu]')).toHaveLength(4)
    expect(oteki?.style.gap).toBe('var(--bosluk-8)')
    // Şablon 375 (Tasarım tur 3): Stok etiketi satır yüksekliği 1,4 (14 × 1,4 = 19,6); "KDV hariç · dahil" alt satırı 13 px (--size-caption)
    expect((stok?.querySelector('[data-ozet-kutu] > span') as HTMLElement).style.lineHeight).toBe('1.4')
    const altSatir = Array.from(oteki?.querySelectorAll('[data-ozet-kutu] > span') ?? []).find((s) => (s.textContent ?? '').startsWith('KDV hariç')) as HTMLElement | undefined
    expect(altSatir?.style.fontSize).toBe('var(--size-caption)')
    cleanup()
    genislik(1024)
    render(<OzetBandi kart={kart()} metin={metin} dil="tr" />)
    const masa = document.querySelector('[data-kayit-ozet]') as HTMLElement
    expect(masa.style.flexDirection).toBe('')
    expect(masa.style.gap).toBe('var(--bosluk-8)')
    expect(masa.querySelectorAll(':scope > [data-ozet-kutu]')).toHaveLength(5)
  })
})

describe('URN-404 2/5 Genel sekmesi gövdesi (TASARIM listesi bölüm 1: G-1..G-53, GM, GY; 9.2)', () => {
  const stil = (el: Element | null): string => el?.getAttribute('style') ?? ''
  const bolum = (ad: string): HTMLElement => document.querySelector(`section[aria-label="${ad}"]`) as HTMLElement
  const sira = (a: Element, b: Element): boolean => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  const alan = (ad: string): HTMLElement => document.querySelector(`[data-alan="${ad}"]`) as HTMLElement

  it('Temel bilgiler: Seri tam satır, Model adı + Model kodu iki sütunlu ızgarada (aralık 16); EN ad ve Durum şablon alanlarının ALTINDA ek satır', () => {
    ciz(kart())
    const kartEl = bolum('Temel bilgiler')
    const izgara = alan('ad_tr').parentElement as HTMLElement
    expect(stil(izgara)).toContain('repeat(auto-fit, minmax(min(100%, var(--kolon-dar)), 1fr))')
    expect(izgara.style.gap).toBe('var(--bosluk-16)')
    expect(alan('model_kodu').parentElement).toBe(izgara)
    const ek = kartEl.querySelector('[data-ek-satir]') as HTMLElement
    expect(alan('ad_en').parentElement).toBe(ek)
    expect(alan('durum').parentElement).toBe(ek)
    expect(sira(alan('aile_id'), izgara)).toBe(true)
    expect(sira(izgara, ek)).toBe(true)
    expect((alan('aile_id').parentElement as HTMLElement).style.gap).toBe('var(--bosluk-16)')
    expect(alan('ad_tr').querySelector('label')?.textContent).toContain('Model adı')
    expect(alan('ad_tr').querySelector('label')?.textContent).not.toContain('· TR')
    expect(alan('ad_en').querySelector('label')?.textContent).toContain('Model adı · İngilizce')
  })

  it('yeni ürün: Model adı + Model kodu aynı ızgarada; kod açıklaması şablon metni (G-8); "+ Yeni seri/marka" ayrı satır DEĞİL, Seri seçicisinin ilk seçeneği; "Satırda görünecek kod" yok', () => {
    ciz(null)
    const izgara = alan('ad_tr').parentElement as HTMLElement
    expect(alan('sku').parentElement).toBe(izgara)
    expect(alan('sku').textContent).toContain('Benzersiz olmalı. Excel aktarımında satırı bu kod eşler.')
    expect(sira(alan('aile_id'), izgara)).toBe(true)
    // F10: şablonda (PanelUrun.dc.html:19-25) yeni ürün Genel yalnız Seri · Model adı · Model kodu çizer; "Model adı · İngilizce" ve "Durum" veri yolu alanlarıdır, yeni üründe çizilmez
    // (EN ad isteğe bağlı, Durum "taslak" gelir; kayıtlı üründe ek satırda kalır).
    expect(document.querySelector('[data-ek-satir]')).toBeNull()
    expect(alan('ad_en')).toBeNull()
    expect(alan('durum')).toBeNull()
    expect(document.querySelector('[data-yeni-seri-marka]')).toBeNull()
    expect(document.body.textContent).not.toContain('Satırda görünecek kod')
  })

  it('yeni ürün (Tasarım #3929 madde b): şablonda olmayan "Kısa tanıtım · İngilizce" çizilmez (16 giriş); kayıtlı üründe veri yolu olarak kalır', () => {
    ciz(null)
    expect(alan('kisa_aciklama_en')).toBeNull()
    expect(alan('kisa_aciklama_tr')).not.toBeNull()
    expect(alan('ekstra')).not.toBeNull()
    cleanup()
    ciz(kart())
    expect(alan('kisa_aciklama_en')).not.toBeNull()
  })

  it('Ürün tipi: Ürün tipi, Faturalama ve not TEK sarılan satırda, hizası alta; kutular --ayar-kontrol, not esner ve alt boşluğu 12 (G-12..G-17)', () => {
    ciz(kart())
    const satir = bolum('Ürün tipi').querySelector('[data-alan-kapali]')?.parentElement?.parentElement as HTMLElement
    expect(satir.style.flexWrap).toBe('wrap')
    expect(satir.style.alignItems).toBe('flex-end')
    expect(satir.style.gap).toBe('var(--bosluk-8) var(--bosluk-20)')
    expect(satir.querySelectorAll('[data-alan-kapali]')).toHaveLength(2)
    const kutular = [...satir.children].slice(0, 2)
    for (const k of kutular) expect(stil(k)).toContain('--ayar-kontrol')
    const not = satir.querySelector('p') as HTMLElement
    expect(not.textContent).toBe('Sevk edilir; irsaliyeye girer.')
    expect(not.style.paddingBottom).toBe('var(--bosluk-12)')
    expect(sira(kutular[1] as Element, not)).toBe(true)
  })

  it('Lojistik: şablon ızgarası (auto-fill, max(min(100%,180), (100% - 3*16)/4)), aralık --form-aralik × 16, hizası alta; dokuz alan şablon sırasıyla (9.2)', () => {
    ciz(kart())
    const izgara = bolum('Lojistik').querySelector('[data-alan-kapali]')?.parentElement as HTMLElement
    expect(stil(izgara)).toContain('repeat(auto-fill, minmax(max(min(100%, calc(var(--kolon-kutu) + var(--bosluk-20))), calc((100% - 3 * var(--bosluk-16)) / 4)), 1fr))')
    expect(izgara.style.gap).toBe('var(--form-aralik) var(--bosluk-16)')
    expect(izgara.style.alignItems).toBe('end')
    const etiketler = [...izgara.querySelectorAll('[data-alan-kapali]')].map((k) => k.querySelector('label')?.textContent ?? k.querySelector('select')?.getAttribute('aria-label') ?? '')
    const beklenen = ['Satış birimi', 'GTİP', 'Menşei', 'Ağırlık', 'En', 'Boy', 'Yükseklik', 'Koli içi', 'Barkod']
    expect(etiketler).toHaveLength(9)
    beklenen.forEach((ad, i) => expect(etiketler[i], ad).toContain(ad))
  })

  it('Açıklama: Kısa tanıtım, Öne çıkanlar ("Her satır bir madde."), EN kısa tanıtım ek satır en sonda; kart içi aralık 16 (G-48..G-53)', () => {
    ciz(kart())
    const kisa = alan('kisa_aciklama_tr')
    const madde = alan('ekstra')
    const en = alan('kisa_aciklama_en')
    expect(kisa.querySelector('label')?.textContent).toContain('Kısa tanıtım')
    expect(kisa.querySelector('label')?.textContent).not.toContain('· TR')
    expect(madde.textContent).toContain('Her satır bir madde.')
    expect(sira(kisa, madde)).toBe(true)
    expect(sira(madde, en)).toBe(true)
    expect(en.querySelector('label')?.textContent).toContain('Kısa tanıtım · İngilizce')
    expect((kisa.parentElement as HTMLElement).style.gap).toBe('var(--bosluk-16)')
    expect(bolum('Açıklama').textContent).not.toContain('Her satıra bir madde yazın')
  })

  it('merkezi katalog ürünü (GM): not + Seri, Tür, Marka özeti; Ürün tipi ve Lojistik aynı bölümler', () => {
    ciz(kart({ kaynak: 'unopim', markaAd: 'AVenS' }), {}, { kaynak: 'unopim' })
    expect(bolum('Temel bilgiler').textContent).toContain('VentHub kataloğundan gelir')
    expect([...document.querySelectorAll('[data-ozet-liste] [data-alan]')].map((e) => e.getAttribute('data-alan'))).toEqual(['aile_id', 'tur', 'marka'])
    expect(document.querySelector('[data-alan="ad_tr"]')).toBeNull()
    expect(bolum('Ürün tipi')).toBeTruthy()
    expect(bolum('Lojistik')).toBeTruthy()
  })

  it('yeni üründe komut şeridi: Kaydet ve Föyden doldur (PDF) çizilir (karar 5)', () => {
    ciz(null)
    const satir = document.querySelector('[data-kart-eylemler]') as HTMLElement
    expect(within(satir).getByText('Föyden doldur (PDF)')).toBeTruthy()
    expect(within(satir).getByRole('button', { name: 'Kaydet' })).toBeTruthy()
  })
})

describe('URN-404 yeni ürün: şablonla yan yana ölçüm farkları (1604/1366/1351 aynı)', () => {
  const genislik = (w: number): void => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
  }
  afterEach(() => genislik(1024))
  const stil = (el: Element | null): string => el?.getAttribute('style') ?? ''
  const YENI_KONUM = [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Yeni ürün' }]

  it('(1) yeni üründe sağ sütun için boş sütun AYRILMAZ: içerik kartı tam genişlikte tek sütundur; kayıtlı üründe 280 px sağ sütun aynen kalır', () => {
    genislik(1366)
    ciz(null, { konum: YENI_KONUM })
    const duzen = document.querySelector('[data-kart-duzen]') as HTMLElement
    expect(duzen.style.gridTemplateColumns).toBe('minmax(0, 1fr)')
    expect(document.querySelector('[data-kart-sag-sutun]')).toBeNull()
    cleanup()
    ciz(kart())
    expect((document.querySelector('[data-kart-duzen]') as HTMLElement).style.gridTemplateColumns).toBe('minmax(0, 1fr) var(--sutun-yan, 280px)')
    expect(document.querySelector('[data-kart-sag-sutun]')).not.toBeNull()
  })

  it('(2) başlık: yeni üründe "Ürünler /" eğik çizgili kırıntı + "Yeni ürün" başlığı; ayraç bağlantının adına girmez; kayıtlı üründe de ayraç var (F11)', () => {
    ciz(null, { baslik: 'Yeni ürün', konum: YENI_KONUM })
    const nav = document.querySelector('nav[aria-label]') as HTMLElement
    expect(nav.textContent).toContain('Ürünler /')
    expect(nav.querySelector('[data-kirinti-ayrac]')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('link', { name: 'Ürünler' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yeni ürün')
    cleanup()
    ciz(kart(), { konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Lineo', href: '/tr/panel/urunler?seri=1' }, { ad: 'Fan 1' }] })
    expect(document.querySelector('[data-kirinti-ayrac]')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('link', { name: 'Lineo' })).toBeTruthy()
  })

  it('(2) açıklama: yeni üründe iki sütunu birden kaplar (kırıntı sütununa girintilenmez), 68ch ile sınırlı', () => {
    ciz(null, { konum: YENI_KONUM })
    const alt = document.querySelector('[data-kart-alt]') as HTMLElement
    expect([alt.style.gridColumn, alt.style.maxWidth]).toEqual(['1 / -1', '68ch'])
    // Şablon PanelShell `altAyri` paragrafı lineHeight 1,55 (bundle.js:49006; 13 px × 1,55 = 20,15, iki satır 40,3); kayıtlıda F1 1,43 kalır.
    expect(alt.style.lineHeight).toBe('1.55')
  })

  it('(3) komut satırı: yeni üründe 12 px aşağıda başlar ve altında tam genişlikte ince çizgi vardır; kayıtlıda çizgi yok (O-55)', () => {
    ciz(null, { konum: YENI_KONUM })
    const serit = document.querySelector('[data-kart-eylemler]') as HTMLElement
    // Şablon kutusu 40,8 = üst dolgu 4 + 36 satır + 0,8 çizgi (Tasarım #3929 yeniden ölçüm madde 3): kayıtlı şeritle aynı 4/0 dolgu, satır en az 36.
    expect(stil(serit)).toContain('padding: var(--bosluk-4) 0 0')
    expect(stil(serit)).not.toContain('var(--bosluk-16)')
    // Tasarım ölçümü: şerit 40,8 px (border-box minHeight dolgu 4'ü içerdiğinden 36 + 4).
    expect(serit.style.minHeight).toBe('calc(var(--kontrol-36) + var(--bosluk-4))')
    expect(stil(serit)).toContain('border-bottom: var(--cizgi-ince) solid hsl(var(--border-hairline))')
    expect(serit.style.gridColumn).toBe('1 / -1')
    cleanup()
    ciz(kart(), { konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Fan 1' }] })
    expect(stil(document.querySelector('[data-kart-eylemler]'))).toContain('border-bottom')
  })

  it('(3) Kaydet yeni üründe değişiklik yokken PASİF ve ✓ simgeli, ilk girdiyle etkin olur (turuncu, simgesiz); seri yoksa girdi olsa da pasif', () => {
    ciz(null, { konum: YENI_KONUM })
    const satir = document.querySelector('[data-kart-eylemler]') as HTMLElement
    const kaydet = within(satir).getByRole('button', { name: 'Kaydet' }) as HTMLButtonElement
    expect(kaydet.disabled).toBe(true)
    expect(kaydet.style.opacity).toBe('0.45')
    expect(kaydet.querySelector('svg path')?.getAttribute('d')).toBe('M3 8.5l3.2 3.2L13 4.8')
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 9' } })
    const acik = within(satir).getByRole('button', { name: 'Kaydet' }) as HTMLButtonElement
    expect(acik.disabled).toBe(false)
    expect(acik.querySelector('svg')).toBeNull()
    cleanup()
    ciz(null, { konum: YENI_KONUM }, { seriler: [], seriDurumu: 'olculemedi' })
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 9' } })
    expect((within(document.querySelector('[data-kart-eylemler]') as HTMLElement).getByRole('button', { name: 'Kaydet' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('(3) Föyden doldur simgesi indirme okudur (belge değil)', () => {
    ciz(null, { konum: YENI_KONUM })
    const simge = within(document.querySelector('[data-kart-eylemler]') as HTMLElement).getByText('Föyden doldur (PDF)').closest('button')?.querySelector('svg')
    expect(simge?.querySelector('path')?.getAttribute('d')).toBe('M8 2.2v7.6M4.8 6.8L8 10l3.2-3.2')
  })

  it('(3) sekme şeridinin alt çizgisi kartın tam genişliğine uzanır (kap alt kenarında hairline arka plan)', () => {
    ciz(null, { konum: YENI_KONUM })
    const serit = document.querySelector('[data-urun-sekme]') as HTMLElement
    expect(stil(serit)).toContain('linear-gradient(hsl(var(--border-hairline)), hsl(var(--border-hairline)))')
    expect(stil(serit)).toContain('background-position: center bottom')
    expect(stil(serit)).toContain('background-size: 100% var(--cizgi-ince)')
    expect(stil(serit)).toContain('background-repeat: no-repeat')
  })

  it('(4) Genel: yeni üründe Ürün tipi "Mamul", Faturalama "Teslim edilen miktar", Satış birimi "adet" ÖNDEN dolu; GTİP, Menşei, Barkod yer tutucuları şablondaki gibi', () => {
    ciz(null, { konum: YENI_KONUM })
    // Kapalı alanlar sırayla: tip bölümünde [Ürün tipi, Faturalama]; lojistikte [Satış birimi, GTİP, Menşei, Ağırlık, En, Boy, Yükseklik, Koli içi, Barkod] (yardım düğmeleri etiketle karışmasın diye sıradan okunur).
    const kutular = (bolum: string): HTMLInputElement[] => [...document.querySelectorAll<HTMLInputElement>(`[data-bolum="${bolum}"] [data-alan-kapali] input, [data-bolum="${bolum}"] [data-alan-kapali] select`)]
    const tip = kutular('tip')
    const loj = kutular('lojistik')
    expect(tip.map((k) => k.value)).toEqual(['Mamul', 'Teslim edilen miktar'])
    expect(loj[0]?.value).toBe('adet')
    expect([loj[1]?.getAttribute('placeholder'), loj[2]?.getAttribute('placeholder'), loj[8]?.getAttribute('placeholder')]).toEqual(['8414.59', 'Ör. Türkiye', '8690000000000'])
    expect(loj.map((k) => k.value).slice(1)).toEqual(['', '', '', '', '', '', '', ''])
    for (const k of [...tip, ...loj]) expect(k.disabled).toBe(true)
    // F3 (şablon SelectField): Ürün tipi, Faturalama ve Satış birimi pasif SEÇİCİ, ok simgesi çizili (#4044).
    const secicilar = [tip[0], tip[1], loj[0]]
    for (const s of secicilar) {
      expect(s?.tagName).toBe('SELECT')
      expect(s?.parentElement?.querySelector('svg')).toBeTruthy()
    }
  })

  it('(4) kayıtlı üründe Ürün tipi, Faturalama ve Satış birimi DEĞER UYDURULMAZ (okuma yolu yok): boş kalır; yer tutucular yine görünür', () => {
    ciz(kart())
    const kutular = (bolum: string): HTMLInputElement[] => [...document.querySelectorAll<HTMLInputElement>(`[data-bolum="${bolum}"] [data-alan-kapali] input, [data-bolum="${bolum}"] [data-alan-kapali] select`)]
    expect(kutular('tip').map((k) => k.value)).toEqual(['', ''])
    // OPS 28 Aralık (1604 yan yana): boş seçici kutuda "Henüz açık değil" okunur; boş gri kutu kalmaz.
    for (const s of [...kutular('tip'), kutular('lojistik')[0]]) expect(s?.tagName === 'SELECT' ? s.textContent : '').toContain('Henüz açık değil')
    expect(kutular('lojistik').map((k) => k.value)).toEqual(['', '', '', '', '', '', '', '', ''])
    expect(kutular('lojistik')[1]?.getAttribute('placeholder')).toBe('8414.59')
    expect(document.querySelector('[data-olcum-ek]')).toBeNull()
  })

  it('(5) Görseller ve belgeler: boş görsel listesi ve belge kabı şablondaki gibi yer tutar (kart akışına 12 + 12 px), erişilebilirlik ağacında yok; okunan fotoğrafta boş yer tutucu çizilmez', () => {
    render(<GorselSekmesi metin={metin} dil="tr" />)
    const bos = document.querySelector('[data-gorsel-bos]') as HTMLElement
    expect(bos.tagName).toBe('OL')
    expect(bos.getAttribute('aria-hidden')).toBe('true')
    expect(bos.children).toHaveLength(0)
    expect(document.querySelector('[data-belge-bos]')?.getAttribute('aria-hidden')).toBe('true')
    // Belgeler başlığına dek: Görseller kartında FileField + boş liste (aynı kapta, aralık 12).
    const kap = bos.parentElement as HTMLElement
    expect(kap.style.gap).toBe('var(--bosluk-12)')
    cleanup()
    const g = { adres: 'https://medya.venthub.com.tr/model/fan-1.jpg', altTr: 'Fan 1', altEn: null }
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" gorsel={{ durum: 'tamam', gorseller: [g] }} />)
    expect(document.querySelector('[data-gorsel-bos]')).toBeNull()
    expect(document.querySelector('[data-gorsel-liste]')).not.toBeNull()
  })

  const KATALOG = { kimlik: 'ariett', ad: 'Ariett', pdf: 'https://katalog.venthub.com.tr/vortice/Doc%20x.pdf', boy: 10.6, sayfa: 112, pdfDil: 'en' as const }

  it('(6) URN-423 C Belgeler: okunan katalog satırı ad (PDF bağlantısı), tür, sayfa, dil ve boyla çizilir; Kaldır pasif bildirimdir; boş yer tutucu çizilmez', () => {
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" belge={{ durum: 'tamam', katalog: KATALOG }} />)
    expect(document.querySelector('[data-belge-bos]')).toBeNull()
    const satir = document.querySelector('[data-belge-satiri="ariett"]') as HTMLElement
    const baglanti = satir.querySelector('a') as HTMLAnchorElement
    expect(baglanti.textContent).toBe('Ariett')
    expect(baglanti.getAttribute('href')).toBe(KATALOG.pdf)
    expect(baglanti.getAttribute('target')).toBe('_blank')
    expect(baglanti.getAttribute('rel')).toBe('noopener noreferrer')
    expect(satir.querySelector('[data-belge-ayrinti]')?.textContent).toBe('Kataloglar · 112 sayfa · İngilizce · 10,6 MB')
    expect(within(satir).getByRole('button', { name: 'Kaldır' })).not.toBeNull()
    cleanup()
    render(<GorselSekmesi metin={urunKartiMetniDilden('en')} dil="en" ad="Fan" belge={{ durum: 'tamam', katalog: KATALOG }} />)
    expect(document.querySelector('[data-belge-ayrinti]')?.textContent).toBe('Catalogs · 112 pages · 10.6 MB')
  })

  it('(7) URN-423 C Belgeler: dizinde olmayan parça (sayfa, boy) çizilmez, uydurulmaz; belge yok ≠ okunamadı ≠ yetkisiz', () => {
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" belge={{ durum: 'tamam', katalog: { ...KATALOG, boy: null, sayfa: null, pdfDil: 'tr' } }} />)
    expect(document.querySelector('[data-belge-ayrinti]')?.textContent).toBe('Kataloglar')
    cleanup()
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" belge={{ durum: 'bos' }} />)
    expect(document.querySelector('[data-belge-bos]')).not.toBeNull()
    expect(document.querySelector('[data-belge-hata]')).toBeNull()
    cleanup()
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" belge={{ durum: 'olculemedi' }} />)
    expect(document.querySelector('[data-belge-hata="olculemedi"]')?.textContent).toContain('Belge yok demek değil')
    expect(document.querySelector('[data-belge-bos]')).toBeNull()
    cleanup()
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" belge={{ durum: 'yetkisiz' }} />)
    expect(document.querySelector('[data-belge-hata="yetkisiz"]')).not.toBeNull()
  })

  it('(8) URN-423 C Belgeler: merkezi ürün özeti okunan belge sayısını yazar (1 belge); belge yoksa 0', () => {
    render(<GorselSekmesi metin={metin} dil="tr" ad="Fan" merkezi belge={{ durum: 'tamam', katalog: KATALOG }} gorsel={{ durum: 'tamam', gorseller: [{ adres: 'https://medya.venthub.com.tr/a.jpg', altTr: null, altEn: null }] }} />)
    expect(document.querySelector('[data-gorsel-ozet]')?.textContent).toBe('1 fotoğraf · 1 belge')
  })
})

describe('URN-404 yan yana ölçüm kalan farklar (F1, F2, F6, F7)', () => {
  it('F4: yeni üründe Seri alanı yazılabilir (aranır combobox, ortak SelectField), prototipte de yazılabilir alan + ok', () => {
    ciz(null)
    const seri = screen.getAllByRole('combobox').find((e) => e.getAttribute('aria-label') === 'Seri')
    expect(seri).toBeDefined()
    expect(seri?.tagName).toBe('INPUT')
  })

  const genislik = (w: number): void => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
  }
  afterEach(() => genislik(1024))
  const sozluk = kartSozluguKur({
    gruplar: [{ kod: 'performans', etiketTr: 'Performans', etiketEn: 'Performance', sira: 1, yayinda: true }],
    ozellikler: [{ anahtar: 'debi', etiketTr: 'Hava debisi', etiketEn: 'Airflow', grup: 'performans', birim: 'm3/h', sira: 1, yayinda: true }],
    turler: [],
  })

  it('F1: açıklama satır yüksekliği 1,43 (iki satır 40 px), üst boşluk 6; 375te açıklama kırpılmaz, tam metin sarılır', () => {
    ciz(kart())
    const alt = document.querySelector('[data-kart-alt]') as HTMLElement
    expect(alt.style.lineHeight).toBe('normal')
    expect(alt.getAttribute('style')).toContain('margin: var(--bosluk-4) 0')
    cleanup()
    genislik(375)
    ciz(kart())
    const dar = document.querySelector('[data-alt]') as HTMLElement
    // Tasarım 375 ölçümü (28 Ara, f65841030): kayıtlı üründe alt yazı TEK satır, kesik (w178, 36 px sıra); önceki "tam metin sarılır" satırı geçersiz.
    expect(dar.style.whiteSpace).toBe('nowrap')
    expect(dar.style.textOverflow).toBe('ellipsis')
    expect(dar.style.overflow).toBe('hidden')
    expect(dar.style.lineHeight).toBe('normal')
  })

  it('F2: Genel sekmesi bölümlerinde başlık ile kart arası 14 (Temel bilgiler, Ürün tipi, Lojistik, Açıklama)', () => {
    ciz(kart())
    for (const b of ['tip', 'lojistik']) expect((document.querySelector(`[data-bolum="${b}"]`) as HTMLElement).style.gap, b).toBe('var(--bosluk-14)')
    const hepsi = ['Temel bilgiler', 'Açıklama'].map((ad) => document.querySelector(`section[aria-label="${ad}"]`) as HTMLElement)
    for (const s of hepsi) expect(s.style.gap).toBe('var(--bosluk-14)')
  })

  it('F6: "+ Özellik ekle" prototipteki gibi çerçeveli kutu düğme (DS sade; panelde 36 px yükseklik tokenı), metin bağlantısı değil', () => {
    ciz(kart(), {}, { sozluk })
    sekme('Teknik')
    const d = within(document.querySelector('[data-bolum="ek-ozellik"]') as HTMLElement).getByRole('button', { name: '+ Özellik ekle' })
    // Şablon: Button tur="sade" (PanelUrun.dc.html ozEkle); boyu `--dugme-boy-sade` (panel.css: 36) verir, çağıran boy ezmez.
    expect(d.style.minHeight).toBe('var(--dugme-boy-sade, 44px)')
    expect(d.style.textDecoration).toBe('none')
    expect(d.getAttribute('style')).toContain('1px solid')
    fireEvent.click(d)
    expect(tostGoster).toHaveBeenCalledWith({ metin: HAD })
  })

  it('F12: merkezi katalog ürününde Temel bilgiler notu satır yüksekliği 1,5 ve listeye 16 uzaklıkta (şablon Card içi gap 16; başlık ile not 14 + 2)', () => {
    ciz(kart({ kaynak: 'unopim' }), {}, { kaynak: 'unopim' })
    const not = document.querySelector('[data-bolum="temel-merkezi"] [data-not="merkezi"]') as HTMLElement
    expect(not.style.lineHeight).toBe('1.5')
    expect(not.getAttribute('style')).toContain('margin: 0 0 var(--bosluk-2)')
  })

  it('F9: sekme şeridi (tablist) kartın tam genişliğindedir: şablon Segmented `style: { width: 100% }` (yeni ürün 1522 ↔ 599,7)', () => {
    ciz(null)
    const serit = document.querySelector('[data-urun-sekme]') as HTMLElement
    expect(within(serit).getByRole('tablist').style.width).toBe('100%')
    cleanup()
    ciz(kart())
    expect(within(document.querySelector('[data-urun-sekme]') as HTMLElement).getByRole('tablist').style.width).toBe('100%')
  })

  it('F7: YENİ üründe Ürün ağacı ve Geçmiş prototipin boş metnini yazar; kayıtlı üründe "Henüz açık değil" kalır (okuma yolu yok, URN-423)', () => {
    render(<AgacSekmesi metin={metin} dil="tr" yeni />)
    expect(screen.getByText('Bileşen yok. Bu ürün set değilse boş kalır.')).toBeTruthy()
    expect(document.querySelector('p[data-henuz-acik]')).toBeNull()
    cleanup()
    render(<GecmisSekmesi metin={metin} yeni />)
    expect(screen.getByRole('status').textContent).toBe('Bu ürün kartında henüz kayıtlı değişiklik yok.')
    cleanup()
    render(<AgacSekmesi metin={metin} dil="tr" />)
    expect(document.querySelector('p[data-henuz-acik]')?.textContent).toBe(HAD)
    expect(screen.queryByText(/Bileşen yok/)).toBeNull()
    cleanup()
    render(<GecmisSekmesi metin={metin} />)
    expect(screen.getByRole('status').textContent).toBe(HAD)
  })
})
