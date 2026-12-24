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
  height_mm: 'Ünite yüksekliği: "Ölçüler" bölümünde adlı ölçü satırı (model-sayfasi.ts adliOlculer)',
  width_mm: 'Ünite genişliği: aynı',
  length_mm: 'Ünite uzunluğu: aynı',
  connection_height_mm: 'Bağlantı yüksekliği: aynı',
  connection_width_mm: 'Bağlantı genişliği: aynı',
  max_voltage_v: 'Gerilim aralığı: voltage_v yoksa teknikDegerleri onu voltage_v satırına ("220–240 V") katlar (gerilim-araligi.ts)',
  min_voltage_v: 'Gerilim aralığı: voltage_v yoksa teknikDegerleri onu voltage_v satırına ("220–240 V") katlar (gerilim-araligi.ts)',
  wiring: 'Bağlantı şeması kodu: iç kayıt, müşteriye anlamlı bir büyüklük değil (OPS hükmü 23 Aralık 2026)',
  drive_code: 'Sürücü kodu: iç kayıt kodu (OPS hükmü 23 Aralık 2026)',
  enclosure_class: 'Muhafaza sınıfı kodu: iç kayıt (OPS hükmü 23 Aralık 2026); koruma bilgisi ip_rating satırında',
  enclosure_size: 'Muhafaza boyutu kodu: iç kayıt (OPS hükmü 23 Aralık 2026)',
  number_of_blades: 'Kanat sayısı: OPS hükmü 23 Aralık 2026 ile tabloda yok (pervane çapı ayrı satır)',
}

/**
 * KARAR BEKLEYEN: değer canlıda var, tablo satırı yok, ve bunun doğru olup olmadığına URUN karar vermedi. Bu bir istisna DEĞİL borçtur: bir anahtar
 * kapsanınca (alan eklenince) buradan SİLİNMELİ (aşağıdaki "bayat" testi zorlar); yeni anahtar buraya sessizce eklenmez.
 * 23 Aralık 2026 (OPS hükmü, URN-339): tüm anahtarlar bağlandı ya da gerekçeli istisnaya taşındı; tablo boştur.
 */
const KARAR_BEKLEYEN: Readonly<Record<string, string>> = {}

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

  it('URN-339 hükümleri: ATEX asit dayanımlı fanda, toplam basınç, motor ve devir ısı geri kazanım ve hava perdesinde, pervane çapı kapsanır', () => {
    const turler = teknikAlanlari.tur as Record<string, string[]>
    expect(turler['acid-resistant-fans']).toContain('atex')
    expect(turler['centrifugal-fans']).toContain('toplamBasinc')
    for (const tur of ['single-room-hrv', 'ducted-central-hrv', 'unheated-air-curtains', 'electric-heated-air-curtains']) {
      expect(turler[tur], tur).toContain('motor')
      expect(turler[tur], tur).toContain('devir')
    }
    for (const tur of ['atex-fans', 'axial-industrial-fans', 'roof-fans', 'smoke-exhaust-fans']) expect(turler[tur], tur).toContain('pervane')
    const kapsanmayanAnahtar = new Set(kapsanmayan.map(([, a]) => a))
    for (const a of ['atex_marking', 'atex_zone', 'max_total_pressure_pa', 'blade_diameter_mm', 'motor_type', 'rpm_max', 'airflow_speed_min_ms', 'has_bypass', 'has_humidistat', 'has_timer', 'co2_sensor', 'temp_sensor', 'erp_compliant', 'reversible', 'rated_power_w', 'permissible_motor_power_w', 'discharge_type', 'refrigerant_type', 'optional_heater_power_w', 'min_operating_temperature_c', 'noise_lpa_3m_casing_db']) {
      expect(kapsanmayanAnahtar.has(a), a).toBe(false)
    }
  })
})
