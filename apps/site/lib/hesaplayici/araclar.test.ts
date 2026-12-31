// @vitest-environment node
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { rotaAdresi } from '@/lib/rota/cozucu'
import { ACIK_ARACLAR, ARAC_KAYITLARI, IHTIYAC_SIRASI, SEKME_SIRASI, aracKaydi, ihtiyacSatirlari, type HesaplaAraci } from './araclar'

/** TSR-331, HS3-2, HS3-48, HS3-49, HS3-80: tek araç kaydı; kapalı araç hiçbir yerde bağlantı olamaz. */
describe('araç kaydı', () => {
  it('her açık kayıt için TR ve EN adres var ve sayfa klasörü (hesapla/[arac]) durur', () => {
    const sayfa = path.join(import.meta.dirname, '../../app/[lang]/(vitrin)/hesapla/[arac]/page.tsx')
    expect(existsSync(sayfa)).toBe(true)
    expect(ACIK_ARACLAR.map((a) => a.kimlik)).toEqual(['fan', 'perde', 'jet'])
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
    expect(rotaAdresi('sabit', 'hesapla', 'tr')).toBe('/tr/hesapla')
    expect(rotaAdresi('sabit', 'hesapla', 'en')).toBe('/en/calculate')
  })

  it('kapalı araç (otopark) için rota kaydı YOK: adres, bağlantı ve site haritası çıkmaz', () => {
    const otopark = ARAC_KAYITLARI.find((a) => a.kimlik === 'otopark')
    expect(otopark?.acik).toBe(false)
    expect(rotaAdresi('sabit', 'hesapla-otopark', 'tr')).toBeNull()
    expect(rotaAdresi('sabit', 'hesapla-otopark', 'en')).toBeNull()
    expect(ACIK_ARACLAR.some((a) => (a.kimlik as string) === 'otopark')).toBe(false)
    for (const a of ARAC_KAYITLARI.filter((x) => !x.acik && x.kimlik !== 'otopark')) expect(a.adresKimligi, a.kimlik).toBeNull()
  })

  it('kart başına satırlar örnekteki gibi; 3 açık, 7 "Hazırlanıyor" (HS3-48)', () => {
    const ad = (k: (typeof IHTIYAC_SIRASI)[number]) => ihtiyacSatirlari(k).map((a) => `${a.kimlik}:${a.acik ? 'acik' : 'hz'}`)
    expect(ad('oda')).toEqual(['fan:acik', 'hrv:hz', 'siginak:hz'])
    expect(ad('otopark')).toEqual(['otopark:hz', 'jet:acik', 'cokkat:hz'])
    expect(ad('kapi')).toEqual(['perde:acik'])
    expect(ad('isi')).toEqual(['isitici:hz', 'nem:hz'])
    expect(ad('end')).toEqual(['davlumbaz:hz'])
    expect(ARAC_KAYITLARI.filter((a) => !a.acik)).toHaveLength(7)
    expect(ARAC_KAYITLARI.filter((a) => a.acik)).toHaveLength(3)
  })

  it('sekme sırası bugünkü gibi; kayıtsız araçta aracKaydi fırlatır', () => {
    expect(SEKME_SIRASI).toEqual(['fan', 'perde', 'jet'])
    expect(aracKaydi('jet').ad).toBe('jf.baslik')
    expect(() => aracKaydi('otopark' as HesaplaAraci)).toThrow()
  })
})
