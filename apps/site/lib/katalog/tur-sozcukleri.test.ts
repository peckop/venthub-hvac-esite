import { describe, expect, it } from 'vitest'

import { turYaziyor } from './tur-sozcukleri'

describe('turYaziyor', () => {
  it('türü adında geçen seri: kategori eklenmez', () => {
    expect(turYaziyor('Vortice VORT HR Isı Geri Kazanım', 'tr')).toBe(true)
    expect(turYaziyor('Casals NIMUS Santrifüj FANLAR', 'tr')).toBe(true)
    expect(turYaziyor('AVenS BVU-LS Kurşun Seperatör', 'tr')).toBe(true)
    expect(turYaziyor('Danfoss VLT HVAC Drive FC 102', 'en')).toBe(true)
  })

  it('adı yalnız marka ve seri olan: kategori eklenir', () => {
    for (const ad of ['Vortice Punto', 'SEAT', 'Vortice VORT Mono', 'AVenS QE-B Kasa']) expect(turYaziyor(ad, 'tr'), ad).toBe(false)
    expect(turYaziyor('Vortice Punto', 'en')).toBe(false)
  })
})
