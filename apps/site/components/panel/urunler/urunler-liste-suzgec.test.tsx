import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { agacCoz, type KategoriAgaci } from '@/lib/panel/urunler/agac'
import type { UrunSatiri } from '@/lib/panel/urunler/tipler'

import { URUN_ONEKLERI, URUN_TUM_ANAHTARLAR, type UrunMetni } from './metin'
import { UrunlerListe } from './urunler-liste'

const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => yonlendir, usePathname: () => '/tr/panel/urunler' }))

const G1 = '11111111-1111-4111-8111-111111111111'
const G2 = '22222222-2222-4222-8222-222222222222'
const T1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const T2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
const M1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'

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

function ciz(ek: { agac?: KategoriAgaci | null; sorgu?: string; satirlar?: UrunSatiri[] } = {}) {
  return render(
    <UrunlerListe
      durum="tamam"
      satirlar={ek.satirlar ?? [satir()]}
      toplam={1}
      sayfa={1}
      boyut={50}
      sorgu={ek.sorgu ?? ''}
      seriler={[]}
      seriDurumu="tamam"
      dil="tr"
      metin={metin('tr')}
      agac={ek.agac}
    />,
  )
}

const blok = (baslik: string): HTMLElement => {
  const b = screen.getAllByRole('region', { name: baslik })[0]
  if (b === undefined) throw new Error(`blok yok: ${baslik}`)
  return b
}

afterEach(() => {
  cleanup()
  yonlendir.replace.mockClear()
})

describe('Ürünler listesi: Grup, Tür, Marka, Stok blokları (ALT-442 A3 hazırlığı)', () => {
  it('ağaç verilmediyse bugünkü ekran: dört blokta yalnız devre dışı "Henüz açık değil"', () => {
    ciz()
    for (const ad of ['Grup', 'Tür', 'Marka', 'Stok']) {
      const dugmeler = within(blok(ad)).getAllByRole('button')
      expect(dugmeler).toHaveLength(1)
      expect(dugmeler[0]?.textContent).toContain('Henüz açık değil')
      expect(dugmeler[0]?.getAttribute('aria-disabled')).toBe('true')
    }
  })

  it('ağaç verilince seçenekler model sayısıyla çizilir', () => {
    ciz({ agac })
    const grup = within(blok('Grup'))
    expect(grup.getByRole('button', { name: /Havalandırma/ }).textContent).toContain('5')
    expect(grup.getByRole('button', { name: /Hidrolik/ }).textContent).toContain('2')
    expect(within(blok('Stok')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Hepsi', 'Stokta var', 'Stokta yok'])
  })

  it('bir grup seçmek adresi yazar: lk-s-grup, sayfa 1, seviye gibi lk- dışı parametreler kalır', () => {
    ciz({ agac, sorgu: 'kip=site&lk-p=3&lk-s-durum=yayinda' })
    fireEvent.click(within(blok('Grup')).getByRole('button', { name: /Havalandırma/ }))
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
    fireEvent.click(within(blok('Grup')).getByRole('button', { name: /Hidrolik/ }))
    const q = new URLSearchParams(String(yonlendir.replace.mock.calls[0]?.[0]).split('?')[1])
    expect(q.get('lk-s-grup')).toBe(G2)
    expect(q.has('lk-s-tur')).toBe(false)
  })

  it('stok seçimi lk-s-stok yazar; "Hepsi" siler; yol yalın kalır', () => {
    ciz({ agac, sorgu: 'lk-s-stok=var' })
    fireEvent.click(within(blok('Stok')).getByRole('button', { name: 'Hepsi' }))
    expect(String(yonlendir.replace.mock.calls[0]?.[0])).toBe('/tr/panel/urunler')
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
