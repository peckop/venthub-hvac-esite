import { describe, expect, it } from 'vitest'
import { aralik, havaDebisi, hatHesapla, jet, kaynaksiz, perde, perdeOner, girdiYaz, pozitif, sayiYaz, turDegistir, VARSAYILAN_HAT, yeniKanalSatiri, yaklasikYaz, type JetSonuc, type PerdeSonuc } from './hesap'
import { jetOner } from './otopark'
import { JET_KAYNAK_SIRASI, KAYNAK, PERDE_KAYNAK_SIRASI } from './kaynak'
import { HESAP_VERISI } from './veri'

/* Altın değerler: şartname HS-24, HS-58, HS-79, HS-98 (prototip hesabı node ile koşuldu, 22 Aralık). */
const PERDE_VARSAYILAN = { en: '1.5', boy: '2.5', uygulama: 'konfor', ruzgar: 'yok', trafik: 'orta' }
const JET_VARSAYILAN = { tip: 'otopark', mod: 'normal', boy: '50', en: '20', yukseklik: '3', kapasite: '40', trafik: '100' }

function perdeTam(g = PERDE_VARSAYILAN): PerdeSonuc {
  const s = perde(g)
  if (s.hata !== undefined) throw new Error('perde hata verdi')
  return s
}
function jetTam(g = JET_VARSAYILAN): JetSonuc {
  const s = jet(g)
  if (s.hata !== undefined) throw new Error('jet hata verdi')
  return s
}

describe('hava debisi (HS-24, HS-109)', () => {
  it('20 m², 2,7 m, 6 1/h → hacim 54, debi 325 m³/h (324 → 5 üst katı)', () => {
    expect(havaDebisi('20', '2.7', '6')).toEqual({ V: 54, Q: 325 })
  })
  it('virgüllü ondalık kabul edilir', () => {
    expect(havaDebisi('20', '2,7', '6').Q).toBe(325)
  })
  it('boş, sıfır, negatif, harf → null', () => {
    expect(havaDebisi('', '2.7', '6')).toEqual({ V: null, Q: null })
    expect(havaDebisi('0', '2.7', '6').Q).toBeNull()
    expect(havaDebisi('-3', '2.7', '6').Q).toBeNull()
    expect(havaDebisi('abc', '2.7', '6').Q).toBeNull()
    expect(havaDebisi('20', '2.7', '').V).toBe(54)
    expect(havaDebisi('20', '2.7', '').Q).toBeNull()
  })
})

describe('basınç kaybı hattı (HS-58, HS-56, HS-57)', () => {
  it('varsayılan hat, debi 325 → 131,50 Pa, ekranda 135 Pa, uyarı yok', () => {
    const s = hatHesapla(VARSAYILAN_HAT, '', 325)
    expect(s.HQ).toBe(325)
    expect(s.TOP).toBeCloseTo(131.501, 2) /* elle: (50 + 50 + 10 × 0,593 + (2 × 0,35 + 1,0) × 4,95) × 1,15 */
    expect(s.topPa).toBe(135)
    expect(s.hizUyarisi).toEqual([false, false, false])
  })
  it('hat debisi kutusu doluysa Q yerine o kullanılır', () => {
    expect(hatHesapla(VARSAYILAN_HAT, '500', 325).HQ).toBe(500)
  })
  it('hepsi silinirse toplam 0 Pa', () => {
    const s = hatHesapla([], '', 325)
    expect(s.TOP).toBe(0)
    expect(s.topPa).toBe(0)
  })
  it('debi geçersizken kanal 0 Pa eleman sayılır: menfez 50 + panjur 50, × 1,15 → 115 Pa', () => {
    const s = hatHesapla(VARSAYILAN_HAT, '', null)
    expect(s.HQ).toBeNull()
    expect(s.TOP).toBeCloseTo(115, 6)
    expect(s.topPa).toBe(115)
    expect(s.gecerli).toEqual([true, false, true])
  })
  it('gerçek hız 8 m/s üstündeyse kanal satırı hız uyarısı verir', () => {
    const hat = [{ ...yeniKanalSatiri(1), cap: '100' }]
    expect(hatHesapla(hat, '', 2000).hizUyarisi).toEqual([true])
  })
  it('kanal türüne geçişte boş alan varsayılanla dolar, dolu değer korunur; eleman türünde yalnız tip değişir (HS-48)', () => {
    const doldu = turDegistir({ id: 9, tip: 'menfez' }, 'dikdortgen')
    expect(doldu).toMatchObject({ tip: 'dikdortgen', cap: '200', a: '300', b: '200', boy: '5', dirsek: '0', te: '0', damper: '0', gc: '0' })
    expect(turDegistir({ id: 9, tip: 'yuvarlak', cap: '315', boy: '12' }, 'dikdortgen')).toMatchObject({ cap: '315', boy: '12' })
    expect(turDegistir({ id: 9, tip: 'yuvarlak', cap: '315' }, 'panjur')).toEqual({ id: 9, tip: 'panjur', cap: '315' })
  })
})

describe('hava perdesi (HS-79, HS-71, HS-72)', () => {
  it('varsayılan: 2121 m³/h, 9,4 m/s, zemin 2,91 m/s, 56 W, nozul 1,5 m · 42 mm, yeterlilik iyi', () => {
    const s = perdeTam()
    expect(s.debi).toBe(2121)
    expect(s.cikisHiz).toBe(9.4)
    expect(s.zeminHiz).toBe(2.91)
    expect(s.zeminHedef).toBe(2.25)
    expect(s.zeminMin).toBe(2)
    expect(s.guc).toBe(56)
    expect(s.nozulEn).toBe(1.5)
    expect(s.nozulDerinlik).toBeCloseTo(42, 6)
    expect(s.yeterlilik).toBe('iyi')
    expect(s.uyari).toEqual([])
  })
  it('kaynaksız katsayıya dayanan satırlar bayraklı, nozul eni bayraksız (HS-70)', () => {
    const s = perdeTam()
    expect(s.yaklasik).toEqual({ debi: true, cikisHiz: true, zeminHiz: true, guc: true, nozulDerinlik: true, yeterlilik: true })
  })
  it('sınır dışı ya da boş ölçü hata verir', () => {
    expect(perde({ ...PERDE_VARSAYILAN, en: '0.4' })).toEqual({ hata: 'hp.hata-olcu' })
    expect(perde({ ...PERDE_VARSAYILAN, en: '10.1' })).toEqual({ hata: 'hp.hata-olcu' })
    expect(perde({ ...PERDE_VARSAYILAN, boy: '6.1' })).toEqual({ hata: 'hp.hata-olcu' })
    expect(perde({ ...PERDE_VARSAYILAN, boy: '' })).toEqual({ hata: 'hp.hata-olcu' })
    expect(perde({ ...PERDE_VARSAYILAN, en: 'x' })).toEqual({ hata: 'hp.hata-olcu' })
  })
  it('uyarılar: yükseklik > 3, şiddetli rüzgâr, en > 2,5', () => {
    const s = perdeTam({ ...PERDE_VARSAYILAN, en: '3', boy: '3.5', ruzgar: 'siddetli' })
    expect(s.uyari).toEqual(['hp.uy-yuksek', 'hp.uy-ruzgar', 'hp.uy-genis'])
  })
  it('öneri: varsayılanda iki seri, VRT-65158 ×1 (2200) ve VRT-65197 ×1 (2500)', () => {
    const o = perdeOner(perdeTam(), HESAP_VERISI)
    expect(o.yok).toBeNull()
    expect(o.liste.map((m) => [m.sku, m.n, m.toplamDebi])).toEqual([['VRT-65158', 1, 2200], ['VRT-65197', 1, 2500]])
  })
  it('öneri boş durumları: girdi hatası, veri okunamadı, yükseklik > 4, hız yetmiyor', () => {
    expect(perdeOner(perde({ ...PERDE_VARSAYILAN, en: '' }), HESAP_VERISI).yok).toBe('hp.oner-girdi')
    expect(perdeOner(perdeTam(), null).yok).toBe('hp.oner-veri')
    expect(perdeOner(perdeTam(), { perde: { model: [] } }).yok).toBe('hp.oner-veri')
    expect(perdeOner(perdeTam({ ...PERDE_VARSAYILAN, boy: '4.5' }), HESAP_VERISI).yok).toBe('hp.oner-yuksek')
    expect(perdeOner(perdeTam({ ...PERDE_VARSAYILAN, uygulama: 'soguk', ruzgar: 'siddetli', trafik: 'yuksek' }), HESAP_VERISI).yok).toBe('hp.oner-hiz')
  })
})

describe('jet fan (HS-98, HS-94, HS-96)', () => {
  it('otopark 50×20×3 m, kapasite 40, trafik 100 → 18000 m³/h taban alanı belirler', () => {
    const s = jetTam()
    expect(s.hacim).toBe(3000)
    expect(s.debi).toBe(18000)
    expect(s.belirleyen).toBe('alan')
    expect(s.debiCo).toBe(14026)
    expect(s.aracSayisi).toBe(90)
    expect(s.ach).toBe(6)
    expect(s.hiz).toBe(0.08)
    expect(s.itki).toBe(0.5)
    expect(s.anaFanDebi).toBe(27000)
    expect(s.uyari).toEqual([])
  })
  it('hata: ölçü 0 ya da boş; negatif araç sayısı. Boş kapasite 0 sayılır (prototip davranışı)', () => {
    expect(jet({ ...JET_VARSAYILAN, boy: '0' })).toEqual({ hata: 'jf.hata-olcu' })
    expect(jet({ ...JET_VARSAYILAN, en: '' })).toEqual({ hata: 'jf.hata-olcu' })
    expect(jet({ ...JET_VARSAYILAN, kapasite: '-1' })).toEqual({ hata: 'jf.hata-arac' })
    expect(jet({ ...JET_VARSAYILAN, trafik: '-5' })).toEqual({ hata: 'jf.hata-arac' })
    expect(jet({ ...JET_VARSAYILAN, kapasite: '' }).hata).toBeUndefined()
  })
  it('tünel + duman: kritik hız uyarısı, ana fan satırı yok olsa da hesap çalışır', () => {
    const s = jetTam({ ...JET_VARSAYILAN, tip: 'tunel', mod: 'duman', boy: '500', en: '10', yukseklik: '6' })
    expect(s.uyari).toEqual(['jf.uy-kritik'])
    expect(s.belirleyen).toBe('duman')
    expect(s.debi).toBe(Math.round(3 * 10 * 6 * 3600))
  })
  it('kapasite taban alanına sığmıyorsa uyarı', () => {
    expect(jetTam({ ...JET_VARSAYILAN, kapasite: '200' }).uyari).toContain('jf.uy-kapasite')
  })
  it('öneri: varsayılanda üç seri ×2 (VRT-45653 85 N F300/120, yan yana 15 m, arka arkaya 55 m)', () => {
    const o = jetOner(jetTam(), HESAP_VERISI)
    expect(o.yok).toBeNull()
    expect(o.liste.map((m) => [m.sku, m.n])).toEqual([['VRT-45653', 2], ['VRT-45659', 2], ['VRT-45719', 2]])
    const ilk = o.liste[0]
    expect(ilk?.itki).toBe(85)
    expect(ilk?.sinif).toBe('F300/120')
    expect(ilk?.aralik).toMatchObject({ yan: 15, seri: 55 })
  })
  it('öneri boş durumları', () => {
    expect(jetOner(jet({ ...JET_VARSAYILAN, boy: '' }), HESAP_VERISI).yok).toBe('jf.oner-girdi')
    expect(jetOner(jetTam(), null).yok).toBe('jf.oner-veri')
    expect(jetOner(jetTam({ ...JET_VARSAYILAN, boy: '10', en: '3', yukseklik: '2', trafik: '6000', kapasite: '2000' }), HESAP_VERISI).yok).toBe('jf.oner-yok')
  })
  it('aralık tablosu: itki tablodaki en büyük uygun satır; 30 N altı ilk satır ve altinda', () => {
    expect(aralik(85, HESAP_VERISI)).toMatchObject({ itki: 80, yan: 15, seri: 55, altinda: false })
    expect(aralik(10, HESAP_VERISI)).toMatchObject({ itki: 30, yan: 8, seri: 15, altinda: true })
    expect(aralik(10, null)).toBeNull()
  })
})

describe('sabitler ve veri (HS-116…HS-127)', () => {
  it('43 sabit + otopark kat planının 6 sabiti (TSR-332); perde listesi 21, jet listesi 23 satır, hepsi KAYNAK içinde', () => {
    expect(Object.keys(KAYNAK).filter((a) => !a.startsWith('ot'))).toHaveLength(43)
    expect(Object.keys(KAYNAK).filter((a) => a.startsWith('ot'))).toHaveLength(6)
    expect(PERDE_KAYNAK_SIRASI).toHaveLength(21)
    expect(JET_KAYNAK_SIRASI).toHaveLength(23)
    for (const a of [...PERDE_KAYNAK_SIRASI, ...JET_KAYNAK_SIRASI]) expect(KAYNAK).toHaveProperty(a)
  })
  it('kaynaksız ve örnek sabit yaklaşık sayılır, kaynaklı sayılmaz', () => {
    expect(kaynaksiz(['hpHedefKonfor'])).toBe(true)
    expect(kaynaksiz(['jfSurtunme'])).toBe(true)
    expect(kaynaksiz(['rho', 'jfAlanDebi'])).toBe(false)
  })
  it('veri: 8 perde, 37 jet fan, 4 aralık satırı; seri sayıları 8/24/2/3', () => {
    expect(HESAP_VERISI.perde?.model).toHaveLength(8)
    const jm = HESAP_VERISI.jet?.model ?? []
    expect(jm).toHaveLength(37)
    const say = (s: string): number => jm.filter((m) => m.seri === s).length
    expect([say('vortice-jet-a'), say('vortice-jet-a-f400'), say('vortice-jet-r'), say('vortice-jet-r-f400')]).toEqual([8, 24, 2, 3])
    expect(HESAP_VERISI.jet?.aralik?.tablo).toHaveLength(4)
  })
})

describe('biçim (HS-7)', () => {
  it('TR ve EN sayı biçimi', () => {
    expect(sayiYaz(2121, 'tr-TR')).toBe('2.121')
    expect(sayiYaz(9.4, 'tr-TR', 1)).toBe('9,4')
    expect(sayiYaz(2121, 'en-GB')).toBe('2,121')
    expect(sayiYaz(9.4, 'en-GB', 1)).toBe('9.4')
    expect(sayiYaz(null, 'tr-TR')).toBe('–')
    expect(sayiYaz(Number.NaN, 'tr-TR')).toBe('–')
  })
  it('girdi kutusu yazımı: TR ondalık virgül, EN ondalık nokta (TSR-328)', () => {
    expect(girdiYaz('2.7', 'TR')).toBe('2,7')
    expect(girdiYaz('2,7', 'TR')).toBe('2,7')
    expect(girdiYaz('2,7', 'EN')).toBe('2.7')
    expect(girdiYaz('2.7', 'EN')).toBe('2.7')
    expect(girdiYaz('30,5', 'EN')).toBe('30.5')
    expect(girdiYaz('', 'EN')).toBe('')
    expect(girdiYaz(undefined, 'TR')).toBe('')
    expect(girdiYaz('2.', 'TR')).toBe('2,')
  })
  it('iki yazım da aynı sayıyı verir', () => {
    for (const [a, b] of [['2.7', '2,7'], ['30.5', '30,5'], ['1.5', '1,5']] as const) expect(pozitif(a)).toBe(pozitif(b))
    expect(pozitif(girdiYaz('2,7', 'EN'))).toBe(2.7)
    expect(pozitif(girdiYaz('2.7', 'TR'))).toBe(2.7)
  })
  it('yaklaşık işareti', () => {
    expect(yaklasikYaz(true, '5 W')).toBe('≈ 5 W')
    expect(yaklasikYaz(false, '5 W')).toBe('5 W')
  })
})
