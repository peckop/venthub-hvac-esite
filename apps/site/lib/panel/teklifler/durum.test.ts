import { describe, expect, it } from 'vitest'

import { CANLI_DURUMLAR, CANLI_KARSILIGI_OLMAYAN, durumAnahtari, durumAsamasi, durumCoz, durumSinifi, LISTE_DURUMLARI, UI_DURUMLARI } from './durum'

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

  it('rozet sınıfı: edilgen soluk, bekleyen ve tamamlanan vurgulu, taslak nesnel', () => {
    expect(durumSinifi('iptal')).toBe('soluk')
    expect(durumSinifi('kayip')).toBe('soluk')
    expect(durumSinifi('suresi_doldu')).toBe('soluk')
    expect(durumSinifi('gonderildi')).toBe('hukum')
    expect(durumSinifi('kabul')).toBe('hukum')
    expect(durumSinifi('taslak')).toBe('nesnel')
  })
})

/** Beş noktalı aşama zinciri (prototip teklifler-kalip.js:71): beklenen sayılar prototipteki harita sabitidir (koddan türetilmedi). */
describe('durumAsamasi (beş noktalı zincir)', () => {
  it.each([
    ['taslak', 1],
    ['onay_bekliyor', 2],
    ['gonderildi', 3],
    ['kabul', 4],
    ['kismi_siparis', 5],
    ['siparise_dondu', 5],
    ['kayip', 5],
    ['iptal', 5],
    // Prototipte haritada olmayan değer 1'e düşer (`|| 1`): süresi dolan, talep, iş emrine döndü, eski sürüm.
    ['suresi_doldu', 1],
    ['talep', 1],
    ['is_emrine_dondu', 1],
    ['eski_surum', 1],
  ] as const)('%s -> %i', (durum, dolu) => {
    expect(durumAsamasi(durum)).toEqual({ dolu, toplam: 5 })
  })

  it('her ekran durumu için dolu sayısı 1 ile 5 arasındadır', () => {
    for (const d of UI_DURUMLARI) {
      expect(durumAsamasi(d).dolu).toBeGreaterThanOrEqual(1)
      expect(durumAsamasi(d).dolu).toBeLessThanOrEqual(5)
    }
  })
})
