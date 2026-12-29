import { describe, expect, it } from 'vitest'

import type { KartSozlugu } from './kart-sozluk'
import { turDisiAnahtarlar, turGruplari, yeniTeknikAlanlari } from './teknik-tur'

const alan = (anahtar: string, grup: string, birim: string | null = null) => ({ anahtar, etiketTr: anahtar, etiketEn: null, birim, grup, sira: 1 })
/** `duct-fans` alanlarının `db` listesindeki ilk anahtarlar sözlükte VAR (tek `db` anahtarı olmayan besleme ve olcu için karşılık yok). */
const SOZLUK: KartSozlugu = {
  alanlar: [
    alan('noise_lwa_db', 'performans', 'dB(A)'), alan('motor_life_h', 'calisma', 'saat'), alan('sec_kwh_m2_yil', 'elektrik', 'kWh/m²·yıl'),
    alan('max_delivery_m3h', 'performans', 'm³/h'),alan('max_static_pressure_pa', 'performans', 'Pa'), alan('noise_lpa_3m_db', 'performans', 'dB(A)'), alan('rpm_max', 'performans', 'd/dk'),
    alan('max_absorbed_power_w', 'elektrik', 'W'), alan('absorbed_current_a', 'elektrik', 'A'), alan('phase', 'elektrik'), alan('motor_type', 'elektrik'), alan('number_of_speeds', 'elektrik'),
    alan('diameter_mm', 'boyut', 'mm'), alan('weight_kg', 'boyut', 'kg'), alan('max_operating_temperature_c', 'calisma', '°C'), alan('ip_rating', 'calisma'), alan('insulation_class', 'calisma'),
  ],
  gruplar: [],
}
const DOLU = new Set(['max_delivery_m3h', 'max_static_pressure_pa', 'diameter_mm', 'ip_rating'])
const hepsi = (g: NonNullable<ReturnType<typeof turGruplari>>) => g.flatMap((x) => x.satirlar)

describe('turGruplari (URN-425)', () => {
  it('duct-fans: prototipin 19 alanı dört grupta, boş olanlar dahil; dolu anahtarlar sözlük eşlemesinden', () => {
    const g = turGruplari('duct-fans', DOLU, SOZLUK, 'tr', ['max_delivery_m3h', 'max_static_pressure_pa', 'noise_lpa_3m_db'])
    expect(g).not.toBeNull()
    expect(g?.map((x) => x.kod)).toEqual(['performans', 'elektrik', 'boyut', 'calisma'])
    const s = hepsi(g ?? [])
    expect(s).toHaveLength(19)
    expect(s.filter((x) => x.dolu).map((x) => x.id)).toEqual(['debi', 'basinc', 'cap', 'ip'])
    expect(s.find((x) => x.id === 'debi')).toMatchObject({ ad: 'Debi', anahtar: 'max_delivery_m3h', birim: 'm³/h', listede: true })
  })

  it('"listede görünür" yalnız türün liste sütunlarındaki alanlarda; sütun listesi yoksa prototipin varsayılanı (debi, basınç, ses)', () => {
    const s = hepsi(turGruplari('duct-fans', DOLU, SOZLUK, 'tr', null) ?? [])
    expect(s.filter((x) => x.listede).map((x) => x.id)).toEqual(['debi', 'basinc', 'ses'])
    const t = hepsi(turGruplari('duct-fans', DOLU, SOZLUK, 'tr', ['rpm_max']) ?? [])
    expect(t.filter((x) => x.listede).map((x) => x.id)).toEqual(['devir'])
  })

  it('veritabanı karşılığı (sözlükte anahtar) olmayan alan için anahtar UYDURULMAZ: anahtar null, girdi kapalı kalır', () => {
    const s = hepsi(turGruplari('duct-fans', DOLU, SOZLUK, 'tr', null) ?? [])
    for (const id of ['besleme', 'olcu']) expect(s.find((x) => x.id === id)?.anahtar, id).toBeNull()
    expect(['sesLw', 'omur', 'sec'].map((id) => s.find((x) => x.id === id)?.anahtar)).toEqual(['noise_lwa_db', 'motor_life_h', 'sec_kwh_m2_yil'])
    // Sözlükte olmayan db anahtarı: tüm sözlük boşken hiçbir alanın anahtarı olmaz (dolu olanlar hariç).
    const bos = hepsi(turGruplari('duct-fans', new Set(), { alanlar: [], gruplar: [] }, 'tr', null) ?? [])
    expect(bos.every((x) => x.anahtar === null)).toBe(true)
  })

  it('site eki alanlar (prototip listesinde yok) yalnız üründe DOLUYSA çizilir', () => {
    const yok = hepsi(turGruplari('duct-fans', DOLU, SOZLUK, 'tr', null) ?? []).map((x) => x.id)
    for (const id of ['sesGovde', 'kutup', 'enyuksek_calisma_sicakligi', 'elkoruma', 'erp', 'higrostat', 'zamanlayici']) expect(yok, id).not.toContain(id)
    const ek = hepsi(turGruplari('duct-fans', new Set([...DOLU, 'erp_class']), { ...SOZLUK, alanlar: [...SOZLUK.alanlar, alan('erp_class', 'elektrik')] }, 'tr', null) ?? []).map((x) => x.id)
    expect(ek.length).toBeGreaterThanOrEqual(19)
  })

  it('tür bilinmiyorsa ya da yoksa null (eski sözlük gruplaması)', () => {
    expect(turGruplari(null, DOLU, SOZLUK, 'tr', null)).toBeNull()
    expect(turGruplari('bilinmeyen-tur', DOLU, SOZLUK, 'tr', null)).toBeNull()
  })

  it('türe girmeyen dolu anahtarlar turDisiAnahtarlar ile ayrılır (veri kaybolmaz)', () => {
    const g = turGruplari('duct-fans', new Set([...DOLU, 'ozel_x']), SOZLUK, 'tr', null) ?? []
    expect(turDisiAnahtarlar(g, ['max_delivery_m3h', 'ozel_x'])).toEqual(['ozel_x'])
  })

  it('yeniTeknikAlanlari: yalnız anahtarı olan BOŞ satırlar; sayı alanı birimiyle, metin alanı metin olarak', () => {
    const yeni = yeniTeknikAlanlari(turGruplari('duct-fans', DOLU, SOZLUK, 'tr', null) ?? [])
    expect(yeni.max_absorbed_power_w).toEqual({ tur: 'sayi-birim', birim: 'W' })
    expect(yeni.insulation_class).toEqual({ tur: 'metin', birim: null })
    expect(yeni.max_delivery_m3h).toBeUndefined() // dolu
    expect(Object.keys(yeni)).toContain('noise_lwa_db')
    expect(Object.keys(yeni)).not.toContain('besleme')
  })
})
