/**
 * KATALOG · KTL-325: ölçü harfi bölümü (prototip ↔ canlı olcu_cizimi, kayıtlı istisna) ve kalıcı prototip kopyası çözücüsü.
 * Saf işlevler; dosya ve ağ yok. İstisna dosyası gerçek diskten okunur ve biçim kilidine tabidir.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  canliOlcuHaritasi,
  OLCU_HUKUMLERI,
  olcuDayanakUyarisi,
  olcuEsit,
  olcuHucreleri,
  olcuIstisnaIhlalleri,
  olcuSiniflaTum,
  prototipKopyasiAdaylari,
  prototipKopyasiKontrol,
  siteOlcuDegeri,
} from '../veri-farki-olcu.mjs'

type Istisna = { seri: string; sku: string; harf: string; prototip: unknown; site: unknown; pdf: unknown; sayfa: string; hukum: string }
const istisnaDosya = JSON.parse(readFileSync(join(__dirname, '..', 'veri', 'olcu-istisna-2026-12-25.json'), 'utf8')) as { kayitlar: Istisna[] }
const kayitlar = istisnaDosya.kayitlar

const dizin = { seri: { 'seri-a': { olcu: { deger: { 'VRT-1': { A: 100, B: '200' }, 'VRT-2': { A: 5 } } } } } }
const aile = (olcu: Record<string, Record<string, unknown>>) => canliOlcuHaritasi([{ kod: 'seri-a', olcu_cizimi: { olcu } }])

describe('olcuEsit', () => {
  it('sayı ve metin eşitliği; birimli metin eşit değildir', () => {
    expect(olcuEsit(156.5, '156.5')).toBe(true)
    expect(olcuEsit('156,5', 156.5)).toBe(true)
    expect(olcuEsit('156.5 N', 156.5)).toBe(false)
    expect(olcuEsit(null, 0)).toBe(false)
    expect(olcuEsit('', '')).toBe(false)
  })
})

describe('olcuHucreleri ve siteOlcuDegeri', () => {
  it('prototip dizininden düz hücre listesi çıkar', () => {
    expect(olcuHucreleri(dizin)).toHaveLength(3)
    expect(olcuHucreleri({})).toEqual([])
  })
  it('önek eksik anahtarda önekli adayı dener, tam anahtar varsa önek aramaz', () => {
    expect(siteOlcuDegeri({ 'AVE-NX1': { A: 3 } }, 'NX1', 'A')).toBe(3)
    expect(siteOlcuDegeri({ NX1: { A: 1 }, 'AVE-NX1': { A: 3 } }, 'NX1', 'A')).toBe(1)
    expect(siteOlcuDegeri({}, 'NX1', 'A')).toBeUndefined()
  })
})

describe('olcuSiniflaTum', () => {
  const hucreler = olcuHucreleri(dizin)
  it('AYNI, SITE_BOS ve FARKLI ayrılır', () => {
    const { sayim, satirlar } = olcuSiniflaTum(hucreler, aile({ 'VRT-1': { A: 100, B: 999 } }), [])
    expect(sayim).toEqual({ AYNI: 1, ISTISNA: 0, SITE_BOS: 1, FARKLI: 1, CANLIDA_YOK: 0 })
    expect(satirlar.find((x) => x.sku === 'VRT-1' && x.harf === 'B')?.sinif).toBe('FARKLI')
    expect(satirlar.find((x) => x.sku === 'VRT-2')?.sinif).toBe('SITE_BOS')
  })
  const kayit = (d: Partial<Istisna>): Istisna => ({ seri: 'seri-a', sku: 'VRT-1', harf: 'B', prototip: '200', site: '999', pdf: '999', sayfa: 'kitap s.1', hukum: 'S', ...d })
  it('kayıtlı istisna yalnız tam değer çiftinde geçer', () => {
    const canli = aile({ 'VRT-1': { A: 100, B: 999 } })
    expect(olcuSiniflaTum(hucreler, canli, [kayit({})]).sayim.ISTISNA).toBe(1)
    // site değeri değişti: kabul sessizce kalıcı olmaz, yeniden kırmızı
    expect(olcuSiniflaTum(hucreler, aile({ 'VRT-1': { A: 100, B: 998 } }), [kayit({})]).sayim).toMatchObject({ ISTISNA: 0, FARKLI: 1 })
    // prototip değeri değişti
    expect(olcuSiniflaTum(olcuHucreleri({ seri: { 'seri-a': { olcu: { deger: { 'VRT-1': { B: '201' } } } } } }), canli, [kayit({})]).sayim.ISTISNA).toBe(0)
  })
  it('sitede boş hücre için istisna site=null kaydıyla geçer; önek farkı istisnayı bozmaz', () => {
    const bosKayit = kayit({ sku: 'VRT-2', harf: 'A', prototip: '5', site: null, pdf: '5', hukum: 'X' })
    expect(olcuSiniflaTum(hucreler, aile({ 'VRT-1': { A: 100, B: '200' } }), [bosKayit]).sayim).toMatchObject({ ISTISNA: 1, SITE_BOS: 0 })
    const onekli = kayit({ sku: '1', harf: 'B', site: '999' })
    expect(olcuSiniflaTum(hucreler, aile({ 'VRT-1': { A: 100, B: 999 } }), [onekli]).sayim.ISTISNA).toBe(1)
  })
  it('canlıda olmayan modelin boş hücreleri CANLIDA_YOK olur; canlıdaki boş hücre SITE_BOS kalır; önek farkı sayılmaz', () => {
    const canli = aile({ 'VRT-1': { A: 100, B: 999 } })
    // VRT-2 canlı katalog_model'de yok: CANLIDA_YOK; VRT-1 canlıda var ama hücre boş değil
    const yok = olcuSiniflaTum(hucreler, canli, [], new Set(['VRT-1']))
    expect(yok.sayim).toMatchObject({ SITE_BOS: 0, CANLIDA_YOK: 1 })
    expect(yok.satirlar.find((x) => x.sku === 'VRT-2')?.sinif).toBe('CANLIDA_YOK')
    // model canlıda var (önek farkıyla), hücre sitede boş: gerçek eksik, SITE_BOS
    expect(olcuSiniflaTum(hucreler, canli, [], new Set(['VRT-1', 'VRT-2'])).sayim).toMatchObject({ SITE_BOS: 1, CANLIDA_YOK: 0 })
    expect(olcuSiniflaTum(hucreler, canli, [], new Set(['1', '2'])).sayim).toMatchObject({ SITE_BOS: 1, CANLIDA_YOK: 0 })
    // canliSku verilmezse sınıf kapalı (eski davranış)
    expect(olcuSiniflaTum(hucreler, canli, []).sayim.CANLIDA_YOK).toBe(0)
  })
  it('Y hükmü (üretici belgesinde ölçüsü yok) geçerli ve sitede boş hücreyi ISTISNA yapar', () => {
    expect(OLCU_HUKUMLERI).toContain('Y')
    const y = kayit({ sku: 'VRT-2', harf: 'A', prototip: '5', site: null, pdf: null, hukum: 'Y', sayfa: 'kitap s.1: modelin satırı yok' })
    expect(olcuIstisnaIhlalleri([y])).toEqual([])
    const s = olcuSiniflaTum(hucreler, aile({ 'VRT-1': { A: 100, B: '200' } }), [y], new Set(['VRT-1', 'VRT-2']))
    expect(s.sayim).toMatchObject({ ISTISNA: 1, SITE_BOS: 0 })
    expect(s.satirlar.find((x) => x.sku === 'VRT-2')?.hukum).toBe('Y')
  })
  it('bozma testi: istisna listesi kaldırılırsa sayım değişir (araç kör değil)', () => {
    const canli = aile({ 'VRT-1': { A: 100, B: 999 } })
    expect(olcuSiniflaTum(hucreler, canli, [kayit({})]).sayim).not.toEqual(olcuSiniflaTum(hucreler, canli, []).sayim)
  })
})

describe('istisna dosyası (426 kayıt: KTL-319 ölçümü 344 + KTL-325 "ölçüsü yok" 82)', () => {
  it('biçim ihlali yok; her kayıtta sayfa kaynağı ve geçerli hüküm var', () => {
    expect(olcuIstisnaIhlalleri(kayitlar)).toEqual([])
    expect(kayitlar).toHaveLength(426)
    for (const k of kayitlar) expect(OLCU_HUKUMLERI).toContain(k.hukum)
  })
  it('hüküm dağılımı ölçümle aynı: S 301, X 27, S* 6, T 4, — 6, Y 82', () => {
    const say = (h: string) => kayitlar.filter((k) => k.hukum === h).length
    expect([say('S'), say('X'), say('S*'), say('T'), say('—'), say('Y')]).toEqual([301, 27, 6, 4, 6, 82])
  })
  it('Y kayıtları beş canlı modelde: site boş, pdf boş, kaynak sayfası belgeyi ve eksikliği söyler', () => {
    const y = kayitlar.filter((k) => k.hukum === 'Y')
    const modeller = [...new Set(y.map((k) => k.sku.replace(/^(VRT|AVE|SEA)-/, '')))].sort()
    expect(modeller).toEqual(['10930', '51350000', '52302000', '52302010', '52352000'])
    for (const k of y) {
      expect(k.site).toBeNull()
      expect(k.pdf).toBeNull()
      expect(k.sayfa).toMatch(/ölçüsü yok/)
    }
  })
  it('Sanikit dört hücresi üretici teyidi (T); site bilerek böyle, kaynak notu kayıtta', () => {
    const t = kayitlar.filter((k) => k.hukum === 'T')
    expect(t.map((k) => `${k.sku}.${k.harf}`).sort()).toEqual(['VRT-25095.F', 'VRT-25095.G', 'VRT-25096.C', 'VRT-25096.D'])
    for (const k of t) expect(k.sayfa).toMatch(/üretici teyidi/)
  })
  it('bozuk kayıt yakalanır: yinelenen, hükümsüz, sayfasız', () => {
    const iyi = kayitlar[0]
    expect(olcuIstisnaIhlalleri([iyi, iyi]).join()).toMatch(/yinelenen/)
    expect(olcuIstisnaIhlalleri([{ ...iyi, hukum: 'Z' }]).join()).toMatch(/tanımsız/)
    expect(olcuIstisnaIhlalleri([{ ...iyi, sayfa: '' }]).join()).toMatch(/sayfa boş/)
  })
})

describe('kalıcı prototip kopyası', () => {
  const kaynak = { prototip_surumu: '1797973264-4836', dosyalar: { 'icerik/a.json': 'h1', 'icerik/olcu-cizimi-dizin.json': 'h2' }, surum_kiyasi: { tutmayan: [{ dosya: 'icerik/olcu-cizimi-dizin.json' }] } }
  const ozetler = new Map([['icerik/a.json', 'h1'], ['icerik/olcu-cizimi-dizin.json', 'h2']])
  it('KAYNAK.json yoksa eski dışa aktarımdır: durur', () => {
    expect(prototipKopyasiKontrol(null, ozetler).ihlal.join()).toMatch(/kalıcı kopya değil/)
  })
  it('dosya özeti tutmuyorsa ya da dosya yoksa ihlal', () => {
    expect(prototipKopyasiKontrol(kaynak, new Map([['icerik/a.json', 'XX'], ['icerik/olcu-cizimi-dizin.json', 'h2']])).ihlal.join()).toMatch(/özet tutmuyor.*a\.json/)
    expect(prototipKopyasiKontrol(kaynak, new Map([['icerik/a.json', 'h1']])).ihlal.join()).toMatch(/dosya yok.*olcu-cizimi/)
  })
  it('temiz kopya: ihlal yok, sürüm döner, Design sürümüyle tutmayan dosya UYARI', () => {
    const k = prototipKopyasiKontrol(kaynak, ozetler)
    expect(k.ihlal).toEqual([])
    expect(k.surum).toBe('1797973264-4836')
    expect(k.uyari.join()).toMatch(/Design sürümüyle tutmuyor.*olcu-cizimi-dizin/)
    expect(k.tutmayan).toEqual(['icerik/olcu-cizimi-dizin.json'])
  })
  it('ölçü bölümü dayanak uyarısı: tutmayan dosyaya dayanan hücre sayısını yazar', () => {
    expect(olcuDayanakUyarisi(['icerik/olcu-cizimi-dizin.json'], 11668)?.metin).toMatch(/11668.*olcu-cizimi-dizin/)
    expect(olcuDayanakUyarisi([], 11668)).toBeNull()
  })
  it('aday sırası: ortam değişkeni, sonra ingestor kardeşi', () => {
    expect(prototipKopyasiAdaylari({ KATALOG_PROTOTIP_KOPYASI: 'X' }, 'H')[0]).toBe('X')
    expect(prototipKopyasiAdaylari({}, 'H')[0].replace(/\\/g, '/')).toMatch(/H\/venthub-pdf-ingestor\/icerik-kaynak\/prototip$/)
  })
})
