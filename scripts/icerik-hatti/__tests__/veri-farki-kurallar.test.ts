/**
 * KATALOG · İçerik ↔ UnoPIM ↔ canlı üçlü kontrol (KTL-189) — saf çekirdek, bozma testi ve CLI önkoşulu. Gerçek DB'ye çıkmaz.
 * Bozma testi: kontrol gerçekten yakalıyor mu? Temiz fixture'da tamam, her bozma ilgili durumu üretir.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { kaynakDosyaIhlalleri } from '../../db/product-data/_kaynak-ozeti.mjs'
import { paketIhlalleri } from '../../db/product-data/veri-paketi-kurallar.mjs'
import { paketOzeti } from '../../db/product-data/veri-paketi-yaz.mjs'
import { akimDegerleri, beslemeGerilimleri,bozmaUygula, gosterilenKume, icerikDegerleri, klasorKontrol, ozetle, siniflaTum, toplamKontrol, ucluKarsilastir, yalnizCanlida } from '../veri-farki-kurallar.mjs'

const BETIK = join(__dirname, '..', 'veri-farki-uret.mjs')

const dosyalar = [{
  dosya: 'lineo-es-veri-2026-10-16.json',
  veri: { egriBilgi: { basinc_turu: 'belirtilmemis' }, D: { 17158: { q: [1000, 2000], n: [900, 1400], p: [200, 300], lp: [60.1, 68.2] } } },
}, {
  dosya: 'punto-veri-2026-10-16.json',
  veri: { egriBilgi: { basinc_turu: 'statik' }, D: { 11203: { q: [100], n: [1500], p: [50], lp: [30] } }, turetilen: { 11203: { p: 'eğriden' } } },
}]
const dizinSku = { 'lineo-es-veri-2026-10-16.json': { 17158: 'VRT-17158' } }
const bilinen = new Set(['VRT-17158', 'VRT-11203'])

const taraf = (o: Record<string, number>) => new Map<string, Record<string, number>>([['VRT-17158', o]])
const dogru = { max_delivery_m3h: 2000, rpm_max: 1400, max_pressure_pa: 300, noise_lpa_3m_db: 68.2 }

describe('icerikDegerleri', () => {
  const { satirlar, atlanan } = icerikDegerleri(dosyalar, dizinSku, bilinen)
  it('debi, devir, basınç ve ses kurallarını alan adı ve ölçüm noktasıyla çıkarır', () => {
    const l = satirlar.filter((s) => s.sku === 'VRT-17158')
    expect(l.map((s) => s.kural).sort()).toEqual(['basinc', 'debi', 'devir', 'ses'])
    expect(l.find((s) => s.kural === 'basinc')).toMatchObject({ alan: 'max_pressure_pa', icerik: 300 }) // basınç türü yazmıyor → max_pressure_pa
    expect(l.find((s) => s.kural === 'ses')).toMatchObject({ alan: 'noise_lpa_3m_db', nokta: 'emiş 3 m', icerik: 68.2 })
  })
  it('ölçüm noktası yazılı olmayan ses ve eğriden türetilmiş basınç karşılaştırılmaz', () => {
    expect(satirlar.some((s) => s.kod === '11203' && (s.kural === 'ses' || s.kural === 'basinc'))).toBe(false)
    expect(atlanan.noktaYazilmamis).toBe(1)
    expect(atlanan.egridenTuretilmis).toBe(1)
  })
})

describe('ucluKarsilastir + BOZMA', () => {
  const { satirlar } = icerikDegerleri(dosyalar, dizinSku, bilinen)
  it('üç taraf aynıysa tamam, site okuması uyumlu', () => {
    const o = ozetle(ucluKarsilastir(satirlar, taraf(dogru), taraf(dogru), { siteSesSirasi: ['noise_lpa_3m_db'] }))
    expect(o.kirmizi).toBe(0)
    expect(o.siteUyumsuz).toBe(0)
  })
  it('BOZMA: canlıdaki ses değerini eski baskıya çevirince canli_farkli yakalanır', () => {
    const r = ucluKarsilastir(satirlar, taraf(dogru), taraf({ ...dogru, noise_lpa_3m_db: 63.4 }), { siteSesSirasi: ['noise_lpa_3m_db'] })
    expect(r.find((x) => x.kural === 'ses')?.durum).toBe('canli_farkli')
  })
  it('BOZMA: UnoPIM bozulunca unopim_farkli, ikisi bozulunca ikisi_farkli', () => {
    const bozuk = { ...dogru, max_delivery_m3h: 1000 }
    expect(ucluKarsilastir(satirlar, taraf(bozuk), taraf(dogru)).find((x) => x.kural === 'debi')?.durum).toBe('unopim_farkli')
    expect(ucluKarsilastir(satirlar, taraf(bozuk), taraf(bozuk)).find((x) => x.kural === 'debi')?.durum).toBe('ikisi_farkli')
  })
  it('boş alan kırmızı değil, ayrı sayılır', () => {
    const { max_delivery_m3h: _d, ...eksik } = dogru
    const o = ozetle(ucluKarsilastir(satirlar, taraf(eksik), taraf(eksik)))
    expect(o.sayim.ikisi_bos).toBe(1)
    expect(o.kirmizi).toBe(0)
  })
  it('SES NOKTASI: eski noise_level_db_a alanı (gövde değeri) emiş değerine eşit sayılmaz; site onu önce okuyorsa uyumsuz', () => {
    const canliEski = { ...dogru, noise_level_db_a: 36.1 } // gövde 36,1; İçerik emiş 68,2 noise_lpa_3m_db'de duruyor
    const r = ucluKarsilastir(satirlar, taraf(dogru), taraf(canliEski), { siteSesSirasi: ['noise_level_db_a', 'noise_lpa_3m_db'] })
    const ses = r.find((x) => x.kural === 'ses')
    expect(ses?.durum).toBe('tamam') // değer doğru alanda duruyor
    expect(ses?.siteAlan).toBe('noise_level_db_a')
    expect(ses?.siteUyumlu).toBe(false) // ama site yanlış alanı önce okuyor: kırmızı
    expect(ozetle(r).siteUyumsuz).toBe(1)
    // site sırası düzeltilince uyumlu
    const duz = ucluKarsilastir(satirlar, taraf(dogru), taraf(canliEski), { siteSesSirasi: ['noise_lpa_3m_db', 'noise_level_db_a'] })
    expect(ozetle(duz).siteUyumsuz).toBe(0)
  })
  it('bozmaUygula girdiyi değiştirmez ve her kuralı bozar', () => {
    const once = JSON.stringify(satirlar)
    const bozuk = bozmaUygula(satirlar)
    expect(JSON.stringify(satirlar)).toBe(once)
    const r = ucluKarsilastir(bozuk, taraf(dogru), taraf(dogru))
    expect(r.filter((x) => x.sku === 'VRT-17158' && x.durum === 'ikisi_farkli')).toHaveLength(4)
  })
  it('sku hiçbir tarafta yoksa sku_yok', () => {
    const r = ucluKarsilastir([{ dosya: 'x', kod: '1', sku: 'YOK-1', kural: 'debi', alan: 'max_delivery_m3h', nokta: 'n', icerik: 5 }], taraf(dogru), taraf(dogru))
    expect(r[0].durum).toBe('sku_yok')
  })
})

describe('klasorKontrol', () => {
  const ozet = { 'a-veri-2026-10-16.json': 'aaa', 'b-veri-2026-10-16.json': 'bbb' }
  it('klasör yoksa kırmızı', () => expect(klasorKontrol({ klasorVar: false, ozet: null, dosyalar: new Map() })[0]).toContain('klasörü yok'))
  it('özet listesi yoksa kırmızı', () => expect(klasorKontrol({ klasorVar: true, ozet: null, dosyalar: new Map() })[0]).toContain('sha256 özet'))
  it('dosya yoksa, özet tutmuyorsa ve özette olmayan dosya varsa kırmızı', () => {
    const i = klasorKontrol({ klasorVar: true, ozet, dosyalar: new Map([['a-veri-2026-10-16.json', 'DEGISTI'], ['c-veri-2026-10-16.json', 'ccc']]) })
    expect(i.join('|')).toContain('özet tutmuyor: a-veri')
    expect(i.join('|')).toContain('dosya yok: b-veri')
    expect(i.join('|')).toContain('özette olmayan dosya: c-veri')
  })
  it('hepsi tutuyorsa temiz', () => {
    expect(klasorKontrol({ klasorVar: true, ozet, dosyalar: new Map(Object.entries(ozet)) })).toEqual([])
  })
})

describe('KTL-320 sınıflama (A1/A2/B/C/D/E)', () => {
  const { satirlar } = icerikDegerleri(dosyalar, dizinSku, bilinen)
  const elenmisYok = new Set<string>()
  const sinifla1 = (u: Record<string, number>, c: Record<string, number>, secenek: { elenmis: Set<string> | null } = { elenmis: elenmisYok }, kabul: object[] = []) =>
    siniflaTum(ucluKarsilastir(satirlar, taraf(u), taraf(c), { siteSesSirasi: ['noise_lpa_3m_db'], kabul }), secenek)
  const sinifOf = (r: { satirlar: { kural: string; sinif: string }[] }, kural: string) => r.satirlar.find((x) => x.kural === kural)?.sinif

  it('üç taraf aynıysa hepsi ZATEN_AYNI', () => {
    const r = sinifla1(dogru, dogru)
    expect(r.sayim.ZATEN_AYNI).toBe(4)
    expect(toplamKontrol(r.sayim, satirlar.length)).toEqual([])
  })
  it('A1: canlı boş, UnoPIM İçerik ile aynı; ve yalnız İçerik\'te değer var (K1)', () => {
    const { max_delivery_m3h: _d, ...eksik } = dogru
    expect(sinifOf(sinifla1(dogru, eksik), 'debi')).toBe('A1') // canlı boş, UnoPIM aynı
    expect(sinifOf(sinifla1(eksik, eksik), 'debi')).toBe('A1') // yalnız İçerik'te
  })
  it('A2: UnoPIM İçerik ile çelişiyorsa canlı boş olsa da yazılmaz', () => {
    const { max_delivery_m3h: _d, ...eksik } = dogru
    const r = sinifla1({ ...dogru, max_delivery_m3h: 1111 }, eksik)
    expect(sinifOf(r, 'debi')).toBe('A2')
    expect(r.satirlar.find((x) => x.kural === 'debi')?.sebep).toContain('çelişiyor')
  })
  it('A2: elenmiş küme verilmezse A1 üretilmez; elenmiş hücre A2\'de kalır', () => {
    const { max_delivery_m3h: _d, ...eksik } = dogru
    expect(sinifOf(sinifla1(dogru, eksik, { elenmis: null }), 'debi')).toBe('A2')
    expect(sinifOf(sinifla1(dogru, eksik, { elenmis: new Set(['VRT-17158.max_delivery_m3h']) }), 'debi')).toBe('A2')
    expect(sinifOf(sinifla1(dogru, eksik, { elenmis: new Set(['VRT-17158.rpm_max']) }), 'debi')).toBe('A1')
  })
  it('A2: aynı değer canlıda başka basınç alanında dolu ise (alias) yeni alana yazılmaz', () => {
    const { max_pressure_pa: _p, ...eksik } = dogru
    const r = sinifla1(dogru, { ...eksik, max_static_pressure_pa: 300 })
    expect(sinifOf(r, 'basinc')).toBe('A2')
    expect(r.satirlar.find((x) => x.kural === 'basinc')?.sebep).toContain('başka adla dolu')
  })
  it('A2: sitenin okuduğu nominal_* alanları da alias sayılır (SEAT/JET/Storm: 109 hücre sayfada zaten görünür, A1 değil)', () => {
    const { max_pressure_pa: _p, max_delivery_m3h: _d, ...eksik } = dogru
    const r = sinifla1(dogru, { ...eksik, nominal_static_pressure_pa: 300, nominal_delivery_m3h: 1000 })
    expect(sinifOf(r, 'basinc')).toBe('A2')
    expect(sinifOf(r, 'debi')).toBe('A2')
    expect(r.satirlar.find((x) => x.kural === 'basinc')?.sebep).not.toContain('SİTE BU ALANI OKUMAZ')
  })
  it('A2: max_total_pressure_pa dolu ama site bu alanı okumaz; sebepte ayrıca yazar (sayfada görünmez)', () => {
    const { max_pressure_pa: _p, ...eksik } = dogru
    const r = sinifla1(dogru, { ...eksik, max_total_pressure_pa: 300 })
    expect(sinifOf(r, 'basinc')).toBe('A2')
    expect(r.satirlar.find((x) => x.kural === 'basinc')?.sebep).toContain('SİTE BU ALANI OKUMAZ')
  })
  it('GOSTERILMIYOR: prototip föy/kart-dili satırında yoksa A1 değil, yazılmaz; gösteriyorsa A1 kalır', () => {
    const { max_delivery_m3h: _d, ...eksik } = dogru
    const gosterilmeyen = sinifla1(dogru, eksik, { elenmis: elenmisYok, gosterilen: new Set(['BASKA|debi']) } as never)
    expect(sinifOf(gosterilmeyen, 'debi')).toBe('GOSTERILMIYOR')
    expect(gosterilmeyen.sayim.A1).toBe(0)
    const gosterilen = sinifla1(dogru, eksik, { elenmis: elenmisYok, gosterilen: new Set(['VRT-17158|debi']) } as never)
    expect(sinifOf(gosterilen, 'debi')).toBe('A1')
  })
  it('gosterilenKume: föy (teknik-degerler) ve kart-dili satırı gösterim kaynağıdır, başka bir şey değil', () => {
    const k = gosterilenKume(
      { d: { 'AAA-1': { debi: [100, 'm³/h'], agirlik: [5, 'kg'] } } },
      { dal: { grup: { seri: [['ad', 'BBB-2', '', 1, null, null, null, '', null, { basinc: [50, 'Pa'], guc: [10, 'W'] }]] } } },
    )
    expect([...k].sort()).toEqual(['AAA-1|debi', 'BBB-2|basinc'])
  })
  it('B: canlı dolu ve farklıysa dokunulmaz', () => {
    expect(sinifOf(sinifla1(dogru, { ...dogru, rpm_max: 1 }), 'devir')).toBe('B')
  })
  it('UNOPIM_FARKLI ve UNOPIM_BOS ayrı sınıf (UnoPIM\'e yazım yok)', () => {
    expect(sinifOf(sinifla1({ ...dogru, rpm_max: 5 }, dogru), 'devir')).toBe('UNOPIM_FARKLI')
    const { rpm_max: _r, ...unopimEksik } = dogru
    expect(sinifOf(sinifla1(unopimEksik, dogru), 'devir')).toBe('UNOPIM_BOS')
  })
  it('C: sku hiçbir tarafta yoksa', () => {
    const s = [{ dosya: 'x', kod: '1', sku: 'YOK-1', kural: 'debi', alan: 'max_delivery_m3h', nokta: 'n', icerik: 5 }]
    expect(siniflaTum(ucluKarsilastir(s, taraf(dogru), taraf(dogru)), { elenmis: elenmisYok }).satirlar[0].sinif).toBe('C')
  })
  it('E: istisna boş (canlı yok) durumda da A1\'e düşmez, üçlü değer değişirse E bozulur', () => {
    const { max_delivery_m3h: _d, ...eksik } = dogru
    const kayit = { sku: 'VRT-17158', alan: 'max_delivery_m3h', icerik: 2000, unopim: 2000, canli: null, neden: 'bilerek canlıda boş tutulan test kaydı (yirmi karakter üstü)', kanit: 'docs/x.md' }
    const unopimEksik = { ...eksik }
    expect(sinifOf(sinifla1(dogru, unopimEksik, { elenmis: elenmisYok }, [kayit]), 'debi')).toBe('E')
    expect(sinifOf(sinifla1(dogru, unopimEksik, { elenmis: elenmisYok }, [{ ...kayit, unopim: 1999 }]), 'debi')).toBe('A1') // UnoPIM değeri kayıttan farklı: kayıt eşleşmez
  })
  it('D: canlıda değeri olan ama İçerik satırı olmayan grup listelenir', () => {
    const d = yalnizCanlida(satirlar, new Map([['VRT-17158', { ...dogru, max_static_pressure_pa: 9 }], ['VRT-99999', { max_delivery_m3h: 50 }]]))
    expect(d.map((x) => `${x.sku}|${x.kural}`)).toEqual(['VRT-99999|debi']) // VRT-17158 basınç grubunda İçerik satırı var: D değil
  })
  it('toplam kapısı: sayı tutmazsa ve kaynak boşsa KIRMIZI', () => {
    expect(toplamKontrol({ A1: 1, A2: 0 }, 2)[0]).toContain('sınıf toplamı 1')
    expect(toplamKontrol({ A1: 0 }, 0)[0]).toContain('boş çıktı')
  })
  it('BOZMA: kaynak değerleri bozulunca sınıf sayımı değişir (araç kör değil)', () => {
    const temiz = siniflaTum(ucluKarsilastir(satirlar, taraf(dogru), taraf(dogru)), { elenmis: elenmisYok })
    const bozuk = siniflaTum(ucluKarsilastir(bozmaUygula(satirlar), taraf(dogru), taraf(dogru)), { elenmis: elenmisYok })
    expect(JSON.stringify(bozuk.sayim)).not.toBe(JSON.stringify(temiz.sayim))
  })
})

/** KTL-342 sabit girdi: VRT-30110 canlıda boş (A1), VRT-30111 canlıda 900, prototip ve UnoPIM 1000. Onay numarası ÖRNEKTİR, paketler/ klasörüne hiçbir şey yazılmaz. */
type Deger = Record<string, number>
type CanliDeger = Record<string, number | string | null>
const paketGirdisi = (g: { proto?: Deger; unopim?: Deger; canli?: CanliDeger; foy?: Deger; besleme?: string } = {}) => {
  const d = mkdtempSync(join(tmpdir(), 'ktl342-'))
  mkdirSync(join(d, 'p', 'veri', 'icerik'), { recursive: true })
  const proto = { q: 1000, ...g.proto }
  const seri = JSON.stringify({ D: { 30110: { q: [500, 800] }, 30111: { q: [proto.q] } } })
  writeFileSync(join(d, 'p', 'veri', 'icerik', 'seri-a.json'), seri)
  writeFileSync(join(d, 'p', 'KAYNAK.json'), JSON.stringify({ prototip_surumu: 'test-1', dosyalar: { 'veri/icerik/seri-a.json': createHash('sha256').update(seri).digest('hex') }, surum_kiyasi: { tutmayan: [] } }))
  writeFileSync(join(d, 'unopim.json'), JSON.stringify([{ sku: 'VRT-30110', values: { common: { max_delivery_m3h: 800 } } }, { sku: 'VRT-30111', values: { common: { max_delivery_m3h: 1000, ...g.unopim } } }]))
  writeFileSync(join(d, 'canli.json'), JSON.stringify([{ sku: 'VRT-30110', teknik: {} }, { sku: 'VRT-30111', teknik: { max_delivery_m3h: 900, ...g.canli } }]))
  writeFileSync(join(d, 'elenmis.json'), JSON.stringify({ hucreler: ['YOK-1.x'] }))
  writeFileSync(join(d, 'p', 'veri', 'teknik-degerler-2026-11-03.json'), JSON.stringify({ d: { 'VRT-30110': { debi: [800, 'm³/h'] }, 'VRT-30111': { debi: [g.foy?.debi ?? proto.q, 'm³/h'] } } }))
  writeFileSync(join(d, 'p', 'veri', 'kart-dili-modeller-2026-10-23.json'), JSON.stringify({ dal: {} }))
  return d
}
const paketKos = (d: string, ek: string[] = ['--paket-uret', 'deneme-paketi', '--onay-no', '9999'], env: Record<string, string> = {}) => {
  const a = [BETIK, '--prototip', join(d, 'p'), '--unopim-json', join(d, 'unopim.json'), '--canli-json', join(d, 'canli.json'), '--elenmis', join(d, 'elenmis.json'), '--cikti', join(d, 'rapor.json'), '--paket-klasoru', join(d, 'paketler'), ...ek]
  try {
    return { kod: 0, hata: '', o: execFileSync(process.execPath, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } }) }
  } catch (e) { const h = e as { status: number; stderr: string }; return { kod: h.status, hata: h.stderr, o: '' } }
}
const paketDosyasi = (d: string) => join(d, 'paketler', 'deneme-paketi.json')
const paketOku = (d: string) => JSON.parse(readFileSync(paketDosyasi(d), 'utf8'))
const raporOku = (d: string) => JSON.parse(readFileSync(join(d, 'rapor.json'), 'utf8'))
const satirOf = (p: { satirlar: { anahtar: string }[] }, sku: string) => p.satirlar.find((s) => s.anahtar === sku)

describe('KTL-342 paket üretimi', () => {
  it('dolu değer iki kaynakta aynı değişmişse beklenen_eski=canlı, yeni=ortak değer; A1 satırı beklenen_eski=null; paket temiz, özet satırı yalnız ekranda', () => {
    const d = paketGirdisi()
    const r = paketKos(d)
    expect(r.hata).toBe('')
    expect(r.kod).toBe(0)
    const p = paketOku(d)
    expect(satirOf(p, 'VRT-30111')).toMatchObject({ tablo: 'katalog_model', hucre: 'teknik.max_delivery_m3h', beklenen_eski: 900, yeni: 1000, alinti: 'q=[1000]' })
    expect(satirOf(p, 'VRT-30110')).toMatchObject({ beklenen_eski: null, yeni: 800, alinti: 'q=[500,800]' })
    expect(p.onay_no).toBe('9999')
    expect(p.beklenen_sayim).toEqual({ 'katalog_model.teknik.max_delivery_m3h': 2 })
    expect(p.beklenen_hedef).toBe(2)
    expect(paketIhlalleri(p)).toEqual([])
    // kaynak dosya kapısı (§6.9) yazıcıda her koşuda yeniden okur: üretilen özetler tutmalı
    expect(kaynakDosyaIhlalleri(p)).toEqual([])
    expect(r.o).toContain('paket ihlali: 0')
    expect(r.o).toContain('veri-paketi-yaz.mjs --paket deneme-paketi')
    expect(r.o).toContain(`"9999": "${paketOzeti(paketDosyasi(d))}"`)
    expect(raporOku(d).karsilastirilan_alanlar).toContain('max_delivery_m3h')
  })
  it('yalnız UnoPIM değişmişse paket satırı çıkmaz, rapor "elle bakılacak" der', () => {
    const d = paketGirdisi({ proto: { q: 900 }, unopim: { max_delivery_m3h: 1000 } }) // canlı = prototip, UnoPIM farklı
    expect(paketKos(d).kod).toBe(0)
    expect(satirOf(paketOku(d), 'VRT-30111')).toBeUndefined()
    expect(raporOku(d).elle_bakilacak.map((x: { sku: string; sinif: string }) => `${x.sku}|${x.sinif}`)).toContain('VRT-30111|UNOPIM_FARKLI')
  })
  it('yalnız prototip farklı, UnoPIM canlıyla aynı: paket dışı', () => {
    const d = paketGirdisi({ unopim: { max_delivery_m3h: 900 } })
    expect(paketKos(d).kod).toBe(0)
    expect(satirOf(paketOku(d), 'VRT-30111')).toBeUndefined()
    expect(raporOku(d).elle_bakilacak.some((x: { sku: string }) => x.sku === 'VRT-30111')).toBe(true)
  })
  it('UnoPIM yakın ama eşit değil (1003 / kaynak 1000, canlı 900): satır yok, elle bakılacak', () => {
    const d = paketGirdisi({ unopim: { max_delivery_m3h: 1003 } })
    expect(paketKos(d).kod).toBe(0)
    expect(satirOf(paketOku(d), 'VRT-30111')).toBeUndefined()
    expect(raporOku(d).elle_bakilacak.find((x: { sku: string }) => x.sku === 'VRT-30111').sebep).toContain('tam aynı değil')
  })
  it('föy değeri seri tablosuyla tam eşit değilse (tolerans içinde bile) paket dışı', () => {
    const d = paketGirdisi({ foy: { debi: 1000.4 } })
    expect(paketKos(d).kod).toBe(0)
    expect(satirOf(paketOku(d), 'VRT-30111')).toBeUndefined()
  })
  it('paket --unopim-json ister; dosya tarihi gelecekteyse çıkış 2 (rapor koşusunda da)', () => {
    const d = paketGirdisi()
    const r = (() => {
      try {
        execFileSync(process.execPath, [BETIK, '--prototip', join(d, 'p'), '--canli-json', join(d, 'canli.json'), '--elenmis', join(d, 'elenmis.json'), '--paket-klasoru', join(d, 'paketler'), '--paket-uret', 'deneme-paketi', '--onay-no', '9999'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
        return { kod: 0, hata: '' }
      } catch (e) { const h = e as { status: number; stderr: string }; return { kod: h.status, hata: h.stderr } }
    })()
    expect(r.kod).toBe(2)
    expect(r.hata).toContain('--unopim-json')
    const ileri = new Date(Date.now() + 3600_000)
    utimesSync(join(d, 'unopim.json'), ileri, ileri)
    for (const ek of [undefined, []]) {
      const g = paketKos(d, ek)
      expect(g.kod).toBe(2)
      expect(g.hata).toContain('gelecekte')
    }
    expect(existsSync(paketDosyasi(d))).toBe(false)
  })
  it('kaynak yolları ev dizini altındaysa uyarır ve raporda sayar; paket içeriği değişmez; açıklama dosya tarihi der', () => {
    const d = paketGirdisi()
    const ic = paketKos(d, undefined, { HOME: d, USERPROFILE: d })
    expect(ic.o).toContain('kullanıcı adı sızar')
    expect(raporOku(d).paket.ev_dizini_altinda_kaynak_yolu).toBe(paketOku(d).kaynak_dosyalar.length)
    expect(paketOku(d).aciklama).toContain('dosya tarihi; içerik tarihi bilinmiyor')
    expect(kaynakDosyaIhlalleri(paketOku(d))).toEqual([])
    const e = paketGirdisi()
    const dis = paketKos(e, undefined, { HOME: join(e, 'baska'), USERPROFILE: join(e, 'baska') })
    expect(dis.o).not.toContain('kullanıcı adı sızar')
    expect(raporOku(e).paket.ev_dizini_altinda_kaynak_yolu).toBe(0)
  })
  it('BOZMA: kaynak değeri bozulunca paket değişir', () => {
    const temiz = paketGirdisi()
    const bozuk = paketGirdisi({ proto: { q: 1200 }, unopim: { max_delivery_m3h: 1200 } })
    paketKos(temiz); paketKos(bozuk)
    expect(satirOf(paketOku(temiz), 'VRT-30111')).toMatchObject({ yeni: 1000 })
    expect(satirOf(paketOku(bozuk), 'VRT-30111')).toMatchObject({ yeni: 1200 })
  })
  it('çift ad (nominal_* de dolu) ve föyde başka değer gösteriliyorsa paket dışı', () => {
    for (const g of [{ canli: { nominal_delivery_m3h: 950 } }, { foy: { debi: 950 } }]) {
      const d = paketGirdisi(g)
      expect(paketKos(d).kod).toBe(0)
      expect(satirOf(paketOku(d), 'VRT-30111')).toBeUndefined()
      expect(raporOku(d).elle_bakilacak.some((x: { sku: string }) => x.sku === 'VRT-30111')).toBe(true)
    }
  })
  it('bayat döküm çıkış 2 ve tarihini yazar; gevşetilmiş --bayat-saat rapor verir ama paket üretmez', () => {
    const d = paketGirdisi()
    const eski = new Date(Date.now() - 30 * 3600_000)
    utimesSync(join(d, 'unopim.json'), eski, eski)
    const r = paketKos(d)
    expect(r.kod).toBe(2)
    expect(r.hata).toContain('bayat')
    expect(r.hata).toContain(eski.toISOString().slice(0, 10))
    const g = paketKos(d, ['--paket-uret', 'deneme-paketi', '--onay-no', '9999', '--bayat-saat', '48'])
    expect(g.kod).toBe(0)
    expect(g.o).toContain('PAKET ÜRETİLMEDİ')
    expect(existsSync(paketDosyasi(d))).toBe(false)
    expect(raporOku(d).paket_adayi).toBe(2)
  })
  describe('akım gerilimiyle birlikte', () => {
    const akimli = (g: { gerilim?: number; besleme?: string; canli?: CanliDeger } = {}) => {
      const d = paketGirdisi({ canli: { voltage_v: 400, ...g.canli } })
      writeFileSync(join(d, 'p', 'veri', 'teknik-degerler-2026-11-03.json'), JSON.stringify({ d: {
        'VRT-30110': { debi: [800, 'm³/h'] },
        'VRT-30111': { debi: [1000, 'm³/h'], akim: [1.57, 'A'], besleme: [g.besleme ?? `${g.gerilim ?? 400} V · 50 Hz · üç fazlı`, ''] },
      } }))
      return d
    }
    const akimSatiri = (d: string) => paketOku(d).satirlar.find((s: { hucre: string }) => s.hucre === 'teknik.absorbed_current_a')
    it('gerilim canlı voltage_v ile aynıysa paket satırı çıkar', () => {
      const d = akimli()
      expect(paketKos(d).kod).toBe(0)
      expect(akimSatiri(d)).toMatchObject({ anahtar: 'VRT-30111', beklenen_eski: null, yeni: 1.57 })
      expect(akimSatiri(d).alinti).toContain('akim=[1.57,"A"]')
      expect(paketIhlalleri(paketOku(d))).toEqual([])
      expect(raporOku(d).karsilastirilan_alanlar).toContain('absorbed_current_a')
    })
    it('gerilim farklı, belirsiz (aralık, çift) ya da canlıda boşsa akım paket dışı, raporda "gerilim farklı"', () => {
      for (const g of [{ gerilim: 230 }, { besleme: '220–240 V · 50 Hz' }, { besleme: '230/400 V · 50 Hz' }, { canli: { voltage_v: 230, voltage_alt_v: 400 } }]) {
        const d = akimli(g)
        expect(paketKos(d).kod).toBe(0)
        expect(akimSatiri(d)).toBeUndefined()
        expect(raporOku(d).elle_bakilacak.find((x: { alan: string }) => x.alan === 'absorbed_current_a').sebep).toContain('gerilim farklı')
      }
    })
    /** VRT-30111 canlıda akımı DOLU ve farklı (2 A), UnoPIM = kaynak (1,57 A): B yolu. */
    const dolu = (g: { gerilim?: number; besleme?: string } = {}) => {
      const d = akimli({ ...g, canli: { absorbed_current_a: 2 } })
      writeFileSync(join(d, 'unopim.json'), JSON.stringify([{ sku: 'VRT-30110', values: { common: { max_delivery_m3h: 800 } } }, { sku: 'VRT-30111', values: { common: { max_delivery_m3h: 1000, absorbed_current_a: 1.57 } } }]))
      return d
    }
    const akimElle = (d: string) => raporOku(d).elle_bakilacak.find((x: { alan: string }) => x.alan === 'absorbed_current_a')
    it('B yolu: gerilim uyumluysa dolu akım düzeltilir; uyumsuz ya da belirsizse pakete GİRMEZ', () => {
      const uyumlu = dolu()
      expect(paketKos(uyumlu).kod).toBe(0)
      expect(akimSatiri(uyumlu)).toMatchObject({ beklenen_eski: 2, yeni: 1.57 })
      for (const g of [{ gerilim: 230 }, { besleme: '230/400 V · 50 Hz' }]) {
        const d = dolu(g)
        expect(paketKos(d).kod).toBe(0)
        expect(akimSatiri(d)).toBeUndefined()
        expect(akimElle(d)).toMatchObject({ sinif: 'B' })
        expect(akimElle(d).sebep).toContain('gerilim farklı')
      }
    })
    it('canlıda voltage_v boşsa (ya da null ise) akım paket dışı ve sebep bunu söyler', () => {
      for (const voltage_v of ['', null]) {
        const d = akimli({ canli: { voltage_v } })
        expect(paketKos(d).kod).toBe(0)
        expect(akimSatiri(d)).toBeUndefined()
        expect(akimElle(d).sebep).toContain('canlıda voltage_v boş')
      }
    })
    it('föy ile kart-dili akımı farklıysa paket dışı', () => {
      const d = akimli()
      writeFileSync(join(d, 'p', 'veri', 'kart-dili-modeller-2026-10-23.json'), JSON.stringify({ dal: { g: { s: [['ad', 'VRT-30111', { akim: [1.75, 'A'] }]] } } }))
      expect(paketKos(d).kod).toBe(0)
      expect(akimSatiri(d)).toBeUndefined()
      expect(akimElle(d).sebep).toContain('föy (1.57 A) ile kart-dili (1.75 A)')
    })
    it('bölünmez boşluk ve bitişik yazım: null ya da doğru gerilim, asla yanlış gerilim', () => {
      expect(beslemeGerilimleri('400\u00a0V')).toEqual([400])
      expect(beslemeGerilimleri('400V3N')).toEqual([400])
      expect(beslemeGerilimleri('400V3N~50Hz')).toEqual([400])
      expect(beslemeGerilimleri('220\u00a0–\u00a0240\u00a0V')).toBeNull()
      expect(beslemeGerilimleri('üç fazlı · 50')).toEqual([])
      // "400V3N~50": frekans birimsiz; iki sayı belirsizliktir
      expect(beslemeGerilimleri('400V3N~50')).toEqual([400, 50])
      for (const [besleme, beklenen] of [['400\u00a0V', 400], ['400V3N', 400], ['400V3N~50', null], ['üç fazlı · 50', null]] as const) {
        expect(akimDegerleri({ d: { 'VRT-1': { akim: [1, 'A'], besleme: [besleme, ''] } } }, {}, { foy: 'f', kart: 'k' })[0].gerilim).toBe(beklenen)
      }
    })
    it('beslemeGerilimleri: akım, frekans ve kutup sayılarını gerilim saymaz; aralık belirsizdir', () => {
      expect(beslemeGerilimleri('400 V · 50 Hz · üç fazlı · Dahlander 4/8 kutup')).toEqual([400])
      expect(beslemeGerilimleri('230 V (tek hızlı) · 400 V akım 1,36 A')).toEqual([230, 400])
      expect(beslemeGerilimleri('380-415 V · 50/60 Hz')).toBeNull()
    })
  })
  it('onay-no eksik ya da geçersiz, paket adı geçersiz: çıkış 2; var olan paketin üstüne yazılmaz', () => {
    const d = paketGirdisi()
    for (const ek of [['--paket-uret', 'deneme-paketi'], ['--paket-uret', 'deneme-paketi', '--onay-no', '12345'], ['--paket-uret', 'Kötü Ad', '--onay-no', '9999']]) expect(paketKos(d, ek).kod).toBe(2)
    expect(existsSync(paketDosyasi(d))).toBe(false)
    mkdirSync(join(d, 'paketler'))
    writeFileSync(paketDosyasi(d), 'eski')
    const r = paketKos(d)
    expect(r.kod).toBe(2)
    expect(readFileSync(paketDosyasi(d), 'utf8')).toBe('eski')
  })
})

describe('CLI', () => {
  const calistir = (a: string[]) => {
    try {
      execFileSync(process.execPath, [BETIK, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      return { kod: 0, hata: '' }
    } catch (e) {
      const h = e as { status: number; stderr: string }
      return { kod: h.status, hata: h.stderr }
    }
  }
  it('İçerik klasörü yoksa çıkış 1 (kırmızı) verir ve DB\'ye çıkmaz', () => {
    const r = calistir(['--icerik', join(tmpdir(), 'yok-klasor-ktl189')])
    expect(r.kod).toBe(1)
    expect(r.hata).toContain('İçerik klasörü yok')
  })
  it('SHA256.json yoksa çıkış 1 verir', () => {
    const d = mkdtempSync(join(tmpdir(), 'ktl189-'))
    writeFileSync(join(d, 'a-veri-2026-10-16.json'), '{}')
    const r = calistir(['--icerik', d])
    expect(r.kod).toBe(1)
    expect(r.hata).toContain('sha256 özet')
  })
  describe('KTL-320 prototip düzeni ve rapor', () => {
    const kur = () => {
      const d = mkdtempSync(join(tmpdir(), 'ktl320-'))
      mkdirSync(join(d, 'p', 'veri', 'icerik'), { recursive: true })
      const seriDosya = JSON.stringify({ D: { 30110: { q: [2102], n: [1370], p: [531] }, 30111: { q: [900], n: [1000], p: [100] } } })
      writeFileSync(join(d, 'p', 'veri', 'icerik', 'seri-a.json'), seriDosya)
      // KTL-325: kalıcı kopya düzeni: KAYNAK.json sürüm ve dosya özetiyle (yoksa araç durur)
      writeFileSync(join(d, 'p', 'KAYNAK.json'), JSON.stringify({ prototip_surumu: 'test-1', dosyalar: { 'veri/icerik/seri-a.json': createHash('sha256').update(seriDosya).digest('hex') }, surum_kiyasi: { tutmayan: [] } }))
      writeFileSync(join(d, 'unopim.json'), JSON.stringify([{ sku: 'VRT-30110', values: { common: { max_delivery_m3h: 2102, rpm_max: 1370, max_pressure_pa: 531 } } }, { sku: 'VRT-30111', values: { common: { max_delivery_m3h: 900, rpm_max: 1000, max_pressure_pa: 100 } } }]))
      // 30110 canlıda boş (A1), 30111 canlıda dolu ve farklı (B)
      writeFileSync(join(d, 'canli.json'), JSON.stringify([{ sku: 'VRT-30110', teknik: {} }, { sku: 'VRT-30111', teknik: { max_delivery_m3h: 5, rpm_max: 1000, max_pressure_pa: 100 } }]))
      writeFileSync(join(d, 'elenmis.json'), JSON.stringify({ hucreler: ['VRT-30110.max_pressure_pa'] }))
      // prototip gösterim kaynakları (föy + kart-dili): 30110 debi, devir ve basınç gösterilir
      writeFileSync(join(d, 'p', 'veri', 'teknik-degerler-2026-11-03.json'), JSON.stringify({ d: { 'VRT-30110': { debi: [2102, 'm³/h'], devir: [1370, 'd/dk'], basinc: [531, 'Pa'] } } }))
      writeFileSync(join(d, 'p', 'veri', 'kart-dili-modeller-2026-10-23.json'), JSON.stringify({ dal: {} }))
      return d
    }
    const kos = (d: string, ek: string[], env: Record<string, string> = {}) => {
      try {
        const o = execFileSync(process.execPath, [BETIK, '--prototip', join(d, 'p'), '--unopim-json', join(d, 'unopim.json'), '--canli-json', join(d, 'canli.json'), '--cikti', join(d, 'rapor.json'), ...ek], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } })
        return { kod: 0, hata: '', o }
      } catch (e) { const h = e as { status: number; stderr: string }; return { kod: h.status, hata: h.stderr, o: '' } }
    }
    const rapor = (d: string) => JSON.parse(readFileSync(join(d, 'rapor.json'), 'utf8'))
    it('KTL-325: KAYNAK.json yoksa (eski dışa aktarım) ya da dosya özeti tutmuyorsa araç durur (çıkış 1); sürüm rapora yazılır', () => {
      const d = kur()
      expect(kos(d, []).kod).toBe(0)
      expect(rapor(d).kaynak.surum).toBe('test-1')
      writeFileSync(join(d, 'p', 'veri', 'icerik', 'seri-a.json'), JSON.stringify({ D: { 30110: { q: [1], n: [1], p: [1] } } }))
      const bozuk = kos(d, [])
      expect(bozuk.kod).toBe(1)
      expect(bozuk.hata).toMatch(/özet tutmuyor/)
      const e = kur()
      writeFileSync(join(e, 'p', 'KAYNAK.json'), 'null')
      const yok = kos(e, [])
      expect(yok.kod).toBe(1)
      expect(yok.hata).toMatch(/kalıcı kopya değil/)
    })
    it('elenmiş küme verilmezse A1 üretmez, A2 listeler; rapor kaynak özetlerini ve UnoPIM çekimini taşır; hiçbir şey yazmaz', () => {
      const d = kur()
      const r = kos(d, [])
      expect(r.kod).toBe(0)
      const j = rapor(d)
      expect(j.ozet.sayim.A1).toBe(0)
      expect(j.ozet.sayim.A2).toBe(3)
      expect(j.ozet.sayim.B).toBe(1)
      expect(Object.keys(j.kaynak.kaynak_dosyalar).sort()).toEqual(['veri/icerik/seri-a.json', 'veri/kart-dili-modeller-2026-10-23.json', 'veri/teknik-degerler-2026-11-03.json'])
      expect(j.unopim.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(j.unopim.cekim).toBeTruthy()
      expect(j.elenmis).toBeNull()
    })
    it('elenmiş küme verilince A1 çıkar, elenmiş hücre A2\'de kalır, toplam tutar', () => {
      const d = kur()
      expect(kos(d, ['--elenmis', join(d, 'elenmis.json')]).kod).toBe(0)
      const j = rapor(d)
      expect(j.ozet.sayim.A1).toBe(2) // 30110 debi, devir
      expect(j.ozet.sayim.A2).toBe(1) // 30110 basınç elenmiş
      expect(j.ozet.sayim.ZATEN_AYNI).toBe(2) // 30111 devir, basınç
      expect(j.ozet.toplamIhlali).toEqual([])
    })
    it('--siki: B varsa çıkış 1; bozuk elenmiş dosyası çıkış 2', () => {
      const d = kur()
      expect(kos(d, ['--elenmis', join(d, 'elenmis.json'), '--siki']).kod).toBe(1)
      writeFileSync(join(d, 'bozuk.json'), JSON.stringify({ hucreler: ['boşluklu hücre'] }))
      expect(kos(d, ['--elenmis', join(d, 'bozuk.json')]).kod).toBe(2)
    })
    it('dondurulmuş elenmiş dosyanın özeti tutmazsa çıkış 2; tutarsa kabul edilir', () => {
      const d = kur()
      const hucreler = ['VRT-30110.max_pressure_pa']
      writeFileSync(join(d, 'dondur.json'), JSON.stringify({ hucreler, sha256: createHash('sha256').update(JSON.stringify(hucreler)).digest('hex') }))
      expect(kos(d, ['--elenmis', join(d, 'dondur.json')]).kod).toBe(0)
      writeFileSync(join(d, 'oynanmis.json'), JSON.stringify({ hucreler: [...hucreler, 'VRT-30110.rpm_max'], sha256: createHash('sha256').update(JSON.stringify(hucreler)).digest('hex') }))
      const r = kos(d, ['--elenmis', join(d, 'oynanmis.json')])
      expect(r.kod).toBe(2)
      expect(r.hata).toContain('özeti tutmuyor')
    })
    it('KTL-321: depodaki dondurulmuş elenmiş küme kendi özetiyle tutar ve biçimi geçerlidir', () => {
      const j = JSON.parse(readFileSync(join(__dirname, '..', 'veri', 'elenmis-kume-2026-12-25.json'), 'utf8'))
      expect(createHash('sha256').update(JSON.stringify(j.hucreler)).digest('hex')).toBe(j.sha256)
      expect(j.hucreler.length).toBeGreaterThan(100)
      expect(j.hucreler.every((x: string) => /^[A-Za-z0-9-]+\.[a-z0-9_]+$/.test(x))).toBe(true)
      expect(new Set(j.hucreler).size).toBe(j.hucreler.length)
    })
    it('BOZMA=1: sınıf sayımı değişir, kör değil (çıkış 0)', () => {
      const d = kur()
      const r = kos(d, ['--elenmis', join(d, 'elenmis.json')], { BOZMA: '1' })
      expect(r.kod).toBe(0)
      expect(r.o).toContain('bozma testi')
    })
    it('katalog-2026-10-04.json dosyasını okumaz', () => {
      expect(readFileSync(BETIK, 'utf8')).not.toContain('katalog-2026-10-04.json\'')
      expect(readFileSync(BETIK, 'utf8').split('\n').filter((s: string) => /readFileSync|json\(/.test(s) && s.includes('katalog-2026'))).toEqual([])
    })
  })
  it('özeti tutmayan dosyada çıkış 1 verir', () => {
    const d = mkdtempSync(join(tmpdir(), 'ktl189-'))
    writeFileSync(join(d, 'a-veri-2026-10-16.json'), '{}')
    writeFileSync(join(d, 'SHA256.json'), JSON.stringify({ dosyalar: { 'a-veri-2026-10-16.json': '0'.repeat(64) } }))
    const r = calistir(['--icerik', d])
    expect(r.kod).toBe(1)
    expect(r.hata).toContain('özet tutmuyor')
  })
})
