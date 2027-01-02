import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ModelSonGez } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/model-son-gez'
import { secimYaz } from '@/components/kabuk/cerez-kayit'
import { modeldenSonGezilen } from './model-son-gez'
import type { ModelSayfaVerisi } from './model-sayfasi'
import { SON_GEZ_ANAHTARI, sonGezilenKarti, sonGezilenleriCoz } from './son-gezilen'

/**
 * "Son baktıklarınız" yazıcısı (URN-265): model sayfası açılınca kayıt yazılır; ana sayfanın okuduğu biçimle (`sonGezilenleriCoz`) uyumlu olmalı.
 * Beklenen değerler düz yazıdır (bağımsız kaynak: prototip `vh-son-gez` biçimi: iki dilli ad ve adres, marka, seri kodu, ilk görsel).
 */

const VERI = (ek: Partial<ModelSayfaVerisi> = {}): ModelSayfaVerisi =>
  ({
    sku: 'VRT-17160',
    ad: 'Lineo 100 Quiet',
    seriSlug: 'vortice-lineo-quiet',
    kod: 'VRT-17160',
    marka: { ad: 'Vortice' },
    konum: [],
    gorseller: ['https://medya.example/a.webp', 'https://medya.example/b.webp'],
    seriGorseli: false,
    kapakDegerleri: [],
    adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' },
    adresler: { tr: '/tr/urunler/vrt-17160', en: '/en/products/vrt-17160' },
    aciklama: null,
    teknik: [],
    olculer: [],
    kademeTablosu: [],
    egri: [],
    komsular: [],
    sutunlar: [],
    sss: [],
    garantiYil: null,
    ...ek,
  }) as ModelSayfaVerisi

describe('modeldenSonGezilen', () => {
  it('iki dilli ad ve adres, marka, seri kodu ve İLK görsel; seri görseli işareti sayfa verisinden', () => {
    expect(modeldenSonGezilen(VERI())).toEqual({
      sku: 'VRT-17160',
      adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' },
      adresler: { tr: '/tr/urunler/vrt-17160', en: '/en/products/vrt-17160' },
      marka: 'Vortice',
      seriSlug: 'vortice-lineo-quiet',
      gorsel: 'https://medya.example/a.webp',
    })
    expect(modeldenSonGezilen(VERI({ seriGorseli: true })).seriGorseli).toBe(true)
  })

  it('görsel, marka ve seri yoksa o alanlar yoktur (uydurma yok); seri görseli işareti görselsiz yazılmaz', () => {
    const k = modeldenSonGezilen(VERI({ gorseller: [], seriGorseli: true, marka: undefined, seriSlug: undefined }))
    expect(k).toEqual({ sku: 'VRT-17160', adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' }, adresler: { tr: '/tr/urunler/vrt-17160', en: '/en/products/vrt-17160' } })
  })
})

describe('modeldenSonGezilen: kart satırları (URN-331)', () => {
  it('seri adı ve Debi, Basınç, Ses satırları sayfanın dilinin anahtarına yazılır; ses yoksa Güç üçüncü satır olur; en çok üç satır', () => {
    const k = modeldenSonGezilen(VERI({ seriAdi: 'VORT In-Line', kapakDegerleri: [{ kod: 'debi', v: '770', birim: 'm³/h' }, { kod: 'basinc', v: '530', birim: 'Pa' }, { kod: 'guc', v: '155', birim: 'W' }, { kod: 'ses', v: '48', birim: 'dB(A)' }] }), 'en')
    expect(k.seri).toEqual({ en: 'VORT In-Line' })
    expect(k.degerler?.en?.map((x) => x.k)).toEqual(['debi', 'basinc', 'ses'])
    const sessiz = modeldenSonGezilen(VERI({ kapakDegerleri: [{ kod: 'debi', v: '1', birim: 'm³/h' }, { kod: 'guc', v: '2', birim: 'W' }] }))
    expect(sessiz.degerler?.tr?.map((x) => x.k)).toEqual(['debi', 'guc'])
    expect(sessiz.seri).toBeUndefined()
  })
})

describe('ModelSonGez', () => {
  // ALT-488: kayıt İşlevsel çerez grubundandır; aşağıdaki testler İşlevsel açıkken koşar, kapalı hâl ayrıca sınanır.
  beforeEach(() => {
    window.localStorage.clear()
    secimYaz({ islevsel: true })
  })
  afterEach(() => window.localStorage.clear())

  it('İşlevsel KAPALIYKEN (ya da hiç seçilmemişken) sayfa açılınca hiçbir şey yazılmaz', () => {
    for (const tercih of [{ islevsel: false }, null]) {
      window.localStorage.clear()
      if (tercih !== null) secimYaz(tercih)
      render(<ModelSonGez veri={VERI()} dil="tr" />)
      expect(window.localStorage.getItem(SON_GEZ_ANAHTARI), `tercih: ${JSON.stringify(tercih)}`).toBeNull()
    }
  })

  it('sayfa açılınca kaydı yazar; ana sayfanın okuduğu biçime çözülür ve kart doğru dilde çizilir', () => {
    render(<ModelSonGez veri={VERI()} dil="tr" />)
    const kayitlar = sonGezilenleriCoz(window.localStorage.getItem(SON_GEZ_ANAHTARI))
    expect(kayitlar).toHaveLength(1)
    expect(kayitlar[0]?.sku).toBe('VRT-17160')
    expect(sonGezilenKarti(kayitlar[0]!, 'en').href).toBe('/en/products/vrt-17160')
  })

  it('ikinci ürün başa geçer, aynı ürüne tekrar bakmak çift kayıt yapmaz', () => {
    const a = VERI()
    const b = VERI({ sku: 'VRT-17161', adlar: { tr: 'Lineo 125 Quiet', en: null }, adresler: { tr: '/tr/urunler/vrt-17161', en: null } })
    render(<ModelSonGez veri={a} dil="tr" />)
    render(<ModelSonGez veri={b} dil="tr" />)
    render(<ModelSonGez veri={a} dil="tr" />)
    expect(sonGezilenleriCoz(window.localStorage.getItem(SON_GEZ_ANAHTARI)).map((k) => k.sku)).toEqual(['VRT-17160', 'VRT-17161'])
  })

  it('depo yazılamazsa sayfa bozulmaz (sessiz)', () => {
    const asil = Storage.prototype.setItem
    Storage.prototype.setItem = () => {
      throw new Error('kota')
    }
    try {
      expect(() => render(<ModelSonGez veri={VERI()} dil="tr" />)).not.toThrow()
    } finally {
      Storage.prototype.setItem = asil
    }
  })
})
