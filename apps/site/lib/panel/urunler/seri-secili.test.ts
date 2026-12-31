// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { seciliSerileriOku } from './seri-okuma'
import { aileSatiri, type KayitliIstek, sahteIstemci, type YanitSaglayici } from './seri-test-destek'

/** URN-435: seçili Seriler dışa aktarma okuması: kimlikle, kiracı süzgeçli, 100'lük parçalarla. Ağ yok. */

const KIRACI = '11111111-1111-4111-8111-111111111111'
const BASKA = '99999999-9999-4999-8999-999999999999'

/** `tenant_id=eq.<k>` ve `id=in.(...)` süzgeçlerini uygulayan sahte tablo (gerçek PostgREST gibi: yalnız kiracının satırı, yalnız istenen kimlikler). */
const tablo = (satirlar: readonly Record<string, unknown>[]): YanitSaglayici => (istek: KayitliIstek) => {
  if (istek.kaynak !== 'aile') return { veri: [] }
  const kiraci = istek.adres.searchParams.get('tenant_id')?.replace(/^eq\./, '')
  // Ön kontrol: kiracının seri sayısı (HEAD + count).
  if (istek.yontem === 'HEAD') return { veri: [], toplam: satirlar.filter((s) => s.tenant_id === kiraci).length }
  const kimlik = (istek.adres.searchParams.get('id') ?? '').replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map((k) => k.replace(/^"|"$/g, ''))
  return { veri: satirlar.filter((s) => s.tenant_id === kiraci && kimlik.includes(String(s.id))) }
}

const seriler = (adet: number, kiraci: string): Record<string, unknown>[] => Array.from({ length: adet }, (_, i) => aileSatiri(i + 1, { tenant_id: kiraci, marka_id: null, kategori_id: null }))

describe('seciliSerileriOku', () => {
  it('kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await seciliSerileriOku(sahteIstemci(tablo([]), istekler), null, ['a-1'])).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('SINAV: 250 seçili seri, 100\'lük parçalarla (3 aile isteği) okunur ve 250 satır döner; her istek kiracı süzgeçli', async () => {
    const istekler: KayitliIstek[] = []
    const s = await seciliSerileriOku(sahteIstemci(tablo(seriler(250, KIRACI)), istekler), KIRACI, Array.from({ length: 250 }, (_, i) => `a-${i + 1}`))
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.kayitlar).toHaveLength(250)
    const aile = istekler.filter((i) => i.kaynak === 'aile' && i.yontem !== 'HEAD')
    expect(aile).toHaveLength(3)
    for (const i of aile) expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    // Liste sayfasıyla aynı zenginleştirme: model sayısı ve tür/marka sütunları var.
    expect(s.kayitlar[0]).toMatchObject({ id: 'a-1', modelSayisi: 0, markaAd: null, turAdTr: null })
  })

  it('başka kiracının seri kimliği dosyaya girmez; olmayan kimlik sessizce düşer', async () => {
    const tum = [...seriler(5, KIRACI), aileSatiri(77, { tenant_id: BASKA, marka_id: null, kategori_id: null })]
    const s = await seciliSerileriOku(sahteIstemci(tablo(tum)), KIRACI, ['a-2', 'a-77', 'a-9999'])
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.kayitlar.map((k) => k.id)).toEqual(['a-2'])
  })

  it('ERKEN RET: kiracının seri sayısından çok (10.000 uydurma) kimlik, parça taramasına girmeden olculemedi; yalnız tek ucuz sayım sorgusu atılır', async () => {
    const istekler: KayitliIstek[] = []
    const uydurma = Array.from({ length: 10_000 }, (_, i) => `x-${i}`)
    expect(await seciliSerileriOku(sahteIstemci(tablo(seriler(5, KIRACI)), istekler), KIRACI, uydurma)).toEqual({ durum: 'olculemedi' })
    expect(istekler.filter((i) => i.kaynak === 'aile')).toHaveLength(1)
    expect(istekler[0]?.yontem).toBe('HEAD')
  })

  it('hata yolları: 42501 yetkisiz; ağ hatası, bozuk satır ve dizi olmayan dönüş olculemedi', async () => {
    expect(await seciliSerileriOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI, ['a-1'])).toEqual({ durum: 'yetkisiz' })
    expect(await seciliSerileriOku(sahteIstemci(() => ({ ag: true })), KIRACI, ['a-1'])).toEqual({ durum: 'olculemedi' })
    expect(await seciliSerileriOku(sahteIstemci(() => ({ veri: [{ id: 5 }] })), KIRACI, ['a-1'])).toEqual({ durum: 'olculemedi' })
    expect(await seciliSerileriOku(sahteIstemci(() => ({ veri: { x: 1 } })), KIRACI, ['a-1'])).toEqual({ durum: 'olculemedi' })
  })
})
