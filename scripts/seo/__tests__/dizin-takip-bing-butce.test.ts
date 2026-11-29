/**
 * INV-DIZIN-BING-BUTCE-1 (SEO-157): Bing GetUrlInfo okuma sınırı boşa harcanmaz, iyi ölçüm kaybolmaz.
 * Ağ, bekleme ve saat sahtedir (Bing'e gerçek çağrı YOK); veri sahtedir (P6).
 */
import { describe, it, expect } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BING_THROTTLE_SINIRI, bingOkumaOku, bingOkumaYaz, bingOlc, goruntuKoru, markdownYaz, olcumAl, tabloUret } from '../dizin-takip.mjs'

const SITE = 'https://venthub.com.tr'
const ADRESLER = Array.from({ length: 20 }, (_, i) => `${SITE}/tr/sayfa-${String(i).padStart(2, '0')}`)
const A = ADRESLER[0]
const SABAH = Date.parse('2026-11-29T08:07:00.000Z')
const OGLE = Date.parse('2026-11-29T12:50:00.000Z')
const ANAHTAR = 'a'.repeat(32)
const TARANMA = '2026-11-28T05:00:00.000Z'
const iyi = () => ({ status: 200, text: async () => JSON.stringify({ d: { Url: 'x', LastCrawledDate: `/Date(${Date.parse(TARANMA)})/` } }) })
const throttle = () => ({ status: 400, text: async () => JSON.stringify({ ErrorCode: 5, Message: 'ERROR!!! ThrottleHost' }) })
const http500 = () => ({ status: 500, text: async () => '' })

function sahte(yanit: (sira: number, url: string) => { status: number; text: () => Promise<string> }) {
  const cagrilar: string[] = []
  const beklemeler: number[] = []
  return {
    cagrilar, beklemeler,
    fetchFn: async (u: string) => {
      cagrilar.push(u)
      return yanit(cagrilar.length - 1, new URL(u).searchParams.get('url') ?? '')
    },
    bekle: async (ms: number) => { beklemeler.push(ms) },
  }
}

const klasorle = <T,>(is: (k: string) => T): T => {
  const k = mkdtempSync(join(tmpdir(), 'vh-bing-butce-'))
  try { return is(k) } finally { rmSync(k, { recursive: true, force: true }) }
}

describe('madde 1 · --kalan başka motorda Bing okunmaz', () => {
  const sayac = () => {
    const n = { google: 0, bing: 0 }
    return { n, google: async () => { n.google++; return {} }, bing: async () => { n.bing++; return { [A]: { sonTarama: TARANMA } } } }
  }
  for (const kalan of ['google', 'yandex', 'indexnow']) {
    it(`--kalan ${kalan}: Bing 0 çağrı, durum ölçülemedi (YAP sayılmaz)`, async () => {
      const s = sayac()
      const o = await olcumAl({ adresler: [A], kalan, google: s.google, bing: s.bing })
      expect(s.n.bing).toBe(0)
      const t = tabloUret({ kapsam: [{ adres: A, lastmod: null }], hareketler: [], olcum: o, simdi: OGLE })
      expect(t[0].bing.durum).toBe('OLCULEMEDI')
    })
  }
  it('--durum ve --kalan bing Bing okur', async () => {
    const s = sayac()
    await olcumAl({ adresler: [A], google: s.google, bing: s.bing })
    await olcumAl({ adresler: [A], kalan: 'bing', google: s.google, bing: s.bing })
    expect(s.n.bing).toBe(2)
  })
})

describe('madde 2 · günün başarılı okuması yeniden kullanılır, ölçüm saati görünür', () => {
  it('ikinci koşu Bing çağrısı yapmaz; sonuç ilk ölçüm saatini taşır', async () => {
    const f1 = sahte(iyi)
    const ilk = await bingOlc(ADRESLER, { anahtar: ANAHTAR, fetchFn: f1.fetchFn, bekle: f1.bekle, saat: () => SABAH })
    expect(f1.cagrilar).toHaveLength(ADRESLER.length)
    for (const u of f1.cagrilar) expect(u).toContain('/GetUrlInfo?') // site yöntemleri adres sınırını harcatmaz
    const f2 = sahte(iyi)
    const iki = await bingOlc(ADRESLER, { anahtar: ANAHTAR, onceki: ilk, fetchFn: f2.fetchFn, bekle: f2.bekle, saat: () => OGLE })
    expect(f2.cagrilar).toHaveLength(0)
    expect(iki[A]).toMatchObject({ sonTarama: TARANMA, olcumSaati: new Date(SABAH).toISOString(), yenidenKullanildi: true })
  })
  it('yalnız eksik adres sorulur', async () => {
    const f = sahte(iyi)
    const r = await bingOlc(ADRESLER.slice(0, 2), { anahtar: ANAHTAR, onceki: { [A]: { sonTarama: TARANMA, olcumSaati: new Date(SABAH).toISOString() } }, fetchFn: f.fetchFn, bekle: f.bekle, saat: () => OGLE })
    expect(f.cagrilar).toHaveLength(1)
    expect(r[ADRESLER[1]]).toMatchObject({ olcumSaati: new Date(OGLE).toISOString() })
    expect(r[ADRESLER[1]]).not.toHaveProperty('yenidenKullanildi')
  })
  it('tablo hücresi ve görüntü satırı ölçüm saatini gösterir', () => {
    const olcum = { google: {}, bing: { [A]: { sonTarama: TARANMA, olcumSaati: new Date(SABAH).toISOString(), yenidenKullanildi: true } } }
    const t = tabloUret({ kapsam: [{ adres: A, lastmod: '2026-11-20T10:00:00Z' }], hareketler: [], olcum, simdi: OGLE })
    expect(t[0].bing).toMatchObject({ durum: 'TAMAM', olcumSaati: new Date(SABAH).toISOString(), yenidenKullanildi: true })
    const md = markdownYaz(t, OGLE)
    expect(md).toContain('[ölçüm 08:07Z, yeniden kullanıldı]')
    expect(md).toContain('1 adres önceki okumadan')
  })
  it('okuma dosyası: yalnız başarılılar yazılır, gün değişince kullanılmaz', () => klasorle((k) => {
    bingOkumaYaz(k, { [A]: { sonTarama: TARANMA, olcumSaati: new Date(SABAH).toISOString() }, [ADRESLER[1]]: { hata: 'ThrottleHost' } }, SABAH)
    expect(Object.keys(bingOkumaOku(k, OGLE).kayit)).toEqual([A])
    expect(bingOkumaOku(k, OGLE + 24 * 3600000).kayit).toEqual({})
    // aynı gün sonraki yazım eski iyi okumayı silmez
    bingOkumaYaz(k, { [ADRESLER[2]]: { sonTarama: null, olcumSaati: new Date(OGLE).toISOString() } }, OGLE)
    expect(Object.keys(bingOkumaOku(k, OGLE).kayit).sort()).toEqual([A, ADRESLER[2]])
  }))
  it('bozuk ya da saatsiz kayıt kullanılmaz, sessiz geçmez', () => klasorle((k) => {
    writeFileSync(join(k, 'bing-okuma-2026-11-29.json'), '{bozuk')
    expect(bingOkumaOku(k, OGLE)).toMatchObject({ kayit: {}, uyari: expect.stringContaining('bozuk') })
    writeFileSync(join(k, 'bing-okuma-2026-11-29.json'), JSON.stringify({ [A]: { sonTarama: TARANMA }, [ADRESLER[1]]: null, [ADRESLER[2]]: { sonTarama: TARANMA, olcumSaati: '2026-11-28T08:00:00Z' } }))
    expect(bingOkumaOku(k, OGLE)).toMatchObject({ kayit: {}, uyari: expect.stringContaining('3') })
    for (const dizi of ['[]', 'null']) {
      writeFileSync(join(k, 'bing-okuma-2026-11-29.json'), dizi)
      expect(bingOkumaOku(k, OGLE).uyari).toBeTruthy()
    }
  }))
})

describe('madde 3 · ardışık ThrottleHost turu keser, ölçülemedi yazılır', () => {
  it('sınır + 1 yoklama çağrısından sonra durur; hepsi ölçülemedi, hiçbiri taranmadı sayılmaz', async () => {
    const f = sahte(throttle)
    const r = await bingOlc(ADRESLER, { anahtar: ANAHTAR, fetchFn: f.fetchFn, bekle: f.bekle, saat: () => OGLE })
    expect(f.cagrilar).toHaveLength(BING_THROTTLE_SINIRI + 1)
    expect(Math.max(...f.beklemeler)).toBeGreaterThanOrEqual(60000)
    for (const a of ADRESLER) expect(r[a].hata).toBeTruthy()
    expect(r[ADRESLER[19]].hata).toContain('sorulmadı')
    const t = tabloUret({ kapsam: ADRESLER.map((adres) => ({ adres, lastmod: null })), hareketler: [], olcum: { google: {}, bing: r }, simdi: OGLE })
    for (const s of t) expect(s.bing.durum).toBe('OLCULEMEDI')
  })
  it('kısa patlama: yoklama başarılıysa tur sürer, düşenler yeniden denenir', async () => {
    const f = sahte((i) => (i < BING_THROTTLE_SINIRI ? throttle() : iyi()))
    const r = await bingOlc(ADRESLER, { anahtar: ANAHTAR, fetchFn: f.fetchFn, bekle: f.bekle, saat: () => OGLE })
    expect(f.cagrilar).toHaveLength(ADRESLER.length + BING_THROTTLE_SINIRI)
    for (const a of ADRESLER) expect(r[a].sonTarama).toBe(TARANMA)
  })
  it('kesilen turda önceden okunan iyi değerler kalır ve okundukça yazılır', async () => {
    const f = sahte((i) => (i < 3 ? iyi() : throttle()))
    const yazilan: string[] = []
    const r = await bingOlc(ADRESLER, { anahtar: ANAHTAR, fetchFn: f.fetchFn, bekle: f.bekle, saat: () => OGLE, okundu: (a: string) => { yazilan.push(a) } })
    expect(f.cagrilar).toHaveLength(3 + BING_THROTTLE_SINIRI + 1)
    expect(yazilan).toEqual(ADRESLER.slice(0, 3))
    for (const a of ADRESLER.slice(0, 3)) expect(r[a].sonTarama).toBe(TARANMA)
  })
  it('ThrottleHost dışı hata turu kesmez; art arda sayacı sıfırlar', async () => {
    const f = sahte((i) => (i % 2 ? http500() : throttle()))
    await bingOlc(ADRESLER, { anahtar: ANAHTAR, fetchFn: f.fetchFn, bekle: f.bekle, saat: () => OGLE })
    expect(f.cagrilar).toHaveLength(ADRESLER.length * 3)
  })
  it('geçersiz anahtar ilk çağrıda durur; anahtar hata metnine sızmaz', async () => {
    const f = sahte(() => ({ status: 400, text: async () => JSON.stringify({ ErrorCode: 3, Message: `bad ${ANAHTAR}` }) }))
    const r = await bingOlc(ADRESLER, { anahtar: ANAHTAR, fetchFn: f.fetchFn, bekle: f.bekle, saat: () => OGLE })
    expect(f.cagrilar).toHaveLength(1)
    expect(JSON.stringify(r)).not.toContain(ANAHTAR)
    const ag = await bingOlc([A], { anahtar: ANAHTAR, fetchFn: async (u: string) => { throw new Error(u) }, bekle: f.bekle, saat: () => OGLE })
    expect(ag[A].hata).toBeTruthy()
    expect(JSON.stringify(ag)).not.toContain(ANAHTAR)
  })
})

describe('madde 4 · günlük görüntü iyi ölçümü silmez', () => {
  const yol = (k: string) => join(k, 'dizin-takip-2026-11-29.json')
  const satir = (google: string, bing: string) => ({ adres: A, google: { durum: google }, bing: { durum: bing } })
  it('eski görüntü daha iyiyse kopyası kalır (kopya adı açılış okuyucusunun deseninde değil)', () => klasorle((k) => {
    const eski = JSON.stringify({ alinma: new Date(SABAH).toISOString(), tablo: [satir('TAMAM', 'TAMAM')] })
    writeFileSync(yol(k), eski)
    const kopya = goruntuKoru(yol(k), [satir('TAMAM', 'OLCULEMEDI')])
    expect(kopya).toBeTruthy()
    expect(readFileSync(String(kopya), 'utf8')).toBe(eski)
    expect(readdirSync(k).filter((a) => /^dizin-takip-/.test(a))).toEqual(['dizin-takip-2026-11-29.json'])
  }))
  it('aynı motorda değişen kayıp (biri düzeldi biri düştü) da korunur', () => klasorle((k) => {
    writeFileSync(yol(k), JSON.stringify({ alinma: new Date(SABAH).toISOString(), tablo: [satir('OLCULEMEDI', 'TAMAM')] }))
    expect(goruntuKoru(yol(k), [satir('TAMAM', 'OLCULEMEDI')])).toBeTruthy()
  }))
  it('adres yeni tablodan düştüyse (--gun dar koşusu) korunur', () => klasorle((k) => {
    writeFileSync(yol(k), JSON.stringify({ alinma: new Date(SABAH).toISOString(), tablo: [satir('TAMAM', 'TAMAM')] }))
    expect(goruntuKoru(yol(k), [])).toBeTruthy()
  }))
  it('kayıp yoksa ya da eski dosya yoksa kopya yok; bozuk eski dosya da korunur', () => klasorle((k) => {
    expect(goruntuKoru(yol(k), [satir('TAMAM', 'TAMAM')])).toBeNull()
    writeFileSync(yol(k), JSON.stringify({ alinma: new Date(SABAH).toISOString(), tablo: [satir('TAMAM', 'OLCULEMEDI')] }))
    expect(goruntuKoru(yol(k), [satir('TAMAM', 'TAMAM')])).toBeNull()
    expect(existsSync(join(k, 'yedek'))).toBe(false)
    writeFileSync(yol(k), '{bozuk')
    expect(goruntuKoru(yol(k), [satir('TAMAM', 'TAMAM')])).toBeTruthy()
  }))
})
