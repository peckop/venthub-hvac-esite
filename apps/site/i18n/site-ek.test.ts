import { describe, expect, it } from 'vitest'
import { KABUK_ANAHTARLARI } from '@/components/kabuk'
import { metaMi } from '../scripts/sozluk-birlestir.mjs'
import { SITE_EK_CAKISMASI, SITE_EK_PARITESI, sozluk, type SozlukAnahtari } from './index'
import { en } from './sozluk/en'
import { enEk, trEk } from './sozluk/site-ek'
import { tr } from './sozluk/tr'

/**
 * INV-YENI-SITE-SOZLUK-2 (ALT-261 Dalga 0, TSR-104): yeni sitenin kendi elle yazılan metinleri (`sozluk/site-ek.ts`).
 * Üretilmiş sözlüğün kapısı INV-YENI-SITE-SOZLUK-1'dir (sozluk.test.ts); bu kapı ek tarafıdır: ek üretilmişle ÇAKIŞMAZ
 * (üretilmişi sessizce ezmez), TR/EN kümeleri eşit, boş değer yok, kabuğun her anahtarı iki dilde sözlükte dolu.
 * Her dedektör fikstürle de sınanır (pozitif ve negatif çapa): yalnız "temiz çıktı" olsaydı bozuk dedektör de geçerdi.
 */

type Harita = Readonly<Record<string, string>>

const kesisim = (a: Harita, b: Harita): string[] => Object.keys(a).filter((anahtar) => Object.hasOwn(b, anahtar))
const kumeFarki = (a: Harita, b: Harita): string[] => Object.keys(a).filter((anahtar) => !Object.hasOwn(b, anahtar))
const bosDeger = (harita: Harita): string[] =>
  Object.entries(harita).filter(([, deger]) => deger.trim() === '').map(([anahtar]) => anahtar)

/**
 * Derleme zamanı: kabuğun her anahtarı sözlük anahtarıdır. `KABUK_ANAHTARLARI` değerleri tam dizgi türündedir (as const);
 * biri sözlükte yoksa bu atama tip hatasıdır.
 */
const KABUK_SOZLUKTE: readonly SozlukAnahtari[] = Object.values(KABUK_ANAHTARLARI)

describe('INV-YENI-SITE-SOZLUK-2: site-ek (elle yazılan yeni site metinleri)', () => {
  it('üretilmiş sözlükle ÇAKIŞMAZ: hem derleme mührü hem çalışma zamanı, iki dilde', () => {
    expect(SITE_EK_CAKISMASI).toBe(true)
    expect(kesisim(trEk, tr)).toEqual([])
    expect(kesisim(enEk, en)).toEqual([])
    // Üretilmiş sözlükte hiç `kabuk.` önekli anahtar yok: önek yüzeye aittir, prototipten gelen anahtarla karışmaz.
    expect(Object.keys(tr).filter((anahtar) => anahtar.startsWith('kabuk.'))).toEqual([])
    expect(Object.keys(en).filter((anahtar) => anahtar.startsWith('kabuk.'))).toEqual([])
  })

  it('çakışma dedektörü gerçekten yakalar (negatif çapa): üretilmiş bir anahtarı taşıyan ek kesişimde görünür', () => {
    expect(kesisim({ 'js.Tekliflerim': 'x', 'kabuk.yeni': 'y' }, tr)).toEqual(['js.Tekliflerim'])
    expect(kesisim({ 'kabuk.yeni': 'y' }, tr)).toEqual([])
  })

  it('TR ve EN anahtar kümeleri eşit (iki yönde); derleme mührü doğru', () => {
    expect(SITE_EK_PARITESI).toBe(true)
    expect(kumeFarki(trEk, enEk)).toEqual([])
    expect(kumeFarki(enEk, trEk)).toEqual([])
    expect(Object.keys(trEk).length).toBeGreaterThan(0)
    expect(kumeFarki({ a: 'x', b: 'y' }, { a: 'x' })).toEqual(['b'])
  })

  it('boş ya da yalnız-boşluk değer yok; alt çizgi önekli (meta) anahtar yok', () => {
    expect(bosDeger(trEk)).toEqual([])
    expect(bosDeger(enEk)).toEqual([])
    expect(Object.keys(trEk).filter(metaMi)).toEqual([])
    expect(Object.keys(enEk).filter(metaMi)).toEqual([])
    expect(bosDeger({ a: '', b: ' ', c: ' ', d: 'x' })).toEqual(['a', 'b', 'c'])
  })

  it('kabuğun yedi anahtarının her biri iki dilde sözlükte dolu ve anahtarın kendisi değil', () => {
    expect(KABUK_SOZLUKTE).toHaveLength(7)
    for (const dil of ['tr', 'en'] as const) {
      const sozlugu = sozluk(dil)
      for (const anahtar of KABUK_SOZLUKTE) {
        const deger = sozlugu[anahtar]
        expect(typeof deger, `${dil} ${anahtar}`).toBe('string')
        expect(deger.trim(), `${dil} ${anahtar}`).not.toBe('')
        expect(deger, `${dil} ${anahtar}: anahtarın kendisi görünür`).not.toBe(anahtar)
      }
    }
  })

  it('kabuk değerleri sabit: TR kabuk testindeki metinler, EN karşılıkları', () => {
    expect(sozluk('tr')['kabuk.icerigeAtla']).toBe('İçeriğe atla')
    expect(sozluk('tr')['kabuk.menu']).toBe('Menü')
    expect(sozluk('tr')['kabuk.vitrinGezinme']).toBe('Ana gezinme')
    expect(sozluk('tr')['kabuk.dilSecici']).toBe('Dil')
    expect(sozluk('tr')['kabuk.panelGezinme']).toBe('Panel menüsü')
    expect(sozluk('tr')['kabuk.panelKirinti']).toBe('Kırıntı')
    expect(sozluk('tr')['kabuk.panelAraclar']).toBe('Araçlar')
    expect(sozluk('en')['kabuk.icerigeAtla']).toBe('Skip to content')
    expect(sozluk('en')['kabuk.menu']).toBe('Menu')
    expect(sozluk('en')['kabuk.vitrinGezinme']).toBe('Main navigation')
    expect(sozluk('en')['kabuk.dilSecici']).toBe('Language')
    expect(sozluk('en')['kabuk.panelGezinme']).toBe('Panel menu')
    expect(sozluk('en')['kabuk.panelKirinti']).toBe('Breadcrumb')
    expect(sozluk('en')['kabuk.panelAraclar']).toBe('Tools')
  })

  it('sozluk() birleşimi: üretilmiş anahtarlar bozulmadan durur, ek anahtarlar eklenir, sayı toplamdır', () => {
    for (const dil of ['tr', 'en'] as const) {
      const uretilmis: Harita = dil === 'tr' ? tr : en
      const ek: Harita = dil === 'tr' ? trEk : enEk
      const birlesim: Harita = sozluk(dil)
      expect(Object.keys(birlesim).length, dil).toBe(Object.keys(uretilmis).length + Object.keys(ek).length)
      for (const [anahtar, deger] of Object.entries(uretilmis)) expect(birlesim[anahtar], `${dil} ${anahtar}`).toBe(deger)
      for (const [anahtar, deger] of Object.entries(ek)) expect(birlesim[anahtar], `${dil} ${anahtar}`).toBe(deger)
    }
  })
})
