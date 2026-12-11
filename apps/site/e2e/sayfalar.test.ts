import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DILLER } from '../lib/dil'
import { PANEL_GRUBU, SAYFALAR, VITRIN_SAYFALARI } from './sayfalar'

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
  ...new Set(dosyalar.filter((d) => !d.split('/').includes(PANEL_GRUBU)).map(sablonu)),
].sort()

describe('INV-YENI-SITE-A11Y-2 — tarayıcı kapısı sayfa listesi ile app/**/page.tsx eşliği', () => {
  it('enstrüman: app/ altında sayfa bulunuyor ve şablon çıkarımı doğru', () => {
    expect(dosyalar.length).toBeGreaterThan(0)
    expect(sablonu('[lang]/(vitrin)/page.tsx')).toBe('[lang]')
    expect(sablonu('[lang]/(vitrin)/urun/[slug]/page.tsx')).toBe('[lang]/urun/[slug]')
    expect(sablonDeseni('[lang]/urun/[slug]').test('/tr/urun/abc')).toBe(true)
    expect(sablonDeseni('[lang]/urun/[slug]').test('/tr/urun')).toBe(false)
  })

  it('her vitrin sayfası listede, listedeki her şablonun sayfası var', () => {
    expect(Object.keys(VITRIN_SAYFALARI).sort()).toEqual(vitrinSablonlari)
  })

  it('her şablon her dilde taranıyor ve adresler şablona uyuyor', () => {
    for (const [sablon, adresler] of Object.entries(VITRIN_SAYFALARI)) {
      const desen = sablonDeseni(sablon)
      for (const adres of adresler) expect(adres, `${sablon} şablonuna uymayan adres`).toMatch(desen)
      const diller = new Set(adresler.map((a) => a.split('/')[1]))
      for (const dil of DILLER) expect(diller.has(dil), `${sablon}: ${dil} dilinde adres yok`).toBe(true)
    }
  })

  it('SAYFALAR tekrarsız', () => {
    expect(new Set(SAYFALAR).size).toBe(SAYFALAR.length)
  })
})
