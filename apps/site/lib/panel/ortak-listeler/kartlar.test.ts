import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { BirimOkuma, BirimSatiri } from '@/lib/panel/olcu-birimleri/tipler'
import { SEKTORLER } from '@/lib/teklif/form/veri'

import { birimAdi, KART_SIRASI, ortakKartlari } from './kartlar'
import { AD_ANAHTARLARI, BIRIM_AD_ONEKI, ORTAK_ANAHTARLARI, type OrtakMetni, YEDEK_ANAHTARLARI } from './metin'
import { PROJE_TURLERI, TESLIM_KODLARI } from './varsayilan'
import { yedekGorunumu } from './yedek'

const metinOlustur = (dil: Dil): OrtakMetni => {
  const kaynak: Readonly<Record<string, string | undefined>> = sozluk(dil)
  const m: Record<string, string> = {}
  for (const a of [...ORTAK_ANAHTARLARI, ...AD_ANAHTARLARI]) m[a] = kaynak[a] ?? ''
  for (const [a, d] of Object.entries(kaynak)) if (a.startsWith(BIRIM_AD_ONEKI) && d !== undefined) m[a] = d
  return m
}

const birim = (kod: string, ek: Partial<BirimSatiri> = {}): BirimSatiri => ({ id: `b-${kod}`, kod, adTr: `TR ${kod}`, adEn: `EN ${kod}`, tamSayi: false, pasif: false, kullanim: 0, ...ek })
const tamam = (...s: BirimSatiri[]): BirimOkuma => ({ durum: 'tamam', satirlar: s })

describe('sözlük anahtarları: iki dilde var ve dolu (ham anahtar sızmaz)', () => {
  for (const dil of ['tr', 'en'] as const) {
    it(`${dil}: kartın istediği her anahtar sözlükte dolu`, () => {
      const kaynak: Readonly<Record<string, string | undefined>> = sozluk(dil)
      const eksik = [...ORTAK_ANAHTARLARI, ...AD_ANAHTARLARI].filter((a) => (kaynak[a] ?? '').trim() === '')
      expect(eksik).toEqual([])
    })
  }

  it('yeni iki anahtar sözlük birleştirme hattından gelir: bk.yd-indir ve pn.ayar-yukle (iki dilde, farklı değer)', () => {
    expect(sozluk('tr')['bk.yd-indir']).toBe('Bütün ayarları tek dosyada saklayın.')
    expect(sozluk('en')['bk.yd-indir']).toBe('Keep all settings in one file.')
    expect(sozluk('tr')['pn.ayar-yukle']).toBe('Ayar yedeğini yükle')
    expect(sozluk('en')['pn.ayar-yukle']).toBe('Restore settings backup')
  })

  it('istemciye giden yedek parçası ana listenin içindedir (kopya anahtar yok)', () => {
    for (const a of YEDEK_ANAHTARLARI) expect(ORTAK_ANAHTARLARI as readonly string[]).toContain(a)
  })
})

describe('ortakKartlari', () => {
  const kartlar = (okuma: BirimOkuma = { durum: 'bos' }, dil: Dil = 'tr') => ortakKartlari({ metin: metinOlustur(dil), dil, birim: okuma })

  it('sıra: ödeme, teslim, ölçü birimleri, para, proje türleri; başlık ve açıklama sözlükten', () => {
    const k = kartlar()
    expect(k.map((x) => x.tur)).toEqual([...KART_SIRASI])
    expect(k.map((x) => x.tur)).toEqual(['odeme', 'teslim', 'birim', 'para', 'proje'])
    expect(k.map((x) => x.baslik)).toEqual(['Ödeme şekilleri', 'Teslim şekilleri', 'Ölçü birimleri', 'Para birimleri', 'Proje türleri'])
    expect(k.map((x) => x.aciklama)).toEqual([sozluk('tr')['ol.odeme-ac'], sozluk('tr')['ol.teslim-ac'], sozluk('tr')['ol.birim-ac'], sozluk('tr')['ol.para-ac'], sozluk('tr')['ol.proje-ac']])
  })

  it('değer sayıları: ödeme 5, teslim 11, para 3, proje 15; birim okumadan', () => {
    const k = kartlar(tamam(birim('adet'), birim('kutu')))
    expect(k.map((x) => x.satirlar.length)).toEqual([5, 11, 2, 3, 15])
  })

  it('ödeme adları ca.odeme-*, para adları pf.p-*; teslim adsızdır (kod gösterilir)', () => {
    const k = kartlar()
    const ad = (i: number): string[] => (k[i]?.satirlar ?? []).map((s) => (s.ad.tur === 'sabit' ? s.ad.ad : '?'))
    expect(ad(0)).toEqual(['Peşin', 'Havale / EFT', 'Çek', 'Senet', 'Kredi kartı'])
    expect(ad(3)).toEqual(['TL', 'USD', 'EUR'])
    expect(ad(1)).toEqual([...TESLIM_KODLARI])
    const en = kartlar({ durum: 'bos' }, 'en')
    expect((en[0]?.satirlar ?? []).map((s) => (s.ad.tur === 'sabit' ? s.ad.ad : '?'))).toEqual(['Cash in advance', 'Bank transfer', 'Cheque', 'Promissory note', 'Credit card'])
  })

  it('proje türü listesi teklif formundaki sektör listesinin AYNISI (tek kaynak, çift liste yok)', () => {
    expect(PROJE_TURLERI.map((p) => [p.kod, p.anahtar])).toEqual(SEKTORLER.map((s) => [s.id, s.sozlukAnahtari]))
    const proje = kartlar()[4]
    expect(proje?.satirlar.map((s) => s.kod)).toEqual(SEKTORLER.map((s) => s.id))
    expect(proje?.satirlar[0]?.ad).toEqual({ tur: 'sabit', ad: sozluk('tr')['ds.teklif-konut-2'], not: 'temel değer' })
  })

  it('sabit listelerde: ad alan değil metin, tam sayı yok, kullanım bilinmiyor (null), pasif değil', () => {
    for (const i of [0, 1, 3, 4]) {
      for (const s of kartlar()[i]?.satirlar ?? []) {
        expect(s.ad.tur).toBe('sabit')
        expect(s.tamSayi).toBeNull()
        expect(s.kullanim).toBeNull()
        expect(s.pasif).toBe(false)
      }
    }
  })

  it('TRY yerel para: yalnız o satır yerel; USD ve EUR değil', () => {
    expect((kartlar()[3]?.satirlar ?? []).map((s) => [s.kod, s.yerel])).toEqual([['TRY', true], ['USD', false], ['EUR', false]])
    for (const i of [0, 1, 4]) expect((kartlar()[i]?.satirlar ?? []).some((s) => s.yerel)).toBe(false)
  })

  it('ölçü birimi: okuma durumu karta geçer; yalnız tamam satır taşır', () => {
    expect(kartlar({ durum: 'bos' })[2]).toMatchObject({ durum: 'bos', satirlar: [] })
    expect(kartlar({ durum: 'yetkisiz' })[2]).toMatchObject({ durum: 'yetkisiz', satirlar: [] })
    expect(kartlar({ durum: 'olculemedi' })[2]).toMatchObject({ durum: 'olculemedi', satirlar: [] })
    for (const i of [0, 1, 3, 4]) expect(kartlar({ durum: 'olculemedi' })[i]?.durum).toBe('tamam')
  })

  it('ölçü birimi satırı: kod artan, ad ALAN (değer + yer tutucu), tam sayı, kullanım, pasif', () => {
    const k = kartlar(tamam(birim('metre', { adTr: 'Metre', adEn: null, kullanim: 1 }), birim('adet', { adTr: 'Adet', adEn: 'Piece', tamSayi: true, kullanim: 12 }), birim('kutu', { pasif: true })))
    expect(k[2]?.satirlar.map((s) => s.kod)).toEqual(['adet', 'kutu', 'metre'])
    expect(k[2]?.satirlar[0]).toEqual({ kod: 'adet', ad: { tur: 'alan', deger: 'Adet', yerTutucu: 'adet' }, tamSayi: true, kullanim: 12, pasif: false, yerel: false })
    expect(k[2]?.satirlar[1]?.pasif).toBe(true)
    expect(k[2]?.satirlar[1]?.tamSayi).toBe(false)
  })

  it('ölçü birimi adı: EN yoksa TR; ad boşsa pk.b2-<kod> sözlük adı, o da yoksa kod', () => {
    const m = metinOlustur('tr')
    expect(birimAdi({ kod: 'metre', adTr: 'Metre', adEn: null }, 'en', m)).toBe('Metre')
    expect(birimAdi({ kod: 'adet', adTr: 'Adet', adEn: 'Piece' }, 'en', m)).toBe('Piece')
    expect(birimAdi({ kod: 'm2', adTr: '  ', adEn: null }, 'tr', m)).toBe('m²')
    expect(birimAdi({ kod: 'rulo', adTr: '', adEn: null }, 'tr', m)).toBe('rulo')
  })

  it('girdiyi değiştirmez ve aynı girdide aynı çıktıyı verir', () => {
    const okuma = tamam(birim('z'), birim('a'))
    const once = JSON.stringify(okuma)
    const a = ortakKartlari({ metin: metinOlustur('tr'), dil: 'tr', birim: okuma })
    const b = ortakKartlari({ metin: metinOlustur('tr'), dil: 'tr', birim: okuma })
    expect(JSON.stringify(okuma)).toBe(once)
    expect(a).toEqual(b)
  })
})

describe('yedekGorunumu: yalnız admin ve super_admin; yazma yalnız firma sahibinin', () => {
  it.each([
    ['super_admin', { cizilir: true, yetkiMetni: false }],
    ['admin', { cizilir: true, yetkiMetni: true }],
    ['moderator', { cizilir: false, yetkiMetni: false }],
    ['warehouse', { cizilir: false, yetkiMetni: false }],
    ['sales', { cizilir: false, yetkiMetni: false }],
    ['viewer', { cizilir: false, yetkiMetni: false }],
    ['user', { cizilir: false, yetkiMetni: false }],
    [null, { cizilir: false, yetkiMetni: false }],
  ] as const)('%s', (rol, beklenen) => {
    expect(yedekGorunumu(rol)).toEqual(beklenen)
  })
})
