import { describe, expect, it } from 'vitest'

import { adBicim, KOD_PARCALARI } from './ad-bicim'

// Beklenenler prototipin çıktısıdır (katalog.js `kart()`, 20 Aralık); tek fark: kod parçaları küçültülmez.
describe('adBicim (prototip harf düzeni)', () => {
  it('büyük yazılmış sözcük başlık biçimine döner, seri sözcüğü ve rakamlı sözcük korunur', () => {
    expect(adBicim('Vortice K RANGE ANGOL K', 'tr')).toBe('Vortice K Range ANGOL K')
    expect(adBicim('Vortice PUNTO M 100/4” temel', 'tr')).toBe('Vortice Punto M 100/4” temel')
    expect(adBicim('Vortice HEATMASTER F400 315 T4 0,25kW', 'tr')).toBe('Vortice Heatmaster F400 315 T4 0,25kW')
    expect(adBicim('VORT QBK SAL KC EVO 315 M4 0,25kW', 'tr')).toBe('VORT QBK SAL KC Evo 315 M4 0,25kW')
  })

  it('Türkçe sözcük Türkçe kuralla, Latin sözcük noktasız ı üretmeden küçülür', () => {
    expect(adBicim('750 ISI GERİ KAZANIM CİHAZI', 'tr')).toBe('750 Isı Geri Kazanım Cihazı')
    expect(adBicim('SLIMROOF', 'tr')).toBe('Slimroof')
  })

  it('kod parçaları kaynakta nasılsa öyle kalır', () => {
    for (const kod of KOD_PARCALARI) expect(adBicim(`EVO ${kod} 315`, 'tr')).toBe(`Evo ${kod} 315`)
  })

  it('kısaltma ve marka adı korunur', () => {
    expect(adBicim('AVENS 5 A HIZ ANAHTARI ATEX', 'tr')).toBe('AVENS 5 A Hız Anahtarı ATEX')
  })
})
