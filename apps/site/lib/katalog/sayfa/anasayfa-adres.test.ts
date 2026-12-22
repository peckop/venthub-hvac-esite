import { describe, expect, it } from 'vitest'
import { adresYedekli, kategoriAdresiYedekli, kokAdresi } from './anasayfa-adres'

/**
 * URN-262 AN-45/56/63/67/74: ana sayfa bağlantıları hedef çözülmediği için düşmez. Rota tablosu GERÇEKTİR (tohum `adres.json`); beklenenler düz yazıdır.
 */
describe('kokAdresi', () => {
  it('bölüm kökleri her iki dilde bir adres verir', () => {
    expect(kokAdresi('markalar', 'tr')).toBe('/tr/markalar')
    expect(kokAdresi('markalar', 'en')).toBe('/en/brands')
    expect(kokAdresi('bilgi-merkezi', 'tr')).toBe('/tr/bilgi-merkezi')
    expect(kokAdresi('bilgi-merkezi', 'en')).toBe('/en/knowledge-hub')
    expect(kokAdresi('urunler', 'en')).toBe('/en/products')
  })
})

describe('adresYedekli', () => {
  it('kayıt o dilde varsa o dilin adresi', () => {
    expect(adresYedekli('rehber', 'sessiz-fan-secimi', 'tr')).toBe('/tr/bilgi-merkezi/sessiz-fan-nasil-secilir')
    expect(adresYedekli('uygulama', 'konut', 'en')).toBe('/en/applications/residential-ventilation')
  })

  it('o dilde sayfa yoksa (18 rehber yazısının EN adresi yok) öbür dilin adresi: kart bağlantısız kalmaz', () => {
    expect(adresYedekli('rehber', 'isi-geri-kazanim-cihazi-nedir', 'en')).toBe('/tr/bilgi-merkezi/isi-geri-kazanim-cihazi-nedir-nasil-secilir')
  })

  it('kayıt hiç yoksa null (çağıran bölüm köküne düşer)', () => {
    expect(adresYedekli('rehber', 'olmayan-yazi', 'tr')).toBeNull()
    expect(adresYedekli('uygulama', 'olmayan-mahal', 'en')).toBeNull()
  })
})

describe('kategoriAdresiYedekli', () => {
  it('tablo çözerse tablo adresi', () => {
    expect(kategoriAdresiYedekli('tr', 'konut-havalandirma-urunleri', ['kategori'])).toBe('/tr/urunler/konut-havalandirma-urunleri')
    expect(kategoriAdresiYedekli('en', 'residential-ventilation-products', ['kategori'])).toBe('/en/products/residential-ventilation-products')
  })

  it('tablo çözmezse slug\'dan kurulan adres (sayfa önizlemede yoksa 404 kabul; "#" yazılmaz)', () => {
    expect(kategoriAdresiYedekli('tr', 'tabloda-olmayan', ['kategori'])).toBe('/tr/urunler/tabloda-olmayan')
    expect(kategoriAdresiYedekli('en', ' tabloda-olmayan ', ['kategori'])).toBe('/en/products/tabloda-olmayan')
  })

  it('slug yok ya da boşsa Ürünler kökü', () => {
    expect(kategoriAdresiYedekli('tr', null, ['kategori'])).toBe('/tr/urunler')
    expect(kategoriAdresiYedekli('en', '  ', ['kategori'])).toBe('/en/products')
  })
})
