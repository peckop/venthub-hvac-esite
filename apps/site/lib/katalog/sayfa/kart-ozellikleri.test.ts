import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import type { KategoriDugumu } from '@/lib/services/katalog'
import { KART_SUTUN_KODLARI, kartDegerleri, kategoriSutunlari, sutunSec } from './kart-ozellikleri'
import { URUN_KARTI_ANAHTARLARI } from './anasayfa-metin'

/** Beklenen değerler prototipin `kart-dili-modeller-2026-10-23.json` satırlarından (bağımsız kaynak); `teknik` canlı DB'den (SELECT). */

const kategori = (id: string, kod: string, o: Partial<KategoriDugumu> = {}): KategoriDugumu => ({
  id, ust_id: null, kademe: 1, kod, baslik: false, slug_tr: null, slug_en: null, ad_tr: kod, ad_en: kod, kisa_ad_tr: null,
  kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0, cocuklar: [], ...o,
})

describe('sutunSec (prototip `kol` ve `kolKok`)', () => {
  it('tür sütunları', () => {
    expect(sutunSec('duct-fans', 'ticari-fan', [])).toEqual(['debi', 'basinc', 'ses'])
    expect(sutunSec('roof-fans', 'ticari-fan', [])).toEqual(['debi', 'guc', 'cap'])
    expect(sutunSec('centrifugal-fans', 'ticari-fan', [])).toEqual(['debi', 'guc', 'akim'])
    expect(sutunSec('electric-heated-air-curtains', 'perde', [])).toEqual(['debi', 'ses', 'isitma'])
  })

  it('jet fanlar prototipte duman egzoz sütunlarıyla çizilir (37 modelin tamamı o dalda)', () => {
    expect(sutunSec('jet-fans', 'jet-fans', [])).toEqual(['debi', 'guc', 'cap'])
  })

  it('türü tabloda olmayan kategori kökün sütunlarına, kök de yoksa debi, basınç, sese düşer', () => {
    expect(sutunSec('mekanik-aksesuar', 'kontrol', [])).toEqual(['guc', 'akim', 'gerilim'])
    expect(sutunSec('merkezi-egzoz', 'igk', [])).toEqual(['debi', 'basinc', 'ses'])
    expect(sutunSec('atex-fans', 'atex-fans', [])).toEqual(['debi', 'basinc', 'ses'])
  })

  it('`kart_kolonlari` doluysa o kullanılır (en çok 3); tanınmayan kod atılır, hiçbiri tanınmıyorsa eşlemeye dönülür', () => {
    expect(sutunSec('duct-fans', 'ticari-fan', ['guc', 'bilinmeyen', 'akim', 'debi', 'cap'])).toEqual(['guc', 'akim', 'debi'])
    expect(sutunSec('duct-fans', 'ticari-fan', ['bilinmeyen'])).toEqual(['debi', 'basinc', 'ses'])
  })

  it('kategoriSutunlari ağacın her düğümüne kökünü bilerek sütun verir', () => {
    const agac = [kategori('k-kontrol', 'kontrol', { cocuklar: [kategori('k-mek', 'mekanik-aksesuar', { ust_id: 'k-kontrol' })] })]
    expect(kategoriSutunlari(agac).get('k-mek')).toEqual(['guc', 'akim', 'gerilim'])
  })
})

describe('kartDegerleri', () => {
  it('VRT-16200 (kanal fanı): prototip 385 m³/h, 510 Pa (max_pressure_pa), 46,9 dB(A)', () => {
    const teknik = { max_delivery_m3h: 385, max_pressure_pa: 510, noise_level_db_a: 46.9 }
    expect(kartDegerleri(teknik, ['debi', 'basinc', 'ses'], 'tr')).toEqual([
      { k: 'debi', v: '385', birim: 'm³/h' },
      { k: 'basinc', v: '510', birim: 'Pa' },
      { k: 'ses', v: '46,9', birim: 'dB(A)' },
    ])
  })

  it('ekBirim açıkken yalnız İngilizce debi/basınç ABD birimini taşır (VRT-16153: 770 → 453 CFM, 530 → 2.13 in. wg); varsayılan ve Türkçe değişmez', () => {
    const teknik = { max_delivery_m3h: 770, max_static_pressure_pa: 530, noise_level_db_a: 40.7 }
    expect(kartDegerleri(teknik, ['debi', 'basinc', 'ses'], 'en', true)).toEqual([
      { k: 'debi', v: '770', birim: 'm³/h', ek: '(453 CFM)' },
      { k: 'basinc', v: '530', birim: 'Pa', ek: '(2.13 in. wg)' },
      { k: 'ses', v: '40.7', birim: 'dB(A)' },
    ])
    expect(kartDegerleri(teknik, ['debi'], 'en')).toEqual([{ k: 'debi', v: '770', birim: 'm³/h' }])
    expect(kartDegerleri(teknik, ['debi'], 'tr', true)).toEqual([{ k: 'debi', v: '770', birim: 'm³/h' }])
  })

  it('sayı biçimi dile göre: tr-TR ve en-GB', () => {
    const teknik = { max_delivery_m3h: 79400, rated_power_w: 410, absorbed_current_a: 2.25 }
    expect(kartDegerleri(teknik, ['debi', 'akim'], 'tr').map((d) => d.v)).toEqual(['79.400', '2,25'])
    expect(kartDegerleri(teknik, ['debi', 'akim'], 'en').map((d) => d.v)).toEqual(['79,400', '2.25'])
  })

  it('anahtar önceliği (ölçülen): güç rated önce (NIC-11901: 147), ses 3 m alanı önce (OPS-802: VRT-17160 eski 26,1, doğru 35,3), basınç statik önce', () => {
    expect(kartDegerleri({ rated_power_w: 147, max_absorbed_power_w: 456 }, ['guc'], 'tr')[0]?.v).toBe('147')
    expect(kartDegerleri({ noise_level_db_a: 26.1, noise_lpa_3m_db: 35.3 }, ['ses'], 'tr')[0]?.v).toBe('35,3')
    expect(kartDegerleri({ noise_level_db_a: 52.3 }, ['ses'], 'tr')[0]?.v).toBe('52,3')
    expect(kartDegerleri({ max_static_pressure_pa: 600, nominal_static_pressure_pa: 79 }, ['basinc'], 'tr')[0]?.v).toBe('600')
  })

  it('yedek anahtar: birincil yoksa ikincisi', () => {
    expect(kartDegerleri({ nominal_delivery_m3h: 80 }, ['debi'], 'tr')[0]?.v).toBe('80')
    expect(kartDegerleri({ max_absorbed_power_w: 80 }, ['guc'], 'tr')[0]?.v).toBe('80')
    expect(kartDegerleri({ noise_lpa_3m_db: 46 }, ['ses'], 'tr')[0]?.v).toBe('46')
    expect(kartDegerleri({ max_current_a: 3 }, ['akim'], 'tr')[0]?.v).toBe('3')
  })

  it('değeri olmayan sütunun satırı yoktur (uydurma yok); metin değeri olduğu gibi, birimsiz', () => {
    expect(kartDegerleri({ max_delivery_m3h: 750, compatible_model: 'AVenS 750', voltage_v: '' }, ['debi', 'uyumlu', 'gerilim'], 'tr')).toEqual([
      { k: 'debi', v: '750', birim: 'm³/h' },
      { k: 'uyumlu', v: 'AVenS 750' },
    ])
    for (const bos of [null, {}, [], 'metin', 5]) expect(kartDegerleri(bos, ['debi', 'basinc'], 'tr')).toEqual([])
  })

  it('her sütun kodunun etiketi iki dilde sözlükte ve kart metni parçasında', () => {
    for (const kod of KART_SUTUN_KODLARI) {
      const anahtar = `kol.${kod}`
      expect(URUN_KARTI_ANAHTARLARI).toContain(anahtar)
      expect(Object.entries(sozluk('tr')).find(([a]) => a === anahtar)?.[1]).toBeTruthy()
      expect(Object.entries(sozluk('en')).find(([a]) => a === anahtar)?.[1]).toBeTruthy()
    }
  })
})
