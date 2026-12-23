import { describe, expect, it } from 'vitest'
import { eslesmeyenAnahtarlar, teknikTuru } from './teknik-gruplari'
import teknikAlanlari from './teknik-alanlar.json'
import canli from './teknik-anahtar-turleri.json'

/**
 * Teknik anahtar kapsam bekçisi (URN-339 madde 12, OPS-832): canlıya yazılan her teknik anahtar, değer taşıyan her türün listesinde ya bir satıra
 * bağlıdır ya da aşağıdaki tablolarda adıyla sayılıdır. Bu sınıf hata (değer var, satır yok) bir daha ölçümle değil testle yakalanır.
 *
 * Fixture `teknik-anahtar-turleri.json`: üretim yukarıdaki SELECT (dosyanın `_uretim` alanında), tarih 23 Aralık 2026; canlı veri değişince yenilenir.
 * Yeni bir (tür, anahtar) çifti çıkarsa bu test kırmızı olur: ya türün listesine alan eklenir, ya da anahtar bir tabloya gerekçesiyle yazılır.
 */

const TURLER: Readonly<Record<string, readonly string[]>> = canli.turler

/** Gerekçeli istisna: satırı ürün sayfası teknik tablosunda OLMAMASI doğru; gerekçe başka bir yüzeyde karşılandığını söyler. */
const ISTISNA: Readonly<Record<string, string>> = {
  pq_curve: 'P-Q eğrisi: nesne değer, tabloya girmez (tabloyaGirer); eğri grafiği ayrı bölümde',
  pq_curve_kaynak: 'P-Q eğrisinin kaynak etiketi: eğri bölümünün dipnotu',
  pq_curve_kaynak_ref: 'P-Q eğrisinin kaynak atfı: eğri bölümünün dipnotu',
  discharge_velocity_curve: 'Hava perdesi çıkış hızı eğrisi: nesne değer, eğri bölümünde',
  thermal_efficiency_curve: 'Isıl verim eğrisi: nesne değer, eğri bölümünde',
  size_a_mm: 'Ölçü A: ayrı "Ölçüler" bölümünde (olcu alanı tablodan düşer, teknik-gruplari.ts)',
  size_b_mm: 'Ölçü B: aynı',
  size_c_mm: 'Ölçü C: aynı',
  size_d_mm: 'Ölçü D: aynı',
  max_voltage_v: 'Gerilim aralığı: voltage_v yoksa teknikDegerleri onu voltage_v satırına ("220–240 V") katlar (gerilim-araligi.ts)',
  min_voltage_v: 'Gerilim aralığı: voltage_v yoksa teknikDegerleri onu voltage_v satırına ("220–240 V") katlar (gerilim-araligi.ts)',
}

/**
 * KARAR BEKLEYEN: değer canlıda var, tablo satırı yok, ve bunun doğru olup olmadığına URUN karar vermedi (OPS'a raporlandı, 23 Aralık 2026).
 * Bu bir istisna DEĞİL borçtur: bir anahtar kapsanınca (alan eklenince) buradan SİLİNMELİ (aşağıdaki "bayat" testi zorlar); yeni anahtar buraya sessizce eklenmez.
 */
const KARAR_BEKLEYEN: Readonly<Record<string, string>> = {
  erp_compliant: 'ErP uyumu: karşılaştır "Diğer özellikler"inde görünür, ürün sayfası tablosunda satır yok; prototipte yok',
  has_humidistat: 'Nem sensörü varlığı: sensör/özellik rozeti mi tablo satırı mı karar yok',
  has_timer: 'Zamanlayıcı varlığı: aynı',
  has_bypass: 'Bypass varlığı: aynı',
  co2_sensor: 'Sensör alanları karşılaştırmada "ayrı ele alınır"; ürün sayfasında karşılığı karar bekler',
  pm10_sensor: 'sensör, aynı',
  pm2_5_sensor: 'sensör, aynı',
  relative_humidity_sensor: 'sensör, aynı',
  temp_sensor: 'sensör, aynı',
  voc_sensor: 'sensör, aynı',
  atex_marking: 'ATEX işareti: yalnız atex-fans türünde "atex" alanı var; asit dayanımlı fanda veri var, satır yok',
  atex_zone: 'ATEX bölgesi: aynı',
  wiring: 'Bağlantı şeması: alan sözlükte yok',
  max_total_pressure_pa: 'Toplam basınç: basinc alanı statik basıncı okur, toplam ayrı büyüklük (alan yok)',
  permissible_motor_power_w: 'Müsaade edilen motor gücü: motorGucu alanı yalnız frekans konvertörlerinde listelenmiş',
  noise_lpa_3m_casing_db: 'Gövde ses basıncı: ses satırı yalnız noise_lpa_3m_db / noise_level_db_a okur',
  discharge_type: 'Atış tipi: alan sözlükte yok',
  blade_diameter_mm: 'Pervane çapı: pervane alanı yalnız endüstriyel tavan fanlarında listelenmiş',
  min_operating_temperature_c: 'En düşük çalışma sıcaklığı: alan sözlükte yok',
  refrigerant_type: 'Soğutucu akışkan: alan sözlükte yok',
  connection_height_mm: 'Bağlantı ölçüsü: ölçü bölümü yalnız size_a/b/c/d_mm okur',
  connection_width_mm: 'aynı',
  height_mm: 'Ünite boyutu: ölçü bölümü yalnız size_a/b/c/d_mm okur',
  length_mm: 'aynı',
  width_mm: 'aynı',
  optional_heater_power_w: 'Opsiyonel ısıtıcı gücü: alan sözlükte yok',
  motor_type: 'Motor tipi: motor alanı ısı geri kazanım ve hava perdesi listelerinde yok',
  rpm_max: 'Devir: devir alanı ısı geri kazanım ve hava perdesi listelerinde yok',
  airflow_speed_min_ms: 'En düşük hava hızı: havaHizi alanı yalnız en yüksek değeri okur',
  drive_code: 'Sürücü kodu: alan sözlükte yok',
  enclosure_class: 'Muhafaza sınıfı: alan sözlükte yok',
  enclosure_size: 'Muhafaza boyutu: alan sözlükte yok',
  rated_power_w: 'Konvertör anma gücü: guc alanı frekans konvertörü listesinde yok',
  number_of_blades: 'Kanat sayısı: alan sözlükte yok',
  reversible: 'Ters yön: alan sözlükte yok',
}

/** Sözlükte türü olmayan tür (jet-fans) eski veritabanı gruplamasına düşer (teknikTuru null): tüm alanlar zaten tabloda, bekçi kapsamı dışı. */
const sozlukteTurler = Object.entries(TURLER).filter(([tur]) => teknikTuru([tur]) !== null)

/** [tür, anahtar] çiftleri: satıra bağlı olmayanlar (istisna ve karar bekleyen DAHİL). */
const kapsanmayan = sozlukteTurler.flatMap(([tur, anahtarlar]) => eslesmeyenAnahtarlar(anahtarlar, tur).map((a): [string, string] => [tur, a]))

describe('teknik anahtar kapsam bekçisi (canlı anahtar → tür listesi satırı)', () => {
  it('fixture: 25 tür, hepsi sözlükte (tek fark jet-fans), her tür en az bir anahtar taşır', () => {
    expect(Object.keys(TURLER)).toHaveLength(25)
    expect(Object.keys(TURLER).filter((t) => teknikTuru([t]) === null)).toEqual(['jet-fans'])
    for (const [tur, anahtarlar] of Object.entries(TURLER)) {
      expect(anahtarlar.length, tur).toBeGreaterThan(0)
      expect([...anahtarlar].sort(), tur).toEqual([...anahtarlar])
    }
  })

  it('her (tür, anahtar) ya bir satıra bağlıdır ya gerekçeli istisnadır ya da adıyla karar bekleyendir; çıkan YENİ çift listelenir', () => {
    const yeni = kapsanmayan.filter(([, a]) => !(a in ISTISNA) && !(a in KARAR_BEKLEYEN)).map(([t, a]) => `${t}: ${a}`)
    expect(yeni).toEqual([])
  })

  it('bayat kayıt yok: istisna ve karar bekleyen tabloların her anahtarı en az bir türde GERÇEKTEN kapsanmıyor (kapsanan anahtar tablodan silinir)', () => {
    const kapsanmayanAnahtarlar = new Set(kapsanmayan.map(([, a]) => a))
    expect(Object.keys(ISTISNA).filter((a) => !kapsanmayanAnahtarlar.has(a))).toEqual([])
    expect(Object.keys(KARAR_BEKLEYEN).filter((a) => !kapsanmayanAnahtarlar.has(a))).toEqual([])
  })

  it('iki tablo ayrık, her kayıtta gerekçe var', () => {
    expect(Object.keys(ISTISNA).filter((a) => a in KARAR_BEKLEYEN)).toEqual([])
    for (const [a, g] of [...Object.entries(ISTISNA), ...Object.entries(KARAR_BEKLEYEN)]) expect(g.trim().length, a).toBeGreaterThan(3)
  })

  it('OPS-832 hükümleri: kutup (motor_poles), besleme (mekanik aksesuar) ve nem alma (merkezi ısı geri kazanım) kapsanır', () => {
    const turler = teknikAlanlari.tur as Record<string, string[]>
    for (const tur of ['atex-fans', 'axial-industrial-fans', 'bathroom-toilet-fans', 'centrifugal-fans', 'chimney-fans', 'duct-fans', 'plug-fans', 'roof-fans', 'shelter-ventilation', 'smoke-exhaust-fans']) {
      expect(turler[tur], tur).toContain('kutup')
      expect(turler[tur]?.indexOf('kutup'), tur).toBe((turler[tur]?.indexOf('devir') ?? -2) + 1)
    }
    expect(turler['mekanik-aksesuar']).toContain('besleme')
    expect(turler['mekanik-aksesuar']).toContain('kutup')
    expect(turler['ducted-central-hrv']).toContain('nemAlma')
    expect(kapsanmayan.filter(([, a]) => ['motor_poles', 'voltage_v', 'voltage_alt_v', 'frequency_hz', 'humidity_removed_l_24h'].includes(a))).toEqual([])
  })
})
