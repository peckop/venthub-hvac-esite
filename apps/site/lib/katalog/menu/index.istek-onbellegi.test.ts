// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * URN-213: `menuGruplariYukle`nin `React.cache` koruması. Kabuk iki yerde çizer (üst bant ve alt çekmece) ve ikisi de menüyü ister: aynı
 * sunucu isteğinde (render) iki çağrı TEK okuma yapmalı, yoksa her sayfa iki kez önbellek girdisi çözer ve iki kez kurar. Koruma bozulursa
 * (sarmal kalkarsa ya da dil argüman olmaktan çıkarsa) hiçbir başka test kırmızı vermez: `index.test.ts` her çağrıyı ayrı değerlendirir.
 *
 * `React.cache` yalnız bir sunucu render'ı (RSC) içinde önbellekler; vitest'te React'in istemci derlemesi yüklenir ve `cache` her çağrıda
 * işlevi yeniden çalıştırır (`services/katalog/yukleyici.test.ts` aynı sınırı yazar). Bu yüzden `react` burada, `React.cache`'in sözleşmesini
 * taklit eden bir bellekleyiciyle değiştirilir: sonuç, ARGÜMANLARIN `Object.is` ile eşitliğine göre saklanır; `temizle()` yeni istek sınırıdır.
 * Gerçek RSC önbelleğinin isabeti vitest'te ölçülemez; bu test sarmalın kurulu olduğunu ve DOĞRU argümanla (yalnız dil dizgisi) kurulduğunu kanıtlar.
 *
 * Sahte olan yalnız katalog yükleyicileri (DB), ortam denetimi ve `react.cache`; kurucu ve rota tablosu gerçektir.
 */
const { bellekleyici, sahte } = vi.hoisted(() => {
  const depolar: Array<Array<{ args: unknown[]; sonuc: unknown }>> = []
  return {
    bellekleyici: {
      cache: <A extends unknown[], R>(islev: (...args: A) => R) => {
        const depo: Array<{ args: unknown[]; sonuc: unknown }> = []
        depolar.push(depo)
        return (...args: A): R => {
          const isabet = depo.find((g) => g.args.length === args.length && g.args.every((a, i) => Object.is(a, args[i])))
          if (isabet !== undefined) return isabet.sonuc as R
          const sonuc = islev(...args)
          depo.push({ args, sonuc })
          return sonuc
        }
      },
      /** Yeni istek sınırını taklit eder: tüm bellekleri boşaltır. */
      temizle: () => {
        for (const depo of depolar) depo.length = 0
      },
      depoSayisi: () => depolar.length,
    },
    sahte: {
      menuKategoriAgaciYukle: vi.fn(),
      kategoriModelSayilariYukle: vi.fn(),
      okumaOrtamiHazirMi: vi.fn(),
    },
  }
})

vi.mock('react', async (asil) => ({ ...(await asil<typeof import('react')>()), cache: bellekleyici.cache }))
vi.mock('@/lib/services/katalog/yukleyici', () => ({
  menuKategoriAgaciYukle: sahte.menuKategoriAgaciYukle,
  kategoriModelSayilariYukle: sahte.kategoriModelSayilariYukle,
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
const SAYIMLAR = [{ kategori_id: 'k-banyo', model_sayisi: 203, kapak_gorsel_yol: null }]

let uyari: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  bellekleyici.temizle()
  vi.resetAllMocks()
  sahte.okumaOrtamiHazirMi.mockReturnValue(true)
  sahte.menuKategoriAgaciYukle.mockResolvedValue(AGAC)
  sahte.kategoriModelSayilariYukle.mockResolvedValue(SAYIMLAR)
  uyari = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined)
})

describe('menuGruplariYukle: aynı istekte tek okuma (React.cache)', () => {
  it('yükleyici TEK React.cache sarmalıyla kurulur (sarmalı kaldıran değişiklik bu sayıyı düşürür)', () => {
    expect(bellekleyici.depoSayisi()).toBe(1)
  })

  it('aynı dille iki çağrı, art arda ve eşzamanlı (üst bant ve alt çekmece): iki okuma da TEK kez yapılır, sonuç aynı nesnedir', async () => {
    const ilk = await menuGruplariYukle('tr')
    const ikinci = await menuGruplariYukle('tr')
    expect(ikinci).toBe(ilk)
    expect(sahte.menuKategoriAgaciYukle).toHaveBeenCalledTimes(1)
    expect(sahte.kategoriModelSayilariYukle).toHaveBeenCalledTimes(1)
    expect(sahte.okumaOrtamiHazirMi).toHaveBeenCalledTimes(1)

    bellekleyici.temizle()
    sahte.menuKategoriAgaciYukle.mockClear()
    sahte.kategoriModelSayilariYukle.mockClear()
    const [bant, cekmece] = await Promise.all([menuGruplariYukle('en'), menuGruplariYukle('en')])
    expect(cekmece).toBe(bant)
    expect(sahte.menuKategoriAgaciYukle).toHaveBeenCalledTimes(1)
    expect(sahte.kategoriModelSayilariYukle).toHaveBeenCalledTimes(1)
  })

  it('dil bellek anahtarındadır: aynı istekte iki dil iki ayrı kuruluştur ve her dilin kendi adı gelir', async () => {
    const tr = await menuGruplariYukle('tr')
    const en = await menuGruplariYukle('en')
    expect(tr[0]?.ad).toBe('Konut Havalandırma Ürünleri')
    expect(en[0]?.ad).toBe('Residential Ventilation Products')
    expect(sahte.menuKategoriAgaciYukle).toHaveBeenCalledTimes(2)
    expect(await menuGruplariYukle('tr')).toBe(tr)
    expect(await menuGruplariYukle('en')).toBe(en)
    expect(sahte.menuKategoriAgaciYukle).toHaveBeenCalledTimes(2)
  })

  it('istek sınırı: yeni istekte (bellek boşalınca) menü yeniden okunur; bir önceki isteğin sonucu taşınmaz', async () => {
    await menuGruplariYukle('tr')
    bellekleyici.temizle()
    await menuGruplariYukle('tr')
    expect(sahte.menuKategoriAgaciYukle).toHaveBeenCalledTimes(2)
    expect(sahte.kategoriModelSayilariYukle).toHaveBeenCalledTimes(2)
  })

  it('okuma hatası da aynı istekte tek denemedir (hata o isteğin girdisidir, URN-254: fırlar), sonraki istek yeniden dener', async () => {
    sahte.kategoriModelSayilariYukle.mockRejectedValueOnce(new Error('katalog okuma hatası (katalog_aile): 57014'))
    await expect(menuGruplariYukle('tr')).rejects.toThrow('57014')
    await expect(menuGruplariYukle('tr')).rejects.toThrow('57014')
    expect(sahte.kategoriModelSayilariYukle).toHaveBeenCalledTimes(1)
    expect(uyari).toHaveBeenCalledTimes(1)

    bellekleyici.temizle()
    expect(await menuGruplariYukle('tr')).toHaveLength(1)
    expect(sahte.kategoriModelSayilariYukle).toHaveBeenCalledTimes(2)
  })
})
