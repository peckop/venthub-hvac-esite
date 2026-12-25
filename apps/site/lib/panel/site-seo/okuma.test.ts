// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { type SatirVerisi, sahteVeritabani } from '@/lib/services/katalog/test-destek'

import { envanterdenOkuma, seoSayfalariOku } from './okuma'

/**
 * URN-390: panel › Arama motoru okuma katmanı. Ağ yok: bellek içi sahte veritabanı (PostgREST davranışı: kolon izni, 1000 satır kesmesi, durum süzgeci
 * RLS yerine koddadır). Sonuç durumu sözleşmesi: tamam / bos / yetkisiz / olculemedi; hata ayrıntısı çağırana sızmaz.
 */

const GRUP: SatirVerisi = { tenant_id: '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30', id: 'k1', ust_id: null, kademe: 1, sira: 1, kod: 'konut', baslik: false, durum: 'yayinda', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products' }
const TUR: SatirVerisi = { tenant_id: '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30', id: 'k2', ust_id: 'k1', kademe: 2, sira: 1, kod: 'bathroom-toilet-fans', baslik: false, durum: 'yayinda', slug_tr: 'banyo-fanlari', slug_en: 'bathroom-fans', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans' }
const TASLAK_KATEGORI: SatirVerisi = { ...TUR, id: 'k3', kod: 'chimney-fans', slug_tr: 'somine-ve-baca-fanlari', slug_en: 'chimney-fans', durum: 'taslak' }
const SERI: SatirVerisi = { tenant_id: '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30', id: 'a1', sira: 1, kod: 'vortice-lineo', durum: 'yayinda', tur_sira: 0, slug_tr: 'vortice-lineo-kanal-fanlari', slug_en: 'vortice-lineo-inline-duct-fans', ad_tr: 'Vortice Lineo Kanal Fanları', ad_en: 'Vortice Lineo Inline Duct Fans' }
const TASLAK_SERI: SatirVerisi = { ...SERI, id: 'a2', kod: 'vortice-lineo-quiet', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans', durum: 'taslak' }
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BASKA_KIRACI = '7d2b9f10-3c44-4a58-8e21-6b0d5a9c1e77'
const YAZI: SatirVerisi = { tenant_id: KIRACI, id: 'y1', kod: 'kanal-tipi-fan-nedir', tur: 'rehber', durum: 'yayinda', slug_tr: 'kanal-tipi-fan-nedir-nerede-kullanilir', baslik_tr: 'Kanal Tipi Fan Nedir?', ozet_tr: 'Özet metni.' }
const TASLAK_YAZI: SatirVerisi = { ...YAZI, id: 'y2', kod: 'taslak-yazi', durum: 'taslak', slug_tr: 'taslak-yazi', baslik_tr: 'Taslak' }
const BASKA_TUR_YAZI: SatirVerisi = { ...YAZI, id: 'y3', kod: 'blog-yazisi', tur: 'blog', slug_tr: 'blog-yazisi', baslik_tr: 'Blog' }

const TABLOLAR = {
  katalog_kategori: [GRUP, TUR, TASLAK_KATEGORI],
  katalog_aile: [SERI, TASLAK_SERI],
  icerik_yazi: [YAZI, TASLAK_YAZI, BASKA_TUR_YAZI],
}

describe('seoSayfalariOku', () => {
  it('yayındaki kategori, seri ve rehber yazıları sayfa olur; taslak ve rehber olmayan yazı girmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: TABLOLAR })
    const okuma = await seoSayfalariOku(istemci, KIRACI)
    expect(okuma.durum).toBe('tamam')
    const kimlikler = okuma.durum === 'tamam' ? okuma.sayfalar.map((s) => s.id) : []
    expect(kimlikler).toEqual(expect.arrayContaining(['g:konut', 't:bathroom-toilet-fans', 's:vortice-lineo', 'r:kanal-tipi-fan-nedir', 'sb:anasayfa', 'r:kok']))
    for (const olmamali of ['t:chimney-fans', 's:vortice-lineo-quiet', 'r:taslak-yazi', 'r:blog-yazisi']) expect(kimlikler, olmamali).not.toContain(olmamali)
  })

  it('URN-397: başka kiracının yazısı girmez; kiracı yoksa (null) sorgu atılmaz ve durum yetkisiz olur', async () => {
    const baskasi: SatirVerisi = { ...YAZI, id: 'y9', kod: 'baska-kiraci-yazisi', slug_tr: 'baska-kiraci-yazisi', baslik_tr: 'Başka', tenant_id: BASKA_KIRACI }
    const { istemci } = sahteVeritabani({ tablolar: { ...TABLOLAR, icerik_yazi: [YAZI, baskasi] } })
    const okuma = await seoSayfalariOku(istemci, KIRACI)
    const kimlikler = okuma.durum === 'tamam' ? okuma.sayfalar.map((s) => s.id) : []
    expect(kimlikler).toContain('r:kanal-tipi-fan-nedir')
    expect(kimlikler).not.toContain('r:baska-kiraci-yazisi')
    // Kategori ve seri okumaları da kiracıyla süzülür (kural 12): başka kiracının satırı ağaca ve envantere girmez.
    const bKategori: SatirVerisi = { ...TUR, id: 'k9', kod: 'baska-kiraci-turu', slug_tr: 'baska-kiraci-turu', slug_en: 'other-tenant-type', tenant_id: BASKA_KIRACI }
    const bSeri: SatirVerisi = { ...SERI, id: 'a9', kod: 'baska-kiraci-serisi', slug_tr: 'baska-kiraci-serisi', slug_en: 'other-tenant-series', tenant_id: BASKA_KIRACI }
    const karma = sahteVeritabani({ tablolar: { ...TABLOLAR, katalog_kategori: [GRUP, TUR, bKategori], katalog_aile: [SERI, bSeri] } })
    const karmaOkuma = await seoSayfalariOku(karma.istemci, KIRACI)
    const karmaKimlikler = karmaOkuma.durum === 'tamam' ? karmaOkuma.sayfalar.map((s) => s.id) : []
    expect(karmaKimlikler).toContain('s:vortice-lineo')
    expect(karmaKimlikler).not.toContain('s:baska-kiraci-serisi')
    expect(karmaKimlikler).not.toContain('t:baska-kiraci-turu')
    const yok = sahteVeritabani({ tablolar: TABLOLAR })
    expect(await seoSayfalariOku(yok.istemci, null)).toEqual({ durum: 'yetkisiz' })
    expect(yok.istekler).toHaveLength(0)
  })

  it('boş katalog hata değildir: sabit sayfalar yine listelenir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {} })
    const okuma = await seoSayfalariOku(istemci, KIRACI)
    expect(okuma.durum).toBe('tamam')
    const kimlikler = okuma.durum === 'tamam' ? okuma.sayfalar.map((s) => s.id) : []
    expect(kimlikler).toContain('sb:hakkimizda')
    expect(kimlikler.some((k) => k.startsWith('g:') || k.startsWith('s:'))).toBe(false)
  })

  it('yazı listesi 500`lük sayfalarla tam okunur (PostgREST 1000`de sessizce keser): 1203 yazının hepsi gelir', async () => {
    const cok: SatirVerisi[] = Array.from({ length: 1203 }, (_, i) => ({ ...YAZI, id: `y${String(i).padStart(5, '0')}`, kod: `yazi-${String(i).padStart(5, '0')}`, slug_tr: `yazi-${String(i).padStart(5, '0')}`, baslik_tr: `Yazı ${i}` }))
    const { istemci, istekler } = sahteVeritabani({ tablolar: { icerik_yazi: cok } })
    const okuma = await seoSayfalariOku(istemci, KIRACI)
    const yazilar = okuma.durum === 'tamam' ? okuma.sayfalar.filter((s) => s.tur === 'rehber' && s.id !== 'r:kok') : []
    expect(yazilar).toHaveLength(1203)
    expect(istekler.filter((t) => t === 'icerik_yazi')).toHaveLength(3)
  })

  it('42501 (yetki yok) -> yetkisiz; her üç tabloda', async () => {
    for (const tablo of ['katalog_kategori', 'katalog_aile', 'icerik_yazi']) {
      const { istemci } = sahteVeritabani({ tablolar: TABLOLAR, hatalar: { [tablo]: { message: 'permission denied for table gizli_tablo_adi', code: '42501' } } })
      expect(await seoSayfalariOku(istemci, KIRACI), tablo).toEqual({ durum: 'yetkisiz' })
    }
  })

  it('başka hata -> olculemedi, hata ayrıntısı (mesaj, tablo, kod) çağırana sızmaz; her üç tabloda', async () => {
    for (const tablo of ['katalog_kategori', 'katalog_aile', 'icerik_yazi']) {
      const { istemci } = sahteVeritabani({ tablolar: TABLOLAR, hatalar: { [tablo]: { message: 'bağlantı şifresi hatalı: sır-değer', code: 'XX000' } } })
      const okuma = await seoSayfalariOku(istemci, KIRACI)
      expect(okuma, tablo).toEqual({ durum: 'olculemedi' })
      expect(JSON.stringify(okuma)).not.toContain('sır-değer')
    }
  })

  it('yarım liste dönmez: bir tablo düşerse diğerlerinin satırları da gösterilmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: TABLOLAR, hatalar: { icerik_yazi: { message: 'x', code: 'XX000' } } })
    expect((await seoSayfalariOku(istemci, KIRACI)).durum).toBe('olculemedi')
  })
})

describe('envanterdenOkuma', () => {
  it('boş envanter bos, dolu envanter tamam', () => {
    expect(envanterdenOkuma([])).toEqual({ durum: 'bos' })
    const bos = { tr: null, en: null }
    const sayfa = { id: 'x', tur: 'sabit', ad: bos, adres: bos, baslik: bos, aciklama: bos, durum: 'varsayilan' } as const
    expect(envanterdenOkuma([sayfa])).toEqual({ durum: 'tamam', sayfalar: [sayfa] })
  })
})
