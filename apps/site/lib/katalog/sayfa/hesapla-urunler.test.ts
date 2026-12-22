// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KatalogAile, KatalogMarka, KatalogModel, KatalogModelGorsel } from '@/lib/services/katalog/tipler'
import { hesaplaUrunleri, type HesaplaYukleyicileri } from './hesapla-urunler'

/**
 * URN-206 Hesapla (HS-145): perde ve jet fan öneri kartlarının model adı, fotoğrafı ve adresi, SKU'ya göre. Adresler GERÇEK rota
 * tablosundan doğrulanır (tohum `adres.json` model kaydı: avens-5a-hiz-anahtari-p-ave-01801); beklenenler bilerek düz yazıdır.
 */

const AILE = {
  id: 'a-1', marka_id: 'mk-1', kategori_id: 'k', ust_aile_id: null, kod: 'avens-hiz-anahtarlari', seri_kodu: null, ad_tr: 'AVenS Hız Anahtarları',
  ad_en: 'AVenS Speed Switches', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'avens-hiz-anahtarlari', slug_en: 'avens-speed-switches', aciklama_tr: null,
  aciklama_en: null, kapak_gorsel_yol: 'https://medya.venthub.com.tr/seri-kapak.webp', sira: 0,
} as KatalogAile
const MARKA = {
  id: 'mk-1', kod: 'avens', slug: 'avens', ad: 'AVenS', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
  yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1,
} as KatalogMarka

function model(o: Partial<KatalogModel> = {}): KatalogModel {
  return {
    id: 'm-1', aile_id: 'a-1', sku: 'AVE-01801', model_kodu: null, ad_tr: '5 A Hız Anahtarı', ad_en: 'AVenS 5 A Speed Controller', kisa_aciklama_tr: null,
    kisa_aciklama_en: null, slug_tr: 'avens-5a-hiz-anahtari', slug_en: 'avens-5a-speed-controller', teknik: {}, teklif_modu: true, ekstra: null, kontrol: null,
    hiz_profili: null, isi_egrisi: null, ...o,
  } as KatalogModel
}
const gorsel = (o: Partial<KatalogModelGorsel>): KatalogModelGorsel =>
  ({ id: 'g', model_id: 'm-1', yol: 'https://medya.venthub.com.tr/model.webp', foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null, ...o }) as KatalogModelGorsel

function yukleyiciler(modeller: Record<string, KatalogModel>, galeri: Record<string, KatalogModelGorsel[]> = {}) {
  return {
    model: vi.fn(async (sku: string) => modeller[sku] ?? null),
    modelGorselleri: vi.fn(async (modelId: string) => galeri[modelId] ?? []),
    yayindakiSeriler: vi.fn(async (): Promise<readonly KatalogAile[]> => [AILE]),
    markaListesi: vi.fn(async (): Promise<readonly KatalogMarka[]> => [MARKA]),
  } satisfies HesaplaYukleyicileri
}

describe('hesaplaUrunleri', () => {
  it('ad (marka ön ekli), ilk model fotoğrafı ve model adresi SKU anahtarıyla gelir', async () => {
    const y = yukleyiciler({ 'AVE-01801': model() }, { 'm-1': [gorsel({})] })
    const sonuc = await hesaplaUrunleri('tr', ['AVE-01801'], y)
    expect(sonuc).toEqual({
      'AVE-01801': { ad: 'AVenS 5 A Hız Anahtarı', foto: 'https://medya.venthub.com.tr/model.webp', href: '/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801' },
    })
  })

  it('İngilizce: ad ve adres İngilizce, başka dilden ödünç yok', async () => {
    const y = yukleyiciler({ 'AVE-01801': model() }, { 'm-1': [gorsel({})] })
    const sonuc = await hesaplaUrunleri('en', ['AVE-01801'], y)
    expect(sonuc['AVE-01801']?.ad).toBe('AVenS 5 A Speed Controller')
    expect(sonuc['AVE-01801']?.href).toBe('/en/products/avens-5a-speed-controller-p-ave-01801')
  })

  it('modelin fotoğrafı yoksa seri fotoğrafı; hiçbiri yoksa foto alanı yok (boş kutu çizilmez)', async () => {
    const seri = await hesaplaUrunleri('tr', ['AVE-01801'], yukleyiciler({ 'AVE-01801': model() }, { 'm-1': [gorsel({ foto_turu: 'seri', yol: 'https://medya.venthub.com.tr/seri.webp' })] }))
    expect(seri['AVE-01801']?.foto).toBe('https://medya.venthub.com.tr/seri.webp')
    const kapak = await hesaplaUrunleri('tr', ['AVE-01801'], yukleyiciler({ 'AVE-01801': model() }))
    expect(kapak['AVE-01801']?.foto).toBe('https://medya.venthub.com.tr/seri-kapak.webp')
    const yok = yukleyiciler({ 'AVE-01801': model() })
    yok.yayindakiSeriler.mockResolvedValue([{ ...AILE, kapak_gorsel_yol: null }])
    const sonuc = await hesaplaUrunleri('tr', ['AVE-01801'], yok)
    expect(Object.keys(sonuc['AVE-01801'] ?? {})).not.toContain('foto')
  })

  it('katalogda olmayan SKU ve serisi bulunamayan model sonuçta yoktur (gövde SKU yazar)', async () => {
    const y = yukleyiciler({ 'AVE-01801': model(), 'AVE-00001': model({ id: 'm-2', sku: 'AVE-00001', aile_id: 'a-yok' }) })
    const sonuc = await hesaplaUrunleri('tr', ['AVE-01801', 'AVE-00001', 'YOK-1'], y)
    expect(Object.keys(sonuc)).toEqual(['AVE-01801'])
  })

  it('model sayfası adresi çözülmezse (slug yok) bağlantı yazılmaz, ad yine gelir', async () => {
    const y = yukleyiciler({ 'AVE-01801': model({ slug_tr: null }) })
    const sonuc = await hesaplaUrunleri('tr', ['AVE-01801'], y)
    expect(sonuc['AVE-01801']?.ad).toBe('AVenS 5 A Hız Anahtarı')
    expect(Object.keys(sonuc['AVE-01801'] ?? {})).not.toContain('href')
  })

  it('o dilde model adı yoksa SKU yazılır (başka dilin adı ödünç alınmaz)', async () => {
    const y = yukleyiciler({ 'AVE-01801': model({ ad_en: null }) })
    const sonuc = await hesaplaUrunleri('en', ['AVE-01801'], y)
    expect(sonuc['AVE-01801']?.ad).toBe('AVE-01801')
  })

  it('tekrarlanan SKU bir kez okunur; seri ve marka listesi toplam bir kez; galeri model başına bir kez', async () => {
    const y = yukleyiciler({ 'AVE-01801': model() }, { 'm-1': [gorsel({})] })
    await hesaplaUrunleri('tr', ['AVE-01801', 'AVE-01801', 'YOK-1'], y)
    expect(y.model).toHaveBeenCalledTimes(2)
    expect(y.modelGorselleri).toHaveBeenCalledTimes(1)
    expect(y.yayindakiSeriler).toHaveBeenCalledTimes(1)
    expect(y.markaListesi).toHaveBeenCalledTimes(1)
  })

  it('SKU listesi boşsa hiçbir okuma yapılmaz', async () => {
    const y = yukleyiciler({})
    expect(await hesaplaUrunleri('tr', [], y)).toEqual({})
    expect(y.model).not.toHaveBeenCalled()
    expect(y.yayindakiSeriler).not.toHaveBeenCalled()
  })

  it('okuma hatası yutulmaz (ISR yenilemesi düşerse son iyi sayfa korunur)', async () => {
    const y = yukleyiciler({})
    y.model.mockRejectedValue(new Error('fetch failed'))
    await expect(hesaplaUrunleri('tr', ['AVE-01801'], y)).rejects.toThrow('fetch failed')
  })
})
