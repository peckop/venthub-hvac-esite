import { describe, expect, it } from 'vitest'

import { rotaAdresi } from '@/lib/rota'

import { ayniKaynakMi, guvenliHedef } from './istek-kapisi'

const KOK = 'https://yeni.venthub.com.tr'
const b = (o: Record<string, string>): Headers => new Headers(o)

describe('ayniKaynakMi', () => {
  it('sitenin kendi Origin değeri geçer', () => {
    expect(ayniKaynakMi({ basliklar: b({ origin: KOK }), siteKoku: KOK })).toBe(true)
    expect(ayniKaynakMi({ basliklar: b({ origin: KOK, 'sec-fetch-site': 'same-origin' }), siteKoku: KOK })).toBe(true)
  })

  it('Origin yok, boş ya da null ise RED', () => {
    expect(ayniKaynakMi({ basliklar: b({}), siteKoku: KOK })).toBe(false)
    expect(ayniKaynakMi({ basliklar: b({ origin: '' }), siteKoku: KOK })).toBe(false)
    expect(ayniKaynakMi({ basliklar: b({ origin: 'null' }), siteKoku: KOK })).toBe(false)
  })

  it('yabancı, benzer ya da şemasız Origin RED', () => {
    for (const origin of ['https://kotu.example', 'https://yeni.venthub.com.tr.kotu.example', 'http://yeni.venthub.com.tr', 'yeni.venthub.com.tr', 'https://yeni.venthub.com.tr:8443']) {
      expect(ayniKaynakMi({ basliklar: b({ origin }), siteKoku: KOK })).toBe(false)
    }
  })

  it('Sec-Fetch-Site same-origin dışındaysa RED (ikinci sinyal)', () => {
    for (const v of ['cross-site', 'same-site', 'none']) {
      expect(ayniKaynakMi({ basliklar: b({ origin: KOK, 'sec-fetch-site': v }), siteKoku: KOK })).toBe(false)
    }
  })

  it('istek adresinin kaynağı da kabul edilir (geliştirme); yabancı değil', () => {
    expect(ayniKaynakMi({ basliklar: b({ origin: 'http://localhost:3000' }), siteKoku: KOK, istekAdresi: 'http://localhost:3000/auth/signout' })).toBe(true)
    expect(ayniKaynakMi({ basliklar: b({ origin: 'https://kotu.example' }), siteKoku: KOK, istekAdresi: 'http://localhost:3000/auth/signout' })).toBe(false)
  })

  it('iki ortam: önizleme ve geçiş sonrası kök ayrı ayrı doğrulanır', () => {
    expect(ayniKaynakMi({ basliklar: b({ origin: 'https://venthub.com.tr' }), siteKoku: 'https://venthub.com.tr' })).toBe(true)
    expect(ayniKaynakMi({ basliklar: b({ origin: KOK }), siteKoku: 'https://venthub.com.tr' })).toBe(false)
  })
})

describe('guvenliHedef', () => {
  const hesapTr = rotaAdresi('sabit', 'hesap', 'tr') as string
  const hesapEn = rotaAdresi('sabit', 'hesap', 'en') as string

  it('hesap adresi her iki dilde geçer', () => {
    expect(guvenliHedef(hesapTr, 'tr')).toBe(hesapTr)
    expect(guvenliHedef(hesapEn, 'en')).toBe(hesapEn)
  })

  it('Hesabım sekmesi (`?sekme=<izinli kod>`) geçer; başka sorgu, ikinci parametre, bilinmeyen sekme, başka sayfa, dil değişimi varsayılana düşer (STS-160)', () => {
    expect(guvenliHedef(`${hesapTr}?sekme=iade-servis`, 'tr')).toBe(`${hesapTr}?sekme=iade-servis`)
    expect(guvenliHedef(`${hesapEn}?sekme=adresler`, 'en')).toBe(`${hesapEn}?sekme=adresler`)
    for (const ham of [`${hesapTr}?sekme=yok`, `${hesapTr}?sekme=iade-servis&x=1`, `${hesapTr}?x=1&sekme=iade-servis`, `${hesapTr}?sekme=`, `${hesapTr}?sekme=iade-servis?x`, `${hesapTr}?sekme=Iade`, `${hesapTr}/alt?sekme=genel`, `${hesapEn}?sekme=genel`, `/tr/auth/login?sekme=genel`, `${hesapTr}?sekme=genel#a`, `${hesapTr}?sekme=genel\n`, `${hesapTr}?sekme=genel%0d%0aX:1`, '/tr//kotu.example?sekme=genel']) {
      expect(guvenliHedef(ham, 'tr')).toBe(hesapTr)
    }
  })

  it('boş, eksik ve bilinmeyen değer varsayılana düşer', () => {
    expect(guvenliHedef(null, 'tr')).toBe(hesapTr)
    expect(guvenliHedef(undefined, 'en')).toBe(hesapEn)
    expect(guvenliHedef('', 'tr')).toBe(hesapTr)
    expect(guvenliHedef('/tr/yok-boyle-bir-sayfa', 'tr')).toBe(hesapTr)
  })

  it('dış adres, çift eğik çizgi, şema, ters eğik çizgi, kodlama ve denetim karakteri varsayılana düşer', () => {
    for (const ham of ['https://kotu.example/', '//kotu.example', '/\\kotu.example', `javascript:alert(1)`, `${hesapTr}%2f..`, `${hesapTr}\n`, `${hesapTr}?x=1`, `${hesapTr}#a`, `/tr//kotu.example`, 'x'.repeat(300)]) {
      expect(guvenliHedef(ham, 'tr')).toBe(hesapTr)
    }
  })

  it('dil öneki değişemez: tr oturumu en adresine yönlendirmez', () => {
    expect(guvenliHedef(hesapEn, 'tr')).toBe(hesapTr)
  })

  it('izinli kümede olmayan sabit sayfa (ör. teklif listesi) varsayılana düşer', () => {
    const teklif = rotaAdresi('sabit', 'teklif', 'tr')
    if (teklif !== null) expect(guvenliHedef(teklif, 'tr')).toBe(hesapTr)
  })
})
