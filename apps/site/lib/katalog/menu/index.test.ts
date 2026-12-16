// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * URN-213: `menuGruplariYukle`nin gerçek bağlaması. Sahte olan yalnız katalog yükleyicileri (DB); kurucu, rota tablosu ve ortam
 * doğrulaması (`ortamiOku`) GERÇEKTİR. Mantığın ayrıntısı `oku.test.ts`'tedir.
 */
const sahte = vi.hoisted(() => ({ kategoriAgaciYukle: vi.fn(), kategoriModelSayilariYukle: vi.fn() }))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)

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
const SAYIMLAR = [{ kategori_id: 'k-banyo', model_sayisi: 203 }]

let uyari: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_publishable_ornek')
  sahte.kategoriAgaciYukle.mockResolvedValue(AGAC)
  sahte.kategoriModelSayilariYukle.mockResolvedValue(SAYIMLAR)
  uyari = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.unstubAllEnvs()
  uyari.mockRestore()
})

describe('menuGruplariYukle', () => {
  it('önbellekli kategori ağacı ve model sayımı yükleyicilerinden menüyü kurar (iki dil)', async () => {
    expect(await menuGruplariYukle('tr')).toEqual([
      {
        id: 'konut',
        ad: 'Konut Havalandırma Ürünleri',
        model: 203,
        href: '/tr/urunler/konut-havalandirma-urunleri',
        turler: [{ id: 'bathroom-toilet-fans', ad: 'Banyo Fanları', model: 203, href: '/tr/urunler/banyo-fanlari' }],
      },
    ])
    expect(await menuGruplariYukle('en')).toMatchObject([{ ad: 'Residential Ventilation Products', turler: [{ href: '/en/products/bathroom-fans' }] }])
    expect(uyari).not.toHaveBeenCalled()
  })

  it('katalog okuması düşerse FIRLATMAZ: boş liste ve derleme çıktısına uyarı (kabuk her sayfada çizilir, menü düz bağlantıya düşer)', async () => {
    sahte.kategoriAgaciYukle.mockRejectedValue(new Error('katalog okuma hatası (katalog_kategori): TypeError: fetch failed'))
    await expect(menuGruplariYukle('tr')).resolves.toEqual([])
    expect(uyari).toHaveBeenCalledTimes(1)
    expect(String(uyari.mock.calls[0]?.[0])).toContain('fetch failed')
  })

  it('sayım okuması düşerse de fırlatmaz', async () => {
    sahte.kategoriModelSayilariYukle.mockRejectedValue(new Error('katalog okuma hatası (katalog_aile): 57014'))
    await expect(menuGruplariYukle('en')).resolves.toEqual([])
  })

  it('Supabase ortam değişkenleri yoksa ya da gizli anahtar taşıyorsa yükleyiciler çağrılmaz, boş liste döner', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    await expect(menuGruplariYukle('tr')).resolves.toEqual([])
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_secret_yanlis')
    await expect(menuGruplariYukle('tr')).resolves.toEqual([])
    expect(sahte.kategoriAgaciYukle).not.toHaveBeenCalled()
    expect(sahte.kategoriModelSayilariYukle).not.toHaveBeenCalled()
    expect(uyari).toHaveBeenCalledTimes(2)
  })
})
