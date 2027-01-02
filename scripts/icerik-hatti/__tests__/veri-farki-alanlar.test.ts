/**
 * KATALOG · KTL-354: fark üretici alan genişlemesi (föy + kart-dili ↔ UnoPIM ↔ canlı). Saf işlevler; dosya ve ağ yok.
 * Gerçek eşleme tablosu ürün sayfasının alan sözlüğüyle (apps/site teknik-alanlar.json) karşılaştırılır: sözlükte olan canlı anahtar eşlemede de olmalı.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  ALAN_ESLEME,
  alanBozmaKorlari,
  alanBozmaUygula,
  alanKarsilastir,
  alanOzetle,
  alanToplamKontrol,
  atlananSayilari,
  basamak,
  beklenenHucreSayisi,
  beslemeAyristir,
  birimCevir,
  foyAyristir,
  foyCakismalari,
  foyHucreleri,
  hukum,
  NORMAL,
  sayiAyni,
  sayiAyristir,
  sicaklikAyristir,
  ZATEN_OLCULEN,
} from '../veri-farki-alanlar.mjs'

type Sozluk = { alanlar: Record<string, { db: string[]; dbEs: string[] }> }
const sozluk = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'apps', 'site', 'lib', 'katalog', 'sayfa', 'teknik-alanlar.json'), 'utf8')) as Sozluk

describe('ayrıştırıcılar', () => {
  it('sayı: virgül, Unicode eksi, birimli metin; aralık ve ek açıklama ölçülemedi', () => {
    expect(sayiAyristir('12,5')).toEqual({ deger: 12.5 })
    expect(sayiAyristir('−5')).toEqual({ deger: -5 })
    expect(sayiAyristir('12 kg')).toEqual({ deger: 12 })
    expect(sayiAyristir(7)).toEqual({ deger: 7 })
    expect(sayiAyristir('2,3 / 4').olculemedi).toBeTruthy()
    expect(sayiAyristir('80 (istek üzerine 120)').olculemedi).toBeTruthy()
    expect(sayiAyristir('').olculemedi).toBeTruthy()
    expect(sayiAyristir(null).olculemedi).toBeTruthy()
  })
  it('sıcaklık: tek sayı ve aralık (üst sınır alınır, alt sınır saklanır); ek açıklama ölçülemedi', () => {
    expect(sicaklikAyristir('45')).toEqual({ deger: 45 })
    expect(sicaklikAyristir('-25 / +50')).toEqual({ deger: 50, alt: -25, aralik: true })
    expect(sicaklikAyristir('−20 / +40')).toEqual({ deger: 40, alt: -20, aralik: true })
    expect(sicaklikAyristir('-20…85')).toEqual({ deger: 85, alt: -20, aralik: true })
    expect(sicaklikAyristir('5 – 32')).toEqual({ deger: 32, alt: 5, aralik: true })
    expect(sicaklikAyristir('80 (istek üzerine 120)').olculemedi).toBeTruthy()
    expect(sicaklikAyristir('-20ºC to 60ºC')).toEqual({ deger: 60, alt: -20, aralik: true })
  })
  it('UnoPIM ölçü nesnesi ({amount, symbol}) okunur; birim canlı alanınkine çevrilir, çevrilemezse ölçülemedi', () => {
    expect(sayiAyristir({ amount: '37.0000', symbol: 'kg', unit: 'KILOGRAM' })).toEqual({ deger: 37, birim: 'kg' })
    const h = foyHucreleri(foy({ 'VRT-8': { agirlik: [37, 'kg'], motorGucu: [1.5, 'kW'], cap: [315, 'mm'] } }), { dal: {} })
    const um = harita({ 'VRT-8': { weight_kg: { amount: '37.0000', symbol: 'kg' }, permissible_motor_power_w: { amount: '1.5', symbol: 'kW' }, diameter_mm: { amount: '315', symbol: 'furlong' } } })
    const s = Object.fromEntries(alanKarsilastir(h, um, um).map((r) => [r.anahtar, r]))
    expect(s.agirlik.unopimDurum).toBe('ayni')
    expect(s.motorGucu.unopimDurum).toBe('ayni') // 1,5 kW → 1500 W
    expect(s.cap.unopimDurum).toBe('olculemedi')
  })
  it('IP, faz, yangın, yalıtım/koruma sınıfı', () => {
    expect(NORMAL.ip('IP45')).toEqual({ deger: 'IP45' })
    expect(NORMAL.ip('ip x4')).toEqual({ deger: 'IPX4' })
    expect(NORMAL.ip('45').olculemedi).toBeTruthy()
    expect(NORMAL.faz('1~')).toEqual({ deger: '1' })
    expect(NORMAL.faz('3')).toEqual({ deger: '3' })
    expect(NORMAL.faz('tek').olculemedi).toBeTruthy()
    expect(NORMAL.yangin('F400/120')).toEqual({ deger: 'F400/120' })
    expect(NORMAL.yalitim('sınıf II')).toEqual({ deger: 'II', kavram: 'electrical_protection_class' })
    expect(NORMAL.yalitim('I (topraklama gerekli)')).toEqual({ deger: 'I', kavram: 'electrical_protection_class' })
    expect(NORMAL.yalitim('class F')).toEqual({ deger: 'F', kavram: 'insulation_class' })
    expect(NORMAL.yalitim('Class B')).toEqual({ deger: 'B', kavram: 'insulation_class' })
    expect(NORMAL.yalitim('belirsiz').olculemedi).toBeTruthy()
  })
  it('filtre sınıf kodları ve ATEX belirteçleri', () => {
    expect(NORMAL.filtre('ISO Coarse > %80 (G3), yıkanabilir')).toEqual({ deger: 'G3' })
    expect(NORMAL.filtre('ePM10 %50 (M5) + Coarse %30 (G3)')).toEqual({ deger: 'G3+M5' })
    expect(NORMAL.filtre('yok').olculemedi).toBeTruthy()
    const a = NORMAL.atex('Zone 2 · Kategori 3G (IE3 motor)') as { belirtec: Set<string> }
    expect([...a.belirtec].sort()).toEqual(['kat3G', 'zone2'])
    expect(NORMAL.atex('motor').olculemedi).toBeTruthy()
  })
  it('besleme: tek gerilim, çift gerilim, aralık, birden çok aralık, tire türleri, frekans kümesi, belirsiz çift', () => {
    expect(beslemeAyristir('230 V · 50 Hz (tek faz)')).toEqual({ noktalar: [230], araliklar: [], frekans: [50], belirsiz: null })
    expect(beslemeAyristir('230/400 V · 50 Hz').noktalar).toEqual([230, 400])
    expect(beslemeAyristir('220–240 V · 50/60 Hz')).toEqual({ noktalar: [], araliklar: [[220, 240]], frekans: [50, 60], belirsiz: null })
    expect(beslemeAyristir('220…240 V · 50–60 Hz')).toEqual({ noktalar: [], araliklar: [[220, 240]], frekans: [50, 60], belirsiz: null })
    expect(beslemeAyristir('220-380 · 240-415 V').araliklar).toEqual([[220, 380], [240, 415]])
    expect(beslemeAyristir('230-400 V ya da 400-690 V').araliklar).toEqual([[230, 400], [400, 690]])
    expect(beslemeAyristir('220/380 · 240/415 V · 50 Hz').belirsiz).toMatch(/çift gerilim/)
    expect(beslemeAyristir('50 Hz').noktalar).toEqual([])
  })
  it('basamak ve ondalık/binlik belirsizliği: "1.240" ölçülemedi; büyük İ metin normalinde i olur', () => {
    expect(basamak(13.5)).toBe(1)
    expect(basamak(40)).toBe(0)
    expect(basamak(0.25)).toBe(2)
    expect(sayiAyristir('1.240').olculemedi).toMatch(/belirsiz/)
    expect(sayiAyristir('1,240').olculemedi).toMatch(/belirsiz/)
    expect(sayiAyristir('12,24')).toEqual({ deger: 12.24 })
    expect(sayiAyristir('0,240')).toEqual({ deger: 0.24 }) // başı sıfır: binlik olamaz
    expect(sayiAyristir({ amount: '315.000', symbol: 'mm' })).toEqual({ deger: 315, birim: 'mm' }) // UnoPIM makine biçimi
    expect(NORMAL.metin('İstek')).toEqual({ deger: 'istek' })
  })
  it('birim çevrimi: kW ↔ W; tanımsız birim null', () => {
    expect(birimCevir(1.5, 'kW', 'W')).toBe(1500)
    expect(birimCevir(500, 'W', 'kW')).toBe(0.5)
    expect(birimCevir(10, 'mm', 'mm')).toBe(10)
    expect(birimCevir(10, 'kg', 'mm')).toBeNull()
  })
  it('eşitlik toleransı yazılan basamağa bağlı: 0,10 ↔ 0,15 farklı, yuvarlama farkı aynı, kW↔W çevrimi', () => {
    expect(sayiAyni(0.1, 'A', 0.15, 'A')).toBe(false)
    expect(sayiAyni(0.25, 'A', 0.25, 'A')).toBe(true)
    expect(sayiAyni(13.5, 'kg', 13.48, 'kg')).toBe(true) // föy bir basamak yazılmış: yarım basamak payı
    expect(sayiAyni(13.5, 'kg', 13.6, 'kg')).toBe(false)
    expect(sayiAyni(13.5, 'kg', 14, 'kg')).toBe(false) // fark tam yarım basamağın üstünde: yuvarlama değil gerçek fark
    expect(sayiAyni(0.5, 'kW', 0.55, 'kW')).toBe(false)
    expect(sayiAyni(8.5, 'm/s', 9.5, 'm/s')).toBe(false)
    expect(sayiAyni(1000, 'W', 1004, 'W')).toBe(false) // eski %0,5 payı artık yok: tamsayı yazılmışsa yarım birim
    expect(sayiAyni(1.5, 'kW', 1500, 'W')).toBe(true)
    expect(sayiAyni(1.5, 'kW', 1600, 'W')).toBe(false)
    expect(sayiAyni(10, 'kg', 10, 'mm')).toBeNull() // çevrilemeyen birim
  })
  it('föy girdisi: eşleme yoksa, ölçü sırası belirsizse ve boşsa ölçülemedi (sessiz atlama yok)', () => {
    expect(foyAyristir('yokBoyleBirAlan', [1, '']).olculemedi).toMatch(/eşleme tablosunda yok/)
    expect(foyAyristir('olcu', ['950 × 305 × 235', 'mm']).olculemedi).toMatch(/sırası/)
    expect(foyAyristir('agirlik', ['', 'kg']).olculemedi).toBeTruthy()
    expect(foyAyristir('agirlik', [13.5, 'kg'])).toEqual({ deger: 13.5, birim: 'kg' })
    expect(foyAyristir('agirlik', [13.5, 'bilinmeyen']).olculemedi).toMatch(/birim/)
  })
})

describe('eşleme tablosu ürün sayfası sözlüğüyle tutarlı', () => {
  it('eşlemedeki her canlı alan, sözlüğün aynı satırındaki db/dbEs anahtarlarından biridir', () => {
    for (const [anahtar, k] of Object.entries(ALAN_ESLEME)) {
      const s = sozluk.alanlar[anahtar]
      if (!s || !k.canli.length) continue
      // `yalitim` föy satırı iki kavram taşır; I/II koruma sınıfının sözlük satırı `elkoruma`dır
      const ek = anahtar === 'yalitim' ? sozluk.alanlar.elkoruma : undefined
      // sayfanın EK_ANAHTAR kuralı (teknik-gruplari.ts): hava hızı sözlükte yalnız max'ı taşır, min uç sayfa kuralıyla eklenir
      // ve ikinci-paket.ts: çalışma sıcaklığı min+max çifti sözlükte değil sayfa kuralında
      const sayfaEki = anahtar === 'havaHizi' ? ['airflow_speed_min_ms'] : anahtar === 'sicaklik' ? ['min_operating_temperature_c', 'max_operating_temperature_c'] : []
      const izinli = new Set([...s.db, ...s.dbEs, ...(ek?.db ?? []), ...(ek?.dbEs ?? []), ...sayfaEki])
      for (const c of k.canli) expect(izinli.has(c.alan), `${anahtar} → ${c.alan}`).toBe(true)
    }
  })
  it('zaten ölçülen yedi alanın föy anahtarları eşlemede yok', () => {
    for (const a of ZATEN_OLCULEN) expect(ALAN_ESLEME[a]).toBeUndefined()
  })
})

const foy = (d: Record<string, Record<string, unknown>>) => ({ d })
const harita = (o: Record<string, Record<string, unknown>>) => new Map(Object.entries(o))

describe('foyHucreleri ve alanKarsilastir', () => {
  const teknik = foy({
    'VRT-1': { agirlik: [13.5, 'kg'], ip: ['IP45', ''], faz: ['1~', ''], sicaklik: ['-20 / +40', '°C'], motorGucu: [1.5, 'kW'], besleme: ['230 V · 50 Hz', ''], debi: [460, 'm³/h'], olcu: ['950 × 305 × 235', 'mm'], yalitim: ['sınıf II', ''] },
  })
  const kart = { dal: { 'duct-fans': { 'seri-a': [['A', 'VRT-2', '', 1, 2, 3, null, 'AC', null, { guc: [80, 'W'], isitma: [7, 'kW'], akim: [0.7, 'A'], uyumlu: ['X', ''] }]] } } }
  const hucreler = foyHucreleri(teknik, kart)

  it('zaten ölçülen alanlar (debi, akım) ve uyumlu dışarıda; besleme iki alt kurala ayrılır; kart-dili föyden sonra gelir', () => {
    const anahtarlar = hucreler.map((h) => `${h.sku}.${h.anahtar}`).sort()
    expect(anahtarlar).toContain('VRT-1.besleme_gerilim')
    expect(anahtarlar).toContain('VRT-1.besleme_frekans')
    expect(anahtarlar).toContain('VRT-2.guc')
    expect(anahtarlar).toContain('VRT-2.isitma')
    expect(anahtarlar.some((a) => a.endsWith('.debi') || a.endsWith('.akim') || a.endsWith('.uyumlu'))).toBe(false)
  })

  it('aynı / farklı / boş / ölçülemedi / sku yok durumları ve hüküm', () => {
    const canli = harita({ 'VRT-1': { weight_kg: 13.5, ip_rating: 'IP44', phase: '1', max_ambient_temp_c: 40, permissible_motor_power_w: 1500, voltage_v: 230, frequency_hz: 50, electrical_protection_class: 'Class II' } })
    const unopim = harita({ 'VRT-1': { weight_kg: 13.5, ip_rating: 'IP45' } })
    const s = Object.fromEntries(alanKarsilastir(hucreler, unopim, canli).map((r) => [`${r.sku}.${r.anahtar}`, r]))
    expect(s['VRT-1.agirlik'].durum).toBe('ayni')
    expect(s['VRT-1.ip'].durum).toBe('farkli')
    expect(s['VRT-1.ip'].hukum).toBe('paket_adayi') // UnoPIM = prototip, canlı farklı
    expect(s['VRT-1.faz'].durum).toBe('ayni')
    expect(s['VRT-1.sicaklik'].durum).toBe('ayni') // üst sınır 40
    expect(s['VRT-1.motorGucu'].durum).toBe('ayni') // 1,5 kW = 1500 W
    expect(s['VRT-1.besleme_gerilim'].durum).toBe('ayni')
    expect(s['VRT-1.besleme_frekans'].durum).toBe('ayni')
    expect(s['VRT-1.yalitim'].durum).toBe('ayni') // II → electrical_protection_class
    expect(s['VRT-1.olcu'].durum).toBe('olculemedi')
    expect(s['VRT-1.olcu'].neden).toMatch(/sırası/)
    expect(s['VRT-2.guc'].durum).toBe('sku_yok')
    expect(s['VRT-2.guc'].hukum).toBe('sku_yok')
  })

  it('güç: ikisinden biri tutarsa aynı; tutan sitenin gösterdiği (ilk dolu) alan değilse "farklı alan" işaretlenir ve özette sayılır', () => {
    const h = foyHucreleri(foy({ 'VRT-6': { guc: [80, 'W'] }, 'VRT-7': { guc: [80, 'W'] } }), { dal: {} })
    const canli = harita({ 'VRT-6': { max_absorbed_power_w: 80, rated_power_w: 60 }, 'VRT-7': { max_absorbed_power_w: 95, rated_power_w: 80 } })
    const s = alanKarsilastir(h, harita({}), canli)
    const r6 = s.find((x) => x.sku === 'VRT-6')!; const r7 = s.find((x) => x.sku === 'VRT-7')!
    expect(r6.durum).toBe('ayni'); expect(r6.farkliAlan).toBe(false); expect(r6.canliAlan).toBe('max_absorbed_power_w')
    expect(r7.durum).toBe('ayni'); expect(r7.farkliAlan).toBe(true); expect(r7.canliAlan).toBe('rated_power_w'); expect(r7.birincilAlan).toBe('max_absorbed_power_w')
    expect(alanOzetle(s).guc.farkliAlan).toBe(1)
  })

  it('prototipte dolu canlıda boş; canlı = UnoPIM ve prototip farklı → prototip düzeltmesi', () => {
    const canli = harita({ 'VRT-1': { weight_kg: 14, phase: '3' } })
    const unopim = harita({ 'VRT-1': { weight_kg: 14, phase: '3' } })
    const s = Object.fromEntries(alanKarsilastir(hucreler, unopim, canli).map((r) => [`${r.sku}.${r.anahtar}`, r]))
    expect(s['VRT-1.agirlik'].durum).toBe('farkli')
    expect(s['VRT-1.agirlik'].hukum).toBe('prototip_duzelt')
    expect(s['VRT-1.ip'].durum).toBe('bos')
    expect(s['VRT-1.ip'].hukum).toBe('ikisi_bos')
  })

  it('canlıda dolu ama ayrıştırılamayan değer ölçülemedi, sessizce "aynı" ya da "boş" sayılmaz', () => {
    const canli = harita({ 'VRT-1': { weight_kg: 'yaklaşık on üç', ip_rating: 'çok yüksek' } })
    const s = Object.fromEntries(alanKarsilastir(hucreler, harita({ 'VRT-1': {} }), canli).map((r) => [`${r.sku}.${r.anahtar}`, r]))
    expect(s['VRT-1.agirlik'].durum).toBe('olculemedi')
    expect(s['VRT-1.ip'].durum).toBe('olculemedi')
  })

  it('yalıtım: her iki canlı alana bakılır ("Class II" insulation_class içinde de bulunur); tutmayan dolu alan farklı sayılır', () => {
    const h = foyHucreleri(foy({ 'VRT-3': { yalitim: ['class F', ''] }, 'VRT-4': { yalitim: ['sınıf II', ''] }, 'VRT-8': { yalitim: ['sınıf II', ''] }, 'VRT-10': { yalitim: ['sınıf II', ''] } }), { dal: {} })
    const canli = harita({
      'VRT-3': { insulation_class: 'Class F', electrical_protection_class: 'II' },
      'VRT-4': { insulation_class: 'F' }, // föy II, canlıda yalnız F: farklı (sessizce boş sayılmaz)
      'VRT-8': { insulation_class: 'Class II' }, // canlıda 66 kayıt bu biçimde: tutan alan insulation_class
      'VRT-10': { electrical_protection_class: 'II' },
    })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), canli).map((r) => [r.sku, r]))
    expect(s['VRT-3'].durum).toBe('ayni')
    expect(s['VRT-4'].durum).toBe('farkli')
    expect(s['VRT-8'].durum).toBe('ayni')
    expect(s['VRT-8'].canliAlan).toBe('insulation_class')
    expect(s['VRT-10'].durum).toBe('ayni')
    expect(s['VRT-10'].farkliAlan).toBe(false)
  })

  it('sıcaklık: föy aralığı sayfanın gösterdiği min+max çalışma çiftiyle karşılaştırılır; tek değer ortam ya da en yüksek çalışma sıcaklığıyla', () => {
    const h = foyHucreleri(foy({ 'VRT-1': { sicaklik: ['-25 / +50', '°C'] }, 'VRT-2': { sicaklik: ['-25 / +50', '°C'] }, 'VRT-3': { sicaklik: ['50', '°C'] }, 'VRT-4': { sicaklik: ['-25 / +50', '°C'] } }), { dal: {} })
    const canli = harita({
      'VRT-1': { min_operating_temperature_c: -25, max_operating_temperature_c: 50 }, // max_ambient boş, çift dolu: eskiden yanlış "boş" çıkıyordu
      'VRT-2': { min_operating_temperature_c: -20, max_operating_temperature_c: 50 },
      'VRT-3': { max_operating_temperature_c: 50 },
      'VRT-4': { max_ambient_temp_c: 50 }, // yalnız üst sınır: alt sınırın canlı karşılığı yok → aynı ama kısmi
    })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), canli).map((r) => [r.sku, r]))
    expect(s['VRT-1'].durum).toBe('ayni')
    expect(s['VRT-2'].durum).toBe('farkli')
    expect(s['VRT-3'].durum).toBe('ayni')
    expect(s['VRT-4'].durum).toBe('ayni'); expect(s['VRT-4'].kismi).toBe(true)
  })

  it('hava hızı: sayfa min–max aralığı gösterir; föy tek değerse karşılaştırılamaz (ölçülemedi), tek uçlu canlıda karşılaştırılır', () => {
    const h = foyHucreleri(foy({ 'VRT-1': { havaHizi: [8.5, 'm/s'] }, 'VRT-2': { havaHizi: [8.5, 'm/s'] }, 'VRT-3': { havaHizi: [8.5, 'm/s'] } }), { dal: {} })
    const canli = harita({ 'VRT-1': { airflow_speed_min_ms: 8.5, airflow_speed_max_ms: 12 }, 'VRT-2': { airflow_speed_min_ms: 8.5 }, 'VRT-3': { airflow_speed_max_ms: 9.5 } })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), canli).map((r) => [r.sku, r]))
    expect(s['VRT-1'].durum).toBe('olculemedi'); expect(s['VRT-1'].neden).toMatch(/aralığı/)
    expect(s['VRT-2'].durum).toBe('ayni')
    expect(s['VRT-3'].durum).toBe('farkli')
  })

  it('ATEX: "2G/D" iki belirteç, "3 G" boşluklu; canlıda bölge yoksa yalnız kategori ve kısmi; sayfa ilk dolu alanı gösterir', () => {
    expect([...(NORMAL.atex('II 2G/D') as { belirtec: Set<string> }).belirtec].sort()).toEqual(['kat2D', 'kat2G'])
    expect([...(NORMAL.atex('Category 3 G') as { belirtec: Set<string> }).belirtec]).toEqual(['kat3G'])
    expect([...(NORMAL.atex('Zone 22') as { belirtec: Set<string> }).belirtec]).toEqual(['zone22'])
    const h = foyHucreleri(foy({ 'VRT-1': { atex: ['Zone 2 · Kategori 3G', ''] }, 'VRT-2': { atex: ['Zone 2 · Kategori 3G', ''] } }), { dal: {} })
    const canli = harita({ 'VRT-1': { atex_marking: 'II 3G Ex' }, 'VRT-2': { atex_marking: 'II 2G Ex', atex_zone: 'Zone 2, Category 3G' } })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), canli).map((r) => [r.sku, r]))
    expect(s['VRT-1'].durum).toBe('ayni'); expect(s['VRT-1'].kismi).toBe(true)
    expect(s['VRT-2'].durum).toBe('farkli') // sayfa atex_marking'i gösterir (2G): atex_zone'daki 3G'ye bakılmaz
  })

  it('besleme: birden çok föy aralığı/gerilim sayfada yalnız voltage_v gösterildiği için kısmi işaretlenir', () => {
    const h = foyHucreleri(foy({ 'VRT-1': { besleme: ['230-400 V ya da 400-690 V', ''] }, 'VRT-2': { besleme: ['220/380 · 240/415 V', ''] } }), { dal: {} })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), harita({ 'VRT-1': { voltage_v: 400 }, 'VRT-2': { voltage_v: 380 } })).map((r) => [`${r.sku}.${r.anahtar}`, r]))
    expect(s['VRT-1.besleme_gerilim'].durum).toBe('ayni'); expect(s['VRT-1.besleme_gerilim'].kismi).toBe(true)
    expect(s['VRT-2.besleme_gerilim'].durum).toBe('olculemedi')
  })

  it('voltage_v boşken sayfa min/max çiftini gösterir: föy aralığı AYNEN o çift olmalı; Danfoss "3 V" ve alt-sınır tek sayı kısmi', () => {
    const h = foyHucreleri(foy({
      'VRT-1': { besleme: ['220–240 V · 50 Hz', ''] }, 'VRT-2': { besleme: ['220–240 V · 50 Hz', ''] }, 'VRT-3': { besleme: ['220-380 · 240-415 V · 50 Hz', ''] },
      'DAN-1': { gerilim: [3, 'V'] }, 'AVE-1': { gerilim: [200, 'V'] }, 'VRT-4': { besleme: ['230 V · 50 Hz', ''] },
    }), { dal: {} })
    const canli = harita({
      'VRT-1': { min_voltage_v: 220, max_voltage_v: 240 }, 'VRT-2': { min_voltage_v: 220, max_voltage_v: 415 }, 'VRT-3': { min_voltage_v: 220, max_voltage_v: 415 },
      'DAN-1': { min_voltage_v: 380, max_voltage_v: 480 }, 'AVE-1': { min_voltage_v: 200, max_voltage_v: 240 }, 'VRT-4': { voltage_v: 230, min_voltage_v: 220, max_voltage_v: 240 },
    })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), canli).filter((r) => r.anahtar !== 'besleme_frekans').map((r) => [r.sku, r]))
    expect(s['VRT-1'].durum).toBe('ayni'); expect(s['VRT-1'].canliAlan).toBe('min+max_voltage_v')
    expect(s['VRT-2'].durum).toBe('farkli') // 220–240 ↔ 220–415: aralık kayması aynı sayılmaz
    expect(s['VRT-3'].durum).toBe('farkli') // iki föy aralığı tek "220–415 V"e çökertilmez: yanlış okunan aralık aynı sayılmaz
    expect(s['DAN-1'].durum).toBe('farkli') // prototip "3 V" (faz sayısı) ↔ 380–480
    expect(s['AVE-1'].durum).toBe('ayni'); expect(s['AVE-1'].kismi).toBe(true)
    expect(s['VRT-4'].durum).toBe('ayni'); expect(s['VRT-4'].canliAlan).toBe('voltage_v') // voltage_v doluysa o gösterilir
  })

  it('ölçü harf biçimi: yalnız canlıda dolu harfler karşılaştırılır; farklıysa farklı, eksikse kısmi, hiçbiri yoksa boş', () => {
    const h = foyHucreleri(foy({ 'VRT-1': { olcu: ['A 156 · B 123 · C 25 · ØD 97', 'mm'] }, 'VRT-2': { olcu: ['A 156 · B 123 · C 25 · ØD 97', 'mm'] }, 'VRT-3': { olcu: ['A 156 · B 123', 'mm'] } }), { dal: {} })
    const canli = harita({ 'VRT-1': { size_a_mm: 156, size_b_mm: 123, size_c_mm: 25, size_d_mm: 97 }, 'VRT-2': { size_a_mm: 156, size_b_mm: 130 }, 'VRT-3': {} })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), canli).map((r) => [r.sku, r]))
    expect(s['VRT-1'].durum).toBe('ayni')
    expect(s['VRT-2'].durum).toBe('farkli'); expect(s['VRT-2'].kismi).toBe(true)
    expect(s['VRT-3'].durum).toBe('bos')
    expect(foyAyristir('olcu', ['tip A · B 5', 'mm']).olculemedi).toMatch(/tanınmadı/)
    expect(foyAyristir('olcu', ['A 5 · A 6', 'mm']).olculemedi).toMatch(/tekrarlı/)
  })

  it('ısıtma: kW girdisi heating_capacity_kw ile kW, heating_power_w ile W olarak karşılaştırılır (yer değiştirmez)', () => {
    const h = foyHucreleri(foy({ 'VRT-1': { isitma: [7, 'kW'] }, 'VRT-2': { isitma: [7, 'kW'] }, 'VRT-3': { isitma: [7, 'kW'] } }), { dal: {} })
    const canli = harita({ 'VRT-1': { heating_capacity_kw: 7 }, 'VRT-2': { heating_power_w: 7000 }, 'VRT-3': { heating_capacity_kw: 7000 } })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), canli).map((r) => [r.sku, r]))
    expect(s['VRT-1'].durum).toBe('ayni')
    expect(s['VRT-2'].durum).toBe('ayni')
    expect(s['VRT-3'].durum).toBe('farkli')
  })

  it('föy ile kart-dili aynı hücrede çelişirse föy kazanır ve çakışma ayrıca listelenir; eşlemesiz kart anahtarı sayılır', () => {
    const teknik = foy({ 'VRT-1': { cap: [100, 'mm'], agirlik: [5, 'kg'] } })
    const kart = { dal: { g: { s: [['A', 'VRT-1', '', 1, 2, 3, null, 'AC', null, { cap: [97, 'mm'], agirlik: [5, 'kg'], garip: [1, ''], uyumlu: ['x', ''] }]] } } }
    const h = foyHucreleri(teknik, kart)
    const cap = h.filter((x) => x.anahtar === 'cap')
    expect(cap).toHaveLength(1)
    expect(cap[0].kaynak).toBe('foy'); expect(cap[0].foy.deger).toBe(100)
    expect(foyCakismalari(teknik, kart)).toEqual([{ sku: 'VRT-1', anahtar: 'cap', foy: [100, 'mm'], kart: [97, 'mm'] }]) // agirlik aynı: çakışma değil
    const a = atlananSayilari(teknik, kart)
    expect(a.kartAtlanan).toEqual({ uyumlu: 1 }); expect(a.kartEslemesiz).toEqual({ garip: 1 })
  })

  it('besleme aralığı: canlı gerilim aralıkta ise aynı (aralık işaretli), dışındaysa farklı; ATEX belirteç kümesi', () => {
    const h = foyHucreleri(foy({ 'VRT-5': { besleme: ['220–240 V · 50/60 Hz', ''], atex: ['Zone 2 · Kategori 3G (IE3 motor)', ''] } }), { dal: {} })
    const iyi = Object.fromEntries(alanKarsilastir(h, harita({}), harita({ 'VRT-5': { voltage_v: 230, frequency_hz: 50, frequency_alt_hz: 60, atex_marking: 'II 3G Ex', atex_zone: 'Zone 2, Category 3G' } })).map((r) => [r.anahtar, r]))
    expect(iyi.besleme_gerilim.durum).toBe('ayni')
    expect(iyi.besleme_frekans.durum).toBe('ayni')
    expect(iyi.atex.durum).toBe('ayni')
    const kotu = Object.fromEntries(alanKarsilastir(h, harita({}), harita({ 'VRT-5': { voltage_v: 400, frequency_hz: 50, atex_zone: 'Zone 1' } })).map((r) => [r.anahtar, r]))
    expect(kotu.besleme_gerilim.durum).toBe('farkli')
    expect(kotu.besleme_frekans.durum).toBe('farkli') // 50/60 ≠ 50
    expect(kotu.atex.durum).toBe('farkli')
  })
})

/**
 * Eşleme tablosundan türeyen sentetik doğrulama: her ALAN_ESLEME anahtarı için bir "aynı" örnek ZORUNLUDUR (yeni anahtar örneksiz eklenemez) ve
 * örnek bozulunca "farklı" olmalıdır. Böylece eşlemeyi sessizce bozan her değişiklik (yanlış alan, yanlış birim, tolerans) test düşürür.
 */
const ORNEK: Record<string, { foy: [unknown, string]; canli: Record<string, unknown> }> = {
  agirlik: { foy: [13.5, 'kg'], canli: { weight_kg: 13.5 } },
  cap: { foy: [315, 'mm'], canli: { diameter_mm: 315 } },
  pervane: { foy: [280, 'mm'], canli: { blade_diameter_mm: 280 } },
  guc: { foy: [80, 'W'], canli: { rated_power_w: 80 } },
  motorGucu: { foy: [1.5, 'kW'], canli: { permissible_motor_power_w: 1500 } },
  cikisAkim: { foy: [2.5, 'A'], canli: { rated_output_current_a: 2.5 } },
  gerilim: { foy: [230, 'V'], canli: { voltage_v: 230 } },
  kutup: { foy: [4, ''], canli: { motor_poles: 4 } },
  sec: { foy: [-30.5, 'kWh/m²·yıl'], canli: { sec_kwh_m2_yil: -30.5 } },
  sesLw: { foy: [62, 'dB(A)'], canli: { noise_lwa_db: 62 } },
  nemAlma: { foy: [12, 'l/24 h'], canli: { humidity_removed_l_24h: '12' } },
  esanjor: { foy: [85, '%'], canli: { thermal_efficiency_pct: 85 } },
  tank: { foy: [3, 'l'], canli: { tank_capacity_l: 3 } },
  omur: { foy: [40000, 'saat'], canli: { motor_life_h: 40000 } },
  isitma: { foy: [7, 'kW'], canli: { heating_capacity_kw: 7 } },
  havaHizi: { foy: [8.5, 'm/s'], canli: { airflow_speed_max_ms: 8.5 } },
  sicaklik: { foy: ['45', '°C'], canli: { max_ambient_temp_c: 45 } },
  ip: { foy: ['IP45', ''], canli: { ip_rating: 'IP45' } },
  faz: { foy: ['3', ''], canli: { phase: '3' } },
  yalitim: { foy: ['class F', ''], canli: { insulation_class: 'F' } },
  yangin: { foy: ['F400', ''], canli: { fire_rating: 'F400' } },
  filtre: { foy: ['G4', ''], canli: { filter_classes: 'G4' } },
  atex: { foy: ['Zone 2 · Kategori 3G', ''], canli: { atex_zone: 'Zone 2, Category 3G' } },
  montaj: { foy: ['Duvar', ''], canli: { mounting_height_text: 'duvar' } },
  olcu: { foy: ['A 156 · B 123 · C 25 · ØD 97', 'mm'], canli: { size_a_mm: 156, size_b_mm: 123, size_c_mm: 25, size_d_mm: 97 } },
}

describe('eşleme tablosu: her anahtar için aynı örneği ve bozulunca farklı sonucu zorunlu kılar', () => {
  it('eşlemedeki her anahtarın örneği var, örneksiz anahtar yok', () => {
    expect(Object.keys(ORNEK).sort()).toEqual(Object.keys(ALAN_ESLEME).sort())
  })
  for (const anahtar of Object.keys(ORNEK)) {
    it(`${anahtar}: örnek aynı, bozulunca farklı`, () => {
      const { foy: g, canli } = ORNEK[anahtar]
      const h = foyHucreleri(foy({ 'S-1': { [anahtar]: g } }), { dal: {} })
      expect(h).toHaveLength(1)
      const m = harita({ 'S-1': canli })
      expect(alanKarsilastir(h, m, m)[0].durum, `${anahtar} aynı`).toBe('ayni')
      expect(alanKarsilastir(alanBozmaUygula(h), m, m)[0].durum, `${anahtar} bozulunca`).toBe('farkli')
    })
  }
})

describe('hüküm (OPS-936 mantığı)', () => {
  const d = (durum: string, deger: unknown = null) => ({ durum, deger })
  it('UnoPIM = prototip ve canlı farklı → paket adayı; canlı = UnoPIM → prototip düzeltmesi; UnoPIM boş → elle bak', () => {
    expect(hukum(d('farkli', 5), d('ayni'))).toBe('paket_adayi')
    expect(hukum(d('farkli', 5), d('farkli', 5))).toBe('prototip_duzelt')
    expect(hukum(d('farkli', 5), d('farkli', 6))).toBe('elle_bak')
    expect(hukum(d('farkli', 5), d('bos'))).toBe('elle_bak')
    expect(hukum(d('bos'), d('ayni'))).toBe('canli_bos')
    expect(hukum(d('bos'), d('bos'))).toBe('ikisi_bos')
    expect(hukum(d('olculemedi'), d('ayni'))).toBe('olculemedi')
  })
})

describe('özet, toplam kapısı ve BOZMA (kör kontrol yakalanır)', () => {
  const teknik = foy({
    'VRT-1': { agirlik: [13.5, 'kg'], ip: ['IP45', ''], faz: ['1~', ''], sicaklik: ['-20 / +40', '°C'], besleme: ['220–240 V · 50/60 Hz', ''], atex: ['Zone 2 · Kategori 3G', ''], filtre: ['G4', ''], yalitim: ['class F', ''] },
  })
  const hucreler = foyHucreleri(teknik, { dal: {} })
  const canli = harita({ 'VRT-1': { weight_kg: 13.5, ip_rating: 'IP45', phase: '1', max_ambient_temp_c: 40, voltage_v: 230, frequency_hz: 50, frequency_alt_hz: 60, atex_zone: 'Zone 2 Category 3G', filter_classes: 'G4', insulation_class: 'F' } })
  const sayim = (ozet: ReturnType<typeof alanOzetle>) => Object.entries(ozet).map(([a, o]) => [a, o.ayni, o.farkli, o.bos, o.olculemedi])

  it('toplam kapısı: her satır tam bir duruma düşer', () => {
    const satirlar = alanKarsilastir(hucreler, harita({}), canli)
    const ozet = alanOzetle(satirlar)
    expect(alanToplamKontrol(ozet, hucreler.length)).toEqual([])
    expect(Object.values(ozet).every((o) => o.ayni === 1)).toBe(true)
    // sahte bozuk özet toplam kapısına takılır
    const bozuk = structuredClone(ozet)
    bozuk.agirlik.ayni = 0
    expect(alanToplamKontrol(bozuk, hucreler.length).length).toBeGreaterThan(0)
  })

  it('BOZMA: bozulan prototip değerleri her alanda sınıf sayımını değiştirir (kör değil)', () => {
    const temiz = alanOzetle(alanKarsilastir(hucreler, harita({}), canli))
    const bozulan = alanOzetle(alanKarsilastir(alanBozmaUygula(hucreler), harita({}), canli))
    expect(JSON.stringify(sayim(bozulan))).not.toBe(JSON.stringify(sayim(temiz)))
    for (const [a, o] of Object.entries(bozulan)) expect(o.farkli, `${a} bozulunca farklı sayılmalı`).toBe(1)
  })

  it('toplam kapısı bağımsız beklenen sayıyla da karşılaşır; alan başına bozma körlüğü yakalanır', () => {
    const satirlar = alanKarsilastir(hucreler, harita({}), canli)
    const ozet = alanOzetle(satirlar)
    expect(beklenenHucreSayisi(teknik, { dal: {} })).toBe(hucreler.length)
    expect(alanToplamKontrol(ozet, hucreler.length, hucreler.length + 1).join(' ')).toMatch(/bağımsız/)
    // bir alanın kontrolü bozulunca değişmiyorsa (kör) yakalanır
    const korOzet = structuredClone(ozet)
    expect(alanBozmaKorlari(ozet, korOzet).sort()).toEqual(Object.keys(ozet).sort())
    expect(alanBozmaKorlari(ozet, alanOzetle(alanKarsilastir(alanBozmaUygula(hucreler), harita({}), canli)))).toEqual([])
  })

  it('ölçülemeyen hücre bozulmaz ve ölçülemedi kalır', () => {
    const h = foyHucreleri(foy({ 'VRT-9': { olcu: ['1 × 2 × 3', 'mm'] } }), { dal: {} })
    const b = alanBozmaUygula(h)
    expect(alanKarsilastir(b, harita({}), harita({ 'VRT-9': { length_mm: 1 } }))[0].durum).toBe('olculemedi')
  })
})
