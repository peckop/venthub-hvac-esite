import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { modulMetniDilden } from './dilden-metin'
import { PanelShell, type PanelModul, type PanelModulKaydi } from './index'
import { panelCikisi } from './panel-cikis'
import { aramaKurucu, aramaSayfalari, hesapKurucu, normalle, yeniGruplari } from './panel-ust-serit'
import { rotaAdresi } from '@/lib/rota'

const gezinme = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', async (gercek) => ({
  ...(await gercek<Record<string, unknown>>()),
  useRouter: () => ({ push: gezinme.push }),
}))

const MODULLER: PanelModulKaydi[] = [
  { id: 'masa', ad: 'Masa', ana: true, href: '/tr/panel' },
  {
    id: 'satis',
    ad: 'Satış',
    menu: [
      { id: 'teklifler', ad: 'Teklifler', href: '/tr/panel/teklifler' },
      { id: 'plan-x', ad: 'Planlı Sayfa', href: '/tr/panel/plan/x', plan: true },
      { id: 'g-kayit', ad: 'Kayıtlar', alti: [{ id: 'sablonlar', ad: 'Şablonlar', href: '/tr/panel/sablonlar' }] },
    ],
  },
]

const metin = modulMetniDilden('tr')
const T = (k: string): string => metin[k] ?? ''
const HENUZ = T('pu.henuz-acik-degil')

function modul(ek: Partial<PanelModul> = {}): PanelModul {
  return { moduller: MODULLER, secili: 'teklifler', metin, kullaniciHarf: 'ÖK', kullaniciAd: 'Örnek Kullanıcı', siteHref: 'https://ornek.test', ...ek }
}

function genislik(px: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (sorgu: string) => ({
      matches: sorgu === '(max-width: 767px)' && px <= 767,
      media: sorgu,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  })
}

beforeEach(() => genislik(1280))
afterEach(() => {
  cleanup()
  gezinme.push.mockReset()
  delete document.documentElement.dataset.gorsel
})

const kabuk = (m: PanelModul) => (
  <PanelShell modul={m}>
    <main id="icerik">
      <h1>Teklifler</h1>
    </main>
  </PanelShell>
)

describe('panel üst şeridi: işlev yüzeyleri (masaüstü)', () => {
  it('"Açık kayıt yok", tek kutu, + Yeni, bildirim, yardım ve hesap düğmeleri çizilir', () => {
    render(kabuk(modul()))
    expect(screen.getByText(T('pn.sekme-yok'))).toBeTruthy()
    expect(screen.getByText(T('cp.yeni'))).toBeTruthy()
    expect(screen.getByRole('button', { name: new RegExp(T('pn.bildirim')) })).toBeTruthy()
    expect(screen.getByRole('button', { name: /ÖK/ })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: new RegExp(`${T('ks.yardim')}|${T('yd.baslik')}`) }).length).toBeGreaterThan(0)
    expect(document.body.textContent).toContain('Ctrl K')
  })

  it('bildirimde sayı rozeti yok; panel "Henüz açık değil" der', () => {
    const { container } = render(kabuk(modul()))
    const zil = screen.getByRole('button', { name: new RegExp(T('pn.bildirim')) })
    expect(zil.textContent?.match(/\d/)).toBeNull()
    expect(container.querySelector('[data-erp-bildirim-sayi]')).toBeNull()
    fireEvent.click(zil)
    expect(screen.getByText(HENUZ)).toBeTruthy()
  })

  it('hesap menüsü: Firma bilgileri gerçek adrese gider; kurulu olmayanlar pasif', () => {
    render(kabuk(modul()))
    fireEvent.click(screen.getByRole('button', { name: /ÖK/ }))
    const firma = screen.getByRole('link', { name: new RegExp(T('pn.firma')) })
    expect(firma.getAttribute('href')).toBe('/tr/panel/ayarlar/firma')
    for (const ad of [T('pn.kullanicilar'), T('pn.abonelik')]) {
      const satir = screen.getByText(ad).closest('a')
      expect(satir?.getAttribute('aria-disabled'), ad).toBe('true')
    }
    expect(screen.getByText(T('pn.cikis')).closest('a')?.getAttribute('aria-disabled')).not.toBe('true')
    fireEvent.click(firma)
    expect(gezinme.push).toHaveBeenCalledWith('/tr/panel/ayarlar/firma')
  })
})

describe('panel üst şeridi: telefon', () => {
  it('alt çubukta Ana · Bildirim · Menü ve + düğmesi çizilir', () => {
    genislik(375)
    render(kabuk(modul()))
    for (const anahtar of ['pn.alt-ana', 'pn.alt-bildirim', 'pn.alt-menu', 'pn.alt-yeni']) {
      expect(screen.getAllByText(T(anahtar)).length, anahtar).toBeGreaterThan(0)
    }
  })
})

describe('tek kutu araması (saf)', () => {
  const git = vi.fn()
  it('boş sorguda boş döner', () => {
    const ara = aramaKurucu(MODULLER, metin, git)
    expect(ara('')).toEqual([])
    expect(ara('   ')).toEqual([])
  })

  it('menü yaprağını (iç içe dahil) Türkçe hoşgörülü bulur, plan ve ana sayfayı bulmaz', () => {
    const ara = aramaKurucu(MODULLER, metin, git)
    const grup = ara('SABLON')[0]!
    expect(grup.satirlar.map((s) => s.ad)).toEqual(['Şablonlar'])
    grup.satirlar[0]?.onSec?.()
    expect(git).toHaveBeenCalledWith('/tr/panel/sablonlar')
    expect(ara('planlı')).toEqual([])
    expect(ara('masa')).toEqual([])
    expect(ara('zzz')).toEqual([])
    expect(aramaSayfalari(MODULLER).map((s) => s.id)).toEqual(['teklifler', 'sablonlar'])
  })

  it('normalle noktalı ve noktasız i ile aksanı eşitler', () => {
    expect(normalle('İŞLER')).toBe(normalle('isler'))
    expect(normalle('Iğdır')).toBe('igdir')
  })
})

describe('+ Yeni listesi', () => {
  it('Ürün satırı yeni ürün ekranına gider; teklif, sipariş, cari pasif kalır', () => {
    const git = vi.fn()
    const satirlar = yeniGruplari(metin, { dil: 'tr', git })[0]?.satirlar ?? []
    const urun = satirlar.find((s) => s.id === 'urun')
    expect(urun?.yakinda).toBeFalsy()
    urun?.onSec?.()
    expect(git).toHaveBeenCalledWith('/tr/panel/urunler/yeni')
    expect(satirlar.filter((s) => s.yakinda).map((s) => s.id)).toEqual(['teklif', 'siparis', 'cari'])
    // Dil verilmezse (eski çağrı) Ürün de pasif.
    expect(yeniGruplari(metin)[0]?.satirlar.find((s) => s.id === 'urun')?.yakinda).toBe(true)
  })
})

describe('çıkış', () => {
  it('çıkış verilince Çıkış satırı etkin olur ve tıklayınca eylemi çağırır', () => {
    const cikis = vi.fn()
    const h = hesapKurucu({ dil: 'tr', metin, git: vi.fn(), cikis })
    const satir = h.satirlar?.find((s) => s.id === 'cikis')
    expect(satir?.yakinda).toBeFalsy()
    satir?.onClick?.({ preventDefault: vi.fn() } as never)
    expect(cikis).toHaveBeenCalledTimes(1)
  })

  it('başarıda giriş sayfasına, hata ve ağ hatasında hesap sayfasına gider', async () => {
    const giris = rotaAdresi('sabit', 'giris', 'tr')
    const hesap = rotaAdresi('sabit', 'hesap', 'tr')
    const git = vi.fn()
    const f = vi.fn().mockResolvedValue({ url: 'https://x.test/tr', ok: true, redirected: true })
    await panelCikisi({ dil: 'tr', git, fetcher: f })
    expect(f).toHaveBeenCalledWith('/auth/signout?dil=tr', { method: 'POST', credentials: 'same-origin' })
    expect(git).toHaveBeenLastCalledWith(giris)
    await panelCikisi({ dil: 'tr', git, fetcher: async () => ({ url: 'https://x.test/tr/hesap?cikis=hata', ok: true, redirected: true }) })
    expect(git).toHaveBeenLastCalledWith(`${hesap}?cikis=hata`)
    // Yönlendirmesiz 403 (Origin reddi) ve 500: çıkış sayılmaz.
    for (const durum of [403, 500]) {
      git.mockClear()
      await panelCikisi({ dil: 'tr', git, fetcher: async () => ({ url: 'https://x.test/auth/signout?dil=tr', ok: false, redirected: false }) })
      expect(git, String(durum)).toHaveBeenCalledTimes(1)
      expect(git).toHaveBeenLastCalledWith(`${hesap}?cikis=hata`)
    }
    await panelCikisi({ dil: 'tr', git, fetcher: async () => { throw new Error('ağ') } })
    expect(git).toHaveBeenLastCalledWith(`${hesap}?cikis=hata`)
  })
})

describe('hesap satırları (saf)', () => {
  it('Siteyi gör yalnız siteHref varsa; kurulu olmayan satır yakinda', () => {
    const git = vi.fn()
    const siz = hesapKurucu({ dil: 'en', metin, git })
    expect(siz.satirlar?.some((s) => s.id === 'site')).toBe(false)
    expect(siz.satirlar?.find((s) => s.id === 'firma')?.href).toBe('/en/panel/ayarlar/firma')
    const ile = hesapKurucu({ dil: 'tr', metin, siteHref: 'https://ornek.test', git })
    expect(ile.satirlar?.find((s) => s.id === 'site')?.href).toBe('https://ornek.test')
    expect(ile.satirlar?.filter((s) => s.yakinda).map((s) => s.id)).toEqual(['kullanicilar', 'abonelik', 'cikis'])
  })
})
