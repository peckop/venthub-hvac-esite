// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KatalogAile, KatalogEgriKademesi, KatalogMarka, KatalogModelOzet, KatalogSesKademesi } from '@/lib/services/katalog/tipler'

// Gerçek yükleyiciler Supabase ve Next önbelleğine bağlıdır; burada yalnız orkestrasyon (DI) sınanır.
vi.mock('@/lib/services/katalog/yukleyici', () => ({}))
vi.mock('@/lib/services/katalog/onbellek', () => ({ katalogOnbellegi: async (g: { oku: () => Promise<unknown> }) => g.oku() }))
vi.mock('@/lib/supabase/okuma', () => ({ supabaseOkumaIstemcisi: () => ({}) }))

import { KADEME_PARCA_BOYUTU, fanVeriSetiOku, kategoriHaritasi, seriKullanimlariOku, type HesaplaAdayYukleyicileri } from './hesapla-adaylar-yukle'

/** URN-432: toplu okuma sözleşmesi: seri ya da model sayısı çağrı sayısını ARTIRMAZ (N+1 yok). Yalnız fikstür. */

const aile = (i: number, kategori = 'k-fan'): KatalogAile =>
  ({
    id: `a-${i}`, marka_id: 'mk-1', kategori_id: kategori, ust_aile_id: null, kod: `seri-${i}`, seri_kodu: null, ad_tr: `Seri ${i}`, ad_en: `Series ${i}`, kisa_ad_tr: null,
    kisa_ad_en: null, slug_tr: `seri-${i}`, slug_en: `series-${i}`, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: i,
  }) as KatalogAile
const model = (aileNo: number, no: number): KatalogModelOzet =>
  ({ id: `m-${aileNo}-${no}`, aile_id: `a-${aileNo}`, sku: `SKU-${aileNo}-${no}`, ad_tr: `Model ${aileNo}-${no}`, ad_en: `Model ${aileNo}-${no}`, slug_tr: `model-${aileNo}-${no}`, slug_en: `model-${aileNo}-${no}`, teknik: {} }) as KatalogModelOzet

function kur(seriSayisi: number, modelSayisi: number, ek: Array<{ kategori: string }> = []) {
  const seriler = [...Array.from({ length: seriSayisi }, (_, i) => aile(i)), ...ek.map((e, i) => aile(1000 + i, e.kategori))]
  const modeller = new Map(Array.from({ length: seriSayisi }, (_, i) => [`a-${i}`, { modeller: Array.from({ length: modelSayisi }, (_, j) => model(i, j)) }] as const))
  const cagrilar = { seriler: 0, kategoriler: 0, markalar: 0, kullanim: 0, seriModelleri: [] as string[][], egri: [] as string[][], ses: [] as string[][] }
  const y: HesaplaAdayYukleyicileri = {
    yayindakiSeriler: async () => (cagrilar.seriler++, seriler),
    kategoriler: async () => (
      cagrilar.kategoriler++,
      new Map([
        ['k-fan', { kod: 'duct-fans', ad_tr: 'Kanal', ad_en: 'Duct' }],
        ['k-baska', { kod: 'speed-controllers', ad_tr: 'Hız', ad_en: 'Speed' }],
      ])
    ),
    markaListesi: async (): Promise<readonly KatalogMarka[]> => (cagrilar.markalar++, []),
    seriKullanimlari: async () => (cagrilar.kullanim++, new Map<string, unknown>()),
    seriModelleri: async (ids) => (cagrilar.seriModelleri.push([...ids]), modeller),
    egriKademeleri: async (ids): Promise<readonly KatalogEgriKademesi[]> => (
      cagrilar.egri.push([...ids]),
      ids.map((id) => ({ model_id: id, kademe_no: 1, etiket_tr: 'a', etiket_en: 'a', egri_pq: [[0, 100], [200, 0]] }) as KatalogEgriKademesi)
    ),
    sesKademeleri: async (ids): Promise<readonly KatalogSesKademesi[]> => (cagrilar.ses.push([...ids]), []),
  }
  return { y, cagrilar }
}

describe('fanVeriSetiOku: toplu okuma (N+1 yok)', () => {
  it('seri ve model sayısından bağımsız: liste, kategori, marka, kullanım ve seri-model okumaları BİR kez', async () => {
    const { y, cagrilar } = kur(30, 10)
    const veri = await fanVeriSetiOku(y, 'tr')
    expect(veri.model).toHaveLength(300)
    expect(cagrilar).toMatchObject({ seriler: 1, kategoriler: 1, markalar: 1, kullanim: 1 })
    expect(cagrilar.seriModelleri).toHaveLength(1)
    expect(cagrilar.seriModelleri[0]).toHaveLength(30)
  })

  it('kademe okumaları model başına değil parça başına: 300 model = 3 eğri + 3 ses çağrısı, parça boyutu aşılmaz, her model bir kez', async () => {
    const { y, cagrilar } = kur(30, 10)
    await fanVeriSetiOku(y, 'tr')
    expect(cagrilar.egri).toHaveLength(Math.ceil(300 / KADEME_PARCA_BOYUTU))
    expect(cagrilar.ses).toHaveLength(Math.ceil(300 / KADEME_PARCA_BOYUTU))
    expect(Math.max(...cagrilar.egri.map((p) => p.length))).toBeLessThanOrEqual(KADEME_PARCA_BOYUTU)
    const hepsi = cagrilar.egri.flat()
    expect(new Set(hepsi).size).toBe(300)
    expect(hepsi).toHaveLength(300)
    expect(cagrilar.ses.flat().sort()).toEqual([...hepsi].sort())
  })

  it('aracın bilmediği kategorinin serisi için model ve kademe okunmaz', async () => {
    const { y, cagrilar } = kur(2, 3, [{ kategori: 'k-baska' }, { kategori: 'k-baska' }])
    const veri = await fanVeriSetiOku(y, 'tr')
    expect(veri.model).toHaveLength(6)
    expect(cagrilar.seriModelleri[0]).toEqual(['a-0', 'a-1'])
  })

  it('hiç aday yoksa model ve kademe okuması yapılmaz ve veri seti boştur', async () => {
    const { y, cagrilar } = kur(0, 0, [{ kategori: 'k-baska' }])
    const veri = await fanVeriSetiOku(y, 'en')
    expect(veri).toEqual({ model: [], egri: [], kullanim: {}, dal: {} })
    expect(cagrilar.seriModelleri).toHaveLength(0)
    expect(cagrilar.egri).toHaveLength(0)
  })

  it('bir okuma düşerse hata yutulmaz (yarım veri seti önbelleğe girmez)', async () => {
    const { y } = kur(1, 1)
    await expect(fanVeriSetiOku({ ...y, egriKademeleri: () => Promise.reject(new Error('ağ yok')) }, 'tr')).rejects.toThrow('ağ yok')
  })

  it('eğrisi aynı olan modeller tek eğri kaydı paylaşır (fikstürde hepsi aynı eğri)', async () => {
    const { y } = kur(3, 4)
    const veri = await fanVeriSetiOku(y, 'tr')
    expect(veri.egri).toHaveLength(1)
    expect(new Set(veri.model.map((m) => m.e))).toEqual(new Set([0]))
  })
})

describe('kategoriHaritasi ve seriKullanimlariOku', () => {
  it('kategori ağacının bütün kademeleri haritaya girer', () => {
    const alt = { id: 'k2', kod: 'b', ad_tr: 'B', ad_en: null, cocuklar: [] }
    const h = kategoriHaritasi([{ id: 'k1', kod: 'a', ad_tr: 'A', ad_en: 'A', cocuklar: [alt] }] as never)
    expect([...h.keys()]).toEqual(['k1', 'k2'])
    expect(h.get('k2')).toEqual({ kod: 'b', ad_tr: 'B', ad_en: null })
  })

  it('seri kullanım okuması sayfalıdır: sayfa dolu geldikçe sürer, kısa sayfada biter; seri başına istek yok', async () => {
    const sayfalar: Array<Array<{ id: string; kullanim: unknown }>> = [
      Array.from({ length: 500 }, (_, i) => ({ id: `a-${i}`, kullanim: [] })),
      [{ id: 'a-500', kullanim: [{ mekan: 'oda', uygun: 'evet' }] }],
    ]
    let istek = 0
    const sorgu = {
      select: () => sorgu,
      eq: () => sorgu,
      order: () => sorgu,
      range: () => Promise.resolve({ data: sayfalar[istek++] ?? [], error: null }),
    }
    const harita = await seriKullanimlariOku({ from: () => sorgu } as never)
    expect(istek).toBe(2)
    expect(harita.size).toBe(501)
    expect(harita.get('a-500')).toEqual([{ mekan: 'oda', uygun: 'evet' }])
  })
})
