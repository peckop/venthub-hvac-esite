// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { gorselleriOku, seciliGorselleriOku } from './okuma'
import { diziyiKes, gorselSatiri, type KayitliIstek, KIRACI, modelSatiri, sahteIstemci, type YanitSaglayici } from './test-destek'

/** URN-435: seçili Görseller dışa aktarma okuması: listenin kendi okuması + kimlikle seçim. Ağ yok. */

const BASKA = '99999999-9999-4999-8999-999999999999'
const MODELLER = Array.from({ length: 7 }, (_, i) => modelSatiri(i + 1))

/** `tenant_id=eq.<k>` süzgecini uygulayan sahte tablo; PostgREST 1000 satır tavanı taklidi (`diziyiKes`). */
function saglayici(gorseller: readonly Record<string, unknown>[]): YanitSaglayici {
  return (istek: KayitliIstek) => {
    const kiraci = istek.adres.searchParams.get('tenant_id')?.replace(/^eq\./, '')
    if (istek.kaynak === 'gorsel') return diziyiKes(gorseller.filter((g) => g.tenant_id === kiraci), istek)
    if (istek.kaynak === 'model') return diziyiKes(MODELLER.map((m) => ({ ...m, tenant_id: KIRACI })).filter((m) => m.tenant_id === kiraci), istek)
    return undefined
  }
}

const kendi = (n: number): Record<string, unknown> => gorselSatiri(n, { tenant_id: KIRACI })

describe('seciliGorselleriOku', () => {
  it('kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await seciliGorselleriOku(sahteIstemci(saglayici([]), istekler), null, [], 'tr')).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('SINAV: 1.300 seçili → 1.300 satır (1.000 satır tavanlı sayfalar birleşir; kimliklerin hepsi dosyada)', async () => {
    const tum = Array.from({ length: 1500 }, (_, i) => kendi(i + 1))
    const secili = tum.slice(0, 1300).map((g) => String(g.id))
    const s = await seciliGorselleriOku(sahteIstemci(saglayici(tum)), KIRACI, secili, 'tr')
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.kayitlar).toHaveLength(1300)
    expect(new Set(s.kayitlar.map((k) => k.id)).size).toBe(1300)
    // Satır şekli listeyle aynı okumadan gelir (model sku/adı eşlenmiş).
    const liste = await gorselleriOku(sahteIstemci(saglayici(tum)), KIRACI)
    if (liste.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(liste.kayitlar).toHaveLength(1500)
  })

  it('seçilmeyen görsel dosyaya girmez; büyük harfli kimlik eşleşir; olmayan kimlik sessizce düşer', async () => {
    const tum = Array.from({ length: 40 }, (_, i) => kendi(i + 1))
    const s = await seciliGorselleriOku(sahteIstemci(saglayici(tum)), KIRACI, [String(tum[3]?.id).toUpperCase(), String(tum[10]?.id), '00000000-0000-4000-8000-ffffffffffff'], 'tr')
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.kayitlar.map((k) => k.id).sort()).toEqual([String(tum[3]?.id), String(tum[10]?.id)].sort())
  })

  it('başka kiracının görsel kimliği dosyaya girmez', async () => {
    const baskasi = gorselSatiri(500, { tenant_id: BASKA })
    const tum = [kendi(1), kendi(2), baskasi]
    const s = await seciliGorselleriOku(sahteIstemci(saglayici(tum)), KIRACI, [String(tum[0]?.id), String(baskasi.id)], 'tr')
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.kayitlar.map((k) => k.id)).toEqual([String(tum[0]?.id)])
  })

  it('hata yolları: 42501 yetkisiz; ağ hatası olculemedi (yarım dosya verilmez)', async () => {
    expect(await seciliGorselleriOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI, ['x'], 'tr')).toEqual({ durum: 'yetkisiz' })
    expect(await seciliGorselleriOku(sahteIstemci(() => ({ ag: true })), KIRACI, ['x'], 'tr')).toEqual({ durum: 'olculemedi' })
  })
})
