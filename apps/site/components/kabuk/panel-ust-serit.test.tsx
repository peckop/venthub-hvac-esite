import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { modulMetniDilden } from './dilden-metin'
import { PanelShell, type PanelModul, type PanelModulKaydi } from './index'
import { panelCikisi } from './panel-cikis'
import { panelSimgeleri } from './panel-simge'
import { aramaKurucu, aramaSayfalari, bildirimKurucu, hesapKurucu, islerKurucu, normalle, uygulamaKurucu, yardimKurucu, yeniGruplari } from './panel-ust-serit'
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
    expect(screen.getAllByText(HENUZ).length).toBeGreaterThan(0)
  })

  it('bildirim paneli bildirim türlerini adıyla listeler, her biri "Henüz açık değil"; sayı yok', () => {
    const kurulan = bildirimKurucu(metin)
    expect(kurulan.n).toBeUndefined()
    const satirlar = kurulan.satirlar ?? []
    // 12 tür (prototip 9 + satış sürümü görev, izlenen, bekleyen); kabuk anahtar listesinde olan ve sözlükte adı bulunan çizilir.
    expect(satirlar.map((s) => s.id)).toEqual(['onay', 'onay-sa', 'gecen', 'borc', 'dolacak', 'servis', 'sevk', 'kritik', 'butce', 'gorev', 'izlenen', 'bekleyen'])
    expect(satirlar.map((s) => s.ad)).toContain('Teklif onayı')
    expect(satirlar.every((s) => s.alt === HENUZ)).toBe(true)
    expect(satirlar.some((s) => /\{|⟦|bd\./.test(s.ad))).toBe(false)
    // Sözlükte adı olmayan tür çizilmez (anahtar adı görünmez).
    const eksik = Object.fromEntries(Object.entries(metin).filter(([anahtar]) => anahtar !== 'bd.k-gorev'))
    expect(bildirimKurucu(eksik).satirlar?.map((s) => s.id)).not.toContain('gorev')
  })

  it('yardım paneli: Klavye kısayolları ve Ara ekleri var, tuşları gönderir; sayfa adımları yazılana dek boş hâl', () => {
    const yardim = yardimKurucu(metin)
    expect(yardim.bolumler).toEqual([])
    expect(yardim.bos).toBe(T('yd.bos'))
    expect(yardim.ekler?.map((e) => [e.ad, e.tus])).toEqual([[T('pn.kisayollar'), '?'], [T('yd.ara'), 'Ctrl K']])
    const tuslar: string[] = []
    const dinle = (e: KeyboardEvent) => tuslar.push((e.ctrlKey ? 'Ctrl+' : '') + e.key)
    window.addEventListener('keydown', dinle)
    for (const ek of yardim.ekler ?? []) ek.onClick?.({} as never)
    window.removeEventListener('keydown', dinle)
    expect(tuslar).toEqual(['?', 'Ctrl+k'])
  })

  it('bildirim ve yardım zil/? düğmeleri çizilir ve paneller içerik taşır', () => {
    render(kabuk(modul()))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(T('pn.bildirim')) }))
    expect(screen.getByText('Teklif onayı')).toBeTruthy()
    expect(screen.getByText('Kritik stok')).toBeTruthy()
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
  it('Ürün satırı yeni ürün ekranına gider; henüz bildirimi yoksa ekransız satırlar pasif kalır', () => {
    const git = vi.fn()
    const satirlar = yeniGruplari(metin, { dil: 'tr', git })[0]?.satirlar ?? []
    const urun = satirlar.find((s) => s.id === 'urun')
    expect(urun?.yakinda).toBeFalsy()
    urun?.onSec?.()
    expect(git).toHaveBeenCalledWith('/tr/panel/urunler/yeni')
    // Henüz bildirimi verilmediyse ekranı olmayan satırlar pasif ve "Henüz açık değil" kalır.
    expect(satirlar.filter((s) => s.yakinda)).toHaveLength(10)
    // Dil verilmezse (eski çağrı) Ürün de pasif.
    expect(yeniGruplari(metin)[0]?.satirlar.find((s) => s.id === 'urun')?.yakinda).toBe(true)
  })

  it('14 satır, prototip sırası ve gruplarıyla: Yeni kayıt (11) + Kayda ekle (3), açıklamalı', () => {
    const gruplar = yeniGruplari(metin, { dil: 'tr', git: vi.fn(), henuz: vi.fn() })
    expect(gruplar.map((g) => g.ad)).toEqual([T('cp.g-olustur'), T('cp.g-kaydet')])
    expect(gruplar[0]?.satirlar.map((s) => s.id)).toEqual([
      'teklif', 'siparis', 'satinalma', 'stok-hareket', 'servis', 'cari', 'urun', 'fatura', 'alis', 'tahsilat', 'odeme',
    ])
    expect(gruplar[1]?.satirlar.map((s) => [s.id, s.alt])).toEqual([['gorusme', 'G'], ['not', 'N'], ['gorev', 'V']])
    const hepsi = gruplar.flatMap((g) => g.satirlar)
    expect(hepsi).toHaveLength(14)
    expect(hepsi.every((s) => !s.yakinda && s.aciklama && s.aciklama.length > 0 && !/⟦|^cp\./.test(s.ad + s.aciklama))).toBe(true)
    expect(hepsi.find((s) => s.id === 'teklif')?.ad).toBe('Yeni teklif')
    expect(hepsi.find((s) => s.id === 'odeme')?.aciklama).toBe('Tedarikçiye ödeme')
  })

  it('ekranı olmayan 13 satır seçilince "Henüz açık değil" der, gezinmez; Ürün adrese gider', () => {
    const git = vi.fn()
    const henuz = vi.fn()
    const hepsi = yeniGruplari(metin, { dil: 'tr', git, henuz }).flatMap((g) => g.satirlar)
    for (const s of hepsi.filter((x) => x.id !== 'urun')) s.onSec?.()
    expect(henuz).toHaveBeenCalledTimes(13)
    expect(git).not.toHaveBeenCalled()
    hepsi.find((s) => s.id === 'urun')?.onSec?.()
    expect(git).toHaveBeenCalledWith('/tr/panel/urunler/yeni')
    expect(henuz).toHaveBeenCalledTimes(13)
  })

  it('+ Yeni düğmesi 14 satırı açar; ekransız satır seçilince tost "Henüz açık değil" yazar', () => {
    render(kabuk(modul()))
    fireEvent.click(screen.getByText(T('cp.yeni')))
    expect(screen.getByText('Yeni müşteri siparişi')).toBeTruthy()
    expect(screen.getByText('Stok girişi / çıkışı')).toBeTruthy()
    fireEvent.click(screen.getByText('Yeni müşteri siparişi'))
    expect(screen.getByRole('status').textContent).toContain(HENUZ)
    expect(gezinme.push).not.toHaveBeenCalled()
  })
})

describe('Masa, modül simgeleri, İşler ve uygulama değiştirici', () => {
  const MAGAZALI: PanelModulKaydi[] = [
    ...MODULLER.map((k) => (k.id === 'satis' ? { ...k, menu: [...(k.menu ?? []), { id: 'g-isler', ad: 'İşler', alti: [{ id: 'takip', ad: 'Takip', href: '/tr/panel/plan/takip', plan: true }] }] } : k)),
    { id: 'magaza', ad: 'Mağaza', menu: [{ id: 'g-icerik', ad: 'İçerik', alti: [{ id: 'yazilar', ad: 'Yazılar', href: '/tr/panel/yazilar' }] }] },
  ]

  it('Masa ve modüller harf değil simge taşır (üst menüde Masa bağlantısında svg)', () => {
    const { container } = render(kabuk(modul({ moduller: MAGAZALI, simgeler: panelSimgeleri() })))
    const masa = container.querySelector('nav[data-erp-ustnav] a[aria-label="Masa"]')
    expect(masa).toBeTruthy()
    expect(masa?.textContent?.trim()).not.toBe('M')
    expect(masa?.querySelector('span[aria-hidden="true"]')).toBeTruthy()
  })

  it('simge adresleri modül kimliğinden gelir; bilinmeyen modül simgesiz', () => {
    for (const kimlik of ['isler', 'bildirim', 'masa', 'satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog', 'ayarlar']) {
      expect(panelSimgeleri()[kimlik], kimlik).toMatch(/svg/)
    }
    expect(panelSimgeleri()['yok']).toBeUndefined()
  })

  it('İşler: menüdeki Takip satırından kurulur; satır yoksa yok', () => {
    expect(islerKurucu(MAGAZALI)).toEqual({ id: 'takip', href: '/tr/panel/plan/takip' })
    expect(islerKurucu(MODULLER)).toBeUndefined()
  })

  it('uygulama: Mağaza modülü varsa ERP ve Mağaza listelenir; bulunulan sayfaya göre seçili; seçince gider', () => {
    const git = vi.fn()
    const erpte = uygulamaKurucu({ moduller: MAGAZALI, secili: 'teklifler', metin, git })
    expect(erpte.secili).toBe('erp')
    expect(erpte.ad).toBe('ERP')
    expect(erpte.liste.map((u) => [u.id, u.secili])).toEqual([['erp', true], ['magaza', false]])
    erpte.liste[1]?.onSec?.()
    expect(git).toHaveBeenCalledWith('/tr/panel/yazilar')
    erpte.liste[0]?.onSec?.()
    expect(git).toHaveBeenLastCalledWith('/tr/panel')
    expect(uygulamaKurucu({ moduller: MAGAZALI, secili: 'yazilar', metin, git }).secili).toBe('magaza')
    // Mağaza modülü yoksa liste boş: ▾ çizilmez.
    expect(uygulamaKurucu({ moduller: MODULLER, secili: 'teklifler', metin, git }).liste).toEqual([])
  })

  it('375: alt çubukta İşler (Ara yerine), üst çubukta ERP ▾ ve Vitrin ↗; simgeler harf değil', () => {
    genislik(375)
    const { container } = render(kabuk(modul({ moduller: MAGAZALI, simgeler: panelSimgeleri() })))
    const alt = container.querySelector('[data-erp-alt-nav]')
    expect(alt?.textContent).toContain(T('pn.isler'))
    expect(alt?.textContent).not.toContain(T('cp.ara'))
    expect(container.querySelector('[data-erp-uyg-dugme]')?.textContent).toContain('ERP')
    expect(container.querySelector('[data-erp-vitrin]')?.textContent).toContain(T('pn.vitrin'))
    // Ana, İşler ve Bildirim sekmelerinin simge kutusu "A", "İ", "B" harfi değil (aria-hidden kutu, harf yok).
    for (const kimlik of ['masa', 'erp-isler', 'erp-bildirim']) {
      const sekme = alt?.querySelector(`[data-erp-modul="${kimlik}"]`)
      const kutu = sekme?.querySelector('span[aria-hidden="true"]')
      expect(kutu, kimlik).toBeTruthy()
      expect(kutu?.textContent, kimlik).toBe('')
    }
  })

  it('375: Menü paneli Siteyi gör ve Çıkış\'a hesap menüsünde ulaştırır (avatar)', () => {
    genislik(375)
    render(kabuk(modul({ moduller: MAGAZALI, simgeler: panelSimgeleri() })))
    fireEvent.click(screen.getByRole('button', { name: /ÖK/ }))
    expect(screen.getByRole('link', { name: new RegExp(T('pn.siteyi-gor')) }).getAttribute('href')).toBe('https://ornek.test')
    expect(screen.getByText(T('pn.cikis'))).toBeTruthy()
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
