// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FILTRE_ANAHTARLARI, filtreMetniDilden, MODEL_SATIRI_ANAHTARLARI, modelSatiriMetniDilden } from './arama-metin'

/**
 * URN-203: arama sayfasının istemci uçlarına giden sözlük parçaları. Çözülmeyen anahtar ekranda ⟦anahtar⟧ ya da boş yazı olur; kapı iki
 * dilde her anahtarın dolu çözüldüğünü ve DS bileşenlerinin okuduğu `M('…')` anahtarlarının listede eksiksiz olduğunu sabitler.
 */
describe('arama metin parçaları', () => {
  it.each(['tr', 'en'] as const)('%s: model satırı ve süzgeç anahtarlarının hepsi dolu çözülür', (dil) => {
    for (const parca of [modelSatiriMetniDilden(dil), filtreMetniDilden(dil)]) {
      for (const [anahtar, deger] of Object.entries(parca)) expect(deger.trim(), anahtar).not.toBe('')
    }
    expect(Object.keys(modelSatiriMetniDilden(dil))).toHaveLength(MODEL_SATIRI_ANAHTARLARI.length)
    expect(Object.keys(filtreMetniDilden(dil))).toHaveLength(FILTRE_ANAHTARLARI.length)
  })

  it('DS bileşenlerinin `M(...)` çağrılarındaki her anahtar listede (ModelRow, AdetHap, düğmeler, KDV etiketi)', () => {
    const kaynaklar = ['listing/ModelRow.tsx', 'listing/AdetHap.tsx', 'button/QuoteRequestButton.tsx', 'button/CompareButton.tsx', 'data/bicim.ts']
    const okunan = new Set<string>()
    for (const dosya of kaynaklar) {
      const metin = readFileSync(new URL(`../../../components/ds/${dosya}`, import.meta.url), 'utf8')
      for (const eslesme of metin.matchAll(/M\('((?:ds|t)\.[a-z0-9_-]+)'/gu)) okunan.add(eslesme[1] ?? '')
      // `metin['ds.veri-yok']` doğrudan okuma (ModelRow) ve `kdvEtiket` içindeki `ds.kdv-n`.
      for (const eslesme of metin.matchAll(/metin\['((?:ds|t)\.[a-z0-9_-]+)'\]/gu)) okunan.add(eslesme[1] ?? '')
    }
    okunan.add('ds.kdv-n')
    const verilen = new Set<string>(MODEL_SATIRI_ANAHTARLARI)
    expect([...okunan].filter((k) => !verilen.has(k))).toEqual([])
  })
})
