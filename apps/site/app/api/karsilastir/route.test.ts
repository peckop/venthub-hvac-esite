// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KatalogModel } from '@/lib/services/katalog/tipler'

/**
 * URN-270: karşılaştır veri ucu. Sahte olan yalnız yükleyiciler (DB); SKU ayıklama, oran sınırı ve sözlük GERÇEKTİR.
 * Sınanan sözler: dil doğrulaması, SKU doğrulaması ve en çok 4 okuma, bilinmeyen SKU düşer, oran sınırı (429), hata gövdesinde ayrıntı yok, önbellek başlıkları.
 */

const durum = { dus: false }
const modelOku = vi.fn(async (sku: string): Promise<KatalogModel | null> => {
  if (durum.dus) throw new Error('veritabani-baglanti-parolasi-sizdi')
  if (sku === 'YOK-9') return null
  return {
    id: `m-${sku}`, aile_id: 'a1', sku, model_kodu: null, ad_tr: `Model ${sku}`, ad_en: `Model ${sku} EN`, kisa_aciklama_tr: null, kisa_aciklama_en: null,
    slug_tr: 'model', slug_en: 'model-en', teknik: { pq_curve: '[[0,100],[200,1]]' }, teklif_modu: true, ekstra: null, kontrol: null, hiz_profili: null, isi_egrisi: null,
  } as KatalogModel
})

vi.mock('@/lib/katalog/sayfa/karsilastir-yukleyiciler', () => ({
  KARSILASTIR_YUKLEYICILERI: {
    model: modelOku,
    seriler: async () => [{ id: 'a1', marka_id: 'mk', kategori_id: 'k1', kod: 'a1', ad_tr: 'Seri', ad_en: 'Series', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, kapak_gorsel_yol: null }],
    seriAgir: async () => null,
    markalar: async () => [],
    kategoriAgaci: async () => [{ id: 'k1', ust_id: null, kademe: 1, kod: 'k1', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'K', ad_en: 'K', cocuklar: [] }],
    gorseller: async () => [],
    kademeler: async () => [],
    ozellikSozlugu: async () => ({ gruplar: [], ozellikler: [], degerler: [] }),
    aileModelleri: async () => [],
  },
}))

const { GET, dynamic } = await import('./route')

let sayac = 0
function istek(sorgu: string, ip = `198.51.100.${(sayac += 1)}`) {
  return new Request(`http://yerel.test/api/karsilastir?${sorgu}`, { headers: { 'x-real-ip': ip } })
}

describe('GET /api/karsilastir', () => {
  it('dinamik uç; geçersiz ya da eksik dil 400, okuma yok', async () => {
    expect(dynamic).toBe('force-dynamic')
    modelOku.mockClear()
    expect((await GET(istek('skuler=VRT-1'))).status).toBe(400)
    expect((await GET(istek('skuler=VRT-1&lang=de'))).status).toBe(400)
    expect(modelOku).not.toHaveBeenCalled()
  })

  it('SKU yoksa ya da hepsi bozuksa boş veri ve okuma yok', async () => {
    modelOku.mockClear()
    for (const sorgu of ['lang=tr', "lang=tr&skuler=<x>,a'b"]) {
      const yanit = await GET(istek(sorgu))
      expect(yanit.status).toBe(200)
      expect((await yanit.json()).veri.modeller).toEqual([])
    }
    expect(modelOku).not.toHaveBeenCalled()
  })

  it('en çok 8 aday okunur, bilinmeyen düşer, sonra en çok 4 model kalır; SKU büyük harfe iner; önbellek başlığı kısa', async () => {
    modelOku.mockClear()
    const yanit = await GET(istek('lang=en&skuler=vrt-1,vrt-2,yok-9,vrt-3,vrt-4,vrt-5'))
    expect(yanit.status).toBe(200)
    expect(yanit.headers.get('Cache-Control')).toBe('public, max-age=60, s-maxage=300')
    const govde = await yanit.json()
    expect(govde.durum).toBe('ok')
    expect(govde.veri.modeller.map((m: { sku: string }) => m.sku)).toEqual(['VRT-1', 'VRT-2', 'VRT-3', 'VRT-4'])
    expect(modelOku.mock.calls.map((c) => c[0])).toEqual(['VRT-1', 'VRT-2', 'YOK-9', 'VRT-3', 'VRT-4', 'VRT-5'])
    expect(govde.veri.modeller[0].ad).toBe('Model VRT-1 EN')
  })

  it('URN-447: parca=egri yalnız fan eğrilerini döner (tablo okunmaz); SKU yoksa boş; bilinmeyen parça 400', async () => {
    const yanit = await GET(istek('lang=tr&skuler=VRT-1,YOK-9&parca=egri'))
    expect(yanit.status).toBe(200)
    expect(yanit.headers.get('Cache-Control')).toBe('public, max-age=60, s-maxage=300')
    expect(await yanit.json()).toEqual({ durum: 'ok', egriler: [{ sku: 'VRT-1', kademeler: [{ ad: '1. hız', pq: [[0, 100], [200, 1]] }] }] })
    expect(await (await GET(istek('lang=tr&parca=egri'))).json()).toEqual({ durum: 'ok', egriler: [] })
    modelOku.mockClear()
    expect((await GET(istek('lang=tr&skuler=VRT-1&parca=baska'))).status).toBe(400)
    expect(modelOku).not.toHaveBeenCalled()
  })

  it('okuma düşerse 500 ve yalnız { durum: "hata" }: ayrıntı sızmaz, önbelleğe girmez', async () => {
    durum.dus = true
    try {
      const yanit = await GET(istek('lang=tr&skuler=VRT-1'))
      expect(yanit.status).toBe(500)
      expect(yanit.headers.get('Cache-Control')).toBe('no-store')
      const metin = await yanit.text()
      expect(JSON.parse(metin)).toEqual({ durum: 'hata' })
      expect(metin).not.toContain('parola')
    } finally {
      durum.dus = false
    }
  })

  it('oran sınırı: aynı kaynaktan 30 istekten sonra 429 + Retry-After; başka kaynak etkilenmez', async () => {
    const ip = '203.0.113.200'
    let son = 200
    for (let i = 0; i < 31; i += 1) son = (await GET(istek('lang=tr', ip))).status
    expect(son).toBe(429)
    const yanit = await GET(istek('lang=tr', ip))
    expect(yanit.headers.get('Retry-After')).not.toBeNull()
    expect((await GET(istek('lang=tr', '203.0.113.201'))).status).toBe(200)
  })
})
