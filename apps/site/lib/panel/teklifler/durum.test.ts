import { describe, expect, it } from 'vitest'

import { CANLI_DURUMLAR, CANLI_KARSILIGI_OLMAYAN, durumAnahtari, durumCoz, durumRozetAdi, durumSinifi, LISTE_DURUMLARI, UI_DURUMLARI } from './durum'

/** Durum eşlemesi (şartname C): canlı CHECK 9 değer; beklenen eşleşmeler şartname tablosundan YAZILMIŞ sabitlerdir (koddan türetilmedi). */
describe('durumCoz', () => {
  it.each([
    ['requested', 'talep'],
    ['draft', 'taslak'],
    ['quoted', 'gonderildi'],
    ['accepted', 'kabul'],
    ['converted', 'siparise_dondu'],
    ['rejected', 'kayip'],
    ['cancelled', 'iptal'],
    ['expired', 'suresi_doldu'],
    ['superseded', 'eski_surum'],
  ])('%s -> %s', (canli, ui) => {
    expect(durumCoz(canli)).toBe(ui)
  })

  it('canlı CHECK değerlerinin hepsi bir ekran durumuna eşlenir (9 değer)', () => {
    expect(CANLI_DURUMLAR).toHaveLength(9)
    for (const d of CANLI_DURUMLAR) expect(durumCoz(d)).not.toBeNull()
  })

  it('tanınmayan, prototip-yalnız ve boş değer null (onay_bekliyor canlıdan GELMEZ)', () => {
    for (const x of ['onay_bekliyor', 'kismi_siparis', 'is_emrine_dondu', 'taslak', '', 'DRAFT', 'constructor', null, 3, undefined]) expect(durumCoz(x)).toBeNull()
  })

  it('canlıda karşılığı olmayan üç durum hiçbir canlı değere eşlenmez', () => {
    const eslenen = new Set(CANLI_DURUMLAR.map((d) => durumCoz(d)))
    expect([...CANLI_KARSILIGI_OLMAYAN].sort()).toEqual(['is_emrine_dondu', 'kismi_siparis', 'onay_bekliyor'])
    for (const d of CANLI_KARSILIGI_OLMAYAN) expect(eslenen.has(d)).toBe(false)
  })
})

describe('durum yardımcıları', () => {
  it('liste durumları 11 (eski sürüm hariç) ve sözlük anahtarı bl.d-*', () => {
    expect(UI_DURUMLARI).toHaveLength(12)
    expect(LISTE_DURUMLARI).toHaveLength(11)
    expect(LISTE_DURUMLARI).not.toContain('eski_surum')
    expect(durumAnahtari('kayip')).toBe('bl.d-kayip')
  })

  // Prototip belge.js `durumAd` (DURUM_AILE.tamam + '✓ '): yalnız tamamlanan durumların rozet adı onay işaretiyle başlar; elle yazılmış sabit liste.
  it('rozet adı: yalnız kabul, kısmen siparişte, siparişe döndü ve iş emrine döndü durumlarında başta "✓ " (öteki 8 durum düz ad)', () => {
    const M = (a: string): string => `[${a}]`
    const isaretli: Record<string, boolean> = {
      talep: false,
      taslak: false,
      onay_bekliyor: false,
      gonderildi: false,
      kabul: true,
      kismi_siparis: true,
      is_emrine_dondu: true,
      siparise_dondu: true,
      kayip: false,
      iptal: false,
      suresi_doldu: false,
      eski_surum: false,
    }
    expect(Object.keys(isaretli).sort()).toEqual([...UI_DURUMLARI].sort())
    for (const d of UI_DURUMLARI) expect(durumRozetAdi(d, M), d).toBe(`${isaretli[d] === true ? '✓ ' : ''}${M(durumAnahtari(d))}`)
    expect(durumRozetAdi('kabul', M)).toBe('✓ [bl.d-kabul]')
  })

  it('rozet sınıfı: edilgen soluk, bekleyen ve tamamlanan vurgulu, taslak nesnel', () => {
    expect(durumSinifi('iptal')).toBe('soluk')
    expect(durumSinifi('kayip')).toBe('soluk')
    expect(durumSinifi('suresi_doldu')).toBe('soluk')
    expect(durumSinifi('gonderildi')).toBe('hukum')
    expect(durumSinifi('kabul')).toBe('hukum')
    expect(durumSinifi('taslak')).toBe('nesnel')
  })
})
