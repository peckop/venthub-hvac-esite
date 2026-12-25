import { describe, expect, it } from 'vitest'

import type { TeknikVeri } from '@/lib/panel/teknik-alanlar/tipler'

import { kartSozluguKur, teknikGruplari } from './kart-sozluk'

/** URN-404 (UK-10): özellik sözlüğünden Teknik sekmesi grupları. */
const veri: TeknikVeri = {
  gruplar: [
    { kod: 'elektrik', etiketTr: 'Elektrik', etiketEn: 'Electrical', sira: 2, yayinda: true },
    { kod: 'performans', etiketTr: 'Performans', etiketEn: null, sira: 1, yayinda: true },
    { kod: 'taslak', etiketTr: 'Taslak grup', etiketEn: null, sira: 0, yayinda: false },
  ],
  ozellikler: [
    { anahtar: 'debi', etiketTr: 'Debi', etiketEn: 'Airflow', grup: 'performans', birim: 'm3/h', sira: 2, yayinda: true },
    { anahtar: 'basinc', etiketTr: 'Basınç', etiketEn: null, grup: 'performans', birim: 'Pa', sira: 1, yayinda: true },
    { anahtar: 'guc', etiketTr: 'Güç', etiketEn: 'Power', grup: 'elektrik', birim: 'W', sira: 1, yayinda: true },
    { anahtar: 'pasif', etiketTr: 'Pasif alan', etiketEn: null, grup: 'performans', birim: null, sira: 3, yayinda: false },
    { anahtar: 'yetim', etiketTr: 'Grupsuz', etiketEn: null, grup: 'taslak', birim: null, sira: 1, yayinda: true },
  ],
  turler: [],
}

describe('kartSozluguKur', () => {
  it('yalnız yayındaki grup ve alanlar; grubu yayında olmayan alan düşer', () => {
    const s = kartSozluguKur(veri)
    expect(s.gruplar.map((g) => g.kod).sort()).toEqual(['elektrik', 'performans'])
    expect(s.alanlar.map((a) => a.anahtar).sort()).toEqual(['basinc', 'debi', 'guc'])
  })
})

describe('teknikGruplari', () => {
  const sozluk = kartSozluguKur(veri)

  it('grup sırası sözlük sırasıdır, grup içi alan sırasıdır; ad dile göre (EN yoksa TR)', () => {
    const tr = teknikGruplari(['guc', 'debi', 'basinc'], sozluk, 'tr')
    expect(tr.map((g) => [g.kod, g.ad, g.satirlar.map((s) => s.ad)])).toEqual([
      ['performans', 'Performans', ['Basınç', 'Debi']],
      ['elektrik', 'Elektrik', ['Güç']],
    ])
    const en = teknikGruplari(['guc', 'debi', 'basinc'], sozluk, 'en')
    expect(en.map((g) => [g.ad, g.satirlar.map((s) => s.ad)])).toEqual([
      ['Performans', ['Basınç', 'Airflow']],
      ['Electrical', ['Power']],
    ])
  })

  it('sözlükte karşılığı olmayan anahtar sonda ham anahtarla "diğer" grubundadır (uydurma ad yok)', () => {
    const g = teknikGruplari(['debi', 'bilinmeyen_x', 'yetim'], sozluk, 'tr')
    expect(g.map((x) => x.kod)).toEqual(['performans', null])
    expect(g[1]?.satirlar).toEqual([
      { anahtar: 'bilinmeyen_x', ad: 'bilinmeyen_x', cozuldu: false },
      { anahtar: 'yetim', ad: 'yetim', cozuldu: false },
    ])
  })

  it('sözlük okunamadıysa (null) tek "diğer" grubu, anahtar sırası korunur; anahtar yoksa grup yok', () => {
    const g = teknikGruplari(['b', 'a'], null, 'tr')
    expect(g).toHaveLength(1)
    expect(g[0]?.kod).toBeNull()
    expect(g[0]?.satirlar.map((s) => s.anahtar)).toEqual(['b', 'a'])
    expect(teknikGruplari([], sozluk, 'tr')).toEqual([])
  })
})
