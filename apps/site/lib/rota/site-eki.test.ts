import { describe, expect, it } from 'vitest'
import { SABIT_SAYFALAR } from '../harita/girdiler'
import { adresCoz, rotaAdresi } from './cozucu'
import { icYazimKarari } from './ic-yazim'
import { SITE_EKI_KAYITLARI } from './site-eki'
import { ROTA_TABLOSU, adresCakismalari } from './tablo'
import adresTohumu from './tohum/adres.json'

/**
 * STS-78: site eki kayıtları (tohumda karşılığı olmayan yeni site sayfaları). Tablo, iç yazım ve çözücü aynı kayıttan çalışır.
 */
describe('site eki kayıtları (STS-78)', () => {
  it('sepet-vazgec: TR /tr/sepet/vazgec, EN /en/cart/unsubscribe; rota tablosunda sabit kayıt olarak durur', () => {
    expect(rotaAdresi('sabit', 'sepet-vazgec', 'tr')).toBe('/tr/sepet/vazgec')
    expect(rotaAdresi('sabit', 'sepet-vazgec', 'en')).toBe('/en/cart/unsubscribe')
    expect(ROTA_TABLOSU.filter((k) => k.tur === 'sabit' && k.kimlik === 'sepet-vazgec')).toHaveLength(1)
  })

  it('teklif-iste-tesekkur (STS-83, TT-2): TR /tr/teklif-iste/tesekkurler, EN /en/request-quote/thank-you; iç yazım klasöre, harita dışı', () => {
    expect(rotaAdresi('sabit', 'teklif-iste-tesekkur', 'tr')).toBe('/tr/teklif-iste/tesekkurler')
    expect(rotaAdresi('sabit', 'teklif-iste-tesekkur', 'en')).toBe('/en/request-quote/thank-you')
    expect(adresCoz('/en/request-quote/thank-you')).toMatchObject({ tur: 'sabit', kimlik: 'teklif-iste-tesekkur', dil: 'en' })
    expect(icYazimKarari('/en/request-quote/thank-you')).toEqual({ tur: 'ic', yol: '/en/teklif-iste/tesekkurler' })
    expect(icYazimKarari('/en/teklif-iste/tesekkurler')).toEqual({ tur: 'kapali' })
    expect(icYazimKarari('/en/request-quote')).toEqual({ tur: 'ic', yol: '/en/teklif-iste' })
    expect(SABIT_SAYFALAR).not.toContain('teklif-iste-tesekkur')
  })

  it('her site eki kimliği tohumda YOKTUR: prototip aynı adresi eklerse bu satır silinmelidir (KTL-291 A8)', () => {
    const tohumSabit = Object.keys((adresTohumu as { sabit: Record<string, unknown> }).sabit)
    for (const kayit of SITE_EKI_KAYITLARI) expect(tohumSabit).not.toContain(kayit.kimlik)
  })

  it('adres çözümü her iki adresi kayda çevirir', () => {
    expect(adresCoz('/tr/sepet/vazgec')).toMatchObject({ tur: 'sabit', kimlik: 'sepet-vazgec', dil: 'tr' })
    expect(adresCoz('/en/cart/unsubscribe')).toMatchObject({ tur: 'sabit', kimlik: 'sepet-vazgec', dil: 'en' })
  })

  it('iç yazım: EN dış adres klasöre yazılır, iç yol dışarıdan istenirse kapalı; TR olduğu gibi; /en/cart bozulmaz', () => {
    expect(icYazimKarari('/en/cart/unsubscribe')).toEqual({ tur: 'ic', yol: '/en/sepet/vazgec' })
    expect(icYazimKarari('/en/sepet/vazgec')).toEqual({ tur: 'kapali' })
    expect(icYazimKarari('/tr/sepet/vazgec')).toEqual({ tur: 'gec' })
    expect(icYazimKarari('/en/cart')).toEqual({ tur: 'ic', yol: '/en/sepet' })
  })

  it('çakışma kapısı temiz kalır', () => {
    expect(adresCakismalari(ROTA_TABLOSU)).toEqual([])
  })
})
