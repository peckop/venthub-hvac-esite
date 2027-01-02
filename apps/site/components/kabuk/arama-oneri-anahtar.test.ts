import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BANT_ANAHTARLARI } from './bant-menu'

/**
 * Başlık arama önerisinde ham sözlük anahtarı görünmesin ("DS.ARAMA-DOGRUDAN-GİT", Tasarım ölçümü 22 Aralık): DS SearchBox metni `M('<anahtar>')`
 * ile okur; kabuğun istemciye verdiği metin kümesi (`BANT_ANAHTARLARI`) bu anahtarların hepsini taşımalıdır, yoksa kutu anahtarın kendisini yazar.
 */
describe('arama önerisi: sözlükten gelen metin', () => {
  it('SearchBox\'un okuduğu her M(...) anahtarı kabuğun metin kümesinde var', () => {
    const kaynak = readFileSync(path.join(process.cwd(), 'components/ds/navigation/SearchBox.tsx'), 'utf8')
    const anahtarlar = [...new Set([...kaynak.matchAll(/\bM\('([^']+)'/gu)].map((e) => e[1] as string))]
    expect(anahtarlar.length).toBeGreaterThan(10)
    expect(anahtarlar.filter((k) => !BANT_ANAHTARLARI.includes(k))).toEqual([])
  })
})
