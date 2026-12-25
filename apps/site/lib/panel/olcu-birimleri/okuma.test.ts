import { describe, expect, it } from 'vitest'

import { birimleriCoz, kullanimlariCoz, olcuBirimleriniOku } from './okuma'
import { birimSatiriHam, diziyiKes, GIZLI_AYRINTI, type KayitliIstek, KIRACI, kullanimSatiriHam, sahteIstemci, type YanitSaglayici } from './test-destek'

/** URN-389: Ölçü birimleri okuma katmanı. Ağ yok: sahte PostgREST (fetch); yalnız GET, her sorguda kiracı süzgeci, sayfalı tarama, hata yolları, ayrıntı sızmaz. */
const BIRIMLER = [birimSatiriHam('adet', { tam_sayi: true }), birimSatiriHam('metre'), birimSatiriHam('kutu', { tam_sayi: true, pasif: true, ad_en: null })]
const KULLANIMLAR = [kullanimSatiriHam('adet', 12), kullanimSatiriHam('kutu', 0), kullanimSatiriHam('yabanci', 5)]

function saglayici(birimler: readonly unknown[], kullanimlar: readonly unknown[] = KULLANIMLAR, maxSatir = 1000): YanitSaglayici {
  return (istek) => (istek.kaynak === 'birim' ? diziyiKes(birimler, istek, maxSatir) : istek.kaynak === 'kullanim' ? diziyiKes(kullanimlar, istek, maxSatir) : undefined)
}

describe('birimleriCoz ve kullanimlariCoz (saf)', () => {
  it('birim satırı → kod, TR/EN ad (boş EN null), tam sayı, pasif; kullanım 0', () => {
    expect(birimleriCoz([birimSatiriHam('kutu', { ad_en: '  ' })])).toEqual([{ id: 'b-kutu', kod: 'kutu', adTr: 'Birim kutu', adEn: null, tamSayi: false, pasif: false, kullanim: 0 }])
  })

  it('okunamayan HERHANGİ bir satır bütün okumayı null yapar: dizi olmayan, kodsuz, adsız, boolean olmayan alan, ikinci kez gelen kod', () => {
    expect(birimleriCoz(null)).toBeNull()
    expect(birimleriCoz([birimSatiriHam('a'), 'metin'])).toBeNull()
    expect(birimleriCoz([birimSatiriHam('a', { kod: '' })])).toBeNull()
    expect(birimleriCoz([birimSatiriHam('a', { ad_tr: null })])).toBeNull()
    expect(birimleriCoz([birimSatiriHam('a', { tam_sayi: 'evet' })])).toBeNull()
    expect(birimleriCoz([birimSatiriHam('a', { pasif: null })])).toBeNull()
    expect(birimleriCoz([birimSatiriHam('a', { ad_en: 7 })])).toBeNull()
    expect(birimleriCoz([birimSatiriHam('a'), { ...birimSatiriHam('a'), id: 'baska' }])).toBeNull()
  })

  it('kullanım: kod → sayı; null kod, null/negatif/kesirli sayı okunamayan veridir (null)', () => {
    expect(kullanimlariCoz([kullanimSatiriHam('a', 3), kullanimSatiriHam('b', 0)])).toEqual(new Map([['a', 3], ['b', 0]]))
    expect(kullanimlariCoz([{ kod: null, kullanim_sayisi: 1 }])).toBeNull()
    expect(kullanimlariCoz([{ kod: 'a', kullanim_sayisi: null }])).toBeNull()
    expect(kullanimlariCoz([kullanimSatiriHam('a', -1)])).toBeNull()
    expect(kullanimlariCoz([kullanimSatiriHam('a', 1.5)])).toBeNull()
    expect(kullanimlariCoz('x')).toBeNull()
  })
})

describe('olcuBirimleriniOku: kapı ve kiracı', () => {
  it('kiracı yoksa hiçbir sorgu atılmaz ve durum yetkisiz olur', async () => {
    const istekler: KayitliIstek[] = []
    expect(await olcuBirimleriniOku(sahteIstemci(saglayici(BIRIMLER), istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('her sorgu (birim ve kullanım görünümü, her sayfa) kiracı süzgeciyle ve yalnız GET ile atılır', async () => {
    const istekler: KayitliIstek[] = []
    const cok = Array.from({ length: 1200 }, (_, i) => birimSatiriHam(`k${i}`))
    const sonuc = await olcuBirimleriniOku(sahteIstemci(saglayici(cok, []), istekler), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    expect(istekler.length).toBeGreaterThanOrEqual(4)
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.adres.searchParams.get('tenant_id'), i.adres.href).toBe(`eq.${KIRACI}`)
    }
  })
})

describe('olcuBirimleriniOku: sonuçlar', () => {
  it('birimler kullanım sayısıyla birleşir; görünümde satırı olmayan birimin kullanımı 0, sözlükte olmayan kod yoksayılır', async () => {
    const sonuc = await olcuBirimleriniOku(sahteIstemci(saglayici(BIRIMLER)), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.satirlar.map((s) => [s.kod, s.kullanim, s.tamSayi, s.pasif])).toEqual([
      ['adet', 12, true, false],
      ['metre', 0, false, false],
      ['kutu', 0, true, true],
    ])
    expect(sonuc.satirlar.find((s) => s.kod === 'kutu')?.adEn).toBeNull()
  })

  it('sözlük boşsa `bos` döner ve kullanım görünümü taranmaz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await olcuBirimleriniOku(sahteIstemci(saglayici([]), istekler), KIRACI)).toEqual({ durum: 'bos' })
    expect(istekler.every((i) => i.kaynak === 'birim')).toBe(true)
  })

  it('1306 birim 500 satır tavanıyla kesilse de bütün satırlar toplanır (kaydırmalı aralık, satır atlanmaz)', async () => {
    const cok = Array.from({ length: 1306 }, (_, i) => birimSatiriHam(`k${i}`))
    const istekler: KayitliIstek[] = []
    const sonuc = await olcuBirimleriniOku(sahteIstemci(saglayici(cok, [], 500), istekler), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.satirlar).toHaveLength(1306)
    expect(new Set(sonuc.satirlar.map((s) => s.kod)).size).toBe(1306)
    expect(istekler.filter((i) => i.kaynak === 'birim').map((i) => i.adres.searchParams.get('offset'))).toEqual(['0', '500', '1000'])
  })
})

describe('olcuBirimleriniOku: hata yolları (ayrıntı hiçbir yere sızmaz)', () => {
  const sizdirmaz = (sonuc: unknown): void => expect(JSON.stringify(sonuc)).not.toContain(GIZLI_AYRINTI)

  it('42501 (birim ya da kullanım görünümü okuması) yetkisizdir', async () => {
    const a = await olcuBirimleriniOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI)
    const b = await olcuBirimleriniOku(sahteIstemci((i) => (i.kaynak === 'birim' ? diziyiKes(BIRIMLER, i) : { kod: '42501' })), KIRACI)
    expect(a).toEqual({ durum: 'yetkisiz' })
    expect(b).toEqual({ durum: 'yetkisiz' })
    sizdirmaz(a)
    sizdirmaz(b)
  })

  it('başka veritabanı hatası, ağ hatası ve tanımsız yanıt `olculemedi`dir; "kayıt yok" ile karışmaz', async () => {
    const saglayicilar: YanitSaglayici[] = [() => ({ kod: '57014' }), () => ({ ag: true }), () => undefined]
    for (const s of saglayicilar) {
      const sonuc = await olcuBirimleriniOku(sahteIstemci(s), KIRACI)
      expect(sonuc).toEqual({ durum: 'olculemedi' })
      sizdirmaz(sonuc)
    }
    expect(await olcuBirimleriniOku(sahteIstemci((i) => (i.kaynak === 'birim' ? diziyiKes(BIRIMLER, i) : { kod: '57014' })), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('toplam bildirilmemişse, dizi olmayan gövdede, boş sayfada ve çözülemeyen satırda `olculemedi`', async () => {
    expect(await olcuBirimleriniOku(sahteIstemci(() => ({ veri: BIRIMLER })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await olcuBirimleriniOku(sahteIstemci(() => ({ veri: { x: 1 }, toplam: 1 })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await olcuBirimleriniOku(sahteIstemci((i) => (i.kaynak === 'birim' ? { veri: [], toplam: 5 } : undefined)), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await olcuBirimleriniOku(sahteIstemci(saglayici([birimSatiriHam('a', { tam_sayi: null })])), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await olcuBirimleriniOku(sahteIstemci(saglayici(BIRIMLER, [{ kod: 'adet', kullanim_sayisi: null }])), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})
