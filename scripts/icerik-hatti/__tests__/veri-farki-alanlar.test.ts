/**
 * KATALOG · KTL-354: fark üretici alan genişlemesi (föy + kart-dili ↔ UnoPIM ↔ canlı). Saf işlevler; dosya ve ağ yok.
 * Gerçek eşleme tablosu ürün sayfasının alan sözlüğüyle (apps/site teknik-alanlar.json) karşılaştırılır: sözlükte olan canlı anahtar eşlemede de olmalı.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  ALAN_ESLEME,
  alanBozmaUygula,
  alanKarsilastir,
  alanOzetle,
  alanToplamKontrol,
  beslemeAyristir,
  birimCevir,
  foyAyristir,
  foyHucreleri,
  hukum,
  NORMAL,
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
  it('besleme: tek gerilim, çift gerilim, aralık ve frekanslar', () => {
    expect(beslemeAyristir('230 V · 50 Hz (tek faz)')).toEqual({ gerilimler: [230], aralik: null, frekans: [50] })
    expect(beslemeAyristir('230/400 V · 50 Hz').gerilimler).toEqual([230, 400])
    expect(beslemeAyristir('220–240 V · 50/60 Hz')).toEqual({ gerilimler: null, aralik: [220, 240], frekans: [50, 60] })
  })
  it('birim çevrimi: kW ↔ W; tanımsız birim null', () => {
    expect(birimCevir(1.5, 'kW', 'W')).toBe(1500)
    expect(birimCevir(500, 'W', 'kW')).toBe(0.5)
    expect(birimCevir(10, 'mm', 'mm')).toBe(10)
    expect(birimCevir(10, 'kg', 'mm')).toBeNull()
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
      const izinli = new Set([...s.db, ...s.dbEs, ...(ek?.db ?? []), ...(ek?.dbEs ?? [])])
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

  it('yalıtım: B/F föy değeri insulation_class ile, I/II koruma sınıfıyla karşılaştırılır (karıştırılmaz)', () => {
    const h = foyHucreleri(foy({ 'VRT-3': { yalitim: ['class F', ''] }, 'VRT-4': { yalitim: ['sınıf II', ''] } }), { dal: {} })
    const canli = harita({ 'VRT-3': { insulation_class: 'Class F', electrical_protection_class: 'II' }, 'VRT-4': { insulation_class: 'F' } })
    const s = Object.fromEntries(alanKarsilastir(h, harita({}), canli).map((r) => [r.sku, r]))
    expect(s['VRT-3'].durum).toBe('ayni')
    expect(s['VRT-4'].durum).toBe('bos') // II için electrical_protection_class boş; insulation_class=F II ile eşleşmemeli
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

  it('ölçülemeyen hücre bozulmaz ve ölçülemedi kalır', () => {
    const h = foyHucreleri(foy({ 'VRT-9': { olcu: ['1 × 2 × 3', 'mm'] } }), { dal: {} })
    const b = alanBozmaUygula(h)
    expect(alanKarsilastir(b, harita({}), harita({ 'VRT-9': { length_mm: 1 } }))[0].durum).toBe('olculemedi')
  })
})
