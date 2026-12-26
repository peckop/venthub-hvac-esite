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
 *  2. Vitrin tarafı (components/ds, components/kabuk, components/hesap, (vitrin) altı) TAVANLIDIR: bugünkü sayı üst
 *     sınırdır, artarsa kırmızı; düşürmek serbest, düşünce `TAVAN` aşağı çekilir.
 *  3. ERP kabuğu (components/ds/erp) DOSYA BAŞINA tavanlıdır, yeni dosya sıfır; artış ve azalış kırmızı (ERP_DOSYA_TAVANI).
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
    : /(?:padding|margin|gap|rowGap|columnGap)[A-Za-z]*:\s*['"]?[^,}]*\b[1-9][\d.]*(px|rem|em)\b/.test(satir) ||
      // JSX'te birimsiz sayı px'tir: style={{ padding: 8, gap: 12, marginTop: -4 }}
      /\b(?:padding|margin|gap|rowGap|columnGap)[A-Za-z]*:\s*-?[1-9][\d.]*\s*(?:,|\}|$)/.test(satir)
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
const TAVAN: Record<'vitrin', Record<Tur, number>> = {
  vitrin: { renk: 6, yazi: 20, bosluk: 143 },
}

/**
 * ERP kabuğu (components/ds/erp) DOSYA BAŞINA tavanlıdır; listede olmayan dosya SIFIRDIR (yeni dosya temiz başlar).
 * Artış kırmızı; AZALINCA da kırmızı (tavanı aşağı çek, gevşek kalmasın). `teklif-tablosu.css` prototipten birebir
 * (satis/components/erp/teklif-tablosu.css ile yalnız 4 satır fark; OPS 26 Aralık): ölçülerin tema değişkenine bağlanması
 * Teklifler ekranı kabulünden sonra Tasarım'ın işidir (ALT-468 kalan madde), o güne dek sayı tavandır.
 */
const ERP_DOSYA_TAVANI: Record<string, Partial<Record<Tur, number>>> = {
  'teklif-tablosu.css': { yazi: 39, bosluk: 64 },
  'TeklifTablosu.tsx': { renk: 1, bosluk: 2 },
  'ModuleShell.tsx': { yazi: 3 },
  'QuoteLineTable.tsx': { bosluk: 1 },
  'RecordPeek.tsx': { bosluk: 2 },
  'Timeline.tsx': { bosluk: 2 },
}

function erpDosyaSayilari(satirlar: Record<Tur, string[]>): Record<string, Partial<Record<Tur, number>>> {
  const sonuc: Record<string, Partial<Record<Tur, number>>> = {}
  for (const tur of ['renk', 'yazi', 'bosluk'] as const) {
    for (const kayit of satirlar[tur]) {
      const dosya = kayit.replace(/:\d+$/, '').replace('components/ds/erp/', '')
      const d = (sonuc[dosya] ??= {})
      d[tur] = (d[tur] ?? 0) + 1
    }
  }
  return sonuc
}

describe('INV-YENI-SITE-TEMA-1 · merkezi tema kapısı', () => {
  const o = olc()

  it('ERP/panel yollarında elle yazılmış renk, yazı boyutu ve boşluk SIFIR', () => {
    expect(o.panel.renk, 'renk').toEqual([])
    expect(o.panel.yazi, 'yazı boyutu').toEqual([])
    expect(o.panel.bosluk, 'boşluk').toEqual([])
  })

  for (const tur of ['renk', 'yazi', 'bosluk'] as const) {
    it(`vitrin · ${tur}: bugünkü tavanı (${TAVAN.vitrin[tur]}) AŞMAZ`, () => {
      expect(o.vitrin[tur].length, `fazla satırlar:\n${o.vitrin[tur].slice(-10).join('\n')}`).toBeLessThanOrEqual(TAVAN.vitrin[tur])
    })
  }

  it('ERP kabuğu: dosya başına tavan TAM tutar (artış da azalış da kırmızı); listede olmayan dosya sıfır', () => {
    expect(erpDosyaSayilari(o['ds-erp'])).toEqual(ERP_DOSYA_TAVANI)
  })

  it('YANLIŞ-POZİTİF KOLU: token kullanan ve yorumdaki satır sayılmaz; elle değer sayılır', () => {
    expect(satirTurleri("style={{ padding: '0 var(--bosluk-8)', color: 'hsl(var(--text-on-dark))' }}", false)).toEqual([])
    expect(satirTurleri("style={{ padding: '0 8px', fontSize: '18px', color: '#fff' }}", false)).toEqual(['renk', 'yazi', 'bosluk'])
    expect(satirTurleri('style={{ padding: 8, gap: 12, marginTop: 4 }}', false)).toEqual(['bosluk'])
    expect(satirTurleri('style={{ marginTop: -4 }}', false)).toEqual(['bosluk'])
    expect(satirTurleri('style={{ padding: 0, gap: 0, margin: 0 }}', false)).toEqual([])
    expect(satirTurleri('style={{ gap: bosluk, padding: `${n}` }}', false)).toEqual([])
    expect(satirTurleri('  font-size: 13px;', true)).toEqual(['yazi'])
    expect(satirTurleri('  padding: 0;', true)).toEqual([])
    expect(yorumsuz('/* padding: 8px */\n// font-size: 12px\nx')).not.toMatch(/px/)
  })
})
