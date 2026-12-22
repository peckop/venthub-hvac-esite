// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategoriSayimi } from '@/lib/services/katalog/tipler'
import { menuGruplariOku, type MenuBagimliliklari } from './oku'

/**
 * URN-213: menü yükleyicisinin mantığı (DI; gerçek bağlama `index.ts`). URN-254: okuma hatası FIRLATILIR (sayfa menüsüz 24 saat önbelleğe girmesin);
 * boş liste yalnız ortam kurulu değilken ve katalog boşken kalır (`MegaMenu` boş grup listesinde düz "Ürünler" bağlantısı çizer). Sahte olan yalnız bağımlılıklardır; kurucu gerçektir.
 */

function dugum(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: null,
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}

const AGAC = [dugum({ id: 'k-jet', kod: 'jet-fans', slug_tr: 'jet-fanlar', slug_en: 'jet-fans', ad_tr: 'Jet Fanlar', ad_en: 'Jet Fans' })]
const SAYIMLAR: KatalogKategoriSayimi[] = [{ kategori_id: 'k-jet', model_sayisi: 37, kapak_gorsel_yol: null }]

function bagimliliklar(o: Partial<MenuBagimliliklari> = {}) {
  const uyar = vi.fn<(mesaj: string) => void>()
  const bag: MenuBagimliliklari = {
    ortamHazirMi: () => true,
    kategoriAgaci: () => Promise.resolve(AGAC),
    modelSayilari: () => Promise.resolve(SAYIMLAR),
    uyar,
    ...o,
  }
  return { bag, uyar }
}

describe('menuGruplariOku', () => {
  it('hazırsa ağaç ve sayımdan menüyü kurar (dil kurucuya geçer)', async () => {
    const { bag, uyar } = bagimliliklar()
    expect(await menuGruplariOku('tr', bag)).toEqual([
      { id: 'jet-fans', ad: 'Jet Fanlar', model: 37, href: '/tr/urunler/jet-fanlar', turler: [{ id: 'jet-fans', ad: 'Jet Fanlar', model: 37, href: '/tr/urunler/jet-fanlar' }] },
    ])
    expect(await menuGruplariOku('en', bag)).toMatchObject([{ ad: 'Jet Fans', href: '/en/products/jet-fans' }])
    expect(uyar).not.toHaveBeenCalled()
  })

  it('iki okuma birlikte başlar (ağaç ve sayım art arda beklenmez)', async () => {
    const sira: string[] = []
    const { bag } = bagimliliklar({
      kategoriAgaci: async () => {
        sira.push('agac-basladi')
        await Promise.resolve()
        sira.push('agac-bitti')
        return AGAC
      },
      modelSayilari: async () => {
        sira.push('sayim-basladi')
        await Promise.resolve()
        sira.push('sayim-bitti')
        return SAYIMLAR
      },
    })
    await menuGruplariOku('tr', bag)
    expect(sira.slice(0, 2)).toEqual(['agac-basladi', 'sayim-basladi'])
  })

  it('Supabase ortamı kurulu değilse okuma denenmez, boş liste verilir ve neden bildirilir (hata fırlamaz: ortam eksikliği okuma hatası değil, yapılandırmadır)', async () => {
    const kategoriAgaci = vi.fn(() => Promise.resolve(AGAC))
    const modelSayilari = vi.fn(() => Promise.resolve(SAYIMLAR))
    const { bag, uyar } = bagimliliklar({ ortamHazirMi: () => false, kategoriAgaci, modelSayilari })
    expect(await menuGruplariOku('tr', bag)).toEqual([])
    expect(kategoriAgaci).not.toHaveBeenCalled()
    expect(modelSayilari).not.toHaveBeenCalled()
    expect(uyar).toHaveBeenCalledTimes(1)
    expect(uyar.mock.calls[0]?.[0]).toContain('ortam')
  })

  it('ağaç okuması düşerse FIRLATIR (boş menüyle sayfa önbelleğe girmesin) ve nedeni bildirir', async () => {
    const asil = new Error('katalog okuma hatası (katalog_kategori): fetch failed')
    const { bag, uyar } = bagimliliklar({ kategoriAgaci: () => Promise.reject(asil) })
    const sonuc = await menuGruplariOku('tr', bag).then(() => null, (e: unknown) => e)
    expect(sonuc).toBeInstanceOf(Error)
    expect((sonuc as Error).message).toContain('fetch failed')
    expect((sonuc as Error).cause).toBe(asil)
    expect(uyar).toHaveBeenCalledTimes(1)
    expect(uyar.mock.calls[0]?.[0]).toContain('fetch failed')
  })

  it('sayım okuması düşerse de FIRLATIR (sayısız menü kurulmaz: hangi türün modeli olduğu bilinmez)', async () => {
    const { bag, uyar } = bagimliliklar({ modelSayilari: () => Promise.reject(new Error('57014 zaman aşımı')) })
    await expect(menuGruplariOku('en', bag)).rejects.toThrow('57014')
    expect(uyar.mock.calls[0]?.[0]).toContain('57014')
  })

  it('okuma EŞZAMANLI fırlatırsa da (istemci kurulamaz) ve fırlatılan Error değilse de FIRLATIR (sessiz boş menü yok)', async () => {
    const esZamanli = bagimliliklar({
      kategoriAgaci: () => {
        throw new Error('Supabase ortam değişkeni geçersiz')
      },
    })
    await expect(menuGruplariOku('tr', esZamanli.bag)).rejects.toThrow('geçersiz')
    expect(esZamanli.uyar.mock.calls[0]?.[0]).toContain('geçersiz')

    const dizgi = bagimliliklar({ modelSayilari: () => Promise.reject('düz dizgi') })
    await expect(menuGruplariOku('tr', dizgi.bag)).rejects.toThrow('bilinmeyen hata')
    expect(dizgi.uyar.mock.calls[0]?.[0]).toContain('bilinmeyen hata')
  })

  it('katalog boşken (ağaç ya da sayım boş) boş liste verir ve uyarı yoktur: boş katalog hata değildir', async () => {
    const bos = bagimliliklar({ kategoriAgaci: () => Promise.resolve([]), modelSayilari: () => Promise.resolve([]) })
    expect(await menuGruplariOku('tr', bos.bag)).toEqual([])
    expect(bos.uyar).not.toHaveBeenCalled()
  })

  it('uyarı metni sır ya da kişisel veri taşımaz: yalnız hata iletisi ve kart numarası', async () => {
    const { bag, uyar } = bagimliliklar({ kategoriAgaci: () => Promise.reject(new Error('koptu')) })
    await expect(menuGruplariOku('tr', bag)).rejects.toThrow('koptu')
    expect(uyar.mock.calls[0]?.[0]).toBe('URN-254: ürünler menüsü verisi okunamadı (koptu); sayfa önbelleğe girmesin diye hata fırlatılıyor.')
  })

  // Sabotaj örneği (URN-254): eski davranış (hatayı yutup [] vermek) bu testte KIRMIZI olmalı; bu test, "okuma hatası = boş liste" dönüşünü yakalar.
  it('sabotaj: okuma hatasında boş liste dönen bir uygulama bu sözleşmeyi karşılamaz', async () => {
    const yutan = async (bag: MenuBagimliliklari): Promise<unknown[]> => {
      try {
        await bag.kategoriAgaci()
        return [1]
      } catch {
        return []
      }
    }
    const { bag } = bagimliliklar({ kategoriAgaci: () => Promise.reject(new Error('koptu')) })
    await expect(yutan(bag)).resolves.toEqual([])
    await expect(menuGruplariOku('tr', bag)).rejects.toThrow()
  })
})
