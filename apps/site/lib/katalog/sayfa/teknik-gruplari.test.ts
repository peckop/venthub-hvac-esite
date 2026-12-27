import { describe, expect, it } from 'vitest'
import { eslesmeyenAnahtarlar, teknikGruplariProtokol, teknikTuru } from './teknik-gruplari'
import teknikAlanlari from './teknik-alanlar.json'

describe('teknik tablo prototip gruplaması', () => {
  it('Ses gücü LwA satırı noise_lwa_db anahtarına bağlıdır (Katalog sözlük anahtarı); Lp satırından ayrıdır', () => {
    const satirlar = teknikGruplariProtokol(new Map([['noise_lwa_db', '48 dB(A)'], ['noise_lpa_3m_db', '31 dB(A)']]), 'duct-fans', 'tr')[0]?.satirlar
    expect(satirlar).toEqual([{ ad: 'Ses basıncı Lp', v: '31 dB(A)' }, { ad: 'Ses gücü LwA', v: '48 dB(A)' }])
  })

  it('tür: zincirdeki en derin kategori kodu sözlükte varsa o; yoksa null', () => {
    expect(teknikTuru(['konut', 'duct-fans'])).toBe('duct-fans')
    expect(teknikTuru(['duct-fans', 'bilinmeyen'])).toBe('duct-fans')
    expect(teknikTuru(['konut', 'bilinmeyen'])).toBeNull()
    expect(teknikTuru([])).toBeNull()
  })

  it('gruplar prototip sırasında (Performans, Elektrik, Boyut ve ağırlık, Çalışma koşulu), alanlar tür listesi sırasında', () => {
    const degerler = new Map([
      ['weight_kg', '3,8 kg'],
      ['ip_rating', 'IPX4'],
      ['max_absorbed_power_w', '27 W'],
      ['max_delivery_m3h', '260 m³/h'],
      ['max_static_pressure_pa', '147 Pa'],
      ['diameter_mm', '100 mm'],
      ['noise_level_db_a', '26,1 dB(A)'],
    ])
    const tr = teknikGruplariProtokol(degerler, 'duct-fans', 'tr')
    expect(tr.map((g) => g.ad)).toEqual(['Performans', 'Elektrik', 'Boyut ve ağırlık', 'Çalışma koşulu'])
    expect(tr[0]?.satirlar).toEqual([
      { ad: 'Debi', v: '260 m³/h' },
      { ad: 'Basınç', v: '147 Pa' },
      { ad: 'Ses basıncı Lp', v: '26,1 dB(A)' },
    ])
    expect(tr[1]?.satirlar).toEqual([{ ad: 'Güç', v: '27 W' }])
    expect(tr[2]?.satirlar.map((s) => s.ad)).toEqual(['Kanal çapı / ağız', 'Ağırlık'])
    expect(tr[3]?.satirlar).toEqual([{ ad: 'Koruma sınıfı', v: 'IPX4' }])
    expect(teknikGruplariProtokol(degerler, 'duct-fans', 'en').map((g) => g.ad)).toEqual(['Performance', 'Electrical', 'Size and weight', 'Operating conditions'])
  })

  it('Güç satırı önce rated_power_w (anma gücü), yoksa max_absorbed_power_w okur: kapak ve kartlarla aynı kural (URN-410: NIC-61090R 40 W, VRT-15262 250 W)', () => {
    const guc = (m: Map<string, string>) => teknikGruplariProtokol(m, 'duct-fans', 'tr').find((g) => g.kod === 'elektrik')?.satirlar.filter((s) => s.ad === 'Güç')
    expect(guc(new Map([['rated_power_w', '40 W'], ['max_absorbed_power_w', '55 W']]))).toEqual([{ ad: 'Güç', v: '40 W' }])
    expect(guc(new Map([['rated_power_w', '250 W'], ['max_absorbed_power_w', '310 W']]))).toEqual([{ ad: 'Güç', v: '250 W' }])
    expect(guc(new Map([['max_absorbed_power_w', '27 W']]))).toEqual([{ ad: 'Güç', v: '27 W' }])
    expect(guc(new Map([['rated_power_w', '40 W']]))).toEqual([{ ad: 'Güç', v: '40 W' }])
  })

  it('değeri olmayan alan ve grup çizilmez; basınç için max_pressure_pa yedeği çalışır', () => {
    const g = teknikGruplariProtokol(new Map([['max_pressure_pa', '147,1 Pa']]), 'duct-fans', 'tr')
    expect(g).toEqual([{ kod: 'performans', ad: 'Performans', satirlar: [{ ad: 'Basınç', v: '147,1 Pa' }] }])
    expect(teknikGruplariProtokol(new Map(), 'duct-fans', 'tr')).toEqual([])
  })

  it('tür listesinde olmayan alan çizilmez (nem alma cihazı kanal çapı göstermez)', () => {
    const g = teknikGruplariProtokol(new Map([['diameter_mm', '100 mm'], ['weight_kg', '9 kg']]), 'dehumidifiers', 'tr')
    expect(g.flatMap((x) => x.satirlar.map((s) => s.ad))).toEqual(['Ağırlık'])
  })

  it('eşleşmeyen anahtarlar bildirilir (sessizce düşmez)', () => {
    const kalan = eslesmeyenAnahtarlar(['max_delivery_m3h', 'wiring', 'max_pressure_pa', 'voltage_v', 'erp_compliant'], 'duct-fans')
    expect(kalan).toEqual(['wiring'])
  })

  it('Elektriksel koruma sınıfı: electrical_protection_class okunur, Yalıtım / ısıl sınıf satırı ayrı kalır; değer yoksa satır yok', () => {
    const g = teknikGruplariProtokol(new Map([['electrical_protection_class', 'Class I'], ['insulation_class', 'F']]), 'duct-fans', 'tr')
    expect(g[0]?.satirlar).toEqual([
      { ad: 'Yalıtım / ısıl sınıf', v: 'F' },
      { ad: 'Elektriksel koruma sınıfı', v: 'Class I' },
    ])
    const en = teknikGruplariProtokol(new Map([['electrical_protection_class', 'Class II']]), 'duct-fans', 'en')
    expect(en[0]?.satirlar).toEqual([{ ad: 'Electrical protection class', v: 'Class II' }])
    expect(teknikGruplariProtokol(new Map([['insulation_class', 'F']]), 'duct-fans', 'tr')[0]?.satirlar.map((s) => s.ad)).toEqual(['Yalıtım / ısıl sınıf'])
    expect(eslesmeyenAnahtarlar(['electrical_protection_class'], 'duct-fans')).toEqual([])
  })

  it('Besleme: gerilim ve (varsa) frekans birlikte; yalnız gerilim varsa yalnız o', () => {
    const iki = teknikGruplariProtokol(new Map([['voltage_v', '230 V'], ['frequency_hz', '50 Hz']]), 'duct-fans', 'tr')
    expect(iki).toEqual([{ kod: 'elektrik', ad: 'Elektrik', satirlar: [{ ad: 'Besleme', v: '230 V · 50 Hz' }] }])
    const tek = teknikGruplariProtokol(new Map([['voltage_v', '230 V']]), 'duct-fans', 'tr')
    expect(tek[0]?.satirlar).toEqual([{ ad: 'Besleme', v: '230 V' }])
  })

  it('URN-365: iki sıcaklık tek satır "Çalışma sıcaklığı: 40 °C (en yüksek 120 °C)"; SEC, motor ömrü ve frekans alt değeri eşleşmeyen sayılmaz', () => {
    const g = teknikGruplariProtokol(new Map([['max_operating_temperature_c', '120 °C'], ['max_ambient_temp_c', '40 °C'], ['sec_kwh_m2_yil', '-5,5 kWh/m²·yıl'], ['motor_life_h', '30.000 saat']]), 'duct-fans', 'tr')
    const ad = g.flatMap((x) => x.satirlar.map((s) => s.ad))
    expect(ad).toEqual(expect.arrayContaining(['SEC (ortalama iklim)', 'Çalışma sıcaklığı', 'Motor ömrü']))
    expect(ad).not.toContain('En yüksek çalışma sıcaklığı')
    expect(g.flatMap((x) => x.satirlar).find((s) => s.ad === 'Çalışma sıcaklığı')?.v).toBe('40 °C (en yüksek 120 °C)')
    expect(g.find((x) => x.kod === 'calisma')?.satirlar.map((s) => s.ad)).toEqual(['Çalışma sıcaklığı', 'Motor ömrü'])
    expect(eslesmeyenAnahtarlar(['frequency_alt_hz', 'sec_kwh_m2_yil', 'motor_life_h', 'max_operating_temperature_c', 'max_ambient_temp_c'], 'duct-fans')).toEqual([])
  })

  it('URN-365: sıcaklık değerleri eşitse tek değer; yalnız biri doluysa kendi satırı; EN niteliği "max"', () => {
    const satirlar = (m: Array<[string, string]>, dil: 'tr' | 'en' = 'tr') => teknikGruplariProtokol(new Map(m), 'duct-fans', dil).flatMap((x) => x.satirlar)
    expect(satirlar([['max_operating_temperature_c', '80 °C'], ['max_ambient_temp_c', '80 °C']]).filter((s) => s.v.includes('°C'))).toEqual([{ ad: 'Çalışma sıcaklığı', v: '80 °C' }])
    expect(satirlar([['max_operating_temperature_c', '120 °C']])).toEqual([{ ad: 'En yüksek çalışma sıcaklığı', v: '120 °C' }])
    expect(satirlar([['max_ambient_temp_c', '40 °C']])).toEqual([{ ad: 'Çalışma sıcaklığı', v: '40 °C' }])
    expect(satirlar([['max_operating_temperature_c', '120 °C'], ['max_ambient_temp_c', '80 °C']], 'en')[0]?.v).toBe('80 °C (max 120 °C)')
  })

  describe('OPS-832 paket anahtarları: satırı olmayan tür kalmaz (URN-339)', () => {
    const turler = teknikAlanlari.tur as Record<string, string[]>
    const alanlar = teknikAlanlari.alanlar as Record<string, { db?: string[]; dbEs?: string[] }>
    const alanOf = (anahtar: string): string[] =>
      Object.entries(alanlar).filter(([, a]) => [...(a.db ?? []), ...(a.dbEs ?? [])].includes(anahtar)).map(([ad]) => ad)

    it('paketteki her anahtarın sözlükte bir alanı var', () => {
      for (const anahtar of ['electrical_protection_class', 'max_operating_temperature_c', 'frequency_hz', 'voltage_v', 'phase', 'motor_poles', 'blade_diameter_mm', 'ip_rating']) {
        expect(alanOf(anahtar), anahtar).not.toEqual([])
      }
    })

    it('Elektriksel koruma sınıfı: merkezi/tek oda ısı geri kazanım ve iki hava perdesi türünde satır var', () => {
      for (const tur of ['single-room-hrv', 'ducted-central-hrv', 'unheated-air-curtains', 'electric-heated-air-curtains']) {
        expect(turler[tur], tur).toContain('elkoruma')
      }
    })

    it('IP sınıfı satırı olan her tür Elektriksel koruma sınıfını da gösterir (KATALOG verisi olmayan türler açıkça sayılı)', () => {
      const VERI_YOK = ['industrial-ceiling-fans', 'electric-duct-heaters', 'frequency-converters', 'speed-controllers']
      const eksik = Object.entries(turler).filter(([tur, a]) => a.includes('ip') && !a.includes('elkoruma') && !VERI_YOK.includes(tur)).map(([tur]) => tur)
      expect(eksik).toEqual([])
    })

    it('Kutup sayısı: devir satırının hemen yanında; değer yoksa satır yok; motor_poles artık eşleşmeyen sayılmaz', () => {
      const g = teknikGruplariProtokol(new Map([['rpm_max', '2.800 d/dk'], ['motor_poles', '4']]), 'duct-fans', 'tr')
      expect(g[0]?.satirlar).toEqual([{ ad: 'Devir', v: '2.800 d/dk' }])
      expect(g.find((x) => x.kod === 'elektrik')?.satirlar).toEqual([{ ad: 'Kutup sayısı', v: '4' }])
      expect(teknikGruplariProtokol(new Map([['motor_poles', '2']]), 'duct-fans', 'en')[0]?.satirlar).toEqual([{ ad: 'Poles', v: '2' }])
      expect(teknikGruplariProtokol(new Map([['rpm_max', '1']]), 'duct-fans', 'tr').flatMap((x) => x.satirlar.map((s) => s.ad))).toEqual(['Devir'])
      expect(eslesmeyenAnahtarlar(['motor_poles'], 'duct-fans')).toEqual([])
    })

    it('URN-361: kıyas tüm alanları gezer; türün listesinde olmayan Gerilim ve Filtre satırı değer varken gelir, sözlük sırasıyla', () => {
      const veri = new Map([['voltage_v', '230 V'], ['frequency_hz', '50 Hz'], ['filter_classes', 'G2'], ['insulation_class', 'F']])
      const adlar = (g: ReturnType<typeof teknikGruplariProtokol>) => g.flatMap((x) => x.satirlar.map((s) => s.ad))
      expect(adlar(teknikGruplariProtokol(veri, 'bathroom-toilet-fans', 'tr'))).not.toContain('Filtre')
      const tum = adlar(teknikGruplariProtokol(veri, 'bathroom-toilet-fans', 'tr', true))
      // URN-405 (OPS: prototip Karsilastir.dc.html:82-85 kazanır): kıyasta (tüm alanlar) Besleme satırı çizilir; besleme değeri olan modelde Gerilim satırı yazılmaz (kesişim 0); frekans Diğer'e düşmez.
      expect(tum).toEqual(['Besleme', 'Yalıtım / ısıl sınıf', 'Filtre'])
      expect(eslesmeyenAnahtarlar(['frequency_hz'], 'bathroom-toilet-fans', true)).toEqual([])
      expect(eslesmeyenAnahtarlar(['filter_classes', 'voltage_v'], 'bathroom-toilet-fans', true)).toEqual([])
    })

    it('Sıcaklık satırı olan her türde "En yüksek çalışma sıcaklığı" da var', () => {
      const eksik = Object.entries(turler).filter(([, a]) => a.includes('sicaklik') && !a.includes('enyuksek_calisma_sicakligi')).map(([tur]) => tur)
      expect(eksik).toEqual([])
    })
  })
})
