import { describe, expect, it } from 'vitest'
import type { Json } from '@db/database.types'
import type { KatalogModel } from '@/lib/services/katalog/tipler'
import { adliOlculer, teknikTablosu, type ModelEtiketleri } from './model-sayfasi'

/** URN-339 (OPS hükmü, 23 Aralık 2026): kapsanan anahtarların tabloda satır olması; yok anlamlı mantıksal değer satır yazmaz. Okumalar sahte; biçim ve tablo kuralı GERÇEKTİR. */

const ETIKET: ModelEtiketleri = { evet: 'Evet', hayir: 'Hayır', hiz: (n) => `${n}. hız` }

const oz = (sira: number, anahtar: string, tr: string, en: string, grup: string, birim: string | null = null) => ({ id: `o-${sira}`, anahtar, etiket_tr: tr, etiket_en: en, grup, birim, bicim: null, sira })
const SOZLUK = {
  gruplar: [
    { id: 'g-1', kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1 },
    { id: 'g-2', kod: 'olcu', etiket_tr: 'Ölçü', etiket_en: 'Size', sira: 2 },
    { id: 'g-3', kod: 'diger', etiket_tr: 'Diğer', etiket_en: 'Other', sira: 3 },
  ],
  ozellikler: [
    oz(1, 'airflow_speed_max_ms', 'Hava hızı (en çok)', 'Air velocity (max)', 'performans', 'm/s'),
    oz(2, 'airflow_speed_min_ms', 'Hava hızı (en az)', 'Air velocity (min)', 'performans', 'm/s'),
    oz(3, 'max_total_pressure_pa', 'Toplam basınç (en çok)', 'Total pressure (max)', 'performans', 'Pa'),
    oz(4, 'height_mm', 'Yükseklik', 'Height', 'olcu', 'mm'),
    oz(5, 'width_mm', 'Genişlik', 'Width', 'olcu', 'mm'),
    oz(6, 'length_mm', 'Uzunluk', 'Length', 'olcu', 'mm'),
    oz(7, 'connection_height_mm', 'Bağlantı yüksekliği', 'Connection height', 'olcu', 'mm'),
    oz(8, 'connection_width_mm', 'Bağlantı genişliği', 'Connection width', 'olcu', 'mm'),
    oz(9, 'has_bypass', 'Bypass', 'Bypass', 'diger'),
    oz(10, 'co2_sensor', 'CO₂ sensörü', 'CO₂ sensor', 'diger'),
    oz(11, 'temp_sensor', 'Sıcaklık sensörü', 'Temperature sensor', 'diger'),
    oz(12, 'atex_marking', 'ATEX işareti', 'ATEX marking', 'diger'),
    oz(13, 'motor_type', 'Motor tipi', 'Motor type', 'diger'),
    oz(14, 'rpm_max', 'Devir (en çok)', 'Speed (max)', 'performans', 'd/dk'),
  ],
  degerler: [],
}

const model = (teknik: NonNullable<Json>): KatalogModel => ({
  id: 'm-1', aile_id: 'a-1', sku: 'VRT-1', model_kodu: null, ad_tr: 'A', ad_en: 'A EN', kisa_aciklama_tr: null, kisa_aciklama_en: null,
  slug_tr: 'a', slug_en: 'a-en', teknik, teklif_modu: true, ekstra: null, kontrol: null, hiz_profili: null, isi_egrisi: null,
})

const satirlar = (teknik: NonNullable<Json>, tur: string, dil: 'tr' | 'en' = 'tr') =>
  Object.fromEntries(teknikTablosu(model(teknik), SOZLUK, dil, ETIKET, null, [tur]).flatMap((g) => g.satirlar.map((s) => [s.ad, s.v])))

describe('mantıksal değer: true "Evet" satırı, false satır yok', () => {
  it('bypass ve sensör: true -> Evet; false -> hiç satır (Hayır yazılmaz)', () => {
    const s = satirlar({ has_bypass: true, co2_sensor: true, temp_sensor: false }, 'single-room-hrv')
    expect(s['Bypass']).toBe('Evet')
    expect(s['CO₂ sensörü']).toBeUndefined()
    expect(Object.values(s)).not.toContain('Hayır')
    const b = satirlar({ co2_sensor: true, temp_sensor: false }, 'bathroom-toilet-fans')
    expect(b['CO₂ sensörü']).toBe('Evet')
    expect(b['Sıcaklık sensörü']).toBeUndefined()
    expect(Object.values(b)).not.toContain('Hayır')
  })

  it('EN adlar ve değer: "Bypass: Yes" değil etiketlerden gelen "Evet" metni; ad sözlükten değil alan sözlüğünden', () => {
    const b = satirlar({ co2_sensor: true }, 'bathroom-toilet-fans', 'en')
    expect(b['CO₂ sensor']).toBe('Evet')
  })

  it('false tek başına tüm tabloyu boşaltmaz ve true olmayan tür listesinde olmayan alana satır eklemez', () => {
    expect(satirlar({ has_bypass: false }, 'single-room-hrv')).toEqual({})
    expect(satirlar({ has_bypass: true }, 'speed-controllers')['Bypass']).toBeUndefined()
  })
})

describe('hava hızı aralığı', () => {
  it('ikisi de varsa "en düşük–en yüksek m/s" (TR virgül, EN nokta); sıra ters girilse de küçük önce', () => {
    expect(satirlar({ airflow_speed_min_ms: 2.5, airflow_speed_max_ms: 4 }, 'unheated-air-curtains')['Hava hızı']).toBe('2,5–4 m/s')
    expect(satirlar({ airflow_speed_min_ms: 2.5, airflow_speed_max_ms: 4 }, 'electric-heated-air-curtains', 'en')['Air velocity']).toBe('2.5–4 m/s')
    expect(satirlar({ airflow_speed_min_ms: 6, airflow_speed_max_ms: 3 }, 'unheated-air-curtains')['Hava hızı']).toBe('3–6 m/s')
  })

  it('yalnız biri varsa o değer; eşitse tek değer', () => {
    expect(satirlar({ airflow_speed_max_ms: 4 }, 'unheated-air-curtains')['Hava hızı']).toBe('4 m/s')
    expect(satirlar({ airflow_speed_min_ms: 2.5 }, 'unheated-air-curtains')['Hava hızı']).toBe('2,5 m/s')
    expect(satirlar({ airflow_speed_min_ms: 4, airflow_speed_max_ms: 4 }, 'unheated-air-curtains')['Hava hızı']).toBe('4 m/s')
  })
})

describe('tür listelerine bağlanan alanlar', () => {
  it('ATEX asit dayanımlı fanda, azami toplam basınç santrifüjde, motor ve devir ısı geri kazanımda', () => {
    expect(satirlar({ atex_marking: 'II 2G Ex h IIB T4' }, 'acid-resistant-fans')['ATEX sınıfı']).toBe('II 2G Ex h IIB T4')
    expect(satirlar({ max_total_pressure_pa: 1200 }, 'centrifugal-fans')['Azami toplam basınç']).toBe('1.200 Pa')
    expect(satirlar({ max_total_pressure_pa: 1200 }, 'centrifugal-fans', 'en')['Max total pressure']).toBe('1,200 Pa')
    const h = satirlar({ motor_type: 'EC', rpm_max: 3000 }, 'ducted-central-hrv')
    expect(h['Motor']).toBe('EC')
    expect(h['Devir']).toBe('3.000 d/dk')
    expect(satirlar({ motor_type: 'EC' }, 'unheated-air-curtains')['Motor']).toBe('EC')
  })
})

describe('adliOlculer (Ölçüler bölümü)', () => {
  const T: NonNullable<Json> = { height_mm: 320, width_mm: 1200.5, length_mm: 500, connection_height_mm: 200, connection_width_mm: 300 }

  it('sabit sırada, sözlük etiketi ve "mm" ile; EN etiket ve ondalık nokta', () => {
    expect(adliOlculer(T, SOZLUK, 'tr')).toEqual([
      { ad: 'Yükseklik', v: '320 mm' },
      { ad: 'Genişlik', v: '1.200,5 mm' },
      { ad: 'Uzunluk', v: '500 mm' },
      { ad: 'Bağlantı yüksekliği', v: '200 mm' },
      { ad: 'Bağlantı genişliği', v: '300 mm' },
    ])
    expect(adliOlculer(T, SOZLUK, 'en')[1]).toEqual({ ad: 'Width', v: '1,200.5 mm' })
  })

  it('boş, sayı olmayan ya da sözlükte adı olmayan ölçü satır yazmaz; ölçü yoksa boş; girdi değişmez', () => {
    const sonra = JSON.stringify(T)
    expect(adliOlculer({ height_mm: '320', width_mm: null, length_mm: 500 }, SOZLUK, 'tr')).toEqual([{ ad: 'Uzunluk', v: '500 mm' }])
    expect(adliOlculer({}, SOZLUK, 'tr')).toEqual([])
    expect(adliOlculer(T, { ...SOZLUK, ozellikler: [] }, 'tr')).toEqual([])
    expect(adliOlculer([], SOZLUK, 'tr')).toEqual([])
    expect(JSON.stringify(T)).toBe(sonra)
  })
})
