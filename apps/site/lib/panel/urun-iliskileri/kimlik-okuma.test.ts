import { describe, expect, it } from 'vitest'

import { adresiOku } from '@/lib/panel/liste/adres'

import { iliskiKimlikleriOku, iliskileriOku } from './okuma'
import { iliskiKimlikleri, iliskiSayfasi, iliskiSuz } from './sorgu'
import { diziyiKes, iliskiSatiriHam, type KayitliIstek, KIRACI, modelSatiri, sahteIstemci, type YanitSaglayici } from './test-destek'
import type { IliskiTuru } from './tipler'

/** URN-435: "Süzgece uyan N ilişkinin hepsini seç" kimlik okuması; süzgeç koşulu liste sayfasıyla AYNI işlevden (`iliskiSuz`) gelir. */
const TUR_ADI: Readonly<Record<IliskiTuru, string>> = { aksesuar: 'Aksesuar', zorunlu: 'Zorunlu aksesuar', alternatif: 'Alternatif', yedek: 'Yedek parça', uyumsuz: 'Uyumsuz' }
const turAdi = (t: IliskiTuru): string => TUR_ADI[t]

const MODEL_N = 9
const MODELLER = Array.from({ length: MODEL_N }, (_, i) => modelSatiri(i + 1))
const TURLER: readonly IliskiTuru[] = ['aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz']
const ILISKILER = Array.from({ length: 180 }, (_, i) => iliskiSatiriHam((i % MODEL_N) + 1, ((i + 1 + Math.floor(i / MODEL_N)) % MODEL_N) + 1, TURLER[i % 5] ?? 'aksesuar', i))

function saglayici(iliskiler: readonly unknown[]): YanitSaglayici {
  return (istek) => (istek.kaynak === 'iliski' ? diziyiKes(iliskiler, istek) : istek.kaynak === 'model' ? diziyiKes(MODELLER, istek) : undefined)
}

describe('iliskiKimlikleriOku', () => {
  it('kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await iliskiKimlikleriOku(sahteIstemci(saglayici(ILISKILER), istekler), null, adresiOku(''), turAdi)).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('kayıt yoksa boş liste; okunamayan okuma okunamadi; 42501 yetkisiz', async () => {
    expect(await iliskiKimlikleriOku(sahteIstemci(saglayici([])), KIRACI, adresiOku(''), turAdi)).toEqual({ ok: true, kimlikler: [] })
    expect(await iliskiKimlikleriOku(sahteIstemci(() => ({ ag: true })), KIRACI, adresiOku(''), turAdi)).toEqual({ ok: false, hata: 'okunamadi' })
    expect(await iliskiKimlikleriOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI, adresiOku(''), turAdi)).toEqual({ ok: false, hata: 'yetkisiz' })
  })

  it.each([
    ['süzgeçsiz', ''],
    ['tür süzgeci', 'lk-s-iliski=yedek'],
    ['ürün süzgeci', 'lk-s-urun=SKU-3'],
    ['arama (tür adı dahil)', 'lk-q=zorunlu'],
    ['arama + süzgeç', 'lk-q=model 2&lk-s-iliski=aksesuar'],
    ['sıralı, ikinci sayfa', 'lk-o=urun%3Aazalan&lk-p=2'],
    ['bilinmeyen süzgeç değeri', 'lk-s-iliski=yok&lk-s-urun='],
  ])('PARİTE (%s): liste sayfası kimlikleri ⊆ kimlik okuması, toplam eşit', async (_ad, sorgu) => {
    const durum = adresiOku(sorgu)
    const okuma = await iliskileriOku(sahteIstemci(saglayici(ILISKILER)), KIRACI)
    if (okuma.durum !== 'tamam') throw new Error('tamam beklendi')
    const sayfa = iliskiSayfasi(okuma.satirlar, durum, 'tr', turAdi)
    const kimlik = await iliskiKimlikleriOku(sahteIstemci(saglayici(ILISKILER)), KIRACI, durum, turAdi)
    if (!kimlik.ok) throw new Error('ok beklendi')
    expect(kimlik.kimlikler).toHaveLength(sayfa.toplam)
    expect(new Set(kimlik.kimlikler).size).toBe(kimlik.kimlikler.length)
    const hepsi = new Set(kimlik.kimlikler)
    expect(sayfa.satirlar.every((s) => hepsi.has(s.id))).toBe(true)
    expect(kimlik.kimlikler).toEqual(iliskiKimlikleri(okuma.satirlar, durum, turAdi))
  })

  it('süzgeç gerçekten daraltır (tür süzgeci tüm kayıtlardan az) ve satırları değiştirmez', async () => {
    const okuma = await iliskileriOku(sahteIstemci(saglayici(ILISKILER)), KIRACI)
    if (okuma.durum !== 'tamam') throw new Error('tamam beklendi')
    const once = JSON.stringify(okuma.satirlar)
    const dar = iliskiSuz(okuma.satirlar, adresiOku('lk-s-iliski=yedek'), turAdi)
    expect(dar.length).toBeGreaterThan(0)
    expect(dar.length).toBeLessThan(okuma.satirlar.length)
    expect(dar.every((s) => s.tur === 'yedek')).toBe(true)
    expect(JSON.stringify(okuma.satirlar)).toBe(once)
  })
})
