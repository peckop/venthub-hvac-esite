// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DILLER } from '@/lib/dil'
import { sozluk } from '@/i18n'
import { BM_ARAMA_ANAHTARLARI, BM_LISTE_ANAHTARLARI } from './bilgi-merkezi-ortak'

/**
 * URN-285: liste sayfasında arama kutusunun aria-label'ı "⟦t.ara-2⟧" göründü (BM_ARAMA_ANAHTARLARI'nda `t.ara-2` yoktu; `sozluktenSuz` olmayan
 * anahtarı SESSİZCE düşürür). Kapı kaynağa bakar: DS `SearchBox`ın çağırdığı HER `M('...')` anahtarı listede ve iki dilde sözlükte olmalı.
 */
describe('Bilgi Merkezi arama anahtarları SearchBox ile tam', () => {
  const kaynak = readFileSync(fileURLToPath(new URL('../../../../../components/ds/navigation/SearchBox.tsx', import.meta.url)), 'utf8')
  const kullanilan = [...new Set([...kaynak.matchAll(/\bM\('([^']+)'/g)].flatMap((e) => (e[1] === undefined ? [] : [e[1]])))]

  it('SearchBox anahtar bulundu (tarama boş kalmaz)', () => {
    expect(kullanilan.length).toBeGreaterThan(15)
  })

  it('her SearchBox anahtarı BM_ARAMA_ANAHTARLARI içindedir ve liste anahtarlarına girer', () => {
    expect(kullanilan.filter((a) => !BM_ARAMA_ANAHTARLARI.includes(a))).toEqual([])
    expect(BM_ARAMA_ANAHTARLARI.filter((a) => !BM_LISTE_ANAHTARLARI.includes(a))).toEqual([])
  })

  it.each(DILLER)('%s sözlüğünde her arama anahtarının karşılığı vardır', (dil) => {
    const S: Readonly<Record<string, string>> = sozluk(dil)
    expect(BM_ARAMA_ANAHTARLARI.filter((a) => S[a] === undefined)).toEqual([])
  })
})
