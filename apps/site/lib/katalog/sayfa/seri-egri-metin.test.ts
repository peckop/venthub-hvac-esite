import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { egriMetni } from './model-metin'
import { seriEgriMetni } from './seri-sayfasi-metin'

/**
 * URN-278: seri sayfasının "Fan performansı" bölümü DS `Performance` metnini `M('anahtar')` ile ister; istemci ucuna anahtar geçmezse
 * "⟦anahtar⟧" yazar. Kapı: DS kaynağının istediği her anahtar seri metin parçasında bulunur, iki dilde de sözlükte vardır ve çıktıda ⟦ çıkmaz.
 */
const kaynak = readFileSync(path.join(process.cwd(), 'components', 'ds', 'product', 'Performance.tsx'), 'utf8')
const ISTENEN = [...new Set([...kaynak.matchAll(/M\('((?:t|ds|pf)\.[a-z0-9-]+)'/g)].map((m) => m[1] as string))].sort()

describe('seriEgriMetni (URN-278)', () => {
  it('DS kaynağından anahtar çıkarılabiliyor (kapı boş geçmez)', () => {
    expect(ISTENEN).toContain('ds.perf-gir')
    expect(ISTENEN).toContain('t.statik-basinc')
    expect(ISTENEN.length).toBeGreaterThan(25)
  })

  for (const dil of ['tr', 'en'] as const) {
    it(`${dil}: Performance'ın istediği her anahtar parçada var, sözlükte dolu ve ⟦ ⟧ çıkmaz`, () => {
      const parca = seriEgriMetni(dil)
      const S = sozluk(dil) as Readonly<Record<string, string>>
      expect(ISTENEN.filter((a) => parca[a] === undefined)).toEqual([])
      expect(ISTENEN.filter((a) => (S[a] ?? '') === '')).toEqual([])
      expect(Object.values(parca).filter((d) => d.includes('⟦'))).toEqual([])
    })

    it(`${dil}: ürün sayfasının eğri paketiyle AYNI (tek yazım yeri)`, () => {
      expect(seriEgriMetni(dil)).toEqual(egriMetni(dil))
    })
  }
})
