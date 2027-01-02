/**
 * sss2 — KTL-209 kategori SSS ikinci paketi: manifest ihlalsiz, birinci paketle tutarlı (mevcut = birinci paketin yazılmış hâli),
 * her cevap kaynaklı ve sayfa numaralı; betik başlığındaki özet manifestle aynı.
 */
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { manifestIhlalleri, kategoriKarari } from '../sss-kurallar.mjs'

type Satir = { sira: number; soru_tr: string; kaynak: string }
type Kategori = { kod: string; mevcut?: Satir[]; yeni: Satir[] }
const oku = (ad: string) => readFileSync(join(__dirname, '..', ad), 'utf8')
const m2 = JSON.parse(oku('sss2-manifest.json')) as { kategoriler: Kategori[] }
const m1 = JSON.parse(oku('sss-manifest.json')) as { kategoriler: Kategori[] }

describe('sss2 manifesti', () => {
  it('ihlalsiz, 11 kategori ve 14 yeni soru', () => {
    expect(manifestIhlalleri(m2)).toEqual([])
    expect(m2.kategoriler).toHaveLength(11)
    expect(m2.kategoriler.reduce((n, k) => n + k.yeni.length, 0)).toBe(14)
  })
  it('mevcut satırlar birinci paketin yazılmış hâlidir (frequency-converters birinci pakette yok)', () => {
    for (const k of m2.kategoriler) {
      const b = m1.kategoriler.find((x) => x.kod === k.kod)
      const beklenen = b ? [...(b.mevcut ?? []), ...b.yeni] : []
      expect(k.mevcut ?? [], k.kod).toEqual(beklenen)
    }
  })
  it('yeni sorular birinci paketin sorularını tekrar etmez', () => {
    const birinci = new Set(m1.kategoriler.flatMap((k) => k.yeni.map((s) => `${k.kod}|${s.soru_tr}`)))
    for (const k of m2.kategoriler) for (const s of k.yeni) expect(birinci.has(`${k.kod}|${s.soru_tr}`), `${k.kod}: ${s.soru_tr}`).toBe(false)
  })
  it('her yeni cevabın kaynağında sayfa numarası var', () => {
    for (const k of m2.kategoriler) for (const s of k.yeni) expect(s.kaynak, `${k.kod}[${s.sira}]`).toMatch(/\bs\.\d/)
  })
  it('birinci paketin canlı hâlinde kilit açık, canlı boşken kilit (812 yazılmadan koşmaz)', () => {
    const k = m2.kategoriler.find((x) => x.kod === 'duct-fans')!
    expect(kategoriKarari([], k).durum).toBe('kilit')
    expect(kategoriKarari(k.mevcut ?? [], k).durum).toBe('yazilacak')
    const fc = m2.kategoriler.find((x) => x.kod === 'frequency-converters')!
    expect(kategoriKarari([], fc).durum).toBe('yazilacak')
  })
})

describe('sss2 betiği', () => {
  it('başlıktaki manifest özeti diskteki manifestle aynı (LF-normalize)', () => {
    const ham = oku('sss2-manifest.json').replace(/\r\n/g, '\n')
    const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(oku('sss2-yaz.mjs'))?.[1]
    expect(baslik).toBe(createHash('sha256').update(ham).digest('hex'))
  })
  it('birinci paketin manifestine ve betiğine dokunmaz: başlığı kendi manifestini okur', () => {
    const b = oku('sss2-yaz.mjs')
    expect(b).toContain("'sss2-manifest.json'")
    expect(b).not.toContain("'sss-manifest.json'")
  })
})
