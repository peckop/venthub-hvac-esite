// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogKategori, KatalogMarka, KatalogModelGorsel, KatalogModelOzet, KatalogUstAile } from '@/lib/services/katalog/tipler'
import { turSayfasi, type TurYukleyicileri } from './tur-sayfasi-yukle'

/**
 * Ürün türü sayfası okuma sırası (TR-1…TR-109): yükleyiciler sahte (DB yok); rota tablosu, kural ve kurucular GERÇEK.
 * Beklenen sayılar elle: 3 seri (2 + 1 + 0 model) -> başlık, kart ve fark tablosu AYNI sayıyı yazar (bulgu 3: 203 / 193).
 */

const KATEGORI: KatalogKategori = {
  id: 'k1', ust_id: null, kademe: 2, kod: 'bathroom-toilet-fans', baslik: false, slug_tr: 'banyo-fanlari', slug_en: 'bathroom-fans', ad_tr: 'Banyo Fanları',
  ad_en: 'Bathroom Fans', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0,
}

function aile(id: string, o: Partial<KatalogAile>): KatalogAile {
  return {
    id, marka_id: 'm1', kategori_id: 'k1', ust_aile_id: null, kisa_ad_kayit: null, kod: id, seri_kodu: null, ad_tr: id, ad_en: id, kisa_ad_tr: null, kisa_ad_en: null,
    slug_tr: id, slug_en: id, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, ...o,
  }
}

function model(id: string, aileId: string, o: Partial<KatalogModelOzet>): KatalogModelOzet {
  return {
    id, aile_id: aileId, sku: id.toUpperCase(), model_kodu: null, ad_tr: `M ${id}`, ad_en: `M ${id}`, kisa_aciklama_tr: null, kisa_aciklama_en: null,
    slug_tr: `m-${id}`, slug_en: `m-${id}`, teknik: { max_delivery_m3h: 100 }, teklif_modu: true, ...o,
  }
}

const MODELLER: Record<string, KatalogModelOzet[]> = {
  a1: [model('x1', 'a1', { teknik: { max_delivery_m3h: 200, motor_type: 'AC' } }), model('x2', 'a1', { teknik: { max_delivery_m3h: 100, motor_type: 'EC' } })],
  a2: [model('y1', 'a2', { ad_en: '' })],
  a3: [],
}

function yukleyiciler(o: Partial<TurYukleyicileri> = {}): TurYukleyicileri {
  return {
    kategori: vi.fn(async () => KATEGORI),
    kategoriAgaci: vi.fn(async (): Promise<readonly KategoriDugumu[]> => []),
    kategoriSerileri: vi.fn(async () => [
      aile('a1', { ad_tr: 'Birinci', ad_en: 'First', kapak_gorsel_yol: 'https://m/kapak-a1.webp' }),
      aile('a2', { ad_tr: 'İkinci', ad_en: 'Second' }),
      aile('a3', { ad_tr: 'Üçüncü', ad_en: 'Third' }),
    ]),
    aileModelleri: vi.fn(async (id: string) => MODELLER[id] ?? []),
    markalar: vi.fn(async (): Promise<readonly KatalogMarka[]> => []),
    kategoriSss: vi.fn(async () => []),
    fotografliModeller: vi.fn(async () => ['x1']),
    seriGorselYollari: vi.fn(async () => [{ model_id: 'x2', yol: 'https://m/X2.webp' }]),
    modelGorselleri: vi.fn(async (): Promise<readonly KatalogModelGorsel[]> => [{ id: 'g', model_id: 'x1', yol: 'https://m/kendi.webp', foto_turu: 'model', sira: 0, alt_tr: null, alt_en: null }]),
    ustAile: vi.fn(async (): Promise<KatalogUstAile | null> => null),
    ...o,
  }
}

describe('turSayfasi', () => {
  it('tür yoksa null (okuma yapılmaz)', async () => {
    const y = yukleyiciler({ kategori: vi.fn(async () => null) })
    expect(await turSayfasi('yok', '/tr/urunler/yok', 'Yok', 'tr', y)).toBeNull()
    expect(y.kategoriSerileri).not.toHaveBeenCalled()
  })

  it('başlık, seri kartı ve liste AYNI sayıdır; modeli olmayan seri kartı yoktur; sıra prototipteki gibi: değeri çok olan önce, eşitte seri sırası, seri içinde seri sayfasının sırası (TSR-292, URN-417)', async () => {
    const v = await turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', yukleyiciler())
    expect(v?.modelSayisi).toBe(3)
    expect(v?.modeller.map((m) => m.sku)).toEqual(['X2', 'X1', 'Y1']) // seri içi sıra seri sayfasıyla aynı (URN-417): sırasızlar debi artan (x2: 100, x1: 200)
    expect(v?.seriler.map((s) => [s.ad, s.modelSayisi])).toEqual([['Birinci', 2], ['İkinci', 1]])
    expect(v?.seriler.reduce((t, s) => t + s.modelSayisi, 0)).toBe(v?.modelSayisi)
    expect(v?.fark?.satirlar.find((s) => s.tur === 'model')?.degerler).toEqual(['2', '1'])
  })

  it('URN-317: bu türü hedefleyen iş için uyan SKU kümesi yazılır; hedefi başka tür olan iş yazılmaz (sayfa yalnız teknik tercihleri süzer)', async () => {
    const v = await turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', yukleyiciler())
    expect([...(v?.isSkular?.['banyo'] ?? [])].sort()).toEqual(['X1', 'X2', 'Y1'])
    expect(v?.isSkular?.['duman']).toBeUndefined()
    expect(v?.isSkular?.['laboratuvar']).toBeUndefined()
  })

  it('EN: adı o dilde boş model listeden düşer ve sayılar yine tutarlıdır (ödünç ad yok)', async () => {
    const v = await turSayfasi('bathroom-fans', '/en/products/bathroom-fans', 'Bathroom Fans', 'en', yukleyiciler())
    expect(v?.modelSayisi).toBe(2)
    expect(v?.seriler.map((s) => s.ad)).toEqual(['First'])
    expect(v?.modeller.map((m) => m.ad)).toEqual(['M x2', 'M x1'])
  })

  it('URN-417: seri içi sıra `katalog_model.sira` (seri sayfasıyla aynı okuma) debiden önce gelir; SKU eşitlik bozucu değildir', async () => {
    const y = yukleyiciler({ aileModelSiralari: vi.fn(async (id: string) => (id === 'a1' ? [['x1', 1]] as const : [])) })
    const v = await turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', y)
    expect(v?.modeller.map((m) => m.sku)).toEqual(['X1', 'X2', 'Y1'])
  })

  it('fotoğraf: yalnız model fotoğrafı olan modelin galerisi okunur; SKU adlı seri fotoğrafı modelin sayılır; yoksa seri kapağı "Seri görseli"', async () => {
    const y = yukleyiciler()
    const v = await turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', y)
    expect(y.modelGorselleri).toHaveBeenCalledTimes(1)
    expect(y.modelGorselleri).toHaveBeenCalledWith('x1')
    const x1 = v?.modeller.find((m) => m.sku === 'X1')
    const x2 = v?.modeller.find((m) => m.sku === 'X2')
    const y1 = v?.modeller.find((m) => m.sku === 'Y1')
    expect(x1?.gorseller).toEqual(['https://m/kendi.webp'])
    expect(x1?.seriGorseli).toBeUndefined()
    expect(x2?.gorseller).toEqual(['https://m/X2.webp'])
    expect(x2?.seriGorseli).toBeUndefined()
    expect(y1?.gorseller).toEqual([])
  })

  it('okuma hatası yutulmaz', async () => {
    const y = yukleyiciler({ aileModelleri: vi.fn(async () => Promise.reject(new Error('ağ yok'))) })
    await expect(turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', y)).rejects.toThrow('ağ yok')
  })

  it('TR-52/53: aynı üst ailenin iki serisi tek kart ve tek fark sütunu olur; üst aile satırı yalnız ikiden çok serili üst aile için okunur; liste ve süzgeç seri düzeyinde kalır', async () => {
    const ustAile = vi.fn(async (id: string): Promise<KatalogUstAile | null> =>
      id === 'u1' ? { id: 'u1', marka_id: 'm1', kod: 'punto', ad: 'Punto', slug_tr: 'vortice-punto-serisi', slug_en: 'vortice-punto-range', sira: 0 } : null,
    )
    const y = yukleyiciler({
      kategoriSerileri: vi.fn(async () => [aile('a1', { ad_tr: 'Punto', ust_aile_id: 'u1' }), aile('a2', { ad_tr: 'Punto Filo', ust_aile_id: 'u1' }), aile('a3', { ad_tr: 'Ariett', ust_aile_id: 'u2' })]),
      aileModelleri: vi.fn(async (id: string) => [model(`${id}-1`, id, {}), model(`${id}-2`, id, {})]),
      markalar: vi.fn(async (): Promise<readonly KatalogMarka[]> => [{ id: 'm1', ad: 'Vortice' } as KatalogMarka]),
      ustAile,
    })
    const v = await turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', y)
    expect(v?.seriler).toHaveLength(3)
    expect(v?.modelSayisi).toBe(6)
    expect(v?.seriGruplari.map((g) => [g.ad, g.modelSayisi, g.seriSayisi])).toEqual([['Vortice Punto', 4, 2], ['Ariett', 2, 1]]) // kart değeri üyelerinin model toplamı, çoktan aza (URN-339, prototip UrunTuru.dc.html:139-142)
    expect(v?.seriGruplari[0]?.href).toBe('/tr/urunler/vortice-punto-serisi')
    expect(v?.fark?.satirlar[0]).toEqual({ tur: 'seri', degerler: ['2', '1'] })
    expect(v?.fark?.kolonlar.map((k) => k.kisa)).toEqual(['Punto', 'Ariett'])
    // u2 yalnız bir seride: satırı okunmaz.
    expect(ustAile.mock.calls.map((c) => c[0])).toEqual(['u1'])
  })

  it('üst aile satırı bulunamazsa (null) seriler tek tek kalır; okuma hatası yutulmaz', async () => {
    const seriler = vi.fn(async () => [aile('a1', { ad_tr: 'Punto', ust_aile_id: 'u1' }), aile('a2', { ad_tr: 'Punto Filo', ust_aile_id: 'u1' })])
    const v = await turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', yukleyiciler({ kategoriSerileri: seriler, aileModelleri: vi.fn(async (id: string) => [model(`${id}-1`, id, {})]) }))
    expect(v?.seriGruplari.map((g) => g.seriSayisi)).toEqual([1, 1])
    const y = yukleyiciler({ kategoriSerileri: seriler, aileModelleri: vi.fn(async (id: string) => [model(`${id}-1`, id, {})]), ustAile: vi.fn(async () => Promise.reject(new Error('üst aile okunamadı'))) })
    await expect(turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', y)).rejects.toThrow('üst aile okunamadı')
  })

  it('URN-339: yaprak kök (kademe 1, alt kategori yok, seriler doğrudan köke bağlı) tür gibi okunur; Nem Alma seri kartı adı DB ad_tr, marka öneki atılmaz', async () => {
    const kok: KatalogKategori = { ...KATEGORI, id: 'k-nem', kademe: 1, kod: 'dehumidifiers', slug_tr: 'nem-alma-cihazlari', slug_en: 'dehumidifiers', ad_tr: 'Nem Alma Cihazları', ad_en: 'Dehumidifiers' }
    const seriler = vi.fn(async () => [aile('a1', { kategori_id: 'k-nem', marka_id: 'm1', ad_tr: 'Vortice Deumido Nem Alma Cihazları', ad_en: 'Vortice Deumido Dehumidifiers', kisa_ad_tr: 'Deumido' })])
    const y = yukleyiciler({
      kategori: vi.fn(async () => kok),
      kategoriSerileri: seriler,
      aileModelleri: vi.fn(async (id: string) => [model(`${id}-1`, id, {}), model(`${id}-2`, id, {})]),
      markalar: vi.fn(async (): Promise<readonly KatalogMarka[]> => [{ id: 'm1', ad: 'Vortice' } as KatalogMarka]),
    })
    const v = await turSayfasi('nem-alma-cihazlari', '/tr/urunler/nem-alma-cihazlari', 'Nem Alma Cihazları', 'tr', y)
    // Seriler kökün KENDİ kimliğiyle okunur (alt kategori aranmaz).
    expect(seriler).toHaveBeenCalledWith('k-nem')
    expect(v?.modelSayisi).toBe(2)
    expect(v?.seriGruplari).toHaveLength(1)
    expect(v?.seriGruplari[0]?.ad).toBe('Vortice Deumido Nem Alma Cihazları')
    expect(v?.seriler[0]?.ad).toBe('Vortice Deumido Nem Alma Cihazları')
  })

  it('SSS boşsa bölüm verisi boş (DB 21 Aralık: bu türün SSS satırı yok)', async () => {
    const v = await turSayfasi('banyo-fanlari', '/tr/urunler/banyo-fanlari', 'Banyo Fanları', 'tr', yukleyiciler())
    expect(v?.sss).toEqual([])
  })
})
