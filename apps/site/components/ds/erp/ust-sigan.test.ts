import { describe, expect, it } from 'vitest'
import { ustSigan } from './ModuleShell'

describe('ustSigan: üst menü taşması → Diğer ▾ (TSR-285 düzeltme)', () => {
  it('hepsi sığıyorsa kesme yok (999); sınırda 1 px hoşgörü', () => {
    expect(ustSigan([100, 100, 100], 300)).toBe(999)
    expect(ustSigan([100, 100, 101], 300)).toBe(999)
    expect(ustSigan([100, 100, 102], 300)).toBe(1)
  })

  it('sığmıyorsa Diğer ▾ için 110 px ayrılır ve baştan sığan öğe sayısı döner', () => {
    // Ölçüm: şerit 916 px; altı düz öğe 480 + Satış ▾ 96 = 576, sonraki gruplar 100 px'er: 916 - 110 = 806 → 576 + 2 grup (776) sığar, üçüncüsü (876) sığmaz.
    const w = [80, 80, 80, 80, 80, 80, 96, 100, 100, 100, 100, 100, 100]
    expect(ustSigan(w, 916)).toBe(9)
  })

  it('canlı ölçüm: içerik 1107, şerit 931 → kesme var, son gruplar Diğer ▾ altına girer', () => {
    const w = Array.from({ length: 14 }, () => 1107 / 14)
    const k = ustSigan(w, 931)
    expect(k).toBeLessThan(w.length)
    expect(k).toBeGreaterThan(0)
  })

  it('hiçbiri sığmıyorsa 0, boş listede 999', () => {
    expect(ustSigan([500, 500], 300)).toBe(0)
    expect(ustSigan([], 300)).toBe(999)
  })
})
