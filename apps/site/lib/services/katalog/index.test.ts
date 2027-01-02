// @vitest-environment node
import { describe, expect, it } from 'vitest'
import * as katalog from './index'

/** Dış yüzey bilinçli büyür: yeni servis eklenince bu liste de elle güncellenir. Yükleyici (React.cache) ayrı modüldür. */
describe('katalog servis girişi', () => {
  it('yalnız sözleşmedeki servisleri ve hata sınıfını dışa verir', () => {
    expect(Object.keys(katalog).sort()).toEqual(
      [
        'KatalogOkumaHatasi',
        'aileAgirGetir',
        'aileGetir',
        'aileModelSiralari',
        'aileModelleri',
        'aileUygulamaAlanlari',
        'aileUygulamaEtiketleri',
        'bolumKalemleri',
        'mahalListesi',
        'mahalParcalari',
        'uygulamaBolumleri',
        'yayindakiSeriler',
        'rehberAileBaglari',
        'rehberler',
        'yaziGetir',
        'yaziOzetleri',
        'kategoriAgaci',
        'kategoriGetir',
        'kategoriSss',
        'tumSss',
        'markaGetir',
        'markaListesi',
        'markaSerileri',
        'fotografliModeller',
        'seriGorselYollari',
        'modelAdresiylaGetir',
        'modelGetir',
        'modelGorselleri',
        'modelKademeleri',
        'seriEgriKademeleri',
        'seriSesKademeleri',
        'teklifModundakiSkular',
        'tumModelGorselleri',
        'topluModelGorselleri',
        'topluAileModelleri',
        'yayindakiModelAdlari',
        'yayindakiSkular',
        'tumModelKademeleri',
        'modelOzellikleri',
        'ozellikSozlugu',
        'ozellikleriCoz',
        'uygulamaAlanlari',
        'ustAileGetir',
        'ustAileIcerikGetir',
        'ustAileKimlikleGetir',
        'ustAileSerileri',
        'kategoriSerileri',
        'kategoriModelSayilari',
        'vitrinAyari',
        'yasalMetinGetir',
        'yasalMetinleri',
      ].sort(),
    )
  })

  it('servislerin hepsi fonksiyondur ve ilk parametre olarak istemciyi bekler (ozellikleriCoz saftır)', () => {
    const { KatalogOkumaHatasi, ozellikleriCoz, ...servisler } = katalog
    expect(typeof KatalogOkumaHatasi).toBe('function')
    expect(ozellikleriCoz.length).toBe(3)
    for (const [ad, servis] of Object.entries(servisler)) {
      expect(typeof servis, ad).toBe('function')
      expect(servis.length, `${ad} en az istemci parametresini almalı`).toBeGreaterThanOrEqual(1)
    }
  })

  it('fiyat ve stok servisi yoktur', () => {
    const adlar = Object.keys(katalog).join(' ').toLowerCase()
    expect(adlar).not.toMatch(/fiyat|stok|price|stock/)
  })
})
