import { describe, expect, it } from 'vitest'

import { bolumCoz, durumBul, karakterSayisi, sekmeBasligi } from './baslik'
import { ACIKLAMA_SINIRI, BASLIK_SINIRI } from './tipler'

describe('bolumCoz (SS-2)', () => {
  it('yalnız "yonlendirme" yönlendirmedir; yok, boş, bilinmeyen, büyük harf ve dizi biçimi seo`ya düşer', () => {
    expect(bolumCoz('yonlendirme')).toBe('yonlendirme')
    expect(bolumCoz(['yonlendirme', 'seo'])).toBe('yonlendirme')
    expect(bolumCoz(undefined)).toBe('seo')
    expect(bolumCoz('')).toBe('seo')
    expect(bolumCoz('seo')).toBe('seo')
    expect(bolumCoz('baska')).toBe('seo')
    expect(bolumCoz('Yonlendirme')).toBe('seo')
    expect(bolumCoz(['seo', 'yonlendirme'])).toBe('seo')
    expect(bolumCoz([])).toBe('seo')
  })
})

describe('sekmeBasligi ve karakterSayisi', () => {
  it('kök düzenin şablonu: "<başlık> | <marka>"', () => {
    expect(sekmeBasligi('Banyo Fanları', 'VentHub')).toBe('Banyo Fanları | VentHub')
  })

  it('Türkçe harfler ve İ tek karakterdir', () => {
    expect(karakterSayisi('İğşÜ')).toBe(4)
    expect(karakterSayisi('')).toBe(0)
  })
})

describe('durumBul (SS-7)', () => {
  const dil = (tr: string | null, en: string | null) => ({ tr, en })
  const yok = dil(null, null)

  it('sınırın kendisi uzun değil, bir fazlası uzun (başlık 60, açıklama 160)', () => {
    expect(durumBul(dil('a'.repeat(BASLIK_SINIRI), null), yok)).toBe('varsayilan')
    expect(durumBul(dil('a'.repeat(BASLIK_SINIRI + 1), null), yok)).toBe('uzun')
    expect(durumBul(yok, dil('a'.repeat(ACIKLAMA_SINIRI), null))).toBe('varsayilan')
    expect(durumBul(yok, dil('a'.repeat(ACIKLAMA_SINIRI + 1), null))).toBe('uzun')
  })

  it('TR ya da EN: iki dilden biri aşarsa uzun; her ikisi boşsa varsayılan', () => {
    expect(durumBul(dil('kısa', 'b'.repeat(BASLIK_SINIRI + 1)), yok)).toBe('uzun')
    expect(durumBul(yok, dil(null, 'c'.repeat(ACIKLAMA_SINIRI + 1)))).toBe('uzun')
    expect(durumBul(yok, yok)).toBe('varsayilan')
  })
})
