import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DILLER } from '../lib/dil'
import { adresCoz } from '../lib/rota'
import { icYazimKarari } from '../lib/rota/ic-yazim'
import { HER_ZAMAN_404_SABLONLARI, PANEL_GRUBU, HESAP_OLCUM_GRUBU, HESAP_OLCUM_SABLONLARI, PANEL_OLCUM_GRUBU, PANEL_OLCUM_SABLONLARI, SAYFALAR, VERI_ISTEYEN_SABLONLAR, VITRIN_SAYFALARI } from './sayfalar'

/**
 * INV-YENI-SITE-A11Y-2 (ALT-273) — tarayıcı kapısının sayfa listesi (sayfalar.ts) ile `app/**\/page.tsx` eşliği.
 *
 * Tarayıcı kapısı (a11y.e2e.ts) yalnız listedeki adresleri tarar. Liste elle tutulursa Dalga 1'de eklenen bir vitrin sayfası listeye
 * girmeden birleşebilir ve kapı onu hiç görmeden yeşil kalır. Bu test o boşluğu kapatır:
 *  - `app/` altındaki her vitrin sayfasının rota şablonu VITRIN_SAYFALARI'nda olmalı (panel grubu hariç),
 *  - tablodaki her şablonun sayfası `app/` altında var olmalı (silinen sayfa listede kalmasın),
 *  - her şablon her dilde en az bir somut adresle taranmalı ve adresler şablona uymalı.
 */

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app')

/** `app/` altındaki bütün sayfa dosyalarının (page.tsx, .ts, .jsx, .js) `app/`'e göreli yolları (ileri eğik çizgiyle). */
function sayfaDosyalari(dizin: string, onek = ''): string[] {
  return readdirSync(dizin, { withFileTypes: true }).flatMap((g) => {
    const goreli = onek ? `${onek}/${g.name}` : g.name
    if (g.isDirectory()) return sayfaDosyalari(path.join(dizin, g.name), goreli)
    // Next.js varsayılan sayfa uzantıları (pageExtensions: tsx, ts, jsx, js) dördü de sayfa sayılır.
    return /^page\.(tsx|ts|jsx|js)$/.test(g.name) ? [goreli] : []
  })
}

/** `[lang]/(vitrin)/urun/[slug]/page.tsx` → `[lang]/urun/[slug]`; rota grupları ve dosya adı atılır. */
function sablonu(goreli: string): string {
  return goreli
    .split('/')
    .slice(0, -1)
    .filter((parca) => !(parca.startsWith('(') && parca.endsWith(')')))
    .join('/')
}

/** Şablonu somut adresle eşleştiren düzenli ifade; `[lang]` bir dil, diğer dinamik parçalar boş olmayan tek parça. */
function sablonDeseni(sablon: string): RegExp {
  const parcalar = sablon.split('/').map((p) => {
    if (p === '[lang]') return `(?:${DILLER.join('|')})`
    if (p.startsWith('[') && p.endsWith(']')) return '[^/]+'
    return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  })
  return new RegExp(`^/${parcalar.join('/')}$`)
}

const dosyalar = sayfaDosyalari(APP)
const vitrinSablonlari = [
  ...new Set(dosyalar.filter((d) => !d.split('/').some((p) => p === PANEL_GRUBU || p === PANEL_OLCUM_GRUBU || p === HESAP_OLCUM_GRUBU)).map(sablonu)),
].sort()

describe('INV-YENI-SITE-A11Y-2 — tarayıcı kapısı sayfa listesi ile app/**/page.tsx eşliği', () => {
  it('enstrüman: app/ altında sayfa bulunuyor ve şablon çıkarımı doğru', () => {
    expect(dosyalar.length).toBeGreaterThan(0)
    expect(sablonu('[lang]/(vitrin)/page.tsx')).toBe('[lang]')
    expect(sablonu('[lang]/(vitrin)/urun/[slug]/page.tsx')).toBe('[lang]/urun/[slug]')
    expect(sablonDeseni('[lang]/urun/[slug]').test('/tr/urun/abc')).toBe(true)
    expect(sablonDeseni('[lang]/urun/[slug]').test('/tr/urun')).toBe(false)
  })

  it('her vitrin sayfası listede (VITRIN_SAYFALARI ∪ HER_ZAMAN_404), listedeki her şablonun sayfası var', () => {
    expect([...Object.keys(VITRIN_SAYFALARI), ...HER_ZAMAN_404_SABLONLARI].sort()).toEqual(vitrinSablonlari)
  })

  it('panel ölçüm yolu: (panel-olcum) altındaki sayfalar PANEL_OLCUM_SABLONLARI ile birebir aynı (kalıp ya da önek yok)', () => {
    const olcum = dosyalar.filter((d) => d.split('/').includes(PANEL_OLCUM_GRUBU))
    expect(olcum.map(sablonu).sort()).toEqual([...PANEL_OLCUM_SABLONLARI].sort())
  })

  it('panel ölçüm yolu: listedeki her sayfa üretim koşulunu ve panelOlcumKapisi çağrısını taşır, gerçek yetki kapısını çağırmaz', () => {
    const olcum = dosyalar.filter((d) => d.split('/').includes(PANEL_OLCUM_GRUBU))
    expect(olcum.length).toBe(PANEL_OLCUM_SABLONLARI.length)
    for (const d of olcum) {
      const kaynak = readFileSync(path.join(APP, d), 'utf8')
      expect(kaynak, `${d}: üretim koşulu yok`).toContain("process.env.NODE_ENV === 'production'")
      expect(kaynak, `${d}: panelOlcumKapisi çağrısı yok`).toMatch(/await\s+panelOlcumKapisi\(\)/)
      expect(kaynak, `${d}: gerçek panel kapısı çağrılmamalı`).not.toMatch(/panelKapisi\(/)
    }
  })

  it('hesap ölçüm yolu: (hesap-olcum) altındaki sayfalar HESAP_OLCUM_SABLONLARI ile birebir aynı (kalıp ya da önek yok)', () => {
    const olcum = dosyalar.filter((d) => d.split('/').includes(HESAP_OLCUM_GRUBU))
    expect(olcum.map(sablonu).sort()).toEqual([...HESAP_OLCUM_SABLONLARI].sort())
  })

  it('hesap ölçüm yolu: listedeki her sayfa üretim koşulunu ve panelOlcumKapisi çağrısını taşır, gerçek yetki kapısını çağırmaz', () => {
    const olcum = dosyalar.filter((d) => d.split('/').includes(HESAP_OLCUM_GRUBU))
    expect(olcum.length).toBe(HESAP_OLCUM_SABLONLARI.length)
    for (const d of olcum) {
      const kaynak = readFileSync(path.join(APP, d), 'utf8')
      expect(kaynak, `${d}: üretim koşulu yok`).toContain("process.env.NODE_ENV === 'production'")
      expect(kaynak, `${d}: panelOlcumKapisi çağrısı yok`).toMatch(/await\s+panelOlcumKapisi\(\)/)
      expect(kaynak, `${d}: gerçek panel kapısı çağrılmamalı`).not.toMatch(/panelKapisi\(/)
    }
  })

  it('HER_ZAMAN_404 yalnız yakalayıcıyı taşır, sayfası app/ altında var ve taranan tabloda değil', () => {
    expect([...HER_ZAMAN_404_SABLONLARI]).toEqual(['[lang]/[...yakala]'])
    for (const sablon of HER_ZAMAN_404_SABLONLARI) {
      expect(vitrinSablonlari, `${sablon} için app/ altında sayfa yok`).toContain(sablon)
      expect(Object.keys(VITRIN_SAYFALARI), `${sablon} iki listede`).not.toContain(sablon)
    }
  })

  it('her şablon her dilde taranıyor ve adresler şablona uyuyor', () => {
    for (const [sablon, adresler] of Object.entries(VITRIN_SAYFALARI)) {
      const desen = sablonDeseni(sablon)
      for (const adres of adresler) {
        const ic = icYazimKarari(adres)
        expect(ic.tur, `${adres} dışarıya kapalı iç yol`).not.toBe('kapali')
        expect(ic.tur === 'ic' ? ic.yol : adres, `${sablon} şablonuna uymayan adres`).toMatch(desen)
      }
      const diller = new Set(adresler.map((a) => a.split('/')[1]))
      for (const dil of DILLER) expect(diller.has(dil), `${sablon}: ${dil} dilinde adres yok`).toBe(true)
    }
  })

  it('SAYFALAR tekrarsız', () => {
    expect(new Set(SAYFALAR).size).toBe(SAYFALAR.length)
  })
})

/**
 * URN-189 D0: veritabanı okuyan vitrin şablonları. Tarayıcı işi Supabase DEĞİŞKENİ OLMADAN derler ve çalıştırır
 * (.github/workflows/yeni-site.yml `tarayici`); katalog sayfaları orada önceden üretilmez ve 404 verir, taramanın "HTTP 200"
 * şartı yeşil olamaz. Şablon eşlik tablosunda KALIR (eklenen sayfa listeye girmeden birleşemesin), ama taranan SAYFALAR'a girmez;
 * gölge DB'li tarayıcı işi gelince buradan çıkarılır. Bu kapı, taranmayan alanın büyümesini görünür tutar.
 */
describe('INV-YENI-SITE-A11Y-2b — veritabanı isteyen şablonlar (DB\'siz tarayıcı kapısı dışı)', () => {
  it('her veri isteyen şablon eşlik tablosunda var ve sayfası app/ altında', () => {
    expect(VERI_ISTEYEN_SABLONLAR.length).toBeGreaterThan(0)
    for (const sablon of VERI_ISTEYEN_SABLONLAR) {
      expect(Object.keys(VITRIN_SAYFALARI), `${sablon} eşlik tablosunda yok`).toContain(sablon)
      expect(vitrinSablonlari, `${sablon} için app/ altında sayfa yok`).toContain(sablon)
    }
  })

  it('veri isteyen şablonların adresleri taranan SAYFALAR\'da YOKTUR; diğer her şablonun adresi vardır', () => {
    for (const [sablon, adresler] of Object.entries(VITRIN_SAYFALARI)) {
      const veriIsteyen = (VERI_ISTEYEN_SABLONLAR as readonly string[]).includes(sablon)
      for (const adres of adresler) expect(SAYFALAR.includes(adres), `${sablon}: ${adres}`).toBe(!veriIsteyen)
    }
  })

  it('veri isteyen şablonların adresleri rota tablosunda gerçek bir kayda çözülür (gölge DB\'li tarama için hazır)', () => {
    for (const sablon of VERI_ISTEYEN_SABLONLAR) {
      for (const adres of VITRIN_SAYFALARI[sablon] ?? []) {
        const hedef = adresCoz(adres)
        expect(hedef, `${adres} rota tablosunda yok`).not.toBeNull()
        expect(`/${hedef?.dil}/`, adres).toBe(adres.slice(0, 4))
      }
    }
  })
})
