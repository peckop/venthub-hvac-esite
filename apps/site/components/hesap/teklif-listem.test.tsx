import { cleanup, configure, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import { listeDeposu } from '@/lib/teklif/liste-deposu'

import { hesapMetniDilden } from './dilden-metin'
import { TeklifListem, type TeklifListemProps } from './teklif-listem'

/**
 * Hesabım "Teklif listem" sekmesi (TSR-199, HT-9, HT-10): liste yalnız bu tarayıcıdadır (`vh-liste`), istemci ucunda okunur.
 * Boş: "Teklif listeniz boş" + "Ürün gruplarına git"; dolu: satırlar (görsel, ad, "N adet") ve "Teklif formuna geç". Genel bakışta en çok
 * 3 satır ve "Tümünü gör" (önizleme). Beklenen DAVRANIŞ şartnameden elle yazılmıştır; satırlar gerçek depodan (jsdom localStorage) gelir.
 */

vi.setConfig({ testTimeout: 30_000 })
configure({ asyncUtilTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

function props(ek: Partial<TeklifListemProps> = {}): TeklifListemProps {
  return { metin, dil: 'tr', urunlerHref: '/tr/urunler', teklifIsteHref: '/tr/teklif-iste', onizleme: false, ...ek }
}

const URUN = (sku: string, ad: string, yol?: string) => ({
  sku,
  adlar: { tr: ad, en: `${ad} EN` },
  ...(yol === undefined ? {} : { adresler: { tr: `/tr/${yol}`, en: `/en/${yol}` } }),
})

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('TeklifListem · boş liste (HT-9)', () => {
  it('boş kart: başlık, açıklama ve "Ürün gruplarına git"; "Teklif formuna geç" YOK', () => {
    render(<TeklifListem {...props()} />)
    expect(screen.getByRole('heading', { level: 2, name: T('hs.teklif-bos') })).toBeTruthy()
    expect(screen.getByText(T('hs.teklif-bos-ac'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('hs.gruplara') }).getAttribute('href')).toBe('/tr/urunler')
    expect(screen.queryByRole('link', { name: T('hs.teklif-gonder') })).toBeNull()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('ürün grupları adresi yoksa bağlantı çizilmez, kart yine görünür', () => {
    render(<TeklifListem {...props({ urunlerHref: null })} />)
    expect(screen.getByRole('heading', { level: 2, name: T('hs.teklif-bos') })).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('depo okunamıyorsa (engelli depolama) sayfa çökmez, liste boş sayılır', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    render(<TeklifListem {...props()} />)
    expect(screen.getByRole('heading', { level: 2, name: T('hs.teklif-bos') })).toBeTruthy()
  })

  it('axe: boş durumda ihlal yok', async () => {
    const { container } = render(<TeklifListem {...props()} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('TeklifListem · dolu liste (HT-9, HT-10)', () => {
  beforeEach(() => {
    const depo = listeDeposu()
    depo.ekle(URUN('VRT-1', 'CA 150 MD', 'urun-1'))
    depo.ekle(URUN('VRT-2', 'CA 125 MD'))
    depo.adetYaz('VRT-1', 3)
  })

  it('her kalem bir satır: ad, "N adet"; adresi olan kalem ürün sayfasına bağlanır, olmayan düz yazıdır', () => {
    render(<TeklifListem {...props()} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    const bagli = screen.getByRole('link', { name: /CA 150 MD/ })
    expect(bagli.getAttribute('href')).toBe('/tr/urun-1')
    expect(bagli.textContent).toContain(T('hs.adet').replace('{n}', '3'))
    expect(screen.queryByRole('link', { name: /CA 125 MD/ })).toBeNull()
    expect(screen.getByText('CA 125 MD')).toBeTruthy()
    expect(screen.getByText(T('hs.adet').replace('{n}', '1'))).toBeTruthy()
  })

  it('boş kart ve "Ürün gruplarına git" çizilmez; "Teklif formuna geç" teklif-iste adresine gider', () => {
    render(<TeklifListem {...props()} />)
    expect(screen.queryByText(T('hs.teklif-bos'))).toBeNull()
    expect(screen.queryByRole('link', { name: T('hs.gruplara') })).toBeNull()
    expect(screen.getByRole('link', { name: T('hs.teklif-gonder') }).getAttribute('href')).toBe('/tr/teklif-iste')
  })

  it('EN: ad o dilin adıdır, adres EN adresidir (başka dilden ad ödünç alınmaz)', () => {
    render(<TeklifListem {...props({ dil: 'en' })} />)
    expect(screen.getByRole('link', { name: /CA 150 MD EN/ }).getAttribute('href')).toBe('/en/urun-1')
  })

  it('ad kaydı olmayan kalemde ürün kodu görünür', () => {
    localStorage.clear()
    listeDeposu().iceAl([{ sku: 'VRT-9', adet: 2 }])
    render(<TeklifListem {...props()} />)
    expect(screen.getByText('VRT-9')).toBeTruthy()
  })

  it('kabuktaki liste paneli listeyi değiştirince (ayrı depo örneği, aynı sekme) ekran güncellenir', () => {
    const kabuk = (urunler: KabukListesi['urunler']): KabukListesi => ({
      urunler,
      ekle: vi.fn(),
      onAdet: vi.fn(),
      onSil: vi.fn(),
      onGeriKoy: vi.fn(),
      onTemizle: vi.fn(),
      onAc: vi.fn(),
      iller: [],
    })
    const sar = (urunler: KabukListesi['urunler']) => (
      <KabukListeBaglam.Provider value={kabuk(urunler)}>
        <TeklifListem {...props()} />
      </KabukListeBaglam.Provider>
    )
    const { rerender } = render(sar([]))
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    // Panel kendi depo örneğiyle yazar, sonra kabuk `urunler` dizisini yeniler.
    listeDeposu().ekle(URUN('VRT-3', 'CA 100 MD'))
    rerender(sar([{ sku: 'VRT-3', ad: 'CA 100 MD', adet: 1 }]))
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })

  it('"Teklif formuna geç" adresi yoksa düğme çizilmez, liste yine görünür', () => {
    render(<TeklifListem {...props({ teklifIsteHref: null })} />)
    expect(screen.queryByRole('link', { name: T('hs.teklif-gonder') })).toBeNull()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('axe: dolu listede ihlal yok', async () => {
    const { container } = render(<TeklifListem {...props()} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('TeklifListem · Genel bakış önizlemesi (HT-9: en çok 3 satır + Tümünü gör)', () => {
  it('3 kalemden fazlası kesilir; "Tümünü gör" teklif sekmesine gider ve "Teklif formuna geç" teklif-iste adresine gider (prototip: dolu blokta düğme her zaman)', () => {
    const depo = listeDeposu()
    for (const n of [1, 2, 3, 4, 5]) depo.ekle(URUN(`VRT-${n}`, `Model ${n}`))
    render(<TeklifListem {...props({ onizleme: true })} />)
    const bolum = screen.getByRole('region', { name: T('hs.teklif-liste') })
    expect(within(bolum).getAllByRole('listitem')).toHaveLength(3)
    expect(within(bolum).getByRole('link', { name: T('hs.tumu') }).getAttribute('href')).toBe('?sekme=teklif')
    expect(within(bolum).getByRole('link', { name: T('hs.teklif-gonder') }).getAttribute('href')).toBe('/tr/teklif-iste')
  })

  it.each([1, 2, 3])('liste %i kalemse "Tümünü gör" ÇİZİLMEZ (yalnız 3\'ten uzunsa), "Teklif formuna geç" çizilir', (n) => {
    const depo = listeDeposu()
    for (let i = 1; i <= n; i++) depo.ekle(URUN(`VRT-${i}`, `Model ${i}`))
    render(<TeklifListem {...props({ onizleme: true })} />)
    const bolum = screen.getByRole('region', { name: T('hs.teklif-liste') })
    expect(within(bolum).getAllByRole('listitem')).toHaveLength(n)
    expect(within(bolum).queryByRole('link', { name: T('hs.tumu') })).toBeNull()
    expect(within(bolum).getByRole('link', { name: T('hs.teklif-gonder') }).getAttribute('href')).toBe('/tr/teklif-iste')
  })

  it('tam 4 kalemde "Tümünü gör" çıkar (sınır: 3\'ten uzun): başlığın SAĞINDA, h2\'nin dışında kardeş öğe; bölüm adı yalnız başlık metni', () => {
    const depo = listeDeposu()
    for (const n of [1, 2, 3, 4]) depo.ekle(URUN(`VRT-${n}`, `Model ${n}`))
    render(<TeklifListem {...props({ onizleme: true })} />)
    const bolum = screen.getByRole('region', { name: T('hs.teklif-liste') }) // ad tam eşleşir: "Teklif listeniz" (bağlantı metni adın içinde DEĞİL)
    const baslik = within(bolum).getByRole('heading', { level: 2, name: T('hs.teklif-liste') })
    const tumu = within(bolum).getByRole('link', { name: T('hs.tumu') })
    expect(baslik.contains(tumu)).toBe(false)
    expect(baslik.textContent).toBe(T('hs.teklif-liste'))
    // Başlık ve bağlantı aynı başlık satırının çocukları; bağlantı başlık bloğundan SONRA gelir (sağda), liste ikisinden sonra.
    const satir = baslik.parentElement?.parentElement as HTMLElement
    expect(satir.contains(tumu)).toBe(true)
    expect(baslik.compareDocumentPosition(tumu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(satir.compareDocumentPosition(bolum.querySelector('ul') as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('önizlemede "Teklif formuna geç" adresi yoksa düğme çizilmez; "Tümünü gör" yine yalnız 3\'ten uzunsa', () => {
    const depo = listeDeposu()
    for (const n of [1, 2]) depo.ekle(URUN(`VRT-${n}`, `Model ${n}`))
    render(<TeklifListem {...props({ onizleme: true, teklifIsteHref: null })} />)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('önizlemede boş kartın açıklaması (hs.teklif-bos-ac) dolu listede çizilmez; sekme başlığının altındaki açıklama sayfada (ALT-400) durur', () => {
    listeDeposu().ekle(URUN('VRT-1', 'Model 1'))
    render(<TeklifListem {...props({ onizleme: true })} />)
    expect(screen.queryByText(T('hs.teklif-bos-ac'))).toBeNull()
  })

  it('axe: önizleme (dolu, 4 kalem) ihlal yok', async () => {
    const depo = listeDeposu()
    for (const n of [1, 2, 3, 4]) depo.ekle(URUN(`VRT-${n}`, `Model ${n}`))
    const { container } = render(<TeklifListem {...props({ onizleme: true })} />)
    expect((await axe(container)).violations).toEqual([])
  })

  it('liste boşsa önizleme de h2 "Teklif listeniz" + h3 boş başlık + açıklama + "Ürün gruplarına git" çizer (prototip A1 satır 6-9); "Tümünü gör" yok', () => {
    render(<TeklifListem {...props({ onizleme: true })} />)
    const bolum = screen.getByRole('region', { name: T('hs.teklif-liste') })
    expect(within(bolum).getByRole('heading', { level: 2, name: T('hs.teklif-liste') })).toBeTruthy()
    expect(within(bolum).getByRole('heading', { level: 3, name: T('hs.teklif-bos') })).toBeTruthy()
    expect(within(bolum).getByText(T('hs.teklif-bos-ac'))).toBeTruthy()
    expect(within(bolum).getByRole('link', { name: T('hs.gruplara') }).getAttribute('href')).toBe('/tr/urunler')
    expect(within(bolum).queryByRole('link', { name: T('hs.tumu') })).toBeNull()
    expect(within(bolum).queryByRole('link', { name: T('hs.teklif-gonder') })).toBeNull()
  })

  it('liste boşken önizlemede ürün grupları adresi yoksa bağlantı çizilmez, blok yine görünür', () => {
    render(<TeklifListem {...props({ onizleme: true, urunlerHref: null })} />)
    expect(screen.getByRole('heading', { level: 3, name: T('hs.teklif-bos') })).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })
})
