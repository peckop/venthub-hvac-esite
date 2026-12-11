import { describe, expect, it } from 'vitest'
import { adresCoz, rotaAdresi } from './cozucu'
import { adresDoldur, adresParcala, adresUret, markaTumUrunleriAdresi } from './kural'
import { tabloUret } from './tohum'
import type { AdresKaydi, RotaKaydi } from './tipler'

/** Adres kuralının (plan §2.8 madde 1) birim sınırları: üretim, çözüm, ret kolları. */
describe('adresUret', () => {
  const kayit = (tur: AdresKaydi['tur'], kimlik: string, tr: string | null, en: string | null = null): AdresKaydi => ({
    tur,
    kimlik,
    slug: { tr, en },
  })

  it('her tür kendi bölümünde, dile göre üretilir', () => {
    expect(adresUret(kayit('kategori', 'k', 'banyo-fanlari', 'bathroom-fans'), 'tr')).toBe('/tr/urunler/banyo-fanlari')
    expect(adresUret(kayit('kategori', 'k', 'banyo-fanlari', 'bathroom-fans'), 'en')).toBe('/en/products/bathroom-fans')
    expect(adresUret(kayit('aileSayfa', 'a', 'vortice-lineo-serisi', 'vortice-lineo-range'), 'en')).toBe(
      '/en/products/vortice-lineo-range',
    )
    expect(adresUret(kayit('aile', 's', 'vortice-lineo', 'vortice-lineo'), 'tr')).toBe('/tr/urunler/vortice-lineo')
    expect(adresUret(kayit('urun', 'VRT-1', 'x-fan-p-vrt-1', 'x-fan-p-vrt-1'), 'en')).toBe('/en/products/x-fan-p-vrt-1')
    expect(adresUret(kayit('uygulama', 'mutfak', 'mutfak-havalandirmasi', 'kitchen-ventilation'), 'en')).toBe(
      '/en/applications/kitchen-ventilation',
    )
    expect(adresUret(kayit('marka', 'vortice', 'vortice', 'vortice'), 'tr')).toBe('/tr/markalar/vortice')
    expect(adresUret(kayit('rehber', 'r', 'fan-nedir', null), 'tr')).toBe('/tr/bilgi-merkezi/fan-nedir')
    expect(adresUret(kayit('sabit', 'belgeler', 'belgeler', 'documents'), 'en')).toBe('/en/documents')
    expect(adresUret(kayit('sabit', 'kvkk', 'yasal/kvkk', 'legal/privacy-notice'), 'en')).toBe('/en/legal/privacy-notice')
  })

  it('kök adresi bölümün kendisidir; kimlik bölüm adı olmalı, slug boş olmalı', () => {
    expect(adresUret(kayit('kok', 'urunler', '', ''), 'en')).toBe('/en/products')
    expect(adresUret(kayit('kok', 'bilgi-merkezi', '', ''), 'en')).toBe('/en/knowledge-hub')
    expect(() => adresUret(kayit('kok', 'bilinmeyen', '', ''), 'tr')).toThrow(/bilinmeyen/)
    expect(() => adresUret(kayit('kok', 'urunler', 'x', 'x'), 'tr')).toThrow()
  })

  it('o dilde sayfa yoksa (slug null) null döner', () => {
    expect(adresUret(kayit('rehber', 'r', 'fan-nedir', null), 'en')).toBeNull()
  })

  it.each(['', 'Büyük', 'BÜYÜK', 'a b', 'a/b', '../x', 'x?y', 'x#y', '-x', 'x-', 'x--y', 'çay', '/x', 'x/'])(
    'geçersiz slug %j reddedilir (fail-closed)',
    (slug) => {
      expect(() => adresUret(kayit('aile', 's', slug, slug), 'tr')).toThrow()
      expect(() => adresUret(kayit('kategori', 's', slug, slug), 'tr')).toThrow()
    },
  )

  it('model slug', () => {
    // A1/A2: slug `-p-<sku küçük harf>` ile biter, SKU `-p-` içeremez ve `p-` ile başlayamaz.
    expect(() => adresUret(kayit('urun', 'VRT-1', 'x-fan', 'x-fan'), 'tr')).toThrow(/VRT-1/)
    expect(() => adresUret(kayit('urun', 'VRT-1', 'x-fan-p-vrt-2', 'x-fan-p-vrt-2'), 'tr')).toThrow(/VRT-1/)
    expect(() => adresUret(kayit('urun', 'VRT-1', '-p-vrt-1', '-p-vrt-1'), 'tr')).toThrow()
    expect(() => adresUret(kayit('urun', 'A-P-B', 'x-p-a-p-b', 'x-p-a-p-b'), 'tr')).toThrow(/A-P-B/)
    expect(() => adresUret(kayit('urun', 'P-1', 'x-p-p-1', 'x-p-p-1'), 'tr')).toThrow(/P-1/)
  })

  it('sabit yalnız {param} şablonu ve alt bölüm taşıyabilir', () => {
    expect(adresUret(kayit('sabit', 's', 'teklif/{no}', 'quote/{no}'), 'tr')).toBe('/tr/teklif/{no}')
    expect(adresUret(kayit('sabit', 's', 'teklif/{no}', 'quote/{no}'), 'tr', { no: 'TK-2026-0001' })).toBe(
      '/tr/teklif/TK-2026-0001',
    )
    for (const kotu of ['', 'Teklif', 'a//b', 'a/', '{No}', '{}', 'a b', '../a']) {
      expect(() => adresUret(kayit('sabit', 's', kotu, kotu), 'tr')).toThrow()
    }
  })

  it('parametre değeri kodlanır; boş değer reddedilir', () => {
    expect(adresDoldur('/tr/teklif/{no}', { no: 'a b/c' })).toBe('/tr/teklif/a%20b%2Fc')
    expect(adresDoldur('/tr/teklif/{no}', { baska: 'x' })).toBe('/tr/teklif/{no}')
    expect(adresDoldur('/tr/belgeler', { no: 'x' })).toBe('/tr/belgeler')
    expect(() => adresDoldur('/tr/teklif/{no}', { no: '' })).toThrow(/no/)
  })

  it('marka "tüm ürünleri" bağlantısı # parçasıdır, ?marka= değildir (A14)', () => {
    expect(markaTumUrunleriAdresi('nicotra-gebhardt', 'en')).toBe('/en/products#marka=nicotra-gebhardt')
    expect(() => markaTumUrunleriAdresi('Kötü Marka', 'tr')).toThrow()
  })
})

describe('adresParcala', () => {
  it('dil öneki, bölüm ve son parça ayrılır; öneksiz sabitin bölümü boştur', () => {
    expect(adresParcala('/tr/urunler/banyo-fanlari')).toEqual({ dil: 'tr', bolum: 'urunler', ad: 'banyo-fanlari' })
    expect(adresParcala('/en/legal/returns')).toEqual({ dil: 'en', bolum: 'legal', ad: 'returns' })
    expect(adresParcala('/tr/belgeler')).toEqual({ dil: 'tr', bolum: '', ad: 'belgeler' })
    expect(adresParcala('/tr/urunler')).toEqual({ dil: 'tr', bolum: '', ad: 'urunler' })
  })

  it.each(['', '/', '/tr', '/tr/', '/de/x', 'tr/x', '/tr//x', '/tr/x/', '/s', '/tr/x?y=1', '/tr/x#y'])(
    'adres olmayan girdi %j null verir',
    (girdi) => {
      expect(adresParcala(girdi)).toBeNull()
    },
  )
})

describe('adresCoz', () => {
  it('sorgu ve # parçası yok sayılır; yol dil önekli ve tam eşleşme ister', () => {
    const hedef = { tur: 'kategori', kimlik: 'bathroom-toilet-fans', dil: 'tr' }
    expect(adresCoz('/tr/urunler/banyo-fanlari')).toEqual(hedef)
    expect(adresCoz('/tr/urunler/banyo-fanlari?sayfa=2')).toEqual(hedef)
    expect(adresCoz('/tr/urunler/banyo-fanlari#ozellikler')).toEqual(hedef)
    expect(adresCoz('/en/products/bathroom-fans')).toEqual({ ...hedef, dil: 'en' })
  })

  it.each([
    '',
    '/',
    '/tr',
    'tr/urunler/banyo-fanlari',
    '/tr/urunler/banyo-fanlari/',
    '/TR/urunler/banyo-fanlari',
    '/tr/urunler/Banyo-Fanlari',
    '/de/urunler/banyo-fanlari',
    '/en/urunler/banyo-fanlari',
    '/tr/products/bathroom-fans',
    '/tr/urunler/olmayan-sayfa',
    '/tr/kategori/banyo-fanlari',
    '/tr/teklif',
    '/tr/teklif/',
    '/tr/teklif/a/b',
    '/tr/quote/TK-1',
    '/en/teklif/TK-1',
  ])('bilinmeyen ya da kanonik olmayan yol %j null verir', (yol) => {
    expect(adresCoz(yol)).toBeNull()
  })

  it('aynı adresi iki kayıt üretirse çözüm belirsizdir: null (fail-closed)', () => {
    const tablo: RotaKaydi[] = [
      { tur: 'kategori', kimlik: 'a', adres: { tr: '/tr/urunler/x', en: '/en/products/x' } },
      { tur: 'aile', kimlik: 'b', adres: { tr: '/tr/urunler/x', en: '/en/products/y' } },
    ]
    expect(adresCoz('/tr/urunler/x', tablo)).toBeNull()
    expect(adresCoz('/en/products/y', tablo)).toEqual({ tur: 'aile', kimlik: 'b', dil: 'en' })
    expect(adresCoz('/en/products/x', tablo)).toEqual({ tur: 'kategori', kimlik: 'a', dil: 'en' })
  })

  it('verilen tablo kullanılır; boş adres (sayfası olmayan dil) hiçbir yolu çözmez', () => {
    const tablo = tabloUret([{ tur: 'rehber', kimlik: 'r', slug: { tr: 'fan-nedir', en: null } }])
    expect(adresCoz('/tr/bilgi-merkezi/fan-nedir', tablo)).toEqual({ tur: 'rehber', kimlik: 'r', dil: 'tr' })
    expect(adresCoz('', tablo)).toBeNull()
    expect(adresCoz('/en/knowledge-hub/fan-nedir', tablo)).toBeNull()
    expect(adresCoz('/tr/bilgi-merkezi/fan-nedir')).toBeNull()
  })
})

describe('rotaAdresi', () => {
  it('bilinmeyen (tür, kimlik) null verir; tür yanlışsa bulunmaz', () => {
    expect(rotaAdresi('kategori', 'yok', 'tr')).toBeNull()
    expect(rotaAdresi('aile', 'bathroom-toilet-fans', 'tr')).toBeNull()
    expect(rotaAdresi('kategori', 'bathroom-toilet-fans', 'en')).toBe('/en/products/bathroom-fans')
  })
})
