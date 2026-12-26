import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-TEMA-1 · yeni sitede merkezi tema kapısı (ALT-468; cetvel: yeni-site-standard.md Y15, CLAUDE.md kural 8).
 *
 * Sınıf içindeki keyfi değeri (`w-[92vw]`) apps/site ESLint kuralı `tailwind-keyfi-deger` zaten yasaklar; bu kapı onun
 * göremediği yeri ölçer: CSS dosyalarındaki ve JSX `style={{ ... }}` nesnelerindeki ELLE yazılmış değerler
 *  - renk: `#rrggbb`, `rgb(…)`, `hsl(<sayı>…)` (`hsl(var(--x))` token'dır, sayılmaz),
 *  - yazı boyutu: `font-size` / `fontSize` için `px`, `rem`, `em` ya da sayı,
 *  - boşluk: `padding`, `margin`, `gap` için sıfırdan farklı `px`, `rem`, `em` (`var(--bosluk-8)` token'dır).
 * Yorumlar sayılmaz. Kapsam yalnız `apps/site/app` ve `apps/site/components` altındaki .tsx ve .css dosyalarıdır
 * (test dosyaları, üretilmiş SVG varlıkları `.ts` olduğundan dışarıda).
 *
 * İKİ KOL:
 *  1. ERP/panel yolları SIFIR: (panel), (panel-olcum), components/panel. Bugün 0; bir tane eklenirse kırmızı.
 *  2. Vitrin tarafı (components/ds, components/kabuk, components/hesap, (vitrin) altı) ve ERP kabuğu (components/ds/erp)
 *     TAVANLIDIR: bugünkü sayı üst sınırdır, artarsa kırmızı. Düşürmek serbest; düşünce `TAVAN` aşağı çekilir
 *     (kapı "tavan fazla yüksek" demez ama aşağıdaki son test tavan ile ölçümü yazdırır, gevşek kalmasın).
 *
 * Elle yazılmış değer ekleme yolu YOK: değer token'a bağlanır (styles/tokens), token yoksa değer emri Tasarım'a gider.
 */

const SITE = path.resolve(__dirname, '../../../apps/site')
const KOKLER = ['app', 'components']

type Tur = 'renk' | 'yazi' | 'bosluk'
type Grup = 'panel' | 'ds-erp' | 'vitrin'

function dosyalar(dizin: string, cikti: string[] = []): string[] {
  for (const girdi of fs.readdirSync(dizin, { withFileTypes: true })) {
    if (girdi.name === 'node_modules' || girdi.name === '.next') continue
    const tam = path.join(dizin, girdi.name)
    if (girdi.isDirectory()) dosyalar(tam, cikti)
    else if (/\.(tsx|css)$/.test(girdi.name) && !/\.test\.(tsx|ts)$/.test(girdi.name)) cikti.push(tam)
  }
  return cikti
}

function grupla(goreli: string): Grup {
  if (/^app\/\[lang\]\/\((panel|panel-olcum)\)\/|^components\/panel\//.test(goreli)) return 'panel'
  if (/^components\/ds\/erp\//.test(goreli)) return 'ds-erp'
  return 'vitrin'
}

/** Yorumları satır sayısını bozmadan siler. */
function yorumsuz(metin: string): string {
  return metin.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/^\s*\/\/.*$/gm, '')
}

export function satirTurleri(satir: string, css: boolean): Tur[] {
  const turler: Tur[] = []
  const renk =
    (/#[0-9a-fA-F]{3,8}\b(?![\w-])/.test(satir) && (css || /style|color|background|fill|stroke|border/i.test(satir))) ||
    /(?:rgba?|hsla?)\(\s*\d/.test(satir)
  if (renk) turler.push('renk')
  const yazi = css
    ? /font-size:\s*[\d.]+(px|rem|em)/.test(satir)
    : /fontSize:\s*['"]?[\d.]+(px|rem|em)?['",}\s]/.test(satir)
  if (yazi) turler.push('yazi')
  const bosluk = css
    ? /(?:padding|margin|gap)[a-z-]*:\s*[^;]*\b[1-9][\d.]*(px|rem|em)\b/.test(satir)
    : /(?:padding|margin|gap|rowGap|columnGap)[A-Za-z]*:\s*['"]?[^,}]*\b[1-9][\d.]*(px|rem|em)\b/.test(satir)
  if (bosluk) turler.push('bosluk')
  return turler
}

function olc(): Record<Grup, Record<Tur, string[]>> {
  const sonuc: Record<Grup, Record<Tur, string[]>> = {
    panel: { renk: [], yazi: [], bosluk: [] },
    'ds-erp': { renk: [], yazi: [], bosluk: [] },
    vitrin: { renk: [], yazi: [], bosluk: [] },
  }
  for (const kok of KOKLER) {
    for (const tam of dosyalar(path.join(SITE, kok))) {
      const goreli = path.relative(SITE, tam).split(path.sep).join('/')
      const css = tam.endsWith('.css')
      yorumsuz(fs.readFileSync(tam, 'utf8'))
        .split('\n')
        .forEach((satir, i) => {
          for (const tur of satirTurleri(satir, css)) sonuc[grupla(goreli)][tur].push(`${goreli}:${i + 1}`)
        })
    }
  }
  return sonuc
}

/** Bugünkü ölçüm (26 Aralık 2026). Yalnız AŞAĞI çekilir. */
const TAVAN: Record<Exclude<Grup, 'panel'>, Record<Tur, number>> = {
  vitrin: { renk: 6, yazi: 20, bosluk: 159 },
  'ds-erp': { renk: 1, yazi: 42, bosluk: 69 },
}

describe('INV-YENI-SITE-TEMA-1 · merkezi tema kapısı', () => {
  const o = olc()

  it('ERP/panel yollarında elle yazılmış renk, yazı boyutu ve boşluk SIFIR', () => {
    expect(o.panel.renk, 'renk').toEqual([])
    expect(o.panel.yazi, 'yazı boyutu').toEqual([])
    expect(o.panel.bosluk, 'boşluk').toEqual([])
  })

  for (const grup of ['vitrin', 'ds-erp'] as const) {
    for (const tur of ['renk', 'yazi', 'bosluk'] as const) {
      it(`${grup} · ${tur}: bugünkü tavanı (${TAVAN[grup][tur]}) AŞMAZ`, () => {
        expect(o[grup][tur].length, `fazla satırlar:\n${o[grup][tur].slice(-10).join('\n')}`).toBeLessThanOrEqual(TAVAN[grup][tur])
      })
    }
  }

  it('YANLIŞ-POZİTİF KOLU: token kullanan ve yorumdaki satır sayılmaz; elle değer sayılır', () => {
    expect(satirTurleri("style={{ padding: '0 var(--bosluk-8)', color: 'hsl(var(--text-on-dark))' }}", false)).toEqual([])
    expect(satirTurleri("style={{ padding: '0 8px', fontSize: '18px', color: '#fff' }}", false)).toEqual(['renk', 'yazi', 'bosluk'])
    expect(satirTurleri('  font-size: 13px;', true)).toEqual(['yazi'])
    expect(satirTurleri('  padding: 0;', true)).toEqual([])
    expect(yorumsuz('/* padding: 8px */\n// font-size: 12px\nx')).not.toMatch(/px/)
  })
})
