import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { modulMetniDilden } from './dilden-metin'
import { PanelShell, type PanelModul, type PanelModulKaydi } from './index'
import { panelCikisi } from './panel-cikis'
import { panelSimgeleri } from './panel-simge'
import { aramaKurucu, aramaSayfalari, bildirimKurucu, girisAdresi, hesapKurucu, islerKurucu, normalle, tekKutuKurucu, uygulamaBelirle, uygulamaKurucu, uygulamaSuz, yardimKurucu, yeniGruplari } from './panel-ust-serit'
import { rotaAdresi } from '@/lib/rota'
import { useCikisUyarisi } from '@/components/panel/cikis-uyarisi'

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
  delete document.documentElement.dataset.tablo
  window.localStorage.clear()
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

  const hesapAc = () => {
    render(kabuk(modul()))
    fireEvent.click(screen.getByRole('button', { name: /ÖK/ }))
  }
  const hesapSatirlari = () => [...document.querySelectorAll('[role="dialog"] a')].map((a) => a.textContent ?? '')

  it('hesap menüsü satırları prototip sırasında: Ayarlar, Abonelik, Tablolar: ferah, Klavye kısayolları, Yardım, Siteyi gör, Çıkış yap (Siteyi gör Çıkış\'tan önce)', () => {
    hesapAc()
    expect(hesapSatirlari()).toEqual([
      T('pn.ayarlar'),
      T('pn.abonelik') + T('pn.yakinda'), // pasif satır: "Yakında" etiketi satırın metninde
      T('pn.tablo-ferah'),
      T('pn.kisayollar'),
      T('pn.yardim'),
      T('pn.siteyi-gor'),
      T('pn.cikis'),
    ])
    expect(T('pn.tablo-ferah')).toBe('Tablolar: ferah')
    // Kullanıcılar ve Firma bilgileri hesap menüsünde yok (Ayarlar merkezinde).
    expect(hesapSatirlari().join('|')).not.toContain(T('pn.kullanicilar'))
    expect(hesapSatirlari().join('|')).not.toContain(T('pn.firma'))
  })

  it('Ayarlar ayar sayfasına gider; Siteyi gör aynı sekmede siteHref adresini açar, yeni sekme işareti yoktur', () => {
    hesapAc()
    const ayarlar = screen.getByRole('link', { name: T('pn.ayarlar') })
    expect(ayarlar.getAttribute('href')).toBe('/tr/panel/ayarlar/firma')
    fireEvent.click(ayarlar)
    expect(gezinme.push).toHaveBeenCalledWith('/tr/panel/ayarlar/firma')
    fireEvent.click(screen.getByRole('button', { name: /ÖK/ }))
    const site = screen.getByRole('link', { name: new RegExp(T('pn.siteyi-gor')) })
    expect(site.getAttribute('href')).toBe('https://ornek.test')
    expect(site.hasAttribute('target')).toBe(false)
    expect(site.hasAttribute('rel')).toBe(false)
    expect(site.textContent).toBe(T('pn.siteyi-gor'))
    expect(site.textContent).not.toContain('\u2197')
  })

  it('kaydedilmemiş değişiklik uyarısı aynı sekmeye giden Siteyi gör bağlantısını yakalar; vazgeçilirse sayfada kalınır', () => {
    const onay = vi.spyOn(window, 'confirm').mockReturnValue(false)
    function Ekran() {
      useCikisUyarisi(true, 'Kaydedilmemiş değişiklik var')
      return null
    }
    render(<>{kabuk(modul({ siteHref: '/tr' }))}<Ekran /></>)
    fireEvent.click(screen.getByRole('button', { name: /ÖK/ }))
    const site = screen.getByRole('link', { name: T('pn.siteyi-gor') })
    expect(fireEvent.click(site)).toBe(false)
    expect(onay).toHaveBeenCalledTimes(1)
    onay.mockRestore()
  })

  it('Abonelik pasif (prototip): "Yakında", aria-disabled, tıklayınca tost ve gezinme yok', () => {
    hesapAc()
    const abonelik = screen.getByText(T('pn.abonelik')).closest('a')
    expect(abonelik?.getAttribute('aria-disabled')).toBe('true')
    expect(abonelik?.textContent).toContain(T('pn.yakinda'))
    fireEvent.click(abonelik!)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByText(HENUZ)).toBeNull()
    expect(gezinme.push).not.toHaveBeenCalled()
  })

  it('panel kabuğu simge tablosunu hesap menüsüne bağlar: 7 satır, 7 simge; tablo verilmezse simge çizilmez', () => {
    render(kabuk(modul({ simgeler: panelSimgeleri() })))
    fireEvent.click(screen.getByRole('button', { name: /ÖK/ }))
    const pano = screen.getByRole('dialog')
    expect(pano.querySelectorAll('[data-hesap-satir] img')).toHaveLength(7)
    cleanup()
    render(kabuk(modul()))
    fireEvent.click(screen.getByRole('button', { name: /ÖK/ }))
    expect(screen.getByRole('dialog').querySelectorAll('[data-hesap-satir] img')).toHaveLength(0)
  })

  it('Klavye kısayolları panelini ve Yardım panelini açar', () => {
    hesapAc()
    fireEvent.click(screen.getByText(T('pn.kisayollar')).closest('a')!)
    expect(screen.getByRole('dialog', { name: T('ks.baslik') })).toBeTruthy()
    cleanup()
    hesapAc()
    // "Yardım" artık grup başlığı olarak da çizilir: satır bağlantı rolüyle seçilir.
    fireEvent.click(screen.getByRole('link', { name: T('pn.yardim') }))
    expect(screen.getByRole('dialog', { name: T('yd.tum') })).toBeTruthy()
  })

  it('Tablolar: ferah gerçek tercih: tarayıcıda saklanır, <html data-tablo> açılır kapanır, etiket ters yöne döner', () => {
    hesapAc()
    expect(document.documentElement.dataset.tablo).toBeUndefined()
    fireEvent.click(screen.getByText(T('pn.tablo-ferah')).closest('a')!)
    expect(window.localStorage.getItem('vh-tablo-yogun')).toBe('ferah')
    expect(document.documentElement.dataset.tablo).toBe('ferah')
    fireEvent.click(screen.getByRole('button', { name: /ÖK/ }))
    fireEvent.click(screen.getByText(T('pn.tablo-sik')).closest('a')!)
    expect(window.localStorage.getItem('vh-tablo-yogun')).toBe('sik')
    expect(document.documentElement.dataset.tablo).toBeUndefined()
  })

  it('hesap çekmecesinde ham ⟦…⟧ anahtar yok; önizleme görünüş seçicisi (Bugünkü · A · B · C) çizilmez', () => {
    hesapAc()
    const cekmece = document.querySelector('[role="dialog"]')
    expect(cekmece?.textContent).not.toContain('\u27E6')
    expect(cekmece?.querySelector('[data-hesap-onizleme]')).toBeNull()
    expect(document.body.textContent).not.toContain('\u27E6')
    expect(cekmece?.textContent).not.toContain(T('pn.hg-bugun') || 'Bugünkü')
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

  it('hesap menüsü simgeleri (kilit, sirala, yardim, cikis, site) tabloda, hepsi ayrı svg adresi', () => {
    const tablo = panelSimgeleri()
    const adresler = ['kilit', 'sirala', 'yardim', 'cikis', 'site'].map((k) => {
      expect(tablo[k], k).toMatch(/svg/)
      return tablo[k]
    })
    expect(new Set(adresler).size).toBe(5)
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

describe('hesap paneli başlığı (STS-143)', () => {
  it('kullanıcı adı yoksa alt satır yalnız "Panel" (prototip: boş parça süzülür)', () => {
    expect(hesapKurucu({ dil: 'tr', metin, git: vi.fn() }).alt).toBe('Panel')
    expect(hesapKurucu({ dil: 'tr', metin, kullaniciAd: '', git: vi.fn() }).alt).toBe('Panel')
  })

  it('başlık markanın adı, alt satır "<kullanıcı> · Panel" (prototip hesapP.alt), ekran okuyucu adı "Hesap menüsü"', () => {
    const tr = hesapKurucu({ dil: 'tr', metin, kullaniciAd: 'Ayşe Yılmaz', git: vi.fn() })
    expect(tr.baslik).toBe('VentHub')
    expect(tr.alt).toBe('Ayşe Yılmaz · Panel')
    // Ekran okuyucu adı değişmedi: önceki başlıkla aynı sözlük anahtarı (`pn.hesap-menu`; tr değeri "Hesap ve firma").
    expect(tr.adAria).toBe('Hesap ve firma')
    const en = hesapKurucu({ dil: 'en', metin: modulMetniDilden('en'), kullaniciAd: 'Ayse Yilmaz', git: vi.fn() })
    expect(en.baslik).toBe('VentHub')
    expect(en.alt).toBe('Ayse Yilmaz · Admin')
    expect(en.adAria).toBe('Account and company')
  })
})

describe('hesap satırları (saf)', () => {
  it('Siteyi gör yalnız siteHref varsa; bağlanmamış satırlar (Abonelik, Çıkış) pasif', () => {
    const git = vi.fn()
    const siz = hesapKurucu({ dil: 'en', metin, git })
    expect(siz.satirlar?.some((s) => s.id === 'site')).toBe(false)
    expect(siz.satirlar?.find((s) => s.id === 'ayarlar')?.href).toBe('/en/panel/ayarlar/firma')
    const ile = hesapKurucu({ dil: 'tr', metin, siteHref: 'https://ornek.test', git })
    expect(ile.satirlar?.find((s) => s.id === 'site')?.href).toBe('https://ornek.test')
    expect(ile.satirlar?.filter((s) => s.yakinda).map((s) => s.id)).toEqual(['abonelik', 'cikis'])
  })

  it('satır sırası ve etiketleri: tablo satırı yoğunluğa göre ters etiketi taşır, henüz ve tablo yoksa ilgili satır pasif/yok', () => {
    const git = vi.fn()
    const degistir = vi.fn()
    const sirali = (ferah: boolean) => hesapKurucu({ dil: 'tr', metin, siteHref: 'https://x.test', git, cikis: vi.fn(), henuz: vi.fn(), tablo: { ferah, degistir } })
    expect(sirali(false).satirlar?.map((s) => [s.id, s.ad])).toEqual([
      ['ayarlar', 'Ayarlar'],
      ['abonelik', 'Abonelik'],
      ['tablo', 'Tablolar: ferah'],
      ['kisayol', 'Klavye kısayolları'],
      ['yardim', 'Yardım'],
      ['site', T('pn.siteyi-gor')],
      ['cikis', T('pn.cikis')],
    ])
    expect(sirali(true).satirlar?.find((s) => s.id === 'tablo')?.ad).toBe('Tablolar: sık')
    sirali(false).satirlar?.find((s) => s.id === 'tablo')?.onClick?.({ preventDefault: vi.fn() } as never)
    expect(degistir).toHaveBeenCalledTimes(1)
    // tablo verilmezse satır çizilmez; Abonelik her zaman pasif (henuz verilse de).
    const yalin = hesapKurucu({ dil: 'tr', metin, git })
    expect(yalin.satirlar?.some((s) => s.id === 'tablo')).toBe(false)
    expect(yalin.satirlar?.find((s) => s.id === 'abonelik')?.yakinda).toBe(true)
  })

  it('grup anahtarları: hesap, gorunum, yardim, oturum; Siteyi gör Çıkış\'tan önce, Çıkış oturum grubunun SON satırı', () => {
    const h = hesapKurucu({ dil: 'tr', metin, siteHref: 'https://x.test', git: vi.fn(), cikis: vi.fn(), henuz: vi.fn(), tablo: { ferah: false, degistir: vi.fn() } })
    const satirlar = h.satirlar ?? []
    expect(satirlar.map((s) => [s.id, s.grup])).toEqual([
      ['ayarlar', 'hesap'],
      ['abonelik', 'hesap'],
      ['tablo', 'gorunum'],
      ['kisayol', 'yardim'],
      ['yardim', 'yardim'],
      ['site', 'oturum'],
      ['cikis', 'oturum'],
    ])
    expect(satirlar.map((s) => s.id).indexOf('site')).toBeLessThan(satirlar.map((s) => s.id).indexOf('cikis'))
    expect(satirlar[satirlar.length - 1]?.id).toBe('cikis')
    // Siteyi gör verilmezse Çıkış yine oturum grubunda ve sonda.
    const siteSiz = hesapKurucu({ dil: 'tr', metin, git: vi.fn(), cikis: vi.fn() }).satirlar ?? []
    expect(siteSiz[siteSiz.length - 1]).toMatchObject({ id: 'cikis', grup: 'oturum' })
  })

  it('simge: simgeler verilince satırlar ayar, kilit, sirala, yardim, site, cikis adreslerini taşır; Tablolar satırı gorunumTablo simgesini taşır; simgeler verilmezse alan yok', () => {
    const simgeler = panelSimgeleri()
    const h = hesapKurucu({ dil: 'tr', metin, siteHref: 'https://x.test', git: vi.fn(), cikis: vi.fn(), henuz: vi.fn(), tablo: { ferah: false, degistir: vi.fn() }, simgeler })
    const simge = (id: string) => h.satirlar?.find((s) => s.id === id)?.simge
    // Ayar (dişli) simgesi tabloda `ayarlar` anahtarındadır (modül simgesiyle aynı dosya).
    expect(simge('ayarlar')).toBe(simgeler['ayarlar'])
    expect(simge('ayarlar')).toMatch(/svg/)
    expect(simge('abonelik')).toBe(simgeler['kilit'])
    expect(simge('kisayol')).toBe(simgeler['sirala'])
    expect(simge('yardim')).toBe(simgeler['yardim'])
    expect(simge('site')).toBe(simgeler['site'])
    expect(simge('cikis')).toBe(simgeler['cikis'])
    for (const id of ['abonelik', 'kisayol', 'yardim', 'site', 'cikis']) expect(simge(id), id).toMatch(/svg/)
    expect(simge('tablo')).toBe(simgeler['gorunumTablo'])
    expect(simge('tablo')).toMatch(/svg/)
    // Bağlanmamış (pasif) satır da simge taşır; simgeler yoksa hiçbir satırda alan yazılmaz.
    expect(hesapKurucu({ dil: 'tr', metin, git: vi.fn(), simgeler }).satirlar?.find((s) => s.id === 'cikis')?.simge).toBe(simgeler['cikis'])
    const yok = hesapKurucu({ dil: 'tr', metin, siteHref: 'https://x.test', git: vi.fn(), cikis: vi.fn(), tablo: { ferah: false, degistir: vi.fn() } })
    for (const s of yok.satirlar ?? []) expect(s, s.id).not.toHaveProperty('simge')
  })

  it('Abonelik henuz verilse bile pasif: yakinda, tıklama işleyicisi yok, henuz çağrılmaz, gezinme olmaz', () => {
    const git = vi.fn()
    const henuz = vi.fn()
    const h = hesapKurucu({ dil: 'tr', metin, git, henuz })
    const abonelik = h.satirlar?.find((s) => s.id === 'abonelik')
    expect(abonelik?.yakinda).toBe(true)
    expect(abonelik).not.toHaveProperty('onClick')
    expect(abonelik).not.toHaveProperty('href')
    expect(henuz).not.toHaveBeenCalled()
    expect(git).not.toHaveBeenCalled()
  })

  it('Ayarlar ayar sayfasına gider; Klavye kısayolları ? tuşunu, Yardım bütün konuları açan olayı gönderir', () => {
    const git = vi.fn()
    const h = hesapKurucu({ dil: 'tr', metin, git })
    const tuslar: string[] = []
    const yardimlar: string[] = []
    const tus = (e: KeyboardEvent) => tuslar.push(e.key)
    const yardim = () => yardimlar.push('tum')
    window.addEventListener('keydown', tus)
    window.addEventListener('vh-yardim-tum', yardim)
    const tikla = (id: string) => h.satirlar?.find((s) => s.id === id)?.onClick?.({ preventDefault: vi.fn() } as never)
    tikla('ayarlar')
    tikla('kisayol')
    tikla('yardim')
    window.removeEventListener('keydown', tus)
    window.removeEventListener('vh-yardim-tum', yardim)
    expect(git).toHaveBeenCalledWith('/tr/panel/ayarlar/firma')
    expect(tuslar).toEqual(['?'])
    expect(yardimlar).toEqual(['tum'])
  })

  it('yardım paneli açılınca kabuk, rota düzeninin prop olarak verdiği eylemi bir kez çağırır ve bölümleri çizer; eylem verilmezse çağrı yok', async () => {
    const yardimGetir = vi.fn(async () => ({ bolumler: [{ baslik: 'Örnek bölüm', adimlar: ['Örnek adım'] }], tum: [] }))
    render(kabuk(modul({ yardimGetir })))
    expect(yardimGetir).not.toHaveBeenCalled()
    window.dispatchEvent(new CustomEvent('vh-yardim-tum'))
    expect(await screen.findByText('Örnek bölüm', undefined, { timeout: 4000 })).toBeTruthy()
    expect(yardimGetir).toHaveBeenCalledWith('tr', 'teklifler')
    expect(yardimGetir).toHaveBeenCalledTimes(1)
    cleanup()
    render(kabuk(modul()))
    window.dispatchEvent(new CustomEvent('vh-yardim-tum'))
    expect(screen.queryByText('Örnek bölüm')).toBeNull()
  })
})

describe('uygulama süzgeci (prototip moduller.js 69-75)', () => {
  const link = (id: string, ad: string, ek: Partial<PanelModulKaydi> = {}): PanelModulKaydi => ({ id, ad, menu: [{ id: `${id}-s`, ad: `${ad} sayfası`, href: `/tr/panel/${id}` }], ...ek })
  const TAM: PanelModulKaydi[] = [
    { id: 'masa', ad: 'Masa', ana: true, href: '/tr/panel' },
    link('satis', 'Satış', { menu: [{ id: 'g-isler', ad: 'İşler', alti: [{ id: 'takip', ad: 'Takip', href: '/tr/panel/takip' }] }] }),
    link('stok', 'Stok'),
    link('katalog', 'Katalog', { menu: [{ id: 'urunler', ad: 'Ürünler', href: '/tr/panel/urunler' }] }),
    link('magaza', 'Mağaza', { menu: [{ id: 'g-icerik', ad: 'İçerik', alti: [{ id: 'yazilar', ad: 'Yazılar', href: '/tr/panel/yazilar' }] }] }),
    { id: 'ayarlar', ad: 'Ayarlar', alt: true, href: '/tr/panel/ayarlar/firma' },
  ]
  const kimlikler = (L: readonly PanelModulKaydi[]) => L.map((x) => x.id)

  it('Mağaza uygulamasında yalnız Ürün, Mağaza ve Ayarlar kalır; ev (Masa) yok', () => {
    expect(kimlikler(uygulamaSuz(TAM, 'magaza'))).toEqual(['katalog', 'magaza', 'ayarlar'])
    expect(uygulamaSuz(TAM, 'magaza').some((x) => x.ana)).toBe(false)
  })

  it('ERP uygulamasında Masa ve ERP modülleri + ortaklar kalır; Mağaza yok', () => {
    expect(kimlikler(uygulamaSuz(TAM, 'erp'))).toEqual(['masa', 'satis', 'stok', 'katalog', 'ayarlar'])
  })

  it('uygulama sayfaya göre belirlenir; ortak sayfada (Ürün, Ayarlar) tercih, yoksa ERP; modülü olmayan uygulamaya düşülmez', () => {
    expect(uygulamaBelirle(TAM, 'yazilar')).toBe('magaza')
    expect(uygulamaBelirle(TAM, 'takip', 'magaza')).toBe('erp')
    expect(uygulamaBelirle(TAM, 'masa', 'magaza')).toBe('erp')
    expect(uygulamaBelirle(TAM, 'urunler')).toBe('erp')
    expect(uygulamaBelirle(TAM, 'urunler', 'magaza')).toBe('magaza')
    expect(uygulamaBelirle(TAM, undefined, 'magaza')).toBe('magaza')
    expect(uygulamaBelirle(TAM.filter((x) => x.id !== 'magaza'), 'urunler', 'magaza')).toBe('erp')
    expect(uygulamaBelirle(TAM.filter((x) => x.id === 'magaza' || x.id === 'katalog'), 'urunler', 'erp')).toBe('magaza')
  })

  it('uygulamaKurucu: seçili uygulama ve liste, seçim saklanır; ERP hedefi Masa, Mağaza hedefi ilk sayfa', () => {
    const git = vi.fn()
    const sec = vi.fn()
    const erpte = uygulamaKurucu({ moduller: TAM, secili: 'takip', metin, git, sec })
    expect(erpte.secili).toBe('erp')
    expect(erpte.liste.map((u) => [u.id, u.secili])).toEqual([['erp', true], ['magaza', false]])
    erpte.liste[1]?.onSec?.()
    expect(sec).toHaveBeenLastCalledWith('magaza')
    expect(git).toHaveBeenLastCalledWith('/tr/panel/yazilar')
    const magazada = uygulamaKurucu({ moduller: TAM, secili: 'urunler', metin, git, tercih: 'magaza', sec })
    expect(magazada.secili).toBe('magaza')
    expect(magazada.ad).toBe(T('pn.app-magaza'))
    magazada.liste[0]?.onSec?.()
    expect(sec).toHaveBeenLastCalledWith('erp')
    expect(git).toHaveBeenLastCalledWith('/tr/panel')
  })

  it('girisAdresi: Masa varsa Masa, Mağaza uygulamasında ilk modülün ilk sayfası', () => {
    expect(girisAdresi(uygulamaSuz(TAM, 'erp'))).toBe('/tr/panel')
    expect(girisAdresi(uygulamaSuz(TAM, 'magaza'))).toBe('/tr/panel/urunler')
    expect(girisAdresi([])).toBeUndefined()
  })

  it('İşler yalnız ERP uygulamasında kurulur; Mağaza uygulamasında yok', () => {
    expect(islerKurucu(TAM, 'erp')).toEqual({ id: 'takip', href: '/tr/panel/takip' })
    expect(islerKurucu(TAM, 'magaza')).toBeUndefined()
    expect(islerKurucu(TAM)).toEqual({ id: 'takip', href: '/tr/panel/takip' })
  })

  describe('kabukta', () => {
    afterEach(() => window.localStorage.clear())
    const magazaAcik = () => modul({ moduller: TAM, secili: 'yazilar', simgeler: panelSimgeleri() })

    it('masaüstü Mağaza: üst menüde Masa/ev simgesi yok, Modüller listesi 3 satır', () => {
      const { container } = render(kabuk(magazaAcik()))
      expect(container.querySelector('nav[data-erp-ustnav] a[aria-label="Masa"]')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /^Mağaza/ }))
      expect([...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((a) => a.textContent)).toEqual(['Katalog', 'Mağaza', 'Ayarlar'])
    })

    it('masaüstü ERP: Masa ev simgesi var, Mağaza modülü listede yok', () => {
      const { container } = render(kabuk(modul({ moduller: TAM, secili: 'takip', simgeler: panelSimgeleri() })))
      expect(container.querySelector('nav[data-erp-ustnav] a[aria-label="Masa"]')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: /^Satış/ }))
      expect([...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((a) => a.textContent)).toEqual(['Satış', 'Stok', 'Katalog', 'Ayarlar'])
    })

    it('375 Mağaza: alt gezinti "Ara" (İşler yok); menü sayfası süzülmüş 3 modülü listeler', () => {
      genislik(375)
      const { container } = render(kabuk(magazaAcik()))
      const alt = container.querySelector('[data-erp-alt-nav]')
      expect(alt?.textContent).toContain(T('cp.ara'))
      expect(alt?.textContent).not.toContain(T('pn.isler'))
      fireEvent.click(screen.getByText(T('pn.alt-menu')))
      const liste = [...document.querySelectorAll('[role="dialog"] a')].map((a) => a.textContent)
      expect(liste).toEqual(['Katalog', 'Mağaza', 'Ayarlar'])
    })

    it('375 ERP: alt gezintide "İşler" (Ara yok)', () => {
      genislik(375)
      const { container } = render(kabuk(modul({ moduller: TAM, secili: 'takip', simgeler: panelSimgeleri() })))
      const alt = container.querySelector('[data-erp-alt-nav]')
      expect(alt?.textContent).toContain(T('pn.isler'))
      expect(alt?.textContent).not.toContain(T('cp.ara'))
    })

    it('ortak Ürün sayfasında saklanan tercih uygulamayı belirler', () => {
      window.localStorage.setItem('vh-uygulama', 'magaza')
      const { container } = render(kabuk(modul({ moduller: TAM, secili: 'urunler', simgeler: panelSimgeleri() })))
      expect(container.querySelector('nav[data-erp-ustnav] a[aria-label="Masa"]')).toBeNull()
      expect(window.localStorage.getItem('vh-uygulama')).toBe('magaza')
    })

    it('uygulamaya ait sayfa son seçilen uygulamayı yazar', () => {
      render(kabuk(magazaAcik()))
      expect(window.localStorage.getItem('vh-uygulama')).toBe('magaza')
    })
  })
})

describe('375 üst çubuk marka işareti', () => {
  it('simgeler isaret anahtarı taşır ve svg adresidir', () => {
    expect(panelSimgeleri()['isaret']).toMatch(/svg/)
  })

  it('üst çubuğun solunda işaret (44x44 dokunma alanı) uygulama değiştiriciden önce gelir', () => {
    genislik(375)
    const MAG: PanelModulKaydi[] = [
      ...MODULLER,
      { id: 'magaza', ad: 'Mağaza', menu: [{ id: 'g-icerik', ad: 'İçerik', alti: [{ id: 'yazilar', ad: 'Yazılar', href: '/tr/panel/yazilar' }] }] },
    ]
    const { container } = render(kabuk(modul({ moduller: MAG, simgeler: panelSimgeleri() })))
    const baslik = container.querySelector('[data-erp-mobil-ust] header')
    const ilk = baslik?.firstElementChild as HTMLElement | null
    expect(ilk?.tagName).toBe('A')
    expect(ilk?.querySelector('img')?.getAttribute('src')).toBe(panelSimgeleri()['isaret'])
    expect(ilk?.style.width).toBe('var(--hedef-min)')
    expect(ilk?.nextElementSibling?.hasAttribute('data-erp-uyg-dugme')).toBe(true)
    // İşaret verilmezse çizilmez.
    cleanup()
    const { container: bos } = render(kabuk(modul({ moduller: MAG })))
    expect(bos.querySelector('[data-erp-mobil-ust] header img')).toBeNull()
  })
})

describe('Ctrl K komut satırları (prototip katalog.js tekKutu.ara)', () => {
  it('"fiyat" Eylemler grubunda Yeni teklif komutunu verir; hedefi olmayan komut "Henüz açık değil" der, gezinmez', () => {
    const git = vi.fn()
    const henuz = vi.fn()
    const ara = tekKutuKurucu(MODULLER, metin, git, 'tr', henuz).ara!
    const gruplar = ara('fiyat')
    expect(gruplar[0]?.id).toBe('eylem')
    expect(gruplar[0]?.ad).toBe(T('cp.g-eylem'))
    expect(gruplar[0]?.satirlar.map((s) => s.ad)).toEqual(['Yeni teklif'])
    gruplar[0]?.satirlar[0]?.onSec?.()
    expect(henuz).toHaveBeenCalledTimes(1)
    expect(git).not.toHaveBeenCalled()
  })

  it('hedef sayfası olan komut (yeni ürün) oraya gider', () => {
    const git = vi.fn()
    const henuz = vi.fn()
    const ara = tekKutuKurucu(MODULLER, metin, git, 'tr', henuz).ara!
    const urun = ara('model')[0]?.satirlar.find((s) => s.id === 'urun')
    expect(urun).toBeTruthy()
    urun?.onSec?.()
    expect(git).toHaveBeenCalledWith('/tr/panel/urunler/yeni')
    expect(henuz).not.toHaveBeenCalled()
  })

  it('komut adı da aranır (Türkçe hoşgörülü); komut ile sayfa eşleşirse Eylemler önce, Sayfalar sonra', () => {
    const ara = tekKutuKurucu(MODULLER, metin, vi.fn(), 'tr', vi.fn()).ara!
    expect(ara('GÖREV')[0]?.satirlar.map((s) => s.id)).toEqual(['gorev'])
    expect(ara('teklif').map((g) => g.id)).toEqual(['eylem', 'sayfalar'])
    expect(ara('zzz')).toEqual([])
  })

  it('Ctrl K kutusunda "fiyat" yazıp komutu seçince tost "Henüz açık değil" yazar', () => {
    render(kabuk(modul()))
    fireEvent.click(screen.getByRole('button', { name: /Ctrl K|Ara/ }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'fiyat' } })
    expect(screen.getByText(T('cp.g-eylem'))).toBeTruthy()
    fireEvent.click(screen.getByText('Yeni teklif'))
    expect(screen.getByRole('status').textContent).toContain(HENUZ)
    expect(gezinme.push).not.toHaveBeenCalled()
  })
})
