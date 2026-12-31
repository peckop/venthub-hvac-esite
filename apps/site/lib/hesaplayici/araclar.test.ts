// @vitest-environment node
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { rotaAdresi } from '@/lib/rota/cozucu'
import { ACIK_ARACLAR, ARAC_KAYITLARI, IHTIYAC_SIRASI, aracKaydi, ihtiyacSatirlari, type HesaplaAraci } from './araclar'

/** TSR-331, HS3-2, HS3-48, HS3-49, HS3-80: tek araç kaydı; kapalı araç hiçbir yerde bağlantı olamaz. */
describe('araç kaydı', () => {
  it('her açık kayıt için TR ve EN adres var ve sayfa klasörü (hesapla/[arac]) durur', () => {
    const sayfa = path.join(import.meta.dirname, '../../app/[lang]/(vitrin)/hesapla/[arac]/page.tsx')
    expect(existsSync(sayfa)).toBe(true)
    expect(ACIK_ARACLAR.map((a) => a.kimlik)).toEqual(['fan', 'perde', 'jet', 'otopark'])
    for (const a of ACIK_ARACLAR) {
      expect(rotaAdresi('sabit', a.adresKimligi, 'tr'), `${a.kimlik} tr`).not.toBeNull()
      expect(rotaAdresi('sabit', a.adresKimligi, 'en'), `${a.kimlik} en`).not.toBeNull()
    }
  })

  it('kesin adresler (OPS-1001)', () => {
    expect(rotaAdresi('sabit', 'hesapla-fan', 'tr')).toBe('/tr/hesapla/oda-icin-fan')
    expect(rotaAdresi('sabit', 'hesapla-fan', 'en')).toBe('/en/calculate/room-fan')
    expect(rotaAdresi('sabit', 'hesapla-perde', 'tr')).toBe('/tr/hesapla/hava-perdesi')
    expect(rotaAdresi('sabit', 'hesapla-perde', 'en')).toBe('/en/calculate/air-curtain')
    expect(rotaAdresi('sabit', 'hesapla-jet', 'tr')).toBe('/tr/hesapla/jet-fan')
    expect(rotaAdresi('sabit', 'hesapla-jet', 'en')).toBe('/en/calculate/jet-fan')
    expect(rotaAdresi('sabit', 'hesapla-otopark', 'tr')).toBe('/tr/hesapla/otopark')
    expect(rotaAdresi('sabit', 'hesapla-otopark', 'en')).toBe('/en/calculate/car-park')
    expect(rotaAdresi('sabit', 'hesapla', 'tr')).toBe('/tr/hesapla')
    expect(rotaAdresi('sabit', 'hesapla', 'en')).toBe('/en/calculate')
  })

  it('kapalı araçta adres kimliği yoktur', () => {
    for (const a of ARAC_KAYITLARI.filter((x) => !x.acik)) expect(a.adresKimligi, a.kimlik).toBeNull()
  })

  it('kart başına satırlar örnekteki gibi; 4 açık, 6 "Hazırlanıyor" (HS3-48)', () => {
    const ad = (k: (typeof IHTIYAC_SIRASI)[number]) => ihtiyacSatirlari(k).map((a) => `${a.kimlik}:${a.acik ? 'acik' : 'hz'}`)
    expect(ad('oda')).toEqual(['fan:acik', 'hrv:hz', 'siginak:hz'])
    expect(ad('otopark')).toEqual(['otopark:acik', 'jet:acik', 'cokkat:hz'])
    expect(ad('kapi')).toEqual(['perde:acik'])
    expect(ad('isi')).toEqual(['isitici:hz', 'nem:hz'])
    expect(ad('end')).toEqual(['davlumbaz:hz'])
    expect(ARAC_KAYITLARI.filter((a) => !a.acik)).toHaveLength(6)
    expect(ARAC_KAYITLARI.filter((a) => a.acik)).toHaveLength(4)
  })

  it('açık araçların sırası sabit; kayıtsız araçta aracKaydi fırlatır', () => {
    expect(ACIK_ARACLAR.map((a) => a.kimlik)).toEqual(['fan', 'perde', 'jet', 'otopark'])
    expect(aracKaydi('jet').ad).toBe('jf.baslik')
    expect(() => aracKaydi('hrv' as HesaplaAraci)).toThrow()
  })
})
