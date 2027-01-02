import { describe, expect, it } from 'vitest'

import { modelSayilariOku } from './sayim'
import { type KayitliIstek, sahteIstemci, type YanitSaglayici } from './seri-test-destek'

/**
 * Gerçek Supabase istemcisi + sahte PostgREST (`seri-test-destek.ts`): istekler gerçekten kurulur ve kaydedilir.
 * Sayım `HEAD` isteğidir ve sayı `Content-Range` başlığından (toplam kısmı) okunur.
 */
const KIRACI = '11111111-1111-4111-8111-111111111111'

const saglayici = (toplam: number, gizli: number): YanitSaglayici => (istek) =>
  istek.kaynak === 'model' ? { veri: [], toplam: istek.adres.searchParams.get('durum') === 'eq.taslak' ? gizli : toplam } : undefined

describe('modelSayilariOku (alt şerit sayıları)', () => {
  it('iki HEAD sayımı: kiracı süzgeçli toplam ve kiracı + taslak süzgeçli gizli; satır gövdesi ve başka tablo okunmaz', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await modelSayilariOku(sahteIstemci(saglayici(1306, 12), istekler), KIRACI)
    expect(sonuc).toEqual({ toplam: 1306, gizli: 12 })
    expect(istekler).toHaveLength(2)
    for (const i of istekler) {
      expect(i.kaynak).toBe('model')
      expect(i.yontem).toBe('HEAD')
      expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    }
    expect(istekler.map((i) => String(i.adres.searchParams.get('durum'))).sort()).toEqual(['eq.taslak', 'null'])
  })

  it('kiracı yoksa hiç istek atılmaz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await modelSayilariOku(sahteIstemci(saglayici(5, 1), istekler), null)).toBeNull()
    expect(istekler).toHaveLength(0)
  })

  it('hata, ağ yok, sayı yok ya da tutarsız sayı (gizli > toplam): null (şerit "{n} kayıt" yazar)', async () => {
    expect(await modelSayilariOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI)).toBeNull()
    expect(await modelSayilariOku(sahteIstemci(() => ({ ag: true })), KIRACI)).toBeNull()
    expect(await modelSayilariOku(sahteIstemci(() => ({ veri: [] })), KIRACI)).toBeNull()
    expect(await modelSayilariOku(sahteIstemci(saglayici(3, 9)), KIRACI)).toBeNull()
  })
})
