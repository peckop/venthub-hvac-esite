import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { agacCoz, type KategoriAgaci } from '@/lib/panel/urunler/agac'
import type { SeriSecenegi, UrunSatiri } from '@/lib/panel/urunler/tipler'

import { URUN_ONEKLERI, URUN_TUM_ANAHTARLAR, type UrunMetni } from './metin'
import { UrunlerListe } from './urunler-liste'

const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => yonlendir, usePathname: () => '/tr/panel/urunler' }))

const G1 = '11111111-1111-4111-8111-111111111111'
const G2 = '22222222-2222-4222-8222-222222222222'
const T1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const T2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
const M1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'
const S1 = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'

const dugum = (id: string, ad: string, n: number, ek: Record<string, unknown> = {}) => ({ id, kod: ad, ad_tr: ad, ad_en: null, sira: 1, model_sayisi: n, markalar: [{ id: M1, ad: 'Vortice', model_sayisi: n }], ...ek })
const agac: KategoriAgaci | null = agacCoz({
  gruplar: [dugum(G1, 'Havalandırma', 5, { turler: [dugum(T1, 'Fan', 5)] }), dugum(G2, 'Hidrolik', 2, { turler: [dugum(T2, 'Pompa', 2)] })],
})

function metin(dil: 'tr' | 'en'): UrunMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const m: Record<string, string> = {}
  for (const a of URUN_TUM_ANAHTARLAR) m[a] = kaynak[a] ?? ''
  for (const [a, d] of Object.entries(kaynak)) if (URUN_ONEKLERI.some((o) => a.startsWith(o))) m[a] = d
  return { ...m, 'pu.henuz-acik-degil': 'Henüz açık değil' }
}

const satir = (ek: Partial<UrunSatiri> = {}): UrunSatiri => ({
  id: 'm1', sku: 'SKU-1', modelKodu: 'VRT-1', adTr: 'Fan 1', adEn: null, aileId: null, aileAdTr: 'Lineo', markaAd: 'Vortice', durum: 'yayinda', teklifModu: false,
  kdvOrani: 20, gorselSayisi: 1, stokAdedi: 4, fiyat: null, ...ek,
})

function ciz(ek: { agac?: KategoriAgaci | null; sorgu?: string; satirlar?: UrunSatiri[]; seriler?: SeriSecenegi[]; ozet?: { toplam: number; gizli: number } } = {}) {
  return render(
    <UrunlerListe
      durum="tamam"
      satirlar={ek.satirlar ?? [satir()]}
      toplam={1}
      sayfa={1}
      boyut={50}
      sorgu={ek.sorgu ?? ''}
      seriler={ek.seriler ?? []}
      seriDurumu="tamam"
      dil="tr"
      metin={metin('tr')}
      agac={ek.agac}
      ozet={ek.ozet}
    />,
  )
}

const ustSatir = (): HTMLElement => document.querySelector('[data-liste-ust-satir]') as HTMLElement

/** Araç çubuğundaki süzgeç düğmeleri (menü açan düğmeler), soldan sağa. */
const suzgecDugmeleri = (): HTMLElement[] =>
  within(ustSatir())
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-haspopup') === 'menu' && b.getAttribute('data-lt-diger') === null)

const dugmeAdi = (b: HTMLElement): string => (b.textContent ?? '').replace('▾', '').trim()

afterEach(() => {
  cleanup()
  yonlendir.replace.mockClear()
  yonlendir.push.mockClear()
})

describe('Ürünler listesi: yedi süzgeç üst çubukta (prototip UR-5)', () => {
  it('sıra: Grup, Tür, Seri, Marka, Durum, Fiyat aralığı, Stok; sol sütunda süzgeç bloğu yok', () => {
    ciz({ seriler: [{ deger: S1, ad: 'Lineo' }] })
    expect(suzgecDugmeleri().map(dugmeAdi)).toEqual(['Grup', 'Tür', 'Seri', 'Marka', 'Durum', 'Fiyat aralığı', 'Stok'])
    const ray = screen.getByRole('complementary', { name: /Süzgeç/ })
    for (const ad of ['Grup', 'Tür', 'Marka', 'Stok', 'Fiyat aralığı', 'Seri', 'Durum']) expect(within(ray).queryByRole('region', { name: ad })).toBeNull()
  })

  it('ağaç yoksa Grup, Tür, Marka, Fiyat aralığı ve Stok yerinde durur; menüleri yalnız "Henüz açık değil", seçilince adres değişmez', () => {
    ciz()
    for (const ad of ['Grup', 'Tür', 'Marka', 'Fiyat aralığı', 'Stok']) {
      const dugme = suzgecDugmeleri().find((b) => dugmeAdi(b) === ad)
      expect(dugme, ad).toBeDefined()
      fireEvent.click(dugme as HTMLElement)
      const ogeler = screen.getAllByRole('menuitem')
      expect(ogeler.map((o) => o.textContent)).toEqual(['Henüz açık değil'])
      fireEvent.click(ogeler[0] as HTMLElement)
    }
    expect(yonlendir.replace).not.toHaveBeenCalled()
  })

  it('ağaç verilince Grup menüsü seçenekleri yazar; seçim lk-s-grup yazar, sayfa 1, lk- dışı parametreler kalır', () => {
    ciz({ agac, sorgu: 'kip=site&lk-p=3&lk-s-durum=yayinda' })
    fireEvent.click(suzgecDugmeleri().find((b) => dugmeAdi(b) === 'Grup') as HTMLElement)
    expect(screen.getAllByRole('menuitem').map((o) => o.textContent)).toEqual(['✓ Tüm gruplar', 'Havalandırma', 'Hidrolik'])
    fireEvent.click(screen.getByRole('menuitem', { name: /Havalandırma/ }))
    expect(yonlendir.replace).toHaveBeenCalledTimes(1)
    const adres = String(yonlendir.replace.mock.calls[0]?.[0])
    const q = new URLSearchParams(adres.split('?')[1])
    expect(adres.startsWith('/tr/panel/urunler?')).toBe(true)
    expect(q.get('lk-s-grup')).toBe(G1)
    expect(q.get('lk-s-durum')).toBe('yayinda')
    expect(q.get('kip')).toBe('site')
    expect(q.has('lk-p')).toBe(false)
  })

  it('grup değişince tür sıfırlanır (başka gruba ait tür adreste kalmaz)', () => {
    ciz({ agac, sorgu: `lk-s-grup=${G1}&lk-s-tur=${T1}` })
    fireEvent.click(suzgecDugmeleri().find((b) => dugmeAdi(b).startsWith('Grup')) as HTMLElement)
    fireEvent.click(screen.getByRole('menuitem', { name: /Hidrolik/ }))
    const q = new URLSearchParams(String(yonlendir.replace.mock.calls[0]?.[0]).split('?')[1])
    expect(q.get('lk-s-grup')).toBe(G2)
    expect(q.has('lk-s-tur')).toBe(false)
  })

  it('seçili süzgeç düğmede "Başlık: değer" olarak görünür', () => {
    ciz({ agac, sorgu: `lk-s-grup=${G1}` })
    expect(suzgecDugmeleri().map(dugmeAdi)[0]).toBe('Grup: Havalandırma')
  })

  it('Seri · Model anahtarı arama ve süzgeçlerle AYNI satırdadır', () => {
    ciz()
    const el = ustSatir()
    expect(within(el).getByRole('tab', { name: 'Model' }).getAttribute('aria-selected')).toBe('true')
    expect(el.querySelector('input[type="search"]')).not.toBeNull()
  })
})

describe('Ürünler listesi: alt durum şeridi', () => {
  it('RPC özet sayılarını vermezse "{n} kayıt" yazar (uydurma sayı yok)', () => {
    ciz()
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('1 kayıt')
  })

  it('özet sayıları verilince "N model · G gizli · süzgeçte B" yazar', () => {
    ciz({ ozet: { toplam: 1306, gizli: 12 } })
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toContain('1306')
  })
})

describe('Ürünler listesi: model adı', () => {
  it('Model hücresindeki ad ürün kartına giden düğmedir', () => {
    ciz()
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /Fan 1/ }))
    expect(yonlendir.push).toHaveBeenCalledTimes(1)
    expect(String(yonlendir.push.mock.calls[0]?.[0])).toContain('SKU-1')
  })
})

describe('Ürünler listesi: Tür, Barkod, Kritik stok, küçük resim hücreleri', () => {
  it('alan yoksa bugünkü "Henüz açık değil" hücreleri ve boş görsel kutusu', () => {
    const { container } = ciz()
    expect(container.querySelector('[data-dt-gorsel-kutu]')).not.toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getAllByText('Henüz açık değil').length).toBeGreaterThan(0)
  })

  it('alan varsa tür adı tabloda yazılır, görsel adresi img olur', () => {
    const { container } = ciz({ satirlar: [satir({ turAdTr: 'Aksiyel Fan', barkod: '869000000001', dusukStokEsigi: 3, gorselUrl: 'https://cdn.ornek.com/a.jpg' })] })
    expect(screen.getAllByText('Aksiyel Fan').length).toBeGreaterThan(0)
    expect(container.querySelector('[data-dt-gorsel-kutu]')).toBeNull()
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.ornek.com/a.jpg')
  })
})
