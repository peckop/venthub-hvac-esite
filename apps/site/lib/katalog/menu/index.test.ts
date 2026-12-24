// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * URN-213: `menuGruplariYukle`nin gerçek bağlaması. Sahte olan yalnız katalog yükleyicileri (DB) ve ortam denetimi; kurucu ve rota tablosu
 * GERÇEKTİR. Mantığın ayrıntısı `oku.test.ts`'tedir. Sahte olmayan uçtan uca davranış (gerçek yükleyiciler, gerçek ortam denetimi, ağ
 * kopuk) `index.ag.test.ts`'tedir.
 *
 * Ortam denetimi `katalog/sayfa/yukleyiciler.ts`'ten gelir (kategori sayfalarının kullandığı AYNI yol): menünün kendi kopyası yoktur.
 * Bu dosya o modülü sahteler ve menünün onu çağırdığını ölçer; menü kendi `ortamiOku` kopyasına dönerse sahte hiç çağrılmaz ve kırmızı olur.
 */
const sahte = vi.hoisted(() => ({
  menuKategoriAgaciYukle: vi.fn(),
  kategoriModelSayilariYukle: vi.fn(),
  kategoriAgaciYukle: vi.fn(),
  okumaOrtamiHazirMi: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => ({
  menuKategoriAgaciYukle: sahte.menuKategoriAgaciYukle,
  kategoriModelSayilariYukle: sahte.kategoriModelSayilariYukle,
  kategoriAgaciYukle: sahte.kategoriAgaciYukle,
}))
vi.mock('@/lib/katalog/sayfa/yukleyiciler', () => ({ okumaOrtamiHazirMi: sahte.okumaOrtamiHazirMi }))

import { menuGruplariYukle } from './index'

const AGAC = [
  {
    id: 'k-konut', ust_id: null, kademe: 1, kod: 'konut', baslik: false, slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
    ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products', gorsel_yol: null, sira: 0,
    cocuklar: [
      {
        id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'bathroom-toilet-fans', baslik: false, slug_tr: 'banyo-fanlari', slug_en: 'bathroom-fans',
        ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', gorsel_yol: null, sira: 0, cocuklar: [],
      },
    ],
  },
]
const SAYIMLAR = [{ kategori_id: 'k-banyo', model_sayisi: 203, kapak_gorsel_yol: 'https://medya.venthub.com.tr/seri/banyo.webp' }]

let uyari: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.resetAllMocks()
  sahte.okumaOrtamiHazirMi.mockReturnValue(true)
  sahte.menuKategoriAgaciYukle.mockResolvedValue(AGAC)
  sahte.kategoriModelSayilariYukle.mockResolvedValue(SAYIMLAR)
  uyari = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined)
})
afterEach(() => {
  uyari.mockRestore()
})

describe('menuGruplariYukle', () => {
  it('menünün KENDİ önbellekli kategori ağacı ve model sayımı yükleyicilerinden menüyü kurar (iki dil); tür fotoğrafı serinin kapağına düşer', async () => {
    expect(await menuGruplariYukle('tr')).toEqual([
      {
        id: 'konut',
        ad: 'Konut Havalandırma Ürünleri',
        model: 203,
        href: '/tr/urunler/konut-havalandirma-urunleri',
        turler: [
          { id: 'bathroom-toilet-fans', ad: 'Banyo Fanları', model: 203, href: '/tr/urunler/banyo-fanlari', foto: 'https://medya.venthub.com.tr/seri/banyo.webp' },
        ],
      },
    ])
    expect(await menuGruplariYukle('en')).toMatchObject([{ ad: 'Residential Ventilation Products', turler: [{ href: '/en/products/bathroom-fans' }] }])
    expect(uyari).not.toHaveBeenCalled()
  })

  it('model sayımı yükleyicisinin seri listesi (URN-244) türün seri kademesi olur; 2 serinin altında alan yoktur', async () => {
    const seri = (kod: string, ad: string, slug: string, model: number) => ({
      id: `a-${kod}`, kod, ad_tr: ad, ad_en: ad, kisa_ad_tr: null, kisa_ad_en: null, slug_tr: slug, slug_en: slug, kapak_gorsel_yol: null, model_sayisi: model,
    })
    sahte.kategoriModelSayilariYukle.mockResolvedValue([
      { kategori_id: 'k-banyo', model_sayisi: 203, kapak_gorsel_yol: null, seriler: [seri('a', 'Seri A', 'olmayan-a', 200), seri('b', 'Seri B', 'olmayan-b', 3)] },
    ])
    expect((await menuGruplariYukle('tr'))[0]?.turler[0]?.seriler).toEqual([
      { id: 'a', ad: 'Seri A', model: 200 },
      { id: 'b', ad: 'Seri B', model: 3 },
    ])
    sahte.kategoriModelSayilariYukle.mockResolvedValue([{ kategori_id: 'k-banyo', model_sayisi: 203, kapak_gorsel_yol: null, seriler: [seri('a', 'Seri A', 'olmayan-a', 203)] }])
    expect((await menuGruplariYukle('en'))[0]?.turler[0]).not.toHaveProperty('seriler')
  })

  it('sayfaların kategori ağacı yükleyicisini (liste(kategori) etiketli) KULLANMAZ: menü kendi etiketli okumasını kullanır', async () => {
    await menuGruplariYukle('tr')
    expect(sahte.menuKategoriAgaciYukle).toHaveBeenCalledTimes(1)
    expect(sahte.kategoriAgaciYukle).not.toHaveBeenCalled()
  })

  it('katalog okuması düşerse FIRLATIR (URN-254: sayfa menüsüz önbelleğe girmesin) ve derleme çıktısına uyarı yazar', async () => {
    sahte.menuKategoriAgaciYukle.mockRejectedValue(new Error('katalog okuma hatası (katalog_kategori): TypeError: fetch failed'))
    await expect(menuGruplariYukle('tr')).rejects.toThrow('fetch failed')
    expect(uyari).toHaveBeenCalledTimes(1)
    expect(String(uyari.mock.calls[0]?.[0])).toContain('fetch failed')
  })

  it('sayım okuması düşerse de FIRLATIR (URN-254)', async () => {
    sahte.kategoriModelSayilariYukle.mockRejectedValue(new Error('katalog okuma hatası (katalog_aile): 57014'))
    await expect(menuGruplariYukle('en')).rejects.toThrow('57014')
  })

  it('okuma ortamı kurulu değilse (sayfaların kullandığı AYNI denetim) yükleyiciler çağrılmaz, boş liste döner ve uyarı yazılır', async () => {
    sahte.okumaOrtamiHazirMi.mockReturnValue(false)
    await expect(menuGruplariYukle('tr')).resolves.toEqual([])
    await expect(menuGruplariYukle('en')).resolves.toEqual([])
    expect(sahte.okumaOrtamiHazirMi).toHaveBeenCalledTimes(2)
    expect(sahte.menuKategoriAgaciYukle).not.toHaveBeenCalled()
    expect(sahte.kategoriModelSayilariYukle).not.toHaveBeenCalled()
    expect(uyari).toHaveBeenCalledTimes(2)
  })
})
