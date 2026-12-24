import { describe, expect, it } from 'vitest'
import type { Json } from '@db/database.types'
import type { KatalogModel } from '@/lib/services/katalog/tipler'
import { ikinciPaketDegerleri, ingilizceBirim, yalitimSinifi } from './ikinci-paket'
import { teknikTablosu, type ModelEtiketleri } from './model-sayfasi'
import { eslesmeyenAnahtarlar } from './teknik-gruplari'

/** OPS-832 ikinci paket (URN-338): frekans, sıcaklık (iki ayrı satır), SEC, motor ömrü, montaj yüksekliği. Yalnız okumalar sahte; biçim ve tablo kuralı GERÇEKTİR. */

const ETIKET: ModelEtiketleri = { evet: 'Evet', hayir: 'Hayır', hiz: (n) => `${n}. hız` }
/** Yalnız gerilim sözlükte (gerilim ikinci paket değil, katalog_ozellik'ten gelir); ikinci paket anahtarları sözlükte YOK. */
const SOZLUK_BOS = {
  gruplar: [{ id: 'g-1', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 1 }],
  ozellikler: [{ id: 'o-1', anahtar: 'voltage_v', etiket_tr: 'Gerilim', etiket_en: 'Voltage', grup: 'elektrik', birim: 'V', bicim: null, sira: 1 }],
  degerler: [],
}

const model = (teknik: NonNullable<Json>): KatalogModel => ({
  id: 'm-1', aile_id: 'a-1', sku: 'VRT-1', model_kodu: null, ad_tr: 'A', ad_en: 'A EN', kisa_aciklama_tr: null, kisa_aciklama_en: null,
  slug_tr: 'a', slug_en: 'a-en', teknik, teklif_modu: true, ekstra: null, kontrol: null, hiz_profili: null, isi_egrisi: null,
})

const satirlar = (teknik: NonNullable<Json>, tur: string, dil: 'tr' | 'en' = 'tr') =>
  Object.fromEntries(teknikTablosu(model(teknik), SOZLUK_BOS, dil, ETIKET, null, [tur]).flatMap((g) => g.satirlar.map((s) => [s.ad, s.v])))

describe('ikinciPaketDegerleri (sözlükte anahtar yokken ham teknikten tamamlar)', () => {
  it('sayısal alanlar birimiyle, TR ve EN yerel; negatif ve sıfır SEC geçerli', () => {
    const t: Json = { max_operating_temperature_c: 120, max_ambient_temp_c: 40, sec_kwh_m2_yil: -5.5, motor_life_h: 30000 }
    expect([...ikinciPaketDegerleri(t, 'tr')]).toEqual([
      ['max_operating_temperature_c', '120 °C'],
      ['max_ambient_temp_c', '40 °C'],
      ['sec_kwh_m2_yil', '-5,5 kWh/m²·yıl'],
      ['motor_life_h', '30.000 saat'],
    ])
    expect(ikinciPaketDegerleri(t, 'en').get('motor_life_h')).toBe('30,000 hours')
    expect(ikinciPaketDegerleri({ sec_kwh_m2_yil: 0 }, 'tr').get('sec_kwh_m2_yil')).toBe('0 kWh/m²·yıl')
  })

  it('montaj yüksekliği metin: "2,3 / 4 m"', () => {
    expect(ikinciPaketDegerleri({ mounting_height_text: '2,3 / 4' }, 'tr').get('mounting_height_text')).toBe('2,3 / 4 m')
  })

  it('frekans: ikisi de varsa "50/60 Hz" (sözlükteki "50 Hz"i ezer), yalnız 50 varsa "50 Hz" (sözlük varsa dokunulmaz), yalnız alt varsa satır yok', () => {
    expect(ikinciPaketDegerleri({ frequency_hz: 50, frequency_alt_hz: 60 }, 'tr', new Map([['frequency_hz', '50 Hz']])).get('frequency_hz')).toBe('50/60 Hz')
    expect(ikinciPaketDegerleri({ frequency_hz: 50 }, 'en').get('frequency_hz')).toBe('50 Hz')
    expect(ikinciPaketDegerleri({ frequency_hz: 50 }, 'tr', new Map([['frequency_hz', '50 Hz']])).size).toBe(0)
    expect(ikinciPaketDegerleri({ frequency_alt_hz: 60 }, 'tr').size).toBe(0)
  })

  it('ikinci gerilim: ikisi de varsa "230/400 V" (küçük önce, ana büyük de olsa), tek gerilimde çıktı değişmez, yalnız alt varsa satır yok', () => {
    expect(ikinciPaketDegerleri({ voltage_v: 400, voltage_alt_v: 230 }, 'tr', new Map([['voltage_v', '400 V']])).get('voltage_v')).toBe('230/400 V')
    expect(ikinciPaketDegerleri({ voltage_v: 230, voltage_alt_v: 400 }, 'en').get('voltage_v')).toBe('230/400 V')
    expect(ikinciPaketDegerleri({ voltage_v: 400, voltage_alt_v: 230 }, 'en').get('voltage_v')).toBe('230/400 V')
    expect(ikinciPaketDegerleri({ voltage_v: 400 }, 'tr', new Map([['voltage_v', '400 V']])).has('voltage_v')).toBe(false)
    expect(ikinciPaketDegerleri({ voltage_alt_v: 230 }, 'tr').has('voltage_v')).toBe(false)
    expect(ikinciPaketDegerleri({ voltage_v: 230, voltage_alt_v: 230 }, 'tr').has('voltage_v')).toBe(false)
    expect(ikinciPaketDegerleri({ voltage_v: 400, voltage_alt_v: '230' }, 'tr').has('voltage_v')).toBe(false)
  })

  it('nem alma: METİN saklanan sayı biçimlenir (TR "30,1 l/24 sa", EN "30.1 l/24 h"); geçersiz metin satırı boşaltır; sayı sözlüğe bırakılır', () => {
    expect(ikinciPaketDegerleri({ humidity_removed_l_24h: '30.1' }, 'tr').get('humidity_removed_l_24h')).toBe('30,1 l/24 sa')
    expect(ikinciPaketDegerleri({ humidity_removed_l_24h: '30.1' }, 'en').get('humidity_removed_l_24h')).toBe('30.1 l/24 h')
    expect(ikinciPaketDegerleri({ humidity_removed_l_24h: ' 30,1 ' }, 'tr', new Map([['humidity_removed_l_24h', '30,1']])).get('humidity_removed_l_24h')).toBe('30,1 l/24 sa')
    expect(ikinciPaketDegerleri({ humidity_removed_l_24h: 'otuz' }, 'tr').get('humidity_removed_l_24h')).toBe('')
    expect(ikinciPaketDegerleri({ humidity_removed_l_24h: '' }, 'tr').get('humidity_removed_l_24h')).toBe('')
    expect(ikinciPaketDegerleri({ humidity_removed_l_24h: 30.1 }, 'tr').has('humidity_removed_l_24h')).toBe(false)
  })

  it('sözlükte olan anahtarın biçimi kazanır', () => {
    const mevcut = new Map([['motor_life_h', '30.000 sa']])
    expect(ikinciPaketDegerleri({ motor_life_h: 30000 }, 'tr', mevcut).size).toBe(0)
  })

  it('eksik, boş, NaN, metin, nesne: hiçbir şey eklenmez; girdi değişmez', () => {
    const t: Json = { max_operating_temperature_c: null, max_ambient_temp_c: '40', sec_kwh_m2_yil: '', motor_life_h: [1], mounting_height_text: '  ', frequency_hz: 'elli' }
    const once = JSON.stringify(t)
    expect(ikinciPaketDegerleri(t, 'tr').size).toBe(0)
    expect(ikinciPaketDegerleri(null, 'tr').size).toBe(0)
    expect(ikinciPaketDegerleri([1], 'tr').size).toBe(0)
    expect(JSON.stringify(t)).toBe(once)
  })
})

describe('teknik tablosu: ikinci paket satırları', () => {
  it('değeri olan modelde satırlar var (TR), olmayanda yok', () => {
    const s = satirlar({ voltage_v: 230, frequency_hz: 50, frequency_alt_hz: 60, max_operating_temperature_c: 120, max_ambient_temp_c: 40, sec_kwh_m2_yil: -5.5, motor_life_h: 40000 }, 'duct-fans')
    expect(s['Besleme']).toBe('230 V · 50/60 Hz')
    expect(s['En yüksek çalışma sıcaklığı']).toBeUndefined()
    expect(s['Çalışma sıcaklığı']).toBe('40 °C (en yüksek 120 °C)')
    expect(s['SEC (ortalama iklim)']).toBe('-5,5 kWh/m²·yıl')
    expect(s['Motor ömrü']).toBe('40.000 saat')
    const bos = satirlar({ voltage_v: 230 }, 'duct-fans')
    expect(Object.keys(bos)).toEqual(['Besleme'])
  })

  it('EN adları ve yalnız 50 Hz', () => {
    const s = satirlar({ voltage_v: 230, frequency_hz: 50, max_operating_temperature_c: 80, motor_life_h: 30000 }, 'duct-fans', 'en')
    expect(s['Supply']).toBe('230 V · 50 Hz')
    expect(s['Maximum operating temperature']).toBe('80 °C')
    expect(s['Motor life']).toBe('30,000 hours')
    expect(s['Operating temperature']).toBeUndefined()
  })

  it('sıcaklık iki ayrı satır: yalnız biri doluysa yalnız o', () => {
    expect(Object.keys(satirlar({ max_ambient_temp_c: 40 }, 'duct-fans'))).toEqual(['Çalışma sıcaklığı'])
    expect(Object.keys(satirlar({ max_operating_temperature_c: 120 }, 'duct-fans'))).toEqual(['En yüksek çalışma sıcaklığı'])
  })

  it('montaj yüksekliği (hava perdesi): "2,3 / 4 m"; SEC sıfır çizilir', () => {
    expect(satirlar({ mounting_height_text: '2,3 / 4' }, 'unheated-air-curtains')['Montaj yüksekliği']).toBe('2,3 / 4 m')
    expect(satirlar({ sec_kwh_m2_yil: 0 }, 'single-room-hrv')['SEC (ortalama iklim)']).toBe('0 kWh/m²·yıl')
  })

  it('yalıtım sınıfı "Class F" ve "F" tek biçime (F) iner; sözlük değeri de normalleşir', () => {
    expect(yalitimSinifi('Class F')).toBe('F')
    expect(yalitimSinifi('Sınıf f')).toBe('F')
    expect(yalitimSinifi(' F ')).toBe('F')
    expect(yalitimSinifi('IP55')).toBe('IP55')
    expect(ikinciPaketDegerleri({ insulation_class: 'Class F' }, 'tr').get('insulation_class')).toBe('F')
    expect(ikinciPaketDegerleri({ insulation_class: 'F' }, 'tr').has('insulation_class')).toBe(false)
    expect(ikinciPaketDegerleri({ insulation_class: 'Class B' }, 'tr', new Map([['insulation_class', 'Class B']])).get('insulation_class')).toBe('B')
    expect(ikinciPaketDegerleri({ insulation_class: 7 }, 'tr').has('insulation_class')).toBe(false)
  })

  it('İngilizce sayfada sözlükten gelen TR birim çevrilir (saat → hours, yıl → yr); TR sayfa değişmez', () => {
    const mevcut = new Map([['motor_life_h', '30,000 saat'], ['sec_kwh_m2_yil', '-5.5 kWh/(m²·yıl)']])
    const en = ikinciPaketDegerleri({}, 'en', mevcut)
    expect(en.get('motor_life_h')).toBe('30,000 hours')
    expect(en.get('sec_kwh_m2_yil')).toBe('-5.5 kWh/(m²·yr)')
    expect(ikinciPaketDegerleri({}, 'tr', new Map([['motor_life_h', '30.000 saat']])).size).toBe(0)
    expect(ingilizceBirim('2,3 / 4 m')).toBe('2,3 / 4 m')
  })

  it('mekanik aksesuar (AVE-30110): Besleme "230/400 V · 50 Hz" (TR ve EN); yalnız çap/ölçü/ağırlık/uyumlu verisi olan aksesuarda Besleme çizilmez', () => {
    const ave = { voltage_v: 400, voltage_alt_v: 230, frequency_hz: 50, phase: 3 }
    expect(satirlar(ave, 'mekanik-aksesuar')['Besleme']).toBe('230/400 V · 50 Hz')
    expect(satirlar(ave, 'mekanik-aksesuar', 'en')['Supply']).toBe('230/400 V · 50 Hz')
    const tek = satirlar({ voltage_v: 400, frequency_hz: 50 }, 'mekanik-aksesuar')
    expect(tek['Besleme']).toBe('400 V · 50 Hz')
    const bos = satirlar({ diameter_mm: 100, size_a_mm: 10, weight_kg: 2, compatible_model: 'VRT' }, 'mekanik-aksesuar')
    expect(Object.keys(bos)).not.toContain('Besleme')
  })

  it('nem alma: merkezi ısı geri kazanımda METİN saklanan değer "30,1 l/24 sa" (EN "30.1 l/24 h"), geçersiz değerde satır yok', () => {
    expect(satirlar({ humidity_removed_l_24h: '30.1' }, 'ducted-central-hrv')['Nem alma']).toBe('30,1 l/24 sa')
    expect(satirlar({ humidity_removed_l_24h: '30.1' }, 'ducted-central-hrv', 'en')['Dehumidification']).toBe('30.1 l/24 h')
    expect(Object.keys(satirlar({ humidity_removed_l_24h: 'x' }, 'ducted-central-hrv'))).not.toContain('Nem alma')
    expect(eslesmeyenAnahtarlar(['humidity_removed_l_24h'], 'ducted-central-hrv')).toEqual([])
  })

  describe('çalışma sıcaklığı aralığı (URN-350)', () => {
    const TUR = 'dehumidifiers'
    it('iki alan doluysa tek satır "−25 / +50 °C" (TR ve EN aynı), ayrı en düşük/en yüksek satırı yok', () => {
      const t: Json = { min_operating_temperature_c: -25, max_operating_temperature_c: 50 }
      expect(satirlar(t, TUR)).toEqual({ 'Çalışma sıcaklığı': '−25 / +50 °C' })
      expect(satirlar(t, TUR, 'en')).toEqual({ 'Operating temperature': '−25 / +50 °C' })
      expect(eslesmeyenAnahtarlar(['min_operating_temperature_c', 'max_operating_temperature_c'], TUR)).toEqual([])
    })
    it('sıfır işaretsiz, eksi/artı uçlar', () => {
      expect(satirlar({ min_operating_temperature_c: 0, max_operating_temperature_c: 40 }, TUR)['Çalışma sıcaklığı']).toBe('0 / +40 °C')
      expect(satirlar({ min_operating_temperature_c: -10, max_operating_temperature_c: 0 }, TUR)['Çalışma sıcaklığı']).toBe('−10 / 0 °C')
    })
    it('yalnız en yüksek ya da yalnız en düşük doluysa bugünkü satır kalır', () => {
      expect(satirlar({ max_operating_temperature_c: 50 }, TUR)).toEqual({ 'En yüksek çalışma sıcaklığı': '50 °C' })
      expect(satirlar({ min_operating_temperature_c: -25 }, TUR)).toEqual({ 'En düşük çalışma sıcaklığı': '-25 °C' })
    })
    it('ortam sıcaklığı ayrı satır olarak değişmeden kalır', () => {
      const s = teknikTablosu(model({ max_ambient_temp_c: 40, min_operating_temperature_c: -25, max_operating_temperature_c: 50 }), SOZLUK_BOS, 'tr', ETIKET, null, [TUR])
      expect(s.flatMap((g) => g.satirlar.map((r) => r.v))).toEqual(['40 °C', '−25 / +50 °C'])
    })
  })

  it('eşleşmeyen anahtar listesine bu anahtarlar sızmaz', () => {
    const anahtarlar = ['frequency_hz', 'frequency_alt_hz', 'max_operating_temperature_c', 'max_ambient_temp_c', 'sec_kwh_m2_yil', 'motor_life_h']
    expect(eslesmeyenAnahtarlar(anahtarlar, 'duct-fans')).toEqual([])
    expect(eslesmeyenAnahtarlar(['mounting_height_text'], 'industrial-ceiling-fans')).toEqual([])
    expect(eslesmeyenAnahtarlar(['mounting_height_text'], 'unheated-air-curtains')).toEqual([])
  })
})
