import { describe, expect, it } from 'vitest'

import { basHarf } from '@/lib/kimlik/gorunen-ad'

import { HESAP_SEKMELERI, kimlikAdi, menuSirasi, sadeEtiket, sekmeCoz, sekmeHref } from './sekmeler'

describe('sadeEtiket', () => {
  it.each([
    ['Teklif listem ({n})', 'Teklif listem'],
    ['Siparişlerim ({n})', 'Siparişlerim'],
    ['Genel bakış', 'Genel bakış'],
    ['My orders ({n})', 'My orders'],
  ])('%s', (girdi, beklenen) => {
    expect(sadeEtiket(girdi)).toBe(beklenen)
  })
})

/**
 * Hesabım sekmeleri (TSR-199, HT-3): `/hesap?sekme=<kod>`; bilinmeyen ya da eksik değer Genel bakıştır (onaylı karar B2).
 * Beklenen değerler şartnameden elle yazılmıştır (yedi sekme, bayi ve garanti sekmesi YOK).
 */

describe('sekmeCoz', () => {
  it('şartnamedeki yedi sekme, bu sırayla; garanti ve bayi sekmesi yok', () => {
    expect([...HESAP_SEKMELERI]).toEqual(['genel', 'teklif', 'talepler', 'iade-servis', 'siparisler', 'adresler', 'bilgiler'])
  })

  it.each(HESAP_SEKMELERI)('geçerli kod %s olduğu gibi döner', (kod) => {
    expect(sekmeCoz(kod)).toBe(kod)
  })

  it.each([
    ['yok', undefined],
    ['boş', ''],
    ['bilinmeyen', 'garanti'],
    ['büyük harf', 'TEKLIF'],
    ['prototip anahtarı', 'constructor'],
    ['yol kaçırma', '../panel'],
    ['dizi, ilk değer geçersiz', ['bayi', 'teklif']],
    ['boş dizi', []],
  ])('%s: Genel bakış', (_ad, ham) => {
    expect(sekmeCoz(ham)).toBe('genel')
  })

  it('dizi gelirse (sekme iki kez yazılmış) ilk değer geçerliyse o kullanılır', () => {
    expect(sekmeCoz(['adresler', 'teklif'])).toBe('adresler')
  })
})

describe('sekmeCoz · bayi sekmeleri (HB-3..6)', () => {
  it('kapıdan geçmeyen bayi kodu Genel bakış sayılır; geçen kod kabul edilir', () => {
    expect(sekmeCoz('kisiler')).toBe('genel')
    expect(sekmeCoz('kisiler', ['hizli-siparis'])).toBe('genel')
    expect(sekmeCoz('kisiler', ['kisiler'])).toBe('kisiler')
    expect(sekmeCoz('belgelerim', ['belgelerim', 'kisiler'])).toBe('belgelerim')
  })
})

describe('menuSirasi (HB-3..6)', () => {
  it('bayi yokken temel yedi sekme, şartnamedeki sırayla', () => {
    expect(menuSirasi([])).toEqual(['genel', 'teklif', 'talepler', 'iade-servis', 'siparisler', 'adresler', 'bilgiler'])
  })

  it('bayi sekmeleri Genel bakış altında, Kişiler Adreslerim ile Bilgilerim arasında', () => {
    expect(menuSirasi(['kisiler', 'belgelerim', 'hesap-durumu', 'hizli-siparis'])).toEqual([
      'genel', 'hizli-siparis', 'hesap-durumu', 'belgelerim', 'teklif', 'talepler', 'iade-servis', 'siparisler', 'adresler', 'kisiler', 'bilgiler',
    ])
  })
})

describe('sekmeHref', () => {
  it('sorgu yalnız sekme kodunu taşır; Genel bakış da açık yazılır (adres tek biçimli)', () => {
    expect(sekmeHref('teklif')).toBe('?sekme=teklif')
    expect(sekmeHref('genel')).toBe('?sekme=genel')
  })
})

describe('kimlikAdi (HT-5: ad yoksa e-postanın @ öncesi)', () => {
  it.each([
    ['ad var', 'Ayşe Kaya', 'ayse@example.com', 'Ayşe Kaya'],
    ['ad boşluk', '   ', 'ayse@example.com', 'ayse'],
    ['ad yok', null, 'ali.veli@example.com', 'ali.veli'],
    ['ikisi de yok', null, null, ''],
    ['@ ile başlayan e-posta', null, '@example.com', ''],
  ])('%s', (_ad, ad, eposta, beklenen) => {
    expect(kimlikAdi(ad, eposta)).toBe(beklenen)
  })
})

describe('rozet harfleri (HT-2: tek kural; vitrin bandı, panel ve alt çubukla aynı `basHarf`)', () => {
  it.each([
    ['Ayşe Kaya', 'AK'],
    ['ayşe', 'AY'],
    ['Ali Veli Can', 'AC'],
    ['  iris  ', 'İR'],
    ['', ''],
  ])('%s -> %s', (ad, beklenen) => {
    expect(basHarf(ad)).toBe(beklenen)
  })
})
