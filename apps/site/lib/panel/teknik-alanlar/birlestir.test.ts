import { describe, expect, it } from 'vitest'

import { ANLIK_TUR_ANAHTARLARI, teknikAlanlariBirlestir } from './birlestir'
import type { GrupSatiri, OzellikSatiri, TeknikVeri, TurSatiri } from './tipler'

/** URN-378: tür → alan eşleme (saf). Beklenen değerler elle yazılmıştır, koddan türetilmez. */
const oz = (anahtar: string, grup: string, ek: Partial<OzellikSatiri> = {}): OzellikSatiri => ({ anahtar, etiketTr: `T-${anahtar}`, etiketEn: `E-${anahtar}`, grup, birim: null, sira: 0, yayinda: true, ...ek })
const grp = (kod: string, sira: number, ek: Partial<GrupSatiri> = {}): GrupSatiri => ({ kod, etiketTr: `G-${kod}`, etiketEn: null, sira, yayinda: true, ...ek })
const tur = (kod: string, adTr: string, kartKolonlari: string[] = [], adEn: string | null = null): TurSatiri => ({ kod, adTr, adEn, kartKolonlari })

const veri: TeknikVeri = {
  ozellikler: [oz('phase', 'elektrik', { birim: 'V', sira: 1 }), oz('weight_kg', 'olcu'), oz('voltage_v', 'elektrik', { sira: 0 }), oz('eski', 'elektrik', { yayinda: false }), oz('yetim', 'pasifgrup')],
  gruplar: [grp('olcu', 2), grp('elektrik', 1), grp('pasifgrup', 0, { yayinda: false })],
  turler: [tur('b-tur', 'Zeta', ['phase']), tur('a-tur', 'Alfa'), tur('bos-tur', 'Boş'), tur('eşlemesiz', 'Eşlemesiz')],
}
const esleme = { 'b-tur': ['phase', 'weight_kg', 'voltage_v', 'eski', 'yetim', 'sozlukte-yok', 'phase'], 'a-tur': ['weight_kg'], 'bos-tur': ['eski', 'sozlukte-yok'] }

describe('teknikAlanlariBirlestir', () => {
  it('grup sırası, grup içi sıra, tekrar eden anahtar tek satır; pasif alan, sözlükte olmayan alan ve pasif grubun alanı düşer', () => {
    const t = teknikAlanlariBirlestir(veri, 'tr', esleme).find((x) => x.kod === 'b-tur')
    expect(t?.gruplar.map((g) => [g.kod, g.alanlar.map((a) => a.anahtar)])).toEqual([
      ['elektrik', ['voltage_v', 'phase']],
      ['olcu', ['weight_kg']],
    ])
  })

  it('listede rozeti yalnız türün kart_kolonlari içinde anahtar varsa; birim ve etiketler satırdan', () => {
    const [b] = teknikAlanlariBirlestir(veri, 'tr', esleme).filter((x) => x.kod === 'b-tur')
    const alanlar = b?.gruplar.flatMap((g) => g.alanlar) ?? []
    expect(alanlar.map((a) => [a.anahtar, a.listede])).toEqual([['voltage_v', false], ['phase', true], ['weight_kg', false]])
    expect(alanlar.find((a) => a.anahtar === 'phase')).toEqual({ anahtar: 'phase', etiketTr: 'T-phase', etiketEn: 'E-phase', birim: 'V', listede: true })
  })

  it('alanı kalmayan tür ve eşlemesi olmayan tür seçeneğe girmez; türler ada göre (dile göre) sıralanır', () => {
    const turler = teknikAlanlariBirlestir(veri, 'tr', esleme)
    expect(turler.map((t) => t.kod)).toEqual(['a-tur', 'b-tur'])
    const en = teknikAlanlariBirlestir({ ...veri, turler: [tur('b-tur', 'Zeta', [], 'Alpha'), tur('a-tur', 'Alfa', [], 'Omega')] }, 'en', esleme)
    expect(en.map((t) => t.kod)).toEqual(['b-tur', 'a-tur'])
  })

  it('girdiyi değiştirmez', () => {
    const once = JSON.stringify(veri)
    teknikAlanlariBirlestir(veri, 'tr', esleme)
    expect(JSON.stringify(veri)).toBe(once)
  })

  it('anlık görüntü dosyası: 25 tür kodu, her biri anahtar listesi taşır', () => {
    const kodlar = Object.keys(ANLIK_TUR_ANAHTARLARI)
    expect(kodlar).toHaveLength(25)
    expect(kodlar.every((k) => (ANLIK_TUR_ANAHTARLARI[k]?.length ?? 0) > 0)).toBe(true)
  })
})
