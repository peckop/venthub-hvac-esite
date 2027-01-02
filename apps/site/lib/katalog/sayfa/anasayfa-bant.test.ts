import { describe, expect, it } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { bantModelleri, modelinFotografi, seritFotograflilari, skuAdliMi } from './anasayfa-bant'

/** URN-245: prototip `AnaSayfa.dc.html` `one` / `bant` / `fV`. Beklenen değerler prototip kuralından elle yazılmıştır. */
const dugum = (id: string, kod: string, cocuklar: KategoriDugumu[] = []): KategoriDugumu => ({
  id, ust_id: null, kademe: 1, kod, baslik: false, slug_tr: '', slug_en: '', ad_tr: kod, ad_en: kod, kisa_ad_tr: null, kisa_ad_en: null,
  ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0, cocuklar,
})
const aile = (id: string, kategori_id: string, kapak: string | null = 'k.webp'): KatalogAile => ({
  id, marka_id: '', kategori_id, ust_aile_id: null, kisa_ad_kayit: null, kod: id, seri_kodu: null, ad_tr: id, ad_en: id, kisa_ad_tr: null, kisa_ad_en: null,
  slug_tr: '', slug_en: '', aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: kapak, sira: 0,
})
const modeller = (aileId: string, n: number): KatalogModelOzet[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${aileId}-${i + 1}`, aile_id: aileId, sku: `${aileId.toUpperCase()}-${i + 1}`, model_kodu: null, ad_tr: aileId, ad_en: aileId,
    kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: '', slug_en: '', teknik: {}, teklif_modu: true,
  }))
const galeriSatiri = (foto_turu: string, yol: string): KatalogModelGorsel => ({ id: yol, model_id: 'm', yol, foto_turu, sira: 0, alt_tr: null, alt_en: null })

const AGAC = [
  dugum('k1', 'konut', [dugum('t1', 'bathroom-toilet-fans')]),
  dugum('k2', 'igk', [dugum('t2', 'single-room-hrv')]),
  dugum('k3', 'kontrol', [dugum('t3', 'spare-parts-sensors'), dugum('t4', 'speed-controllers')]),
]

function girdi(blokAileleri: ReadonlySet<string> = new Set()) {
  const aileler = [aile('buyuk', 't1'), aile('kucuk', 't1'), aile('ucuncu', 't1'), aile('mono', 't2'), aile('yedek', 't3'), aile('hiz', 't4')]
  const harita = new Map([
    ['buyuk', modeller('buyuk', 9)],
    ['kucuk', modeller('kucuk', 4)],
    ['ucuncu', modeller('ucuncu', 2)],
    ['mono', modeller('mono', 3)],
    ['yedek', modeller('yedek', 30)],
    ['hiz', modeller('hiz', 1)],
  ])
  const fotografli = new Set([...harita.values()].flat().map((m) => m.id))
  return { agac: AGAC, aileler, modeller: harita, fotografli, blokAileleri }
}

describe('bantModelleri', () => {
  it('her gruptan en büyük iki serinin ilk modeli; üçüncü seri ve yedek kategorisi banda girmez', () => {
    // Tur 1: buyuk, mono, yedek(30). Tur 2: kucuk, -, hiz. yedek kategorisi elenir.
    expect([...bantModelleri(girdi())]).toEqual(['buyuk-1', 'mono-1', 'kucuk-1', 'hiz-1'])
  })

  it('kasa serisi (prototip kart:false) banda girmez, modeli seçilmez', () => {
    const g = girdi()
    const kasaAileleri = [...g.aileler, aile('avens-qe-b-kasa', 't1')]
    const harita = new Map([...g.modeller, ['avens-qe-b-kasa', modeller('avens-qe-b-kasa', 40)]])
    const fotografli = new Set([...harita.values()].flat().map((m) => m.id))
    const sonuc = [...bantModelleri({ ...g, aileler: kasaAileleri, modeller: harita, fotografli })]
    expect(sonuc.some((id) => id.startsWith('avens-qe-b-kasa'))).toBe(false)
    expect(sonuc).toEqual(['buyuk-1', 'mono-1', 'kucuk-1', 'hiz-1'])
  })

  it('ana sayfa bloğundaki seri banda girmez (yerine başka seri alınmaz)', () => {
    expect([...bantModelleri(girdi(new Set(['buyuk'])))]).toEqual(['mono-1', 'kucuk-1', 'hiz-1'])
  })

  it('ilk modeli fotoğrafsız serinin bandı yoktur (sonraki modele bakılmaz)', () => {
    const g = girdi()
    g.fotografli.delete('mono-1')
    expect([...bantModelleri(g)]).toEqual(['buyuk-1', 'kucuk-1', 'hiz-1'])
  })

  it('veri yoksa boş küme', () => {
    expect(bantModelleri({ ...girdi(), aileler: [] }).size).toBe(0)
  })
})

describe('modelin kendi fotoğrafı (prototip fV)', () => {
  it('SKU adlı dosya sayılır; paylaşılan seri kapağı sayılmaz', () => {
    expect(skuAdliMi('https://m/vortice/VRT-30134.webp', 'VRT-30134')).toBe(true)
    expect(skuAdliMi('https://m/vortice/VRT-3013.webp', 'VRT-30134')).toBe(false)
    expect(skuAdliMi('https://m/urun/68098d9287503f22.webp', 'VRT-30134')).toBe(false)
  })

  it('küme: model fotoğraflılar ile SKU adlı seri fotoğraflılar; girdi değişmez', () => {
    const foto = new Set(['buyuk-1'])
    const sonuc = seritFotograflilari(
      foto,
      [{ model_id: 'kucuk-2', yol: 'https://m/s/KUCUK-2.webp' }, { model_id: 'kucuk-3', yol: 'https://m/s/kapak.webp' }],
      modeller('kucuk', 3),
    )
    expect([...sonuc].sort()).toEqual(['buyuk-1', 'kucuk-2'])
    expect([...foto]).toEqual(['buyuk-1'])
  })

  it('kapak yolu: model türü önce (OPS hükmü A, URN-448), yoksa SKU adlı seri fotoğrafı, yoksa yok', () => {
    const seri = [{ model_id: 'm', yol: 'https://m/s/A-1.webp' }]
    const galeri = [galeriSatiri('model', 'https://m/u/model.webp')]
    expect(modelinFotografi(galeri, 'A-1', seri, 'm')).toBe('https://m/u/model.webp')
    expect(modelinFotografi([], 'A-1', seri, 'm')).toBe('https://m/s/A-1.webp')
    expect(modelinFotografi(galeri, 'B-1', seri, 'm')).toBe('https://m/u/model.webp')
    expect(modelinFotografi([], 'B-1', seri, 'm')).toBeUndefined()
    expect(modelinFotografi([], 'A-1', seri, 'baska-model')).toBeUndefined()
  })
})
