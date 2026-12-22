import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { modelSatiriMetniDilden } from './arama-metin'
import { modelListesiMetni } from './grup-metin'
import { listeMetni } from './model-metin'
import { seriListeMetni } from './seri-sayfasi-metin'
import { turMetniDilden } from './tur-sayfasi-metin'

/**
 * URN-275: DS model satırı ve listesi sözlük metnini `M('anahtar')` ile ister; istemci ucuna anahtar geçmezse rozet "⟦t.yeter-2⟧" yazar
 * (süzülmüş grup listesinde canlıda görüldü). Kapı: DS kaynağının istediği her anahtar, o bileşeni çizen HER yüzeyin metin parçasında bulunur
 * ve iki dilde de sözlükte vardır. Yeni anahtar DS'ye girerse bu test kırmızı olur, yüzey listesine eklenmeden birleşmez.
 */
const DS = path.join(process.cwd(), 'components', 'ds', 'listing')
const anahtarlar = (dosya: string): string[] => {
  const kaynak = readFileSync(path.join(DS, dosya), 'utf8')
  return [...new Set([...kaynak.matchAll(/['"]((?:t|ds)\.[a-z0-9-]+)['"]/g)].map((m) => m[1] as string))].sort()
}

const SATIR = anahtarlar('ModelRow.tsx')
const LISTE = [...new Set([...SATIR, ...anahtarlar('ModelList.tsx'), ...anahtarlar('Pagination.tsx')])].sort()

/** Yüzey → bileşen kümesi: yalnız satır çizenler SATIR, liste çizenler LISTE ister. */
const YUZEYLER: Array<[string, (dil: 'tr' | 'en') => Record<string, string>, readonly string[]]> = [
  ['grup listesi', modelListesiMetni, LISTE],
  ['seri model listesi', seriListeMetni, LISTE],
  ['model sayfası seri listesi', listeMetni, SATIR],
  ['ürün türü listesi', turMetniDilden, SATIR],
  ['arama model satırı', modelSatiriMetniDilden, SATIR],
]

describe('DS model satırı ve listesinin istediği sözlük anahtarları her yüzeyde var (URN-275)', () => {
  it('DS kaynağından anahtar çıkarılabiliyor (kapı boş geçmez)', () => {
    expect(SATIR).toContain('t.yeter-2')
    expect(SATIR).toContain('t.sinirda-2')
    expect(SATIR).toContain('t.yetmez-2')
    expect(LISTE.length).toBeGreaterThan(SATIR.length)
  })
  for (const dil of ['tr', 'en'] as const) {
    const S = sozluk(dil) as Readonly<Record<string, string>>
    it(`${dil}: DS anahtarlarının hepsi sözlükte`, () => {
      expect(LISTE.filter((a) => S[a] === undefined)).toEqual([])
    })
    for (const [ad, metin, gerekli] of YUZEYLER) {
      it(`${dil}: ${ad} metin parçası DS'nin istediği her anahtarı taşır, ⟦ ⟧ çıkmaz`, () => {
        const parca = metin(dil)
        expect(gerekli.filter((a) => parca[a] === undefined)).toEqual([])
        expect(Object.values(parca).filter((d) => d.includes('⟦'))).toEqual([])
      })
    }
  }
})
