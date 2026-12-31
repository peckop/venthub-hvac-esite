import { describe, expect, it } from 'vitest'
import { havaYogunlugu, perde, perdeOner, zeminHedefi, type PerdeCihaz, type PerdeGirdi, type PerdeSonuc } from './hesap'
import { KAYNAK, PERDE_KAYNAK_SIRASI } from './kaynak'
import { HESAP_VERISI } from './veri'

/**
 * TSR-338: hava perdesi MVZ-43 yöntemi. Beklenen sayılar MVZ-43 notunun çözülmüş üç örneğidir (hesap-yontemi-hava-perdesi-2026-12-31.md §3,
 * elle ve bağımsız çürütücüyle hesaplandı); kodun kendi formülünden üretilmedi.
 */
const G: PerdeGirdi = { en: '1', boy: '2.2', ic: '20', dis: '0', cephe: 'kismen', ruzgar: '5', isitma: false }
const kapi = (o: Partial<PerdeGirdi> = {}): PerdeSonuc => {
  const s = perde({ ...G, ...o })
  if (s.hata !== undefined) throw new Error('perde hata verdi')
  return s
}
const ilk = (o: Partial<PerdeGirdi> = {}): PerdeCihaz => {
  const c = perdeOner(kapi(o), HESAP_VERISI).liste[0]
  if (!c) throw new Error('öneri yok')
  return c
}

describe('MVZ-43 çözülmüş örnekler', () => {
  it.each([
    { ad: 'dükkân 1,0 × 2,2 m', en: '1', boy: '2.2', sku: 'VRT-65196', n: 1, debi: 1900, b0: 0.04, zemin: 3.56, hedef: 2.5, hukum: 'yeter', dm: 1.39 },
    { ad: 'giriş 2,0 × 3,0 m', en: '2', boy: '3', sku: 'VRT-65198', n: 1, debi: 3600, b0: 0.0455, zemin: 3.25, hedef: 3, hukum: 'sinirda', dm: 0.85 },
    { ad: 'depo 3,0 × 3,5 m', en: '3', boy: '3.5', sku: 'VRT-65197', n: 2, debi: 5000, b0: 0.0421, zemin: 2.89, hedef: 3, hukum: 'sinirda', dm: 0.58 },
  ])('$ad → $zemin m/s, $hukum', ({ en, boy, sku, n, debi, b0, zemin, hedef, hukum, dm }) => {
    expect(kapi({ en, boy }).hedef).toBe(hedef)
    const c = ilk({ en, boy })
    expect([c.sku, c.n, c.toplamDebi, c.zeminHiz, c.hukum]).toEqual([sku, n, debi, zemin, hukum])
    expect(c.agizM).toBeCloseTo(b0, 4)
    expect(c.dm).toBeCloseTo(dm, 2)
  })
})

describe('hedef hız ve hüküm', () => {
  it('Frico bantları: 2,5 altı → 2,5; 2,5–4,2 → 3; 4,2 üstü → 4', () => {
    expect([1.5, 2.49, 2.5, 4.2, 4.21, 6].map(zeminHedefi)).toEqual([2.5, 2.5, 3, 3, 4, 4])
  })

  it('kapı eninin tamamı örtülür: gövdesi kapıdan kısa cihaz bir fazla ister (AD 900, 1,0 m kapıda 2 adet; 0,9 m kapıda 1)', () => {
    const adet = (en: string) => perdeOner(kapi({ en }), HESAP_VERISI).liste.find((c) => c.sku === 'VRT-65195')?.n
    expect([adet('0.9'), adet('1'), adet('1.8'), adet('1.81')]).toEqual([1, 2, 2, 3])
  })

  it('sıra: yeten cihaz sınırdakinden önce, sonra en az adet, sonra kapıyı en az aşan boy', () => {
    const L = perdeOner(kapi({ en: '1.5', boy: '2.5' }), HESAP_VERISI).liste.map((c) => [c.sku, c.n, c.hukum])
    expect(L).toEqual([['VRT-65198', 1, 'yeter'], ['VRT-65197', 1, 'sinirda'], ['VRT-65195', 2, 'sinirda'], ['VRT-65196', 2, 'sinirda']])
  })

  it('zeminden 15 cm yukarıdaki hız ayrı sınanır ve zemindekinden büyüktür (Örnek 1: 26,4 × √(0,03998/2,05) = 3,69)', () => {
    expect(ilk().hiz15).toBe(3.69)
    expect(kapi().zeminMin).toBe(2)
  })

  it('hiçbiri yetmiyorsa liste boş, en güçlü cihaz "yetmez" hükmüyle döner (ısıtmalı, 4,0 m: 22,8 × √(0,0426/4) = 2,35 < 2,5)', () => {
    const O = perdeOner(kapi({ en: '1.5', boy: '4', isitma: true }), HESAP_VERISI)
    expect(O).toMatchObject({ yok: 'ha.perde-yok', liste: [] })
    expect(O.enYakin).toMatchObject({ sku: 'VRT-65158', zeminHiz: 2.35, hukum: 'yetmez' })
  })

  it('üreticinin en çok montaj yüksekliği (4 m) aşılınca öneri yok, hüküm yetmez (hız payın içinde olsa da)', () => {
    const O = perdeOner(kapi({ boy: '4.1' }), HESAP_VERISI)
    expect(O).toMatchObject({ yok: 'hp.oner-yuksek', liste: [] })
    expect(O.enYakin?.hukum).toBe('yetmez')
  })
})

describe('ısıtma ve veri', () => {
  it('ısıtıcılı model yalnız istenince önerilir; istenince ısıtıcısız model çıkmaz', () => {
    expect(perdeOner(kapi(), HESAP_VERISI).liste.map((c) => c.isitici ?? false)).toEqual([false, false, false, false])
    expect(perdeOner(kapi({ isitma: true }), HESAP_VERISI).liste.map((c) => c.isitici)).toEqual([true, true, true, true])
  })

  it('güç katalogdaki motor gücüdür (adetle çarpılır); veride yoksa null', () => {
    expect(ilk().guc).toBe(200)
    expect(ilk({ en: '3', boy: '3.5' }).guc).toBe(460)
    const model = (HESAP_VERISI.perde?.model ?? []).map((m) => ({ ...m, motorW: undefined }))
    expect(perdeOner(kapi(), { perde: { model } }).liste[0]?.guc).toBeNull()
  })

  it('gövde boyu bilinmeyen model aday olmaz; hepsi böyleyse ve veri yoksa "veri okunamadı"', () => {
    const model = (HESAP_VERISI.perde?.model ?? []).map((m) => ({ ...m, govdeM: undefined }))
    for (const v of [null, {}, { perde: { model: [] } }, { perde: { model } }]) expect(perdeOner(kapi(), v)).toEqual({ yok: 'hp.oner-veri', liste: [], enYakin: null })
  })

  it('ölçü hatalıysa öneri yok; öteki girdiler boşken ölçü hesabı sürer', () => {
    expect(perdeOner(perde({ ...G, en: '' }), HESAP_VERISI)).toEqual({ yok: 'hp.oner-girdi', liste: [], enYakin: null })
    const c = ilk({ ic: '', dis: 'x', ruzgar: '' })
    expect([c.zeminHiz, c.dm]).toEqual([3.56, null])
    expect(kapi({ ruzgar: '' }).cephe).toBeNull()
  })
})

describe('sıcaklık (Dm)', () => {
  it('hava yoğunluğu 20 °C 1,204 ve 0 °C 1,292 kg/m³', () => {
    expect(havaYogunlugu(20)).toBeCloseTo(1.204, 3)
    expect(havaYogunlugu(0)).toBeCloseTo(1.292, 3)
  })

  it('fark büyüdükçe Dm düşer; soğuk oda (−18/20) aynı girdiyle hesaplanır; yön fark etmez; fark yoksa ve sınır dışıysa null', () => {
    expect(ilk({ ic: '-18', dis: '20' }).dm).toBe(ilk({ ic: '20', dis: '-18' }).dm)
    expect(ilk({ dis: '-18' }).dm ?? NaN).toBeLessThan(ilk().dm ?? NaN)
    expect(ilk({ dis: '20' }).dm).toBeNull()
    expect(ilk({ dis: '-41' }).dm).toBeNull()
    expect(ilk({ ic: '51' }).dm).toBeNull()
  })
})

describe('rüzgâr (MVZ-43 §3 cephe tablosu)', () => {
  it('5 m/s: korunaklı 0,9 Pa, kısmen 6 Pa, açık 10,5 Pa', () => {
    const p = (cephe: string) => kapi({ cephe }).cephe?.basinc
    expect([p('korunakli'), p('kismen'), p('acik')]).toEqual([0.9, 6, 10.5])
  })

  it.each([
    ['korunakli', '5', false], /* 0,9 Pa; rüzgâr sınırı korunaklı cephede sayılmaz */
    ['korunakli', '10', true], /* 3,6 Pa */
    ['kismen', '5', true],
    ['acik', '5', true],
  ])('uyarı: %s cephe, %s m/s → %s', (cephe, ruzgar, yetmez) => {
    expect(kapi({ cephe, ruzgar }).cephe?.yetmez).toBe(yetmez)
  })

  it('basınç sınırı (3 Pa) her cephede, rüzgâr sınırı (3 m/s) korunaklı dışındakilerde; sınırın kendisi geçmez', () => {
    const y = (cephe: string, ruzgar: string) => kapi({ cephe, ruzgar }).cephe?.yetmez
    expect(y('korunakli', '9')).toBe(false) /* 2,9 Pa */
    expect(y('korunakli', '9,2')).toBe(true) /* 3,1 Pa */
    expect(y('kismen', '3')).toBe(false) /* 2,2 Pa */
    expect(y('kismen', '3,1')).toBe(true) /* 2,3 Pa, yalnız rüzgâr sınırı */
    expect(y('acik', '2,6')).toBe(false) /* 2,8 Pa */
    expect(y('acik', '2,8')).toBe(true) /* 3,3 Pa, rüzgâr sınırın altında */
    expect(y('kismen', '0')).toBe(false)
  })

  it('bilinmeyen cephe ya da sınır dışı rüzgâr hesaplanmaz', () => {
    expect(kapi({ cephe: 'x' }).cephe).toBeNull()
    expect(kapi({ ruzgar: '31' }).cephe).toBeNull()
    expect(kapi({ ruzgar: '-1' }).cephe).toBeNull()
  })
})

it('kaynaksız perde sabiti yok (kalkan çarpanlar geri gelmez)', () => {
  expect(PERDE_KAYNAK_SIRASI.filter((a) => !KAYNAK[a].kaynak)).toEqual([])
  expect(Object.keys(KAYNAK).filter((a) => a.startsWith('hp')).sort()).toEqual(PERDE_KAYNAK_SIRASI.filter((a) => a !== 'rho').sort())
})
