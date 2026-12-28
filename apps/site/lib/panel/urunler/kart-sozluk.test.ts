import { describe, expect, it } from 'vitest'

import type { TeknikVeri } from '@/lib/panel/teknik-alanlar/tipler'

import { kartSozluguKur, teknikGruplari, turIlkUcAlan, turKolonlari } from './kart-sozluk'

describe('turKolonlari (URN-423)', () => {
  const tur = (kod: string, adTr: string, adEn: string | null, kartKolonlari: string[]) => ({ kod, adTr, adEn, kartKolonlari })
  const v = (turler: ReturnType<typeof tur>[]): TeknikVeri => ({ gruplar: [], ozellikler: [], turler })

  it('tür adı eşleşirse liste sütunlarının TAMAMI, listedeki sırayla (ilk üç değil)', () => {
    const veri1 = v([tur('duvar-fani', 'Duvar Fanı', 'Wall fan', ['debi', 'guc', 'ses', 'agirlik'])])
    expect(turKolonlari(veri1, ' duvar fanı', null)).toEqual(['debi', 'guc', 'ses', 'agirlik'])
    expect(turKolonlari(veri1, null, 'WALL FAN')).toEqual(['debi', 'guc', 'ses', 'agirlik'])
  })

  it('eşleşme yok, belirsiz ad ya da boş sütun listesi: null (sıra uydurulmaz)', () => {
    expect(turKolonlari(v([tur('t', 'Tür', null, ['x'])]), 'Başka', null)).toBeNull()
    expect(turKolonlari(v([tur('a', 'Aynı', null, ['x']), tur('b', 'aynı', null, ['y'])]), 'Aynı', null)).toBeNull()
    expect(turKolonlari(v([tur('t', 'Tür', null, [])]), 'Tür', null)).toBeNull()
  })
})

describe('turIlkUcAlan (UK-22)', () => {
  const tur = (kod: string, adTr: string, adEn: string | null, kartKolonlari: string[]) => ({ kod, adTr, adEn, kartKolonlari })
  const v = (turler: ReturnType<typeof tur>[]): TeknikVeri => ({ gruplar: [], ozellikler: [], turler })

  it('tür adı (TR) eşleşirse liste sütunlarının ilk üçü, listedeki sırayla; harf büyüklüğü ve boşluk farkı yok sayılır', () => {
    const veri1 = v([tur('duvar-fani', 'Duvar Fanı', 'Wall fan', ['debi', 'guc', 'ses', 'agirlik']), tur('diger', 'Diğer', null, ['x'])])
    expect(turIlkUcAlan(veri1, '  duvar fanı ', null)).toEqual(['debi', 'guc', 'ses'])
    expect(turIlkUcAlan(v([tur('a', 'A', null, ['x', 'y'])]), 'A', null)).toEqual(['x', 'y'])
  })

  it('TR ad yoksa EN ad ile eşleşir', () => {
    expect(turIlkUcAlan(v([tur('t', 'Tür', 'Wall fan', ['debi'])]), null, 'wall fan')).toEqual(['debi'])
  })

  it('eşleşme yok, belirsiz (iki tür aynı ad), ad yok ya da liste sütunu boş: null (çağıran "hiç değer yok" ölçütüne düşer)', () => {
    expect(turIlkUcAlan(v([tur('t', 'Tür', null, ['x'])]), 'Başka', null)).toBeNull()
    expect(turIlkUcAlan(v([tur('a', 'Aynı', null, ['x']), tur('b', 'aynı', null, ['y'])]), 'Aynı', null)).toBeNull()
    expect(turIlkUcAlan(v([tur('t', 'Tür', null, ['x'])]), null, null)).toBeNull()
    expect(turIlkUcAlan(v([tur('t', 'Tür', null, [])]), 'Tür', null)).toBeNull()
    expect(turIlkUcAlan(v([]), 'Tür', null)).toBeNull()
  })
})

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
      { anahtar: 'bilinmeyen_x', ad: 'bilinmeyen_x', cozuldu: false, listede: false },
      { anahtar: 'yetim', ad: 'yetim', cozuldu: false, listede: false },
    ])
  })

  it('URN-423: türün liste sütunları verilirse alanlar o sırayla (grup içinde ve gruplar arasında), kalanlar sözlük sırasıyla; "listede görünür" bayrağı sütun üyeliğidir', () => {
    // Sözlük sırası: performans(basinc, debi), elektrik(guc). Sütun sırası: guc, debi → önce o ikisi, sonra kalan (basinc).
    const g = teknikGruplari(['basinc', 'debi', 'guc'], sozluk, 'tr', ['guc', 'debi'])
    expect(g.map((x) => [x.kod, x.satirlar.map((s) => [s.anahtar, s.listede])])).toEqual([
      ['elektrik', [['guc', true]]],
      ['performans', [['debi', true], ['basinc', false]]],
    ])
  })

  it('URN-423: sütunda olup kartta değeri olmayan anahtar uydurulmaz (boş alan satırı yok); sütun listesi null ya da boşsa sözlük sırası aynen korunur', () => {
    const yalniz = teknikGruplari(['debi'], sozluk, 'tr', ['guc', 'basinc', 'debi'])
    expect(yalniz.flatMap((x) => x.satirlar.map((s) => s.anahtar))).toEqual(['debi'])
    const sozlukSirasi = [['performans', ['basinc', 'debi']], ['elektrik', ['guc']]]
    for (const kolon of [null, [] as string[]]) {
      expect(teknikGruplari(['guc', 'debi', 'basinc'], sozluk, 'tr', kolon).map((x) => [x.kod, x.satirlar.map((s) => s.anahtar)])).toEqual(sozlukSirasi)
    }
  })

  it('URN-423: sözlükte olmayan anahtar ("ek özellik") sütunda olsa bile sonda kalır; bayrağı yine sütun üyeliğidir', () => {
    const g = teknikGruplari(['ozel_x', 'debi', 'ozel_y'], sozluk, 'tr', ['ozel_y', 'debi'])
    expect(g.map((x) => x.kod)).toEqual(['performans', null])
    expect(g[1]?.satirlar).toEqual([
      { anahtar: 'ozel_x', ad: 'ozel_x', cozuldu: false, listede: false },
      { anahtar: 'ozel_y', ad: 'ozel_y', cozuldu: false, listede: true },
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
