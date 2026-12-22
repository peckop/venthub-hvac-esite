/**
 * KATALOG · İçerik ↔ UnoPIM ↔ canlı üçlü kontrol (KTL-189) — saf çekirdek, bozma testi ve CLI önkoşulu. Gerçek DB'ye çıkmaz.
 * Bozma testi: kontrol gerçekten yakalıyor mu? Temiz fixture'da tamam, her bozma ilgili durumu üretir.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { bozmaUygula, icerikDegerleri, klasorKontrol, ozetle, ucluKarsilastir } from '../icerik-uclu-kurallar.mjs'

const BETIK = join(__dirname, '..', 'icerik-uclu-kontrol.mjs')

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
  it('özeti tutmayan dosyada çıkış 1 verir', () => {
    const d = mkdtempSync(join(tmpdir(), 'ktl189-'))
    writeFileSync(join(d, 'a-veri-2026-10-16.json'), '{}')
    writeFileSync(join(d, 'SHA256.json'), JSON.stringify({ dosyalar: { 'a-veri-2026-10-16.json': '0'.repeat(64) } }))
    const r = calistir(['--icerik', d])
    expect(r.kod).toBe(1)
    expect(r.hata).toContain('özet tutmuyor')
  })
})
