import { describe, expect, it } from 'vitest'

import { adresiOku } from '@/lib/panel/liste/adres'

import { gorselKimlikleriOku, gorselleriOku } from './okuma'
import { gorselKimlikleri, gorselSayfasi, gorselSuz, satirlariKur } from './sorgu'
import { diziyiKes, gorselSatiri, type KayitliIstek, KIRACI, modelSatiri, sahteIstemci, type YanitSaglayici } from './test-destek'

/** URN-435: "Süzgece uyan N görselin hepsini seç" kimlik okuması; süzgeç koşulu liste sayfasıyla AYNI işlevden (`gorselSuz`) gelir. */
const MODELLER = Array.from({ length: 7 }, (_, i) => modelSatiri(i + 1))
const GORSELLER = Array.from({ length: 130 }, (_, i) => gorselSatiri(i + 1, i % 4 === 0 ? { alt_tr: '', alt_en: '' } : i % 9 === 0 ? { durum: 'taslak' } : {}))

function saglayici(gorseller: readonly unknown[]): YanitSaglayici {
  return (istek) => (istek.kaynak === 'gorsel' ? diziyiKes(gorseller, istek) : istek.kaynak === 'model' ? diziyiKes(MODELLER, istek) : undefined)
}

describe('gorselKimlikleriOku', () => {
  it('kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await gorselKimlikleriOku(sahteIstemci(saglayici(GORSELLER), istekler), null, adresiOku(''))).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('kayıt yoksa boş liste; ağ hatası okunamadi; 42501 yetkisiz', async () => {
    expect(await gorselKimlikleriOku(sahteIstemci(saglayici([])), KIRACI, adresiOku(''))).toEqual({ ok: true, kimlikler: [] })
    expect(await gorselKimlikleriOku(sahteIstemci(() => ({ ag: true })), KIRACI, adresiOku(''))).toEqual({ ok: false, hata: 'okunamadi' })
    expect(await gorselKimlikleriOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI, adresiOku(''))).toEqual({ ok: false, hata: 'yetkisiz' })
  })

  it.each([
    ['süzgeçsiz', ''],
    ['tür süzgeci', 'lk-s-tur=seri'],
    ['alt metin eksik', 'lk-s-alt=eksik'],
    ['alt metin var + durum', 'lk-s-alt=var&lk-s-durum=yayinda'],
    ['durum taslak', 'lk-s-durum=taslak'],
    ['arama (model kodu)', 'lk-q=sku-3'],
    ['sıralı ikinci sayfa', 'lk-o=model%3Aazalan&lk-p=2'],
    ['bilinmeyen süzgeç değeri', 'lk-s-tur=yok&lk-s-alt=x'],
  ])('PARİTE (%s): liste sayfası kimlikleri ⊆ kimlik okuması, toplam eşit', async (_ad, sorgu) => {
    const durum = adresiOku(sorgu)
    const okuma = await gorselleriOku(sahteIstemci(saglayici(GORSELLER)), KIRACI)
    if (okuma.durum !== 'tamam') throw new Error('tamam beklendi')
    const satirlar = satirlariKur(okuma.kayitlar, okuma.modeller, 'tr')
    const sayfa = gorselSayfasi(satirlar, durum, 'tr')
    const kimlik = await gorselKimlikleriOku(sahteIstemci(saglayici(GORSELLER)), KIRACI, durum)
    if (!kimlik.ok) throw new Error('ok beklendi')
    expect(kimlik.kimlikler).toHaveLength(sayfa.toplam)
    expect(new Set(kimlik.kimlikler).size).toBe(kimlik.kimlikler.length)
    const hepsi = new Set(kimlik.kimlikler)
    expect(sayfa.satirlar.every((s) => hepsi.has(s.id))).toBe(true)
    expect(kimlik.kimlikler).toEqual(gorselKimlikleri(satirlar, durum))
  })

  it('süzgeç gerçekten daraltır ve satırları değiştirmez', async () => {
    const okuma = await gorselleriOku(sahteIstemci(saglayici(GORSELLER)), KIRACI)
    if (okuma.durum !== 'tamam') throw new Error('tamam beklendi')
    const satirlar = satirlariKur(okuma.kayitlar, okuma.modeller, 'tr')
    const once = JSON.stringify(satirlar)
    const dar = gorselSuz(satirlar, adresiOku('lk-s-alt=eksik'))
    expect(dar.length).toBeGreaterThan(0)
    expect(dar.length).toBeLessThan(satirlar.length)
    expect(JSON.stringify(satirlar)).toBe(once)
  })
})
