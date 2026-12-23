// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-SOZLUK-3 (ALT-261 Dalga 0, TSR-104): tam sözlük istemci paketine SIZMAZ (kural 4, `i18n/index.ts` başı).
 * İki dilin sözlüğü yaklaşık 1 MB'tır; yalnız sunucu bileşeni `sozluk(dil)`'den gereken değerleri prop olarak geçirir.
 * Bu kapı, `'use client'` taşıyan her dosyanın göreli ya da `@/` ile içe alma KAPANIŞININ `i18n/` ya da
 * `components/kabuk/dilden-metin.ts` modülüne ulaşmadığını ölçer. Ayrıca `dilden-metin` kabuk girişinden
 * (`components/kabuk/index.tsx`) dışa açılırsa kırmızıdır: kabuk girişini içe alan bir istemci bileşeni sözlüğü taşırdı.
 *
 * Yorumlar ayıklanır; `import type` silinen içe almadır, sayılmaz (`import { type X }` sayılır: hepsi tip olsa da
 * derleyiciye güvenilmez). Dış paketler (`react`, `next/*`) ve `@db/*` ağaç dışıdır, taranmaz. Yerel bir içe alma
 * çözülemezse kapı KIRMIZI olur (çözülemeyen yol kapanışı sessizce kısaltırdı). Kural 9'daki kaynak taramalarının
 * (lib/yetki/kaynak-kapisi.test.ts) kardeşidir; davranış testi `kabuk-sozluk.test.tsx`'tedir.
 */

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const UZANTILAR = ['', '.ts', '.tsx', '.mts', '.mjs', '.js', '/index.ts', '/index.tsx']
const KAYNAK_UZANTISI = /\.(?:ts|tsx|mts|mjs|js|jsx)$/
const ATLANAN_KLASORLER = new Set(['node_modules', '.next'])

/** Yasak hedefler: sözlüğün kendisi ve ona köprü kuran sunucu modülü (site köküne göre, `/` ayraçlı). */
function yasakMi(yol: string): boolean {
  return yol.startsWith('i18n/') || yol === 'components/kabuk/dilden-metin.ts'
}

interface Kaynak {
  /** Site köküne göre yol, `/` ayraçlı. */
  var(yol: string): boolean
  oku(yol: string): string
}

function yorumsuz(metin: string): string {
  return metin.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

/** Dosyanın çalışma zamanı içe alma belirteçleri (yorumsuz metinden). `import type` ve `export type ... from` sayılmaz. */
function belirtecler(metin: string): string[] {
  const temiz = yorumsuz(metin)
  const bulunan = new Set<string>()
  for (const desen of [
    /\b(?:import|export)\s+(?!\s*type\b)(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ]) {
    for (const m of temiz.matchAll(desen)) if (m[1]) bulunan.add(m[1])
  }
  return [...bulunan]
}

/** Belirteci site köküne göre yola çözer: yerel ise yol, ağaç dışı ise `null`; yerel ama bulunamazsa `undefined`. */
function cozumle(kimden: string, belirtec: string, kaynak: Kaynak): string | null | undefined {
  let taban: string
  if (belirtec.startsWith('@/')) taban = belirtec.slice(2)
  else if (belirtec === '.' || belirtec === '..' || belirtec.startsWith('./') || belirtec.startsWith('../')) taban = path.posix.join(path.posix.dirname(kimden), belirtec)
  else return null // dış paket (react, next/*) ve @db/* ağaç dışı
  // JSON veri dosyası kod değildir (URN-324: katalog modu sayfa verisi dinamik içe alınır). Yalnız i18n/ DIŞINDAKİ ve diskte var olan JSON "veri" (null);
  // i18n/ altındaki JSON yasak hedeftir (ihlal), olmayan JSON çözümsüz kalır.
  if (taban.endsWith('.json')) {
    if (!kaynak.var(taban)) return undefined
    return yasakMi(taban) ? taban : null
  }
  for (const uzanti of UZANTILAR) {
    const aday = taban + uzanti
    if (KAYNAK_UZANTISI.test(aday) && kaynak.var(aday)) return aday
  }
  return undefined
}

/**
 * `giris` dosyasından erişilen tüm yerel dosyalar (kendisi dahil) ve çözülemeyen içe almalar. Yasak hedefe girilince
 * içine inilmez (hedefe ulaşılması zaten ihlaldir; sözlük dosyalarını okumak gereksiz ve ağır). `zincir` ihlal yolunu verir.
 */
function kapanis(giris: string, kaynak: Kaynak): { ulasilan: Map<string, string[]>; cozulemeyen: string[] } {
  const ulasilan = new Map<string, string[]>([[giris, [giris]]])
  const cozulemeyen: string[] = []
  const sira = [giris]
  while (sira.length > 0) {
    const simdiki = sira.shift()
    if (simdiki === undefined) break
    if (yasakMi(simdiki) && simdiki !== giris) continue
    for (const belirtec of belirtecler(kaynak.oku(simdiki))) {
      const hedef = cozumle(simdiki, belirtec, kaynak)
      if (hedef === null) continue
      if (hedef === undefined) {
        cozulemeyen.push(`${simdiki}: '${belirtec}'`)
        continue
      }
      if (ulasilan.has(hedef)) continue
      ulasilan.set(hedef, [...(ulasilan.get(simdiki) ?? [simdiki]), hedef])
      sira.push(hedef)
    }
  }
  return { ulasilan, cozulemeyen }
}

/** Kapanışta yasak hedef varsa zincirleri (`a -> b -> i18n/index.ts`), yoksa boş dizi. */
function sizmalar(giris: string, kaynak: Kaynak): string[] {
  const { ulasilan, cozulemeyen } = kapanis(giris, kaynak)
  const ihlal = [...ulasilan].filter(([yol]) => yasakMi(yol)).map(([, zincir]) => zincir.join(' -> '))
  return [...ihlal, ...cozulemeyen.map((c) => `çözülemeyen içe alma ${c}`)]
}

function istemciMi(metin: string): boolean {
  return /^\s*['"]use client['"]/.test(yorumsuz(metin))
}

function diskKaynagi(): { kaynak: Kaynak; dosyalar: string[] } {
  const dosyalar: string[] = []
  const jsonlar: string[] = []
  const gez = (klasor: string) => {
    for (const girdi of readdirSync(klasor, { withFileTypes: true })) {
      if (girdi.isDirectory()) {
        if (!ATLANAN_KLASORLER.has(girdi.name)) gez(path.join(klasor, girdi.name))
      } else if (girdi.name.endsWith('.json')) {
        jsonlar.push(path.relative(SITE, path.join(klasor, girdi.name)).replaceAll('\\', '/'))
      } else if (KAYNAK_UZANTISI.test(girdi.name) && !/\.d\.m?ts$/.test(girdi.name)) {
        dosyalar.push(path.relative(SITE, path.join(klasor, girdi.name)).replaceAll('\\', '/'))
      }
    }
  }
  gez(SITE)
  const kume = new Set([...dosyalar, ...jsonlar]) // JSON yalnız varlık denetimi içindir; kaynak olarak taranmaz
  return { dosyalar, kaynak: { var: (yol) => kume.has(yol), oku: (yol) => readFileSync(path.join(SITE, yol), 'utf8') } }
}

/** Bellekte sahte dosya sistemi (kapının kendisini sınamak için). */
function sahte(dosyalar: Record<string, string>): Kaynak {
  return {
    var: (yol) => Object.hasOwn(dosyalar, yol),
    oku: (yol) => dosyalar[yol] ?? '',
  }
}

describe('INV-YENI-SITE-SOZLUK-3: sözlük istemci paketine sızmaz (gerçek ağaç)', () => {
  const { dosyalar, kaynak } = diskKaynagi()
  const istemciler = dosyalar.filter((yol) => istemciMi(kaynak.oku(yol)))

  it('tarama boş değil: istemci dosyası bulunur (menu-dugmesi) ve yasak hedefler diskte var', () => {
    expect(istemciler).toContain('components/kabuk/menu-dugmesi.tsx')
    expect(kaynak.var('components/kabuk/dilden-metin.ts')).toBe(true)
    expect(kaynak.var('i18n/index.ts')).toBe(true)
  })

  it("her 'use client' dosyasının içe alma kapanışı i18n/ ve dilden-metin'e ulaşmaz, hiçbir yol çözümsüz kalmaz", () => {
    const ihlal = istemciler.flatMap((yol) => sizmalar(yol, kaynak).map((i) => `${yol}: ${i}`))
    expect(ihlal).toEqual([])
  })

  it('kabuk girişi (components/kabuk/index.tsx) dilden-metin ve i18n/ modüllerini dışa açmaz, kapanışı onlara ulaşmaz', () => {
    expect(sizmalar('components/kabuk/index.tsx', kaynak)).toEqual([])
    // Açıkça: giriş dosyası dilden-metin'e hiç değinmez (yeniden dışa aktarma yazılırsa kapanış da kırmızı olurdu).
    expect(belirtecler(kaynak.oku('components/kabuk/index.tsx')).some((b) => b.includes('dilden-metin'))).toBe(false)
  })
})

describe('INV-YENI-SITE-SOZLUK-3: kapının kendisi (sabotaj kolları, sahte dosya sistemi)', () => {
  const istemci = "'use client'\nimport { useState } from 'react'\n"

  it('temiz istemci dosyası geçer; dış paket ve @db ağaç dışı sayılır', () => {
    const k = sahte({ 'a.tsx': `${istemci}import { x } from './b'\nimport { T } from '@db/database.types'\n`, 'b.ts': 'export const x = 1\n' })
    expect(sizmalar('a.tsx', k)).toEqual([])
  })

  it('doğrudan @/i18n içe alması kırmızı', () => {
    const k = sahte({ 'a.tsx': `${istemci}import { sozluk } from '@/i18n'\n`, 'i18n/index.ts': 'export const sozluk = 1\n' })
    expect(sizmalar('a.tsx', k)).toEqual(['a.tsx -> i18n/index.ts'])
  })

  it('göreli yolla ve üretilmiş modüle doğrudan içe alma kırmızı', () => {
    const k = sahte({
      'components/kabuk/a.tsx': `${istemci}import { tr } from '../../i18n/sozluk/tr'\n`,
      'i18n/sozluk/tr.ts': 'export const tr = {}\n',
    })
    expect(sizmalar('components/kabuk/a.tsx', k)).toEqual(['components/kabuk/a.tsx -> i18n/sozluk/tr.ts'])
  })

  it('dolaylı içe alma (iki atlama) kırmızı ve zincir görünür', () => {
    const k = sahte({
      'a.tsx': `${istemci}import { y } from './b'\n`,
      'b.ts': "import { z } from './c'\nexport const y = z\n",
      'c.ts': "export { sozluk as z } from '@/i18n'\n",
      'i18n/index.ts': 'export const sozluk = 1\n',
    })
    expect(sizmalar('a.tsx', k)).toEqual(['a.tsx -> b.ts -> c.ts -> i18n/index.ts'])
  })

  it('dilden-metin içe alması kırmızı (kabuk girişi üzerinden de)', () => {
    const k = sahte({
      'components/kabuk/index.tsx': "export { kabukMetniDilden } from './dilden-metin'\n",
      'components/kabuk/dilden-metin.ts': "import { sozluk } from '@/i18n'\nexport const kabukMetniDilden = sozluk\n",
      'components/kabuk/istemci.tsx': `${istemci}import { x } from '.'\n`,
      'i18n/index.ts': 'export const sozluk = 1\n',
    })
    expect(sizmalar('components/kabuk/index.tsx', k)).toEqual(['components/kabuk/index.tsx -> components/kabuk/dilden-metin.ts'])
    expect(sizmalar('components/kabuk/istemci.tsx', k)).toEqual([
      'components/kabuk/istemci.tsx -> components/kabuk/index.tsx -> components/kabuk/dilden-metin.ts',
    ])
  })

  it('dinamik import ve require da sayılır; import type sayılmaz, import { type X } sayılır', () => {
    const hedef = { 'i18n/index.ts': 'export type Sozluk = {}\n' }
    expect(sizmalar('a.tsx', sahte({ 'a.tsx': `${istemci}const m = import('@/i18n')\n`, ...hedef }))).toEqual(['a.tsx -> i18n/index.ts'])
    expect(sizmalar('a.tsx', sahte({ 'a.tsx': `${istemci}const m = require('@/i18n')\n`, ...hedef }))).toEqual(['a.tsx -> i18n/index.ts'])
    expect(sizmalar('a.tsx', sahte({ 'a.tsx': `${istemci}import type { Sozluk } from '@/i18n'\n`, ...hedef }))).toEqual([])
    expect(sizmalar('a.tsx', sahte({ 'a.tsx': `${istemci}import { type Sozluk } from '@/i18n'\n`, ...hedef }))).toEqual(['a.tsx -> i18n/index.ts'])
  })

  it('JSON içe alma: i18n/ dışındaki var olan JSON veri (geçer), i18n/ altındaki JSON ihlal, olmayan JSON çözümsüz', () => {
    const veri = sahte({ 'a.tsx': `${istemci}const m = import('./veri/x.json')\n`, 'veri/x.json': '{}\n' })
    expect(sizmalar('a.tsx', veri)).toEqual([])
    const sozluk = sahte({ 'a.tsx': `${istemci}const m = import('@/i18n/sozluk/tr.json')\n`, 'i18n/sozluk/tr.json': '{}\n' })
    expect(sizmalar('a.tsx', sozluk)).toEqual(['a.tsx -> i18n/sozluk/tr.json'])
    const eksik = sahte({ 'a.tsx': `${istemci}const m = import('./veri/yok.json')\n` })
    expect(sizmalar('a.tsx', eksik)).toEqual(["çözülemeyen içe alma a.tsx: './veri/yok.json'"])
  })

  it('yorumdaki içe alma sayılmaz', () => {
    const k = sahte({ 'a.tsx': `${istemci}// import { sozluk } from '@/i18n'\n/* import '@/i18n' */\n`, 'i18n/index.ts': 'x\n' })
    expect(sizmalar('a.tsx', k)).toEqual([])
  })

  it('çözülemeyen yerel içe alma sessiz geçmez: kırmızı', () => {
    const k = sahte({ 'a.tsx': `${istemci}import { x } from './yok'\n` })
    expect(sizmalar('a.tsx', k)).toEqual(["çözülemeyen içe alma a.tsx: './yok'"])
  })

  it("'use client' tespiti: ilk ifade olmalı, yorum ya da başka ifadeden sonraki sayılmaz", () => {
    expect(istemciMi("'use client'\nexport const a = 1\n")).toBe(true)
    expect(istemciMi('"use client"\n')).toBe(true)
    expect(istemciMi("// başlık\n'use client'\n")).toBe(true)
    expect(istemciMi("export const a = 1\n'use client'\n")).toBe(false)
    expect(istemciMi('export const a = 1\n')).toBe(false)
  })
})
