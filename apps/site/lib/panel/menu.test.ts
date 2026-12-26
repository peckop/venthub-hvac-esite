import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk'
import { KURULU_SAYFALAR, OLCUM_SAYFALARI, PANEL_KOKU, PANEL_OLCUM_KOKU, panelAdresi, planSayfasiMi, sayfaAdresi, tabanAdresi, urunKartiAdresi } from './adres'
import { panelModulleri } from './menu'
import { PLAN_SAYFALARI, type PlanSayfaKimligi } from './modul-plan'
import { seciliKimlik } from './secili'

function yapraklar(moduller: readonly PanelModulKaydi[]): PanelMenuOge[] {
  const gez = (ogeler: readonly PanelMenuOge[]): PanelMenuOge[] => ogeler.flatMap((o) => (o.alti ? gez(o.alti) : [o]))
  return moduller.flatMap((m) => gez(m.menu ?? []))
}

describe('adresler', () => {
  it('dil öneki Dil değerinden gelir, iki dilde panel kökü aynı', () => {
    expect(panelAdresi('tr')).toBe('/tr/panel')
    expect(panelAdresi('en', 'plan', 'mu-kasa')).toBe('/en/panel/plan/mu-kasa')
  })

  it('kimlik doğrulaması: nesne adları ve bilinmeyen kimlik sayılmaz', () => {
    expect(planSayfasiMi('s-rapor')).toBe(true)
    for (const kotu of ['', 'constructor', '__proto__', 'toString', 'olmayan', 'S-RAPOR']) expect(planSayfasiMi(kotu), kotu).toBe(false)
  })

  it('ürün kartı adresi: dil öneki Dil değerinden, kod kodlanır; menüde ayrı satırı yoktur (TSR-260)', () => {
    expect(urunKartiAdresi('tr', 'AVE-13034')).toBe('/tr/panel/urunler/AVE-13034')
    expect(urunKartiAdresi('en', 'yeni')).toBe('/en/panel/urunler/yeni')
    expect(urunKartiAdresi('tr', 'A B/C?d#e')).toBe('/tr/panel/urunler/A%20B%2FC%3Fd%23e')
    const href = new Set(
      panelModulleri('tr')
        .flatMap((m) => m.menu ?? [])
        .flatMap((g) => g.alti ?? [])
        .map((o) => o.href),
    )
    expect(href.has(urunKartiAdresi('tr', 'AVE-13034'))).toBe(false)
  })

  it('kurulu sayfa gerçek rotaya, diğeri iskelete gider', () => {
    // Elle sayı yok (her panel PR'ında çakışırdı): her kurulu kimlik planda olmalı ve gerçek rotaya gitmeli, kurulu olmayan plan iskeletine düşmeli.
    for (const [kimlik, yol] of Object.entries(KURULU_SAYFALAR)) {
      expect(Object.hasOwn(PLAN_SAYFALARI, kimlik), `${kimlik} planda yok`).toBe(true)
      // Yol parçaları ve isteğe bağlı tek sorgu (`urunler?seviye=seri`).
      expect(yol, kimlik).toMatch(/^[a-z0-9-]+(\/[a-z0-9-]+)*(\?[a-z0-9-]+=[a-z0-9-]+)?$/)
      expect(sayfaAdresi('tr', kimlik as PlanSayfaKimligi), kimlik).toBe(`/tr/panel/${yol}`)
    }
    for (const kimlik of Object.keys(PLAN_SAYFALARI) as PlanSayfaKimligi[]) {
      if (!Object.hasOwn(KURULU_SAYFALAR, kimlik)) expect(sayfaAdresi('tr', kimlik), kimlik).toBe(`/tr/panel/plan/${kimlik}`)
    }
    expect(sayfaAdresi('tr', 'talepler')).toBe('/tr/panel/talepler')
    expect(sayfaAdresi('en', 'urunler')).toBe('/en/panel/urunler')
    expect(sayfaAdresi('en', 'teklifler')).toBe('/en/panel/teklifler')
    expect(sayfaAdresi('en', 'siparisler')).toBe('/en/panel/plan/siparisler')
    expect(sayfaAdresi('tr', 'anasayfa')).toBe('/tr/panel/katalog-icerigi/ana-sayfa')
    expect(sayfaAdresi('en', 'rehberler')).toBe('/en/panel/katalog-icerigi/bilgi-merkezi')
  })
})

describe('panelModulleri: modül menüsü planın bütün sayfalarını gösterir', () => {
  it.each(['tr', 'en'] as const)('%s: Masa + dokuz menü modülü + Ayarlar satırı, yaprak sayısı plandaki sayfa sayısı', (dil) => {
    const moduller = panelModulleri(dil)
    expect(moduller[0]).toMatchObject({ id: 'masa', ana: true, href: `/${dil}/panel` })
    expect(moduller.slice(1).map((m) => m.id)).toEqual(['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog', 'ayarlar'])
    const sayfalar = yapraklar(moduller)
    expect(sayfalar).toHaveLength(Object.keys(PLAN_SAYFALARI).length)
    expect(sayfalar.map((o) => o.id).sort()).toEqual(Object.keys(PLAN_SAYFALARI).sort())
  })

  it('kurulu sayfalar gerçek rotaya gider ve plan etiketi taşımaz; kalan satırların hepsi plan etiketli ve iskelet adreslidir', () => {
    const sayfalar = yapraklar(panelModulleri('tr'))
    const talepler = sayfalar.find((o) => o.id === 'talepler')
    expect(talepler?.href).toBe('/tr/panel/talepler')
    expect(talepler?.plan).toBeUndefined()
    const urunler = sayfalar.find((o) => o.id === 'urunler')
    expect(urunler?.href).toBe('/tr/panel/urunler')
    expect(urunler?.plan).toBeUndefined()
    const kurulu = sayfalar.filter((o) => Object.hasOwn(KURULU_SAYFALAR, o.id))
    expect(kurulu).toHaveLength(Object.keys(KURULU_SAYFALAR).length)
    for (const oge of kurulu) expect(oge.plan, oge.id).toBeUndefined()
    const plan = sayfalar.filter((o) => !Object.hasOwn(KURULU_SAYFALAR, o.id))
    expect(plan).toHaveLength(sayfalar.length - Object.keys(KURULU_SAYFALAR).length)
    for (const oge of plan) {
      expect(oge.plan, oge.id).toBe(true)
      expect(oge.href, oge.id).toBe(`/tr/panel/plan/${oge.id}`)
    }
  })

  it('EN adreslerde dil öneki en, adlar İngilizce; hiçbir ad ham sözlük anahtarı değil', () => {
    const moduller = panelModulleri('en')
    const sayfalar = yapraklar(moduller)
    for (const oge of sayfalar) expect(oge.href?.startsWith('/en/panel/'), oge.id).toBe(true)
    const adlar = [...moduller.map((m) => m.ad), ...moduller.flatMap((m) => (m.menu ?? []).map((g) => g.ad)), ...sayfalar.map((o) => o.ad)]
    for (const ad of adlar) expect(ad.trim() !== '' && !/^(pn|go)\./.test(ad), ad).toBe(true)
    expect(moduller.find((m) => m.id === 'satis')?.ad).toBe('Sales')
  })
})

describe('seciliKimlik', () => {
  const moduller = panelModulleri('tr')

  it('Masa, iskelet sayfası ve kurulu sayfa kendi menü kimliğini verir; dil, mobil önek ve sondaki / etkilemez', () => {
    expect(seciliKimlik('/tr/panel', moduller)).toBe('masa')
    expect(seciliKimlik('/tr/panel/', moduller)).toBe('masa')
    expect(seciliKimlik('/tr/panel/plan/s-rapor', moduller)).toBe('s-rapor')
    expect(seciliKimlik('/tr/panel/talepler', moduller)).toBe('talepler')
    expect(seciliKimlik('/en/panel/plan/mu-kasa/', moduller)).toBe('mu-kasa')
  })

  it('alt sayfa (ürün kartı) üst menü satırını seçili gösterir; kök Masa alt sayfa sahiplenmez', () => {
    expect(seciliKimlik('/tr/panel/urunler/AVE-13034', moduller)).toBe(seciliKimlik('/tr/panel/urunler', moduller))
    expect(seciliKimlik('/tr/panel/urunler/AVE-13034', moduller)).toBeDefined()
    expect(seciliKimlik('/tr/panel/belge-onizle/x', moduller)).toBeUndefined()
  })

  it('menüde olmayan adres için undefined', () => {
    expect(seciliKimlik('/tr/panel/belge-onizle', moduller)).toBeUndefined()
    expect(seciliKimlik('/tr/panel/plan/yok', moduller)).toBeUndefined()
  })

  it('aynı yolu paylaşan satırlar sorguya göre ayrılır: Ürünler sorgusuz, Seriler ?seviye=seri (TSR-264)', () => {
    expect(seciliKimlik('/tr/panel/urunler', moduller)).toBe('urunler')
    expect(seciliKimlik('/tr/panel/urunler', moduller, '')).toBe('urunler')
    expect(seciliKimlik('/tr/panel/urunler', moduller, 'seviye=seri')).toBe('seriler')
    expect(seciliKimlik('/en/panel/urunler', moduller, new URLSearchParams('seviye=seri&sayfa=2'))).toBe('seriler')
    // Seriler'in sorgusu yok ya da başka değerdeyse Seriler seçilmez, Ürünler kalır; ilgisiz sorgu (arama, sayfa) Ürünler'i bozmaz.
    expect(seciliKimlik('/tr/panel/urunler', moduller, 'seviye=model')).toBe('urunler')
    expect(seciliKimlik('/tr/panel/urunler', moduller, 'lk-ara=fan&sayfa=2')).toBe('urunler')
    // Alt sayfa (ürün kartı) sorgudan bağımsız Ürünler'dir.
    expect(seciliKimlik('/tr/panel/urunler/AVE-13034', moduller, 'seviye=seri')).toBe('urunler')
  })

  it('sorgulu satır en özgül eşleşmedir; eşit puanda menü sırasındaki ilk satır kazanır (sentetik menü)', () => {
    const sentetik = [
      {
        id: 'mag',
        ad: 'Mağaza',
        menu: [
          { id: 'a', ad: 'A', href: '/tr/panel/x' },
          { id: 'b', ad: 'B', href: '/tr/panel/x?kip=site' },
          { id: 'c', ad: 'C', href: '/tr/panel/x?kip=site&dil=en' },
        ],
      },
    ] as unknown as Parameters<typeof seciliKimlik>[1]
    expect(seciliKimlik('/tr/panel/x', sentetik)).toBe('a')
    expect(seciliKimlik('/tr/panel/x', sentetik, 'kip=site')).toBe('b')
    expect(seciliKimlik('/tr/panel/x', sentetik, 'kip=site&dil=en')).toBe('c')
    expect(seciliKimlik('/tr/panel/x', sentetik, 'kip=baska')).toBe('a')
  })

  it('gerçek menü: Mağaza ayar ekranları kendi adreslerinde seçilir, Firma bilgileri kabuk Ayarlar satırında', () => {
    const moduller = panelModulleri('tr')
    expect(seciliKimlik('/tr/panel/ayarlar/odeme-kargo', moduller)).toBe('site-satis')
    expect(seciliKimlik('/tr/panel/ayarlar/yasal', moduller)).toBe('site-yasal')
    expect(seciliKimlik('/tr/panel/ayarlar/site-bilgileri', moduller)).toBe('site-bilgi')
    expect(seciliKimlik('/tr/panel/ayarlar/firma', moduller)).toBe('ayarlar')
  })

  it('gerçek menü: Ürünler, Seriler ve Sitede ürünler aynı yolu paylaşır, her biri yalnız kendi adresinde seçilir', () => {
    const moduller = panelModulleri('tr')
    expect(seciliKimlik('/tr/panel/urunler', moduller)).toBe('urunler')
    expect(seciliKimlik('/tr/panel/urunler', moduller, 'seviye=seri')).toBe('seriler')
    expect(seciliKimlik('/tr/panel/urunler', moduller, 'kip=site')).toBe('site-urunler')
  })
})

describe('ölçüm tabanı (TSR-257 ek): menü /panel-olcum altına gider, gerçek /panel adresleri değişmez', () => {
  it('tabanAdresi: verilen taban, dil öneki Dil değerinden; panelAdresi aynı çıktıyı vermeye devam eder', () => {
    expect(tabanAdresi(PANEL_OLCUM_KOKU, 'tr')).toBe('/tr/panel-olcum')
    expect(tabanAdresi(PANEL_OLCUM_KOKU, 'en', 'plan', 'mu-kasa')).toBe('/en/panel-olcum/plan/mu-kasa')
    expect(panelAdresi('tr')).toBe('/tr/panel')
    expect(panelAdresi('en', 'plan', 'mu-kasa')).toBe('/en/panel/plan/mu-kasa')
    expect(sayfaAdresi('tr', 'talepler')).toBe('/tr/panel/talepler')
    expect(sayfaAdresi('en', 'teklifler')).toBe('/en/panel/teklifler')
    expect(sayfaAdresi('en', 'siparisler')).toBe('/en/panel/plan/siparisler')
  })

  it.each(['tr', 'en'] as const)('%s: Masa ve planın bütün yaprakları /panel-olcum altında; hiçbiri /panel/ gerçek adresine gitmez', (dil) => {
    const moduller = panelModulleri(dil, PANEL_OLCUM_KOKU)
    expect(moduller[0]).toMatchObject({ id: 'masa', href: `/${dil}/panel-olcum` })
    const sayfalar = yapraklar(moduller)
    // Elle sayı yok: plan her panel PR'ında büyür.
    expect(sayfalar).toHaveLength(Object.keys(PLAN_SAYFALARI).length)
    for (const oge of sayfalar) {
      const kurulu = OLCUM_SAYFALARI.has(oge.id as PlanSayfaKimligi) ? KURULU_SAYFALAR[oge.id as PlanSayfaKimligi] : undefined
      expect(oge.href, oge.id).toBe(kurulu === undefined ? `/${dil}/panel-olcum/plan/${oge.id}` : `/${dil}/panel-olcum/${kurulu}`)
      expect(oge.href?.includes('/panel/'), oge.id).toBe(false)
    }
  })

  it('Ayarlar satırı ölçüm tabanında /panel-olcum/ayarlar/firma, gerçek tabanda /panel/ayarlar/firma', () => {
    expect(panelModulleri('tr', PANEL_OLCUM_KOKU).find((m) => m.id === 'ayarlar')?.href).toBe('/tr/panel-olcum/ayarlar/firma')
    expect(panelModulleri('tr').find((m) => m.id === 'ayarlar')?.href).toBe('/tr/panel/ayarlar/firma')
  })

  it('ölçüm sayfası olan kimlik KURULU_SAYFALAR\'da da vardır ve ölçüm rotasının dosyası app/ altında bulunur; gerçek menü adresi değişmez', () => {
    const kok = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'app', '[lang]', '(panel-olcum)', 'panel-olcum')
    for (const kimlik of OLCUM_SAYFALARI) {
      const yol = KURULU_SAYFALAR[kimlik]
      expect(yol, kimlik).toBeDefined()
      expect(existsSync(path.join(kok, ...(yol ?? '').split('?')[0]!.split('/'), 'page.tsx')), `${kimlik}: ölçüm rotası yok`).toBe(true)
      expect(sayfaAdresi('tr', kimlik), kimlik).toBe(`/tr/panel/${yol}`)
      expect(sayfaAdresi('tr', kimlik, PANEL_OLCUM_KOKU), kimlik).toBe(`/tr/panel-olcum/${yol}`)
    }
  })

  it('kurulu sayfa (gorseller) ölçümde de iskelete gider (kurulu sayfalar ölçüm kapsamı dışı) ve plan etiketi gerçek menüdekiyle aynı kalır', () => {
    const olcum = yapraklar(panelModulleri('tr', PANEL_OLCUM_KOKU)).find((o) => o.id === 'gorseller')
    expect(olcum?.href).toBe('/tr/panel-olcum/plan/gorseller')
    expect(olcum?.plan).toBeUndefined()
  })

  it('taban verilmezse çıktı eskisiyle birebir aynıdır (geriye uyum)', () => {
    expect(panelModulleri('tr', PANEL_KOKU)).toEqual(panelModulleri('tr'))
  })

  it('seciliKimlik /panel-olcum adresinde de çalışır (Masa, iskelet; dil ve sondaki / etkilemez)', () => {
    const moduller = panelModulleri('tr', PANEL_OLCUM_KOKU)
    expect(seciliKimlik('/tr/panel-olcum', moduller)).toBe('masa')
    expect(seciliKimlik('/tr/panel-olcum/', moduller)).toBe('masa')
    expect(seciliKimlik('/tr/panel-olcum/plan/s-rapor', moduller)).toBe('s-rapor')
    expect(seciliKimlik('/tr/panel-olcum/plan/gorseller', moduller)).toBe('gorseller')
    expect(seciliKimlik('/tr/panel-olcum/plan/yok', moduller)).toBeUndefined()
  })
})

describe('Ayarlar ve Markalar satırı (TSR-256, URN-375)', () => {
  const moduller = panelModulleri('tr')

  it('Ayarlar kabuk menüsünde tek satırdır: şeridin dibinde, ilk ayar sayfası olan Firma bilgilerine gider; Satış › Ayarlar altına satır eklenmez', () => {
    const ayarlar = moduller.find((m) => m.id === 'ayarlar')
    expect(ayarlar).toMatchObject({ alt: true, href: '/tr/panel/ayarlar/firma' })
    expect(ayarlar?.menu).toBeUndefined()
    const satis = moduller.find((m) => m.id === 'satis')
    expect(satis?.menu?.flatMap((g) => (g.alti ?? []).map((o) => o.href))).not.toContain('/tr/panel/ayarlar/firma')
  })

  it('ayar sayfası Ayarlar satırını, markalar sayfası Markalar satırını seçili gösterir', () => {
    expect(seciliKimlik('/tr/panel/ayarlar/firma', moduller)).toBe('ayarlar')
    expect(seciliKimlik('/en/panel/ayarlar/firma/', panelModulleri('en'))).toBe('ayarlar')
    expect(seciliKimlik('/tr/panel/markalar', moduller)).toBe('markalar')
  })
})
