import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { modelGovdesiVarsa } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/model-govdesi'
import { sozluk } from '@/i18n'
import { egriMetni, kapakMetni, listeMetni } from './model-metin'

/**
 * Model dispatch'i (`modelGovdesiVarsa`, URN-226/227) ve sözlük parçaları. Sahte olan yalnız katalog yükleyicileri; sözlük ve rota tablosu gerçek.
 */
const sahte = vi.hoisted(() => ({
  modelAdresiyleYukle: vi.fn(),
  markaSerileriYukle: vi.fn(),
  markaListesiYukle: vi.fn(),
  kategoriAgaciYukle: vi.fn(),
  modelGorselleriYukle: vi.fn(),
  modelKademeleriYukle: vi.fn(),
  ozellikSozlugunuYukle: vi.fn(),
  // ALT-460: model sayfası kendi serisinin ağır alanlarını kimlikle okur; bu testlerde ağır alan yok (null).
  aileAgirYukle: vi.fn(async () => null),
  aileModelleriYukle: vi.fn(),
  kategoriSssYukle: vi.fn(),
  vitrinAyariYukle: vi.fn(),
  // URN-410: "öteki türler" okuyucusu (grup-okuma) yukleyiciler.ts'i içe alır; o dosya bu adları modül yüklenirken okur.
  kategoriYukle: vi.fn(),
  aileYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  markaYukle: vi.fn(),
  mahalListesiYukle: vi.fn(),
  kategoriModelSayilariYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  // URN-449: komşu satırların fotoğrafı (tek ortak kural).
  fotografliModellerYukle: vi.fn(),
  seriGorselYollariYukle: vi.fn(),
  modelGalerileriYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }), useSearchParams: () => new URLSearchParams('') }))

const PARCA = 'vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160'

beforeEach(() => {
  vi.resetAllMocks()
  sahte.modelAdresiyleYukle.mockResolvedValue({ id: 'm-1', aile_id: 'a-yok', sku: 'VRT-17160', ad_tr: 'Lineo 100 Quiet', ad_en: 'Lineo 100 Quiet EN', teknik: {} })
  sahte.markaSerileriYukle.mockResolvedValue([])
  sahte.markaListesiYukle.mockResolvedValue([])
  sahte.kategoriAgaciYukle.mockResolvedValue([])
  sahte.modelGorselleriYukle.mockResolvedValue([])
  sahte.modelKademeleriYukle.mockResolvedValue([])
  sahte.fotografliModellerYukle.mockResolvedValue([])
  sahte.seriGorselYollariYukle.mockResolvedValue([])
  sahte.modelGalerileriYukle.mockResolvedValue(new Map())
  sahte.ozellikSozlugunuYukle.mockResolvedValue({ gruplar: [], ozellikler: [], degerler: [] })
  sahte.aileModelleriYukle.mockResolvedValue([])
  sahte.kategoriSssYukle.mockResolvedValue([])
  sahte.vitrinAyariYukle.mockResolvedValue(null)
})
afterEach(cleanup)

describe('modelGovdesiVarsa', () => {
  it('model türü değilse null ve hiçbir yükleyiciye gitmez', async () => {
    for (const tur of ['kategori', 'aile', 'aileSayfa', 'uygulama', 'marka'] as const) {
      expect(await modelGovdesiVarsa({ dil: 'tr', slug: 'x', tur })).toBeNull()
    }
    expect(sahte.modelAdresiyleYukle).not.toHaveBeenCalled()
  })

  it('model: adres parçasıyla okur, gövde tek h1 ürün adıdır; EN adı İngilizce', async () => {
    const tr = await modelGovdesiVarsa({ dil: 'tr', slug: PARCA, tur: 'urun' })
    expect(sahte.modelAdresiyleYukle).toHaveBeenCalledWith(PARCA, 'tr')
    if (tr === null) throw new Error('gövde yok')
    render(tr)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Lineo 100 Quiet')
    cleanup()
    const en = await modelGovdesiVarsa({ dil: 'en', slug: PARCA, tur: 'urun' })
    if (en === null) throw new Error('gövde yok')
    render(en)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Lineo 100 Quiet EN')
  })

  it('çözümü var ama model okunamadı (null): sessiz boş sayfa değil, mesaj ve "Ürünler" çıkışı (EK-1d)', async () => {
    sahte.modelAdresiyleYukle.mockResolvedValue(null)
    const govde = await modelGovdesiVarsa({ dil: 'tr', slug: PARCA, tur: 'urun' })
    if (govde === null) throw new Error('gövde yok')
    render(govde)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Model bulunamadı')
    expect(screen.getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
  })

  it('okuma hatası fırlatılır (sayfa önbelleğe girmez, boş sayfa yok)', async () => {
    sahte.modelKademeleriYukle.mockRejectedValue(new Error('ağ yok'))
    await expect(modelGovdesiVarsa({ dil: 'tr', slug: PARCA, tur: 'urun' })).rejects.toThrow('ağ yok')
  })
})

describe('model sözlük parçaları', () => {
  it.each(['tr', 'en'] as const)('%s: her anahtarın değeri dolu ve ham anahtar değil', (dil) => {
    for (const parca of [kapakMetni(dil), egriMetni(dil), listeMetni(dil)]) {
      for (const [anahtar, deger] of Object.entries(parca)) {
        expect(deger.trim(), anahtar).not.toBe('')
        expect(deger, anahtar).not.toBe(anahtar)
      }
    }
  })

  it('EN parçada Türkçe sabit kalıntı yok (MD-40/41 sınıfı): "Kodu kopyala", "Teklif listesine ekle" İngilizce', () => {
    expect(kapakMetni('en')['ds.kodu-kopyala']).toBe(sozluk('en')['ds.kodu-kopyala'])
    expect(kapakMetni('en')['ds.kodu-kopyala']).not.toBe(kapakMetni('tr')['ds.kodu-kopyala'])
    expect(kapakMetni('en')['t.teklif-listesine-ekle']).not.toBe(kapakMetni('tr')['t.teklif-listesine-ekle'])
  })
})
