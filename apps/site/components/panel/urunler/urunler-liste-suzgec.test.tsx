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

function ciz(ek: { agac?: KategoriAgaci | null; sorgu?: string; satirlar?: UrunSatiri[]; turAdlari?: Readonly<Record<string, { tr: string; en: string | null }>>; aileKodlari?: Readonly<Record<string, string>>; durumMetni?: string; dil?: 'tr' | 'en' } = {}) {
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
      dil={ek.dil ?? 'tr'}
      metin={metin(ek.dil ?? 'tr')}
      agac={ek.agac}
      turAdlari={ek.turAdlari}
      aileKodlari={ek.aileKodlari}
      durumMetni={ek.durumMetni}
      seviyeAdresleri={{ seri: '/tr/panel/urunler?seviye=seri', model: '/tr/panel/urunler' }}
    />,
  )
}

/** Araç çubuğu süzgeci (prototip: yedi süzgeç üst çubukta): düğmeyi açar, menü öğelerini (menuitem) döndürür. */
const ac = (baslik: string): HTMLElement[] => {
  const ust = document.querySelector('[data-liste-ust-satir]') as HTMLElement
  fireEvent.click(within(ust).getByRole('button', { name: new RegExp(`^${baslik}`) }))
  return screen.getAllByRole('menuitem')
}
const ad = (m: HTMLElement): string => m.textContent ?? ''

afterEach(() => {
  cleanup()
  yonlendir.replace.mockClear()
})

describe('Ürünler listesi: Grup, Tür, Marka, Stok süzgeçleri araç çubuğunda (ALT-442 A3 hazırlığı, URN-392)', () => {
  it('ağaç verilmediyse bugünkü ekran: dört süzgeçte yalnız "Henüz açık değil", seçilince hiçbir şey değişmez', () => {
    ciz()
    for (const baslik of ['Grup', 'Tür', 'Marka', 'Stok']) {
      const ogeler = ac(baslik)
      expect(ogeler.map(ad), baslik).toEqual(['✓ Henüz açık değil'])
      fireEvent.click(ogeler[0] as HTMLElement)
    }
    expect(yonlendir.replace).not.toHaveBeenCalled()
  })

  it('ağaç verilince seçenekler model sayısıyla çizilir', () => {
    ciz({ agac })
    expect(ac('Grup').map(ad)).toEqual(['✓ Tüm gruplar', 'Havalandırma (5)', 'Hidrolik (2)'])
    expect(ac('Stok').map(ad)).toEqual(['✓ Hepsi', 'Stokta var', 'Stokta yok'])
  })

  it('bir grup seçmek adresi yazar: lk-s-grup, sayfa 1, seviye gibi lk- dışı parametreler kalır', () => {
    ciz({ agac, sorgu: 'kip=site&lk-p=3&lk-s-durum=yayinda' })
    fireEvent.click(ac('Grup').find((m) => ad(m).startsWith('Havalandırma')) as HTMLElement)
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
    fireEvent.click(ac('Grup').find((m) => ad(m).includes('Hidrolik')) as HTMLElement)
    const q = new URLSearchParams(String(yonlendir.replace.mock.calls[0]?.[0]).split('?')[1])
    expect(q.get('lk-s-grup')).toBe(G2)
    expect(q.has('lk-s-tur')).toBe(false)
  })

  it('stok seçimi lk-s-stok yazar; "Hepsi" siler; yol yalın kalır', () => {
    ciz({ agac, sorgu: 'lk-s-stok=var' })
    expect(ac('Stok').map(ad)).toEqual(['Hepsi', '✓ Stokta var', 'Stokta yok'])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Hepsi' }))
    expect(String(yonlendir.replace.mock.calls[0]?.[0])).toBe('/tr/panel/urunler')
  })

  it('seçili süzgecin yanındaki × temizler (ilk öğe "Hepsi" eylemine gider)', () => {
    ciz({ agac, sorgu: `lk-s-grup=${G1}` })
    fireEvent.click(screen.getByRole('button', { name: /Temizle · Grup/i }))
    expect(String(yonlendir.replace.mock.calls[0]?.[0])).toBe('/tr/panel/urunler')
  })

  it('yedi süzgeç sırası: Grup, Tür, Seri, Marka, Durum, Fiyat aralığı, Stok; Fiyat aralığı hep "Henüz açık değil"', () => {
    ciz({ agac })
    const ust = document.querySelector('[data-liste-ust-satir]') as HTMLElement
    const adlar = ['Grup', 'Tür', 'Seri', 'Marka', 'Durum', 'Fiyat aralığı', 'Stok']
    const bulunan = within(ust).getAllByRole('button').filter((b) => b.getAttribute('aria-haspopup') === 'menu').map((b) => adlar.find((a) => (b.textContent ?? '').startsWith(a)))
    expect(bulunan).toEqual(adlar)
    expect(ac('Fiyat aralığı').map(ad)).toEqual(['✓ Henüz açık değil'])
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

describe('Ürünler listesi: Tür adı (seriden), sütun genişlikleri, model adı, Seri · Model hapı, alt şerit (URN-392)', () => {
  const SERI = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'

  it('Tür adı sayfadaki serinin türünden gelir; türü olmayan seride "—", okunamadıysa "Henüz açık değil"; EN adı varsa EN', () => {
    const satirlar = [satir({ id: 'a', aileId: SERI }), satir({ id: 'b', sku: 'SKU-2', adTr: 'Fan 2', aileId: null })]
    const { unmount } = ciz({ satirlar, turAdlari: { [SERI]: { tr: 'Aksiyel Fan', en: 'Axial Fan' } } })
    const tablo = screen.getByRole('table')
    expect(within(tablo).getByText('Aksiyel Fan')).toBeTruthy()
    // Seri kimliği olmayan satır: veri var ama değer yok.
    expect(within(tablo).getAllByLabelText('tanımlı değil').length).toBeGreaterThanOrEqual(1)
    unmount()
    ciz({ satirlar, turAdlari: { [SERI]: { tr: 'Aksiyel Fan', en: 'Axial Fan' } }, dil: 'en' })
    expect(within(screen.getByRole('table')).getByText('Axial Fan')).toBeTruthy()
    cleanup()
    ciz({ satirlar })
    expect(within(screen.getByRole('table')).queryByText('Aksiyel Fan')).toBeNull()
    expect(within(screen.getByRole('table')).getAllByText('Henüz açık değil').length).toBeGreaterThanOrEqual(2)
  })

  it('URN-416: RPC tür vermediğinde (alt türü olmayan kategori) serinin kategorisi Tür olarak yazılır; RPC türü varsa o kazanır', () => {
    const satirlar = [satir({ id: 'a', aileId: SERI, turAdTr: null, turAdEn: null, grupAdTr: 'Korozyona ve Aside Dayanıklı Fanlar' })]
    ciz({ satirlar, turAdlari: { [SERI]: { tr: 'Korozyona ve Aside Dayanıklı Fanlar', en: null } } })
    expect(within(screen.getByRole('table')).getByText('Korozyona ve Aside Dayanıklı Fanlar')).toBeTruthy()
    cleanup()
    ciz({ satirlar: [satir({ id: 'b', aileId: SERI, turAdTr: 'RPC Türü' })], turAdlari: { [SERI]: { tr: 'Yedek Tür', en: null } } })
    expect(within(screen.getByRole('table')).getByText('RPC Türü')).toBeTruthy()
    expect(within(screen.getByRole('table')).queryByText('Yedek Tür')).toBeNull()
  })

  it('URN-416: model adı vitrindeki marka ön ekiyle (aile koduna göre; "SEAT 15 · 1400 d/dk"), aile kodu bilinmiyorsa ham ad', () => {
    const satirlar = [satir({ id: 'a', adTr: '15 · 1400 d/dk · 0,18 kW · 380V', aileId: SERI, markaAd: 'SEAT' })]
    ciz({ satirlar, aileKodlari: { [SERI]: 'seat-serisi' } })
    expect(within(screen.getByRole('table')).getAllByText(/^SEAT 15 · 1400 d\/dk/).length).toBeGreaterThan(0)
    cleanup()
    ciz({ satirlar })
    expect(within(screen.getByRole('table')).getAllByText(/^15 · 1400 d\/dk/).length).toBeGreaterThan(0)
    expect(within(screen.getByRole('table')).queryByText(/^SEAT 15/)).toBeNull()
  })

  it('sütun genişlikleri prototip jetonlarıyla (Seri, Tür orta; Durum rozet; Fiyat tutar); Model sütunu artan genişliği paylaşır (esnek değil)', () => {
    ciz({ satirlar: [satir({ durum: 'taslak' })] })
    const baslik = (ad: string): HTMLElement => within(screen.getByRole('table')).getAllByRole('columnheader').find((h) => (h.textContent ?? '').startsWith(ad)) as HTMLElement
    expect(baslik('Seri').style.minWidth).toBe('var(--sutun-orta)')
    expect(baslik('Tür').style.minWidth).toBe('var(--sutun-orta)')
    expect(baslik('Durum').style.minWidth).toBe('var(--sutun-rozet)')
    expect(baslik('Fiyat').style.minWidth).toBe('var(--sutun-tutar-en)')
    expect(baslik('Model').style.width).not.toBe('100%')
    expect(baslik('Model').style.minWidth).toBe('')
  })

  it('model adı teal bağlantı düğmesi: basınca ürün kartına gider (çift tık/Enter satırı açar)', () => {
    ciz()
    const dugme = within(screen.getByRole('table')).getByRole('button', { name: /Fan 1/ })
    fireEvent.click(dugme)
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel/urunler/SKU-1')
  })

  it('Seri · Model hapı arama ve süzgeçlerle AYNI satırda; Seri\'ye basınca push (geri tuşu döner)', () => {
    ciz()
    const ust = document.querySelector('[data-liste-ust-satir]') as HTMLElement
    expect(within(ust).getByRole('tab', { name: 'Model' }).getAttribute('aria-selected')).toBe('true')
    expect(within(ust).getByRole('searchbox')).toBeTruthy()
    fireEvent.click(within(ust).getByRole('tab', { name: 'Seri' }))
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel/urunler?seviye=seri')
    expect(yonlendir.replace).not.toHaveBeenCalled()
  })

  it('alt yapışkan şerit durum metnini yazar; verilmezse "{n} kayıt"', () => {
    ciz({ durumMetni: '1.306 model · 12 gizli · süzgeçte 1' })
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('1.306 model · 12 gizli · süzgeçte 1')
    cleanup()
    ciz()
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('1 kayıt')
  })
})
