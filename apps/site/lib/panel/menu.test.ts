import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk'
import { uygulamaSuz } from '@/components/kabuk/panel-ust-serit'
import { KURULU_SAYFALAR, OLCUM_SAYFALARI, PANEL_KOKU, PANEL_OLCUM_KOKU, panelAdresi, planSayfasiMi, sayfaAdresi, tabanAdresi, urunKartiAdresi } from './adres'
import { panelModulleri } from './menu'
import { AYAR_SEKMELERI, AYARLAR_GENEL, PLAN_SAYFALARI, type PlanSayfaKimligi } from './modul-plan'
import { seciliKimlik } from './secili'

function yapraklar(moduller: readonly PanelModulKaydi[]): PanelMenuOge[] {
  const gez = (ogeler: readonly PanelMenuOge[]): PanelMenuOge[] => ogeler.flatMap((o) => (o.alti ? gez(o.alti) : [o]))
  return moduller.flatMap((m) => gez(m.menu ?? []))
}

/** Ayarlar şeridi modülü modül menülerinden türer (aynı sayfa iki yerde): sayfa sayımı modül menüleriyle yapılır. */
const modulYapraklari = (moduller: readonly PanelModulKaydi[]): PanelMenuOge[] => yapraklar(moduller.filter((m) => m.id !== 'ayarlar'))
/** Modül menülerinde YER ALMAYAN plan kimlikleri: Ayarlar ilk grubu ve Satış ayarları sekmeleri. */
const MODUL_DISI = new Set<string>([...AYARLAR_GENEL, ...Object.values(AYAR_SEKMELERI).flat()])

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
  it.each(['tr', 'en'] as const)('%s: Masa + dokuz menü modülü (prototip SIRA sırası) + Ayarlar şeridi; modül menülerinin yaprakları planın geri kalanıdır', (dil) => {
    const moduller = panelModulleri(dil)
    expect(moduller[0]).toMatchObject({ id: 'masa', ana: true, href: `/${dil}/panel` })
    // Prototip moduller.js SIRA (satır 38, mh hariç): Satış, Satınalma, Stok, Üretim, Servis, Cari, Ürün, Ön muhasebe, Mağaza; Ayarlar şeridin dibinde.
    expect(moduller.slice(1).map((m) => m.id)).toEqual(['satis', 'satinalma', 'stok', 'uretim', 'servis', 'cari', 'katalog', 'muhasebe', 'magaza', 'ayarlar'])
    const sayfalar = modulYapraklari(moduller)
    const beklenen = Object.keys(PLAN_SAYFALARI).filter((k) => !MODUL_DISI.has(k))
    expect(sayfalar).toHaveLength(beklenen.length)
    expect(sayfalar.map((o) => o.id).sort()).toEqual([...beklenen].sort())
  })

  it('Ayarlar şeridi uygulamaya göre süzülür (moduller.js 78): ERP\'de Mağaza ayar grubu yok, Mağaza uygulamasında yalnız Firma, Ürün ve Mağaza; Mağaza modül menüsü satırları yerinde ve seçilir', () => {
    const moduller = panelModulleri('tr')
    const gruplar = (uyg: 'erp' | 'magaza') => uygulamaSuz(moduller, uyg).find((m) => m.id === 'ayarlar')?.menu?.map((g) => g.id)
    expect(gruplar('erp')).toEqual(['ag-firma', 'ag-satis', 'ag-satinalma', 'ag-stok', 'ag-servis', 'ag-cari', 'ag-katalog', 'ag-muhasebe'])
    expect(gruplar('magaza')).toEqual(['ag-firma', 'ag-katalog', 'ag-magaza'])
    const magaza = uygulamaSuz(moduller, 'magaza').find((m) => m.id === 'magaza')
    expect(magaza?.menu?.find((g) => g.id === 'pn.g-ayar-m')?.alti?.map((o) => o.id)).toEqual(['site-satis', 'site-yasal', 'site-bayi', 'site-seo'])
    expect(seciliKimlik('/tr/panel/ayarlar/yasal', moduller)).toBe('site-yasal')
  })

  it('Yakında grubu (prototip yakindaTopla 65-67): yalnız prototipte iskelete düşen maddeler modülün sonuna toplanır; Üretim düz altı madde, öteki modüllerin grupları değişmez', () => {
    const moduller = panelModulleri('tr')
    const grupSon = (kimlik: string) => moduller.find((m) => m.id === kimlik)?.menu ?? []
    const uretim = grupSon('uretim')
    expect(uretim.map((g) => g.id)).toEqual(['pn.g-yakinda'])
    expect(uretim[0]?.ad).toBe('Yakında')
    expect(uretim[0]?.alti?.map((o) => o.id)).toEqual(['ur-talep', 'ur-fason', 'ur-sevk', 'ur-kabul', 'ur-maliyet', 'ur-ayarlar'])
    for (const kimlik of moduller.map((m) => m.id).filter((k) => k !== 'uretim' && k !== 'masa' && k !== 'ayarlar')) {
      expect(grupSon(kimlik).some((g) => g.id === 'pn.g-yakinda'), kimlik).toBe(false)
    }
    // Prototipte sayfası olup bizde kurulmayan madde kendi grubunda, plan etiketiyle kalır.
    expect(grupSon('satis')[0]?.alti?.find((o) => o.id === 'siparisler')).toMatchObject({ plan: true })
    expect(grupSon('muhasebe').map((g) => g.id)).toEqual(['pn.g-mu-is', 'pn.g-mu-kayit', 'pn.g-mu-rapor', 'pn.g-mu-ayar'])
  })

  it('küme ayracı (prototip KUME): iş modülleri | Cari ve Ürün | Ön muhasebe | Mağaza; ilk modülde ve küme içinde yok', () => {
    expect(panelModulleri('tr').filter((m) => m.ayrac === true).map((m) => m.id)).toEqual(['cari', 'muhasebe', 'magaza'])
  })

  it('kurulu sayfalar gerçek rotaya gider ve plan etiketi taşımaz; kalan satırların hepsi plan etiketli ve iskelet adreslidir', () => {
    const sayfalar = modulYapraklari(panelModulleri('tr'))
    const talepler = sayfalar.find((o) => o.id === 'talepler')
    expect(talepler?.href).toBe('/tr/panel/talepler')
    expect(talepler?.plan).toBeUndefined()
    const urunler = sayfalar.find((o) => o.id === 'urunler')
    expect(urunler?.href).toBe('/tr/panel/urunler')
    expect(urunler?.plan).toBeUndefined()
    const kurulu = sayfalar.filter((o) => Object.hasOwn(KURULU_SAYFALAR, o.id))
    expect(kurulu).toHaveLength(Object.keys(KURULU_SAYFALAR).filter((k) => !MODUL_DISI.has(k)).length)
    for (const oge of kurulu) expect(oge.plan, oge.id).toBeUndefined()
    const plan = sayfalar.filter((o) => !Object.hasOwn(KURULU_SAYFALAR, o.id))
    expect(plan).toHaveLength(sayfalar.length - kurulu.length)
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
    expect(seciliKimlik('/tr/panel/ayarlar/firma', moduller)).toBe('firma')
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
    // Elle sayı yok: plan her panel PR'ında büyür. Sayfa iki yerde olabilir (modül menüsü ve Ayarlar şeridi): benzersiz kimlikler planın sekme dışı hepsidir.
    expect(new Set(sayfalar.map((o) => o.id))).toEqual(new Set(Object.keys(PLAN_SAYFALARI).filter((k) => !Object.values(AYAR_SEKMELERI).flat().includes(k as PlanSayfaKimligi))))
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

  it('Ayarlar şeridin dibindedir: simgesi ilk ayar sayfası olan Firma bilgilerine gider (href), menüsü prototipteki gibi doludur; Satış › Ayarlar altına Firma satırı eklenmez', () => {
    const ayarlar = moduller.find((m) => m.id === 'ayarlar')
    expect(ayarlar).toMatchObject({ alt: true, href: '/tr/panel/ayarlar/firma' })
    expect(ayarlar?.menu?.length).toBeGreaterThan(1)
    const satis = moduller.find((m) => m.id === 'satis')
    expect(satis?.menu?.flatMap((g) => (g.alti ?? []).map((o) => o.href))).not.toContain('/tr/panel/ayarlar/firma')
  })

  it('Ayarlar menüsü (prototip moduller.js 77-79): ilk grup Firma (altı satır, Kullanıcılar ve roller adıyla), sonra her modülün Ayarlar grubu modül adıyla, aynı sırada', () => {
    const menu = moduller.find((m) => m.id === 'ayarlar')?.menu ?? []
    expect(menu[0]?.id).toBe('ag-firma')
    expect(menu[0]?.ad).toBe('Firma')
    expect(menu[0]?.alti?.map((o) => [o.id, o.ad])).toEqual([
      ['firma', 'Firma bilgileri'],
      ['ay-numara', 'Numara biçimleri'],
      ['ay-eposta', 'E-posta şablonları'],
      ['ay-onay-kural', 'Onay kuralları'],
      ['ay-ortak', 'Ortak listeler'],
      ['kullanicilar', 'Kullanıcılar ve roller'],
    ])
    expect(menu.slice(1).map((g) => [g.id, g.ad, (g.alti ?? []).map((o) => o.id)])).toEqual([
      ['ag-satis', 'Satış', ['ay-satis']],
      ['ag-satinalma', 'Satınalma', ['sa-ayarlar']],
      ['ag-stok', 'Stok', ['st-ayarlar']],
      ['ag-servis', 'Servis', ['sv-ayarlar']],
      ['ag-cari', 'Cari', ['c-ayarlar']],
      ['ag-katalog', 'Ürün', ['teknik', 'k-iliski', 'k-birim']],
      ['ag-muhasebe', 'Ön muhasebe', ['mu-ayarlar', 'mu-odeme-kosul', 'mu-esles-kural']],
      ['ag-magaza', 'Mağaza', ['site-satis', 'site-yasal', 'site-bayi', 'site-seo']],
    ])
    // Kurulu satır gerçek rotaya gider, kurulmamış satır plan etiketli iskelete.
    expect(menu[0]?.alti?.find((o) => o.id === 'firma')).toMatchObject({ href: '/tr/panel/ayarlar/firma' })
    expect(menu[0]?.alti?.find((o) => o.id === 'firma')?.plan).toBeUndefined()
    expect(menu[0]?.alti?.find((o) => o.id === 'ay-numara')).toMatchObject({ href: '/tr/panel/plan/ay-numara', plan: true })
    // URN-413 B: Ortak listeler kuruludur (gerçek rota, plan etiketi yok); Ürün ayarlarındaki Ölçü birimleri aynı sayfanın ölçü birimleri kartına iner.
    expect(menu[0]?.alti?.find((o) => o.id === 'ay-ortak')).toMatchObject({ href: '/tr/panel/ayarlar/ortak-listeler' })
    expect(menu[0]?.alti?.find((o) => o.id === 'ay-ortak')?.plan).toBeUndefined()
    const kBirim = menu.find((g) => g.id === 'ag-katalog')?.alti?.find((o) => o.id === 'k-birim')
    expect(kBirim).toMatchObject({ href: '/tr/panel/ayarlar/ortak-listeler?bolum=birim' })
    expect(kBirim?.plan).toBeUndefined()
    expect(sayfaAdresi('tr', 'ay-ortak', PANEL_OLCUM_KOKU)).toBe('/tr/panel-olcum/ayarlar/ortak-listeler')
  })

  it('ayar sayfası kendi satırını, markalar sayfası Markalar satırını seçili gösterir; Satış ayarlarının sekmeleri menüde satır değildir ama planda durur', () => {
    expect(seciliKimlik('/tr/panel/ayarlar/firma', moduller)).toBe('firma')
    expect(seciliKimlik('/en/panel/ayarlar/firma/', panelModulleri('en'))).toBe('firma')
    expect(seciliKimlik('/tr/panel/markalar', moduller)).toBe('markalar')
    expect(seciliKimlik('/tr/panel/plan/ay-numara', moduller)).toBe('ay-numara')
    expect(seciliKimlik('/tr/panel/plan/sv-ayarlar', moduller)).toBe('sv-ayarlar')
    for (const sekme of AYAR_SEKMELERI['ay-satis'] ?? []) expect(yapraklar(moduller).some((o) => o.id === sekme), sekme).toBe(false)
  })
})
