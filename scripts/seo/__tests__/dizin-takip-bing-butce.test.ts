/**
 * INV-DIZIN-BING-BUTCE-1 (SEO-157): Bing GetUrlInfo okuma sınırı boşa harcanmaz, iyi ölçüm kaybolmaz.
 * Ağ, bekleme ve saat sahtedir (Bing'e gerçek çağrı YOK); veri sahtedir (P6).
 */
import { describe, it, expect } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BING_DAKIKA_SINIRI, BING_SURE_SINIRI_MS, bingKosuYaz, bingOkumaOku, bingOkumaYaz, bingOlc, goruntuKoru, markdownYaz, olcumAl, tabloUret } from '../dizin-takip.mjs'

type Yanit = { status: number; text: () => Promise<string> }
type Kosu = { basla: string; cagri: number; okunan: number; ret: number; retSaatleri: string[]; okunmayan: string[]; kesildi: string }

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
  /** Sanal saat: bekleme ve ağ süresi saati ilerletir. `sunucuSaati` sunucunun dakika sınırını bizimkinden kaydırır. */
  function sanal(yanit: (t: number, sira: number) => Yanit, { basla = OGLE, agMs = 700 } = {}) {
    let t = basla
    const cagrilar: { t: number; adres: string }[] = []
    const kosular: Kosu[] = []
    return {
      cagrilar, kosular,
      p: {
        anahtar: ANAHTAR, saat: () => t, bekle: async (ms: number) => { t += ms }, bitti: (k: Kosu) => { kosular.push(k) },
        fetchFn: async (u: string) => {
          const r = yanit(t, cagrilar.length)
          cagrilar.push({ t, adres: new URL(u).searchParams.get('url') ?? '' })
          t += agMs
          return r
        },
      },
      sure: () => t - basla,
    }
  }
  /** 30 Kasım gözlemi: sunucunun saat dakikasında en çok 10 başarılı okuma (tek koşuluk gözlem, kanıt değil). */
  const dakikada10 = (kaymaMs = 0) => {
    const sayim = new Map<number, number>()
    return (t: number) => {
      const d = Math.floor((t + kaymaMs) / 60000)
      const n = sayim.get(d) ?? 0
      if (n >= 10) return throttle()
      sayim.set(d, n + 1)
      return iyi()
    }
  }
  const COK = Array.from({ length: 111 }, (_, i) => `${SITE}/tr/s-${i}`)

  for (const basla of [OGLE, OGLE + 37_000]) {
    it(`dakikada 10 veren sunucu, 111 adres (başlangıç :${(basla / 1000) % 60}): hepsi okunur, ret 0, 20 dk altında`, async () => {
      const s = sanal(dakikada10(), { basla })
      const r = await bingOlc(COK, s.p)
      for (const a of COK) expect(r[a].sonTarama).toBe(TARANMA)
      expect(s.kosular).toHaveLength(1)
      expect(s.kosular[0]).toMatchObject({ cagri: 111, okunan: 111, ret: 0, retSaatleri: [], okunmayan: [], kesildi: '' })
      const dk = new Map<number, number>()
      for (const c of s.cagrilar) dk.set(Math.floor(c.t / 60000), (dk.get(Math.floor(c.t / 60000)) ?? 0) + 1)
      expect(Math.max(...dk.values())).toBe(BING_DAKIKA_SINIRI)
      expect(s.sure()).toBeLessThan(BING_SURE_SINIRI_MS)
    })
  }
  for (const kayma of [1500, -1500, 30_000]) {
    it(`sunucu saati ${kayma} ms kaymışsa da hepsi okunur`, async () => {
      const s = sanal(dakikada10(kayma))
      const r = await bingOlc(COK, s.p)
      expect(COK.filter((a) => r[a].hata)).toEqual([])
      expect(s.kosular[0].cagri).toBe(111 + s.kosular[0].ret)
    })
  }
  it('art arda iki yeni dakikanın ilk çağrısı reddedilirse kesilir: 3 çağrı; hepsi ölçülemedi, hiçbiri taranmadı sayılmaz', async () => {
    const s = sanal(throttle)
    const r = await bingOlc(ADRESLER, s.p)
    expect(s.cagrilar).toHaveLength(3)
    expect(new Set(s.cagrilar.map((c) => Math.floor(c.t / 60000))).size).toBe(3)
    expect(s.kosular[0]).toMatchObject({ cagri: 3, okunan: 0, ret: 3, okunmayan: ADRESLER })
    expect(s.kosular[0].retSaatleri).toEqual(s.cagrilar.map((c) => new Date(c.t + 700).toISOString()))
    expect(s.kosular[0].kesildi).toContain('iki yeni dakikada')
    expect(r[ADRESLER[19]].hata).toContain('sorulmadı')
    const t = tabloUret({ kapsam: ADRESLER.map((adres) => ({ adres, lastmod: null })), hareketler: [], olcum: { google: {}, bing: r }, simdi: OGLE })
    for (const x of t) expect(x.bing.durum).toBe('OLCULEMEDI')
  })
  it('tek yeni dakikada ret kesmez (arada okuma varsa sayaç sıfırlanır); reddedilen adres yeniden sorulur', async () => {
    const s = sanal((_t, i) => ([0, 1, 5, 6].includes(i) ? throttle() : iyi()))
    const r = await bingOlc(ADRESLER, s.p)
    expect(s.kosular[0]).toMatchObject({ cagri: ADRESLER.length + 4, okunan: ADRESLER.length, ret: 4, kesildi: '' })
    for (const a of ADRESLER) expect(r[a].sonTarama).toBe(TARANMA)
  })
  it('her dakika tek okuma veren sunucu: süre sınırında durur, okunmayan adresler açıkça yazılır', async () => {
    const son = new Map<number, number>()
    const s = sanal((t) => { const d = Math.floor(t / 60000); const n = son.get(d) ?? 0; son.set(d, n + 1); return n ? throttle() : iyi() })
    const r = await bingOlc(COK, s.p)
    expect(s.sure()).toBeLessThanOrEqual(BING_SURE_SINIRI_MS)
    const k = s.kosular[0]
    expect(k.kesildi).toContain('süre doldu (20 dk)')
    expect(k.okunmayan.length + k.okunan).toBe(COK.length)
    expect(k.okunmayan).toEqual(COK.filter((a) => r[a].hata))
    expect(k.okunmayan.length).toBeGreaterThan(80)
    expect(k.ret).toBeGreaterThan(0)
  })
  it('kesilen turda önceden okunan iyi değerler kalır ve okundukça yazılır', async () => {
    const s = sanal((_t, i) => (i < 3 ? iyi() : throttle()))
    const yazilan: string[] = []
    const r = await bingOlc(ADRESLER, { ...s.p, okundu: (a: string) => { yazilan.push(a) } })
    expect(s.cagrilar).toHaveLength(6)
    expect(yazilan).toEqual(ADRESLER.slice(0, 3))
    for (const a of ADRESLER.slice(0, 3)) expect(r[a].sonTarama).toBe(TARANMA)
  })
  it('ThrottleHost dışı hata turu kesmez, ret sayılmaz; adres başına en çok 3 deneme', async () => {
    const s = sanal(http500)
    const r = await bingOlc(ADRESLER, s.p)
    expect(s.kosular[0]).toMatchObject({ cagri: ADRESLER.length * 3, okunan: 0, ret: 0, kesildi: '', okunmayan: ADRESLER })
    expect(r[A].hata).toBeTruthy()
  })
  it('çağrı zaman aşımı sinyali taşır (asılı istek süre sınırını delmesin)', async () => {
    const s = sanal(iyi)
    let sinyal: unknown
    await bingOlc([A], { ...s.p, fetchFn: async (_u: string, i?: { signal?: unknown }) => { sinyal = i?.signal; return iyi() } })
    expect(sinyal).toBeInstanceOf(AbortSignal)
  })
  it('her çağrı zaman aşımına kadar asılı kalsa da 20 dk aşılmaz', async () => {
    const s = sanal(() => { throw new Error('unreachable') })
    let t = OGLE
    const kosular: Kosu[] = []
    await bingOlc(COK, {
      ...s.p, saat: () => t, bekle: async (ms: number) => { t += ms }, bitti: (k: Kosu) => { kosular.push(k) },
      fetchFn: async () => { t += 30_000; throw new Error('TimeoutError') },
    })
    expect(t - OGLE).toBeLessThanOrEqual(BING_SURE_SINIRI_MS)
    expect(t - OGLE).toBeGreaterThan(BING_SURE_SINIRI_MS - 120_000)
    expect(kosular[0]).toMatchObject({ okunan: 0, okunmayan: COK })
    expect(kosular[0].kesildi).toContain('süre doldu')
  })
  it('koşu özeti: ret sayısı ayrı, okunmayan adresler tek tek yazılır; satır günün dosyasına eklenir', async () => {
    const s = sanal(throttle)
    await bingOlc(ADRESLER, s.p)
    klasorle((k) => {
      const metin = bingKosuYaz(k, s.kosular[0])
      expect(metin).toContain('3 ret (ThrottleHost)')
      for (const a of ADRESLER) expect(metin).toContain(a.replace(`${SITE}/tr`, ''))
      bingKosuYaz(k, s.kosular[0])
      const satirlar = readFileSync(join(k, 'bing-kosu-2026-11-29.jsonl'), 'utf8').trim().split('\n')
      expect(satirlar).toHaveLength(2)
      expect(JSON.parse(satirlar[0])).toMatchObject({ ret: 3, okunmayan: ADRESLER })
    })
  })
  it('hepsi yeniden kullanıldıysa koşu özeti yazılmaz', async () => {
    const s = sanal(iyi)
    await bingOlc([A], { ...s.p, onceki: { [A]: { sonTarama: TARANMA, olcumSaati: new Date(SABAH).toISOString() } } })
    expect(s.kosular).toHaveLength(0)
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
