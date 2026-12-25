import { describe, expect, it } from 'vitest'
import { karsilastirOlcuOzeti } from './karsilastir-olcu'

/**
 * URN-387 K4 (TASARIM 25 Aralık ölçümü, VRT-17160/17161): prototip Ölçüler satırı serinin bütün harflerini yazar (A, B, C, ØD, E, F, G, H, L, ØM, N);
 * teknikte yalnız size_a/b/c_mm vardı ve satır "A 210 · B 294,5 · C 639 mm" kalıyordu.
 */

const CIZIM = {
  harf: ['A', 'B', 'C', 'ØD', 'E', 'F', 'G', 'H', 'L', 'ØM', 'N'],
  birim: 'mm',
  olcu: { 'VRT-17160': { A: 210, B: 294.5, C: 639, E: 130, F: 235, G: 135, H: 120, L: 67.5, N: 320, ØD: 97, ØM: 5.5 } },
}

describe('karsilastirOlcuOzeti', () => {
  it('teknikte yalnız A/B/C, çizimde bütün harflar: çizimin harf sırasıyla hepsi yazılır (prototip)', () => {
    const teknik = { size_a_mm: 210, size_b_mm: 294.5, size_c_mm: 639 }
    expect(karsilastirOlcuOzeti(teknik, CIZIM, 'VRT-17160', 'tr')).toBe('A 210 · B 294,5 · C 639 · ØD 97 · E 130 · F 235 · G 135 · H 120 · L 67,5 · ØM 5,5 · N 320 mm')
    expect(karsilastirOlcuOzeti(teknik, CIZIM, 'VRT-17160', 'en')).toBe('A 210 · B 294.5 · C 639 · ØD 97 · E 130 · F 235 · G 135 · H 120 · L 67.5 · ØM 5.5 · N 320 mm')
  })

  it('teknik ile çizim aynı harfte çelişirse teknik değer kazanır (mevcut davranış)', () => {
    expect(karsilastirOlcuOzeti({ size_a_mm: 210 }, { harf: ['A', 'B'], olcu: { 'VRT-1': { A: 159, B: 160 } } }, 'VRT-1', 'tr')).toBe('A 210 · B 160 mm')
  })

  it('çizimde olmayan teknik harf sona eklenir; ØD ile teknik size_d_mm aynı harf sayılır', () => {
    const cizim = { harf: ['A', 'ØD'], olcu: { 'VRT-1': { A: 1, ØD: 2 } } }
    expect(karsilastirOlcuOzeti({ size_d_mm: 5, size_z_mm: 9 }, cizim, 'VRT-1', 'tr')).toBe('A 1 · ØD 5 · Z 9 mm')
  })

  it('yalnız teknik ya da yalnız çizim: eski biçim; ikisi de yoksa ya da modelin kaydı yoksa null', () => {
    expect(karsilastirOlcuOzeti({ size_a_mm: 210, size_b_mm: 150 }, null, 'VRT-1', 'tr')).toBe('A 210 · B 150 mm')
    expect(karsilastirOlcuOzeti(null, { harf: ['A'], olcu: { 'VRT-1': { A: 159 } } }, 'VRT-1', 'tr')).toBe('A 159 mm')
    expect(karsilastirOlcuOzeti({}, { harf: ['A'], olcu: { 'VRT-1': { A: 159 } } }, 'VRT-2', 'tr')).toBeNull()
    expect(karsilastirOlcuOzeti({}, null, 'VRT-1', 'tr')).toBeNull()
  })
})
