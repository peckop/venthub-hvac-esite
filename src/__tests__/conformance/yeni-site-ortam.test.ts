// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-ORTAM-1 (ALT-493): `apps/site/vitest.config.ts` DOM gerektirmeyen `.test.ts` dosyalarını NODE ortamında koşar (jsdom her dosya için ayrı kurulur; ölçüm:
 * 747 dosyalık koşuda environment 522 sn). Bu bekçi, kazancın hiçbir sınavı düşürmediğini ve geri dönüşün görünür olduğunu ölçer:
 *  1. İki proje var: `node` (yalnız `**\/*.test.ts`) ve `jsdom` (`**\/*.test.tsx` + DOM gerektiren `.test.ts` listesi). `.test.tsx` HİÇBİR ZAMAN node projesine girmez.
 *  2. DOM gerektiren liste (`JSDOM_GEREKLI_TS`) yalnız `.test.ts` yolları taşır, her yol var olan bir dosyadır, tekrarlı değildir; node projesi listeyi dışlar, jsdom projesi içerir
 *     (liste iki projede aynı olduğu için hiçbir dosya iki kez koşmaz ya da hiç koşmaz).
 *  3. Her iki proje de dosya başındaki `// @vitest-environment` işaretine dokunmaz (işaret kazanır) ve `extends: true` ile eklentileri/takma adı devralır.
 * Sabotaj kolları AYNI ayrıştırıcıyı bozulmuş metne uygular.
 */
const KOK = process.cwd()
const YOL = 'apps/site/vitest.config.ts'
const oku = (yol: string) => fs.readFileSync(path.join(KOK, yol), 'utf8').replace(/\r\n/g, '\n')

const yorumsuz = (m: string) =>
  m
    // Blok yorumu yalnız satır başında açılırsa silinir: dizge içindeki '**/*.test.ts' bir yorum başlangıcı DEĞİLDİR.
    .replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*$/gm, '')
    .split('\n')
    .filter((s) => !s.trimStart().startsWith('//'))
    .join('\n')

function liste(yaml: string): string[] {
  const m = /export const JSDOM_GEREKLI_TS = \[([\s\S]*?)\] as const/.exec(yorumsuz(yaml))
  return m === null ? [] : [...(m[1] as string).matchAll(/'([^']+)'/g)].map((x) => x[1] as string)
}

function sorunlar(metin: string, varMi: (yol: string) => boolean = (y) => fs.existsSync(path.join(KOK, 'apps/site', y))): string[] {
  const s: string[] = []
  const g = yorumsuz(metin)
  const dosyalar = liste(metin)
  if (dosyalar.length === 0) s.push('JSDOM_GEREKLI_TS listesi yok ya da boş')
  if (new Set(dosyalar).size !== dosyalar.length) s.push('JSDOM_GEREKLI_TS tekrarlı yol içeriyor')
  for (const d of dosyalar) {
    if (!/\.test\.ts$/.test(d)) s.push(`liste yalnız .test.ts taşır: ${d}`)
    if (!varMi(d)) s.push(`listedeki dosya yok: ${d}`)
  }
  const node = /\{\s*extends: true,\s*test: \{ name: 'node'([^\n]*)\},?\s*\}/.exec(g)?.[1]
  const jsdom = /\{\s*extends: true,\s*test: \{ name: 'jsdom'([^\n]*)\},?\s*\}/.exec(g)?.[1]
  if (node === undefined) s.push('node projesi yok (extends: true ile)')
  else {
    if (!/environment: 'node'/.test(node)) s.push('node projesi node ortamında değil')
    if (!/include: \['\*\*\/\*\.test\.ts'\]/.test(node)) s.push("node projesi yalnız '**/*.test.ts' toplamalı")
    if (/test\.tsx/.test(node)) s.push('node projesi .test.tsx topluyor (bileşen testleri jsdom ister)')
    if (!/\.\.\.JSDOM_GEREKLI_TS/.test(node)) s.push('node projesi DOM listesini dışlamıyor')
  }
  if (jsdom === undefined) s.push('jsdom projesi yok (extends: true ile)')
  else {
    if (!/environment: 'jsdom'/.test(jsdom)) s.push('jsdom projesi jsdom ortamında değil')
    if (!/include: \['\*\*\/\*\.test\.tsx', \.\.\.JSDOM_GEREKLI_TS\]/.test(jsdom)) s.push("jsdom projesi '**/*.test.tsx' ve DOM listesini toplamalı")
  }
  if (/environmentMatchGlobs/.test(g)) s.push('kaldırılmış environmentMatchGlobs kullanılmış')
  return s
}

describe('INV-YENI-SITE-ORTAM-1: yeni site Vitest ortamı (node + jsdom projeleri)', () => {
  const y = () => oku(YOL)

  it('bugünkü yapılandırma sorunsuz', () => {
    expect(sorunlar(y())).toEqual([])
  })

  it('DOM gerektiren liste okunur (ölçülmüş 10 dosya)', () => {
    expect(liste(y()).length).toBeGreaterThanOrEqual(10)
  })

  describe('sabotaj', () => {
    const boz = (bul: string, yerine: string): string => {
      const m = y()
      expect(m, `bozulacak metin bulunamadı: ${bul}`).toContain(bul)
      return m.replace(bul, yerine)
    }
    it('jsdom projesi silinirse kırmızı (bileşen testleri node\'da koşardı)', () => {
      const bozuk = boz("test: { name: 'jsdom', environment: 'jsdom', include: ['**/*.test.tsx', ...JSDOM_GEREKLI_TS], exclude: DISLANAN },", "test: { name: 'jsdom2', environment: 'node', include: [], exclude: DISLANAN },")
      expect(sorunlar(bozuk).join('|')).toContain('jsdom projesi')
    })
    it('node projesi .test.tsx de toplarsa kırmızı', () => {
      const bozuk = boz("include: ['**/*.test.ts'], exclude: [...DISLANAN, ...JSDOM_GEREKLI_TS]", "include: ['**/*.test.ts', '**/*.test.tsx'], exclude: [...DISLANAN, ...JSDOM_GEREKLI_TS]")
      expect(sorunlar(bozuk).join('|')).toMatch(/yalnız '\*\*\/\*\.test\.ts'|test\.tsx/)
    })
    it('node projesi DOM listesini dışlamazsa kırmızı (dosya iki projede koşar)', () => {
      const bozuk = boz('exclude: [...DISLANAN, ...JSDOM_GEREKLI_TS] },', 'exclude: DISLANAN },')
      expect(sorunlar(bozuk).join('|')).toContain('dışlamıyor')
    })
    it('jsdom projesi DOM listesini toplamazsa kırmızı (liste hiç koşmaz)', () => {
      const bozuk = boz("include: ['**/*.test.tsx', ...JSDOM_GEREKLI_TS]", "include: ['**/*.test.tsx']")
      expect(sorunlar(bozuk).join('|')).toContain('DOM listesini toplamalı')
    })
    it('listeden silinen dosya yoksa kırmızı', () => {
      const bozuk = boz("'lib/teklif/liste-deposu.test.ts',", "'lib/teklif/olmayan-dosya.test.ts',")
      expect(sorunlar(bozuk).join('|')).toContain('listedeki dosya yok')
    })
    it('listeye .test.tsx girerse kırmızı', () => {
      const bozuk = boz("'lib/teklif/liste-deposu.test.ts',", "'lib/teklif/liste-deposu.test.tsx',")
      expect(sorunlar(bozuk, () => true).join('|')).toContain('yalnız .test.ts')
    })
    it('liste tekrarlı yol alırsa kırmızı', () => {
      const bozuk = boz("'lib/teklif/liste-deposu.test.ts',", "'lib/teklif/liste-deposu.test.ts',\n  'lib/teklif/liste-deposu.test.ts',")
      expect(sorunlar(bozuk).join('|')).toContain('tekrarlı')
    })
    it('node projesi extends: true olmadan kurulursa kırmızı (eklenti ve @ takma adı gelmez)', () => {
      const bozuk = boz("extends: true,\n        test: { name: 'node'", "test: { name: 'node'")
      expect(sorunlar(bozuk).join('|')).toContain('node projesi yok')
    })
  })
})
