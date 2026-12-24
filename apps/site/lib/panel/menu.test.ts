import { describe, expect, it } from 'vitest'
import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk'
import { KURULU_SAYFALAR, PANEL_KOKU, PANEL_OLCUM_KOKU, panelAdresi, planSayfasiMi, sayfaAdresi, tabanAdresi } from './adres'
import { panelModulleri } from './menu'
import { PLAN_SAYFALARI } from './modul-plan'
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

  it('kurulu sayfa gerçek rotaya, diğeri iskelete gider', () => {
    expect(KURULU_SAYFALAR).toEqual({ talepler: 'talepler' })
    expect(sayfaAdresi('tr', 'talepler')).toBe('/tr/panel/talepler')
    expect(sayfaAdresi('en', 'teklifler')).toBe('/en/panel/plan/teklifler')
  })
})

describe('panelModulleri: modül menüsü 58 sayfanın hepsini gösterir', () => {
  it.each(['tr', 'en'] as const)('%s: Masa + dokuz menü modülü, 58 yaprak', (dil) => {
    const moduller = panelModulleri(dil)
    expect(moduller[0]).toMatchObject({ id: 'masa', ana: true, href: `/${dil}/panel` })
    expect(moduller.slice(1).map((m) => m.id)).toEqual(['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog'])
    const sayfalar = yapraklar(moduller)
    expect(sayfalar).toHaveLength(58)
    expect(sayfalar.map((o) => o.id).sort()).toEqual(Object.keys(PLAN_SAYFALARI).sort())
  })

  it('talepler gerçek rotaya gider ve plan etiketi taşımaz; öteki 57 satır plan etiketli ve iskelet adreslidir', () => {
    const sayfalar = yapraklar(panelModulleri('tr'))
    const talepler = sayfalar.find((o) => o.id === 'talepler')
    expect(talepler?.href).toBe('/tr/panel/talepler')
    expect(talepler?.plan).toBeUndefined()
    const plan = sayfalar.filter((o) => o.id !== 'talepler')
    expect(plan).toHaveLength(57)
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

  it('menüde olmayan adres için undefined', () => {
    expect(seciliKimlik('/tr/panel/belge-onizle', moduller)).toBeUndefined()
    expect(seciliKimlik('/tr/panel/plan/yok', moduller)).toBeUndefined()
  })
})

describe('ölçüm tabanı (TSR-257 ek): menü /panel-olcum altına gider, gerçek /panel adresleri değişmez', () => {
  it('tabanAdresi: verilen taban, dil öneki Dil değerinden; panelAdresi aynı çıktıyı vermeye devam eder', () => {
    expect(tabanAdresi(PANEL_OLCUM_KOKU, 'tr')).toBe('/tr/panel-olcum')
    expect(tabanAdresi(PANEL_OLCUM_KOKU, 'en', 'plan', 'mu-kasa')).toBe('/en/panel-olcum/plan/mu-kasa')
    expect(panelAdresi('tr')).toBe('/tr/panel')
    expect(panelAdresi('en', 'plan', 'mu-kasa')).toBe('/en/panel/plan/mu-kasa')
    expect(sayfaAdresi('tr', 'talepler')).toBe('/tr/panel/talepler')
    expect(sayfaAdresi('en', 'teklifler')).toBe('/en/panel/plan/teklifler')
  })

  it.each(['tr', 'en'] as const)('%s: Masa ve 58 yaprağın hepsi /panel-olcum altında; hiçbiri /panel/ gerçek adresine gitmez', (dil) => {
    const moduller = panelModulleri(dil, PANEL_OLCUM_KOKU)
    expect(moduller[0]).toMatchObject({ id: 'masa', href: `/${dil}/panel-olcum` })
    const sayfalar = yapraklar(moduller)
    expect(sayfalar).toHaveLength(58)
    for (const oge of sayfalar) {
      expect(oge.href, oge.id).toBe(`/${dil}/panel-olcum/plan/${oge.id}`)
      expect(oge.href?.includes('/panel/'), oge.id).toBe(false)
    }
  })

  it('kurulu sayfa (talepler) ölçümde de iskelete gider (kurulu sayfalar ölçüm kapsamı dışı) ve plan etiketi gerçek menüdekiyle aynı kalır', () => {
    const olcum = yapraklar(panelModulleri('tr', PANEL_OLCUM_KOKU)).find((o) => o.id === 'talepler')
    expect(olcum?.href).toBe('/tr/panel-olcum/plan/talepler')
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
    expect(seciliKimlik('/tr/panel-olcum/plan/talepler', moduller)).toBe('talepler')
    expect(seciliKimlik('/tr/panel-olcum/plan/yok', moduller)).toBeUndefined()
  })
})
