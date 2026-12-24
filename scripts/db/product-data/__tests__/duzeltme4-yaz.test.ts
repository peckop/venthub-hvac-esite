/**
 * duzeltme4-yaz.mjs — iki hedefin yolları SAHTE yerel sunucuyla (gerçek UnoPIM ya da Supabase'e çıkmaz): eski değer kilidi,
 * kuru koşu hiçbir şey yazmaz, beklenmeyen değerde paket DURUR (çıkış 3), onaylı yazım yalnız beklenen değeri değiştirir, geri alma eski değeri döndürür.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { canli, unopim } from '../duzeltme4-yaz.mjs'

const onay = vi.hoisted(() => ({ izin: true, yazili: false }))
vi.mock('../_ops-onay.mjs', () => ({ betikIsNo: () => '805', onayDurumu: () => ({ izin: onay.izin, sebep: onay.izin ? 'test' : 'test: onay yok', yol: onay.yazili ? 'yazili' : 'anahtar' }) }))

type Json = Record<string, unknown>
type Urun = { sku: string; parent: null; family: string; additional: null; status: boolean; updated_at: string; values: { common: Json; categories: string[] } }
const olcu = (unit: string, amount: string, family: string, base: string, baseUnit: string, symbol: string) => ({ unit, amount, family, base_data: base, base_unit: baseUnit, symbol })
const basinc = (pa: number) => olcu('PASCAL', pa.toFixed(4), 'Pressure', (pa / 100000).toFixed(6), 'BAR', 'Pa')
const debi = (m3h: number) => olcu('CUBIC_METER_PER_HOUR', m3h.toFixed(4), 'VolumeFlow', (m3h / 3600).toFixed(6), 'CUBIC_METER_PER_SECOND', 'm³/h')
const urun = (sku: string, common: Json): Urun => ({ sku, parent: null, family: 'f', additional: null, status: true, updated_at: 'a', values: { common: { sku, ...common }, categories: ['c'] } })

const MAN = {
  satirlar: [
    { sku: 'VRT-11177', alan: 'max_pressure_pa', deger: 86.3, beklenen: 76 },
    { sku: 'VRT-16257', alan: 'max_pressure_pa', deger: 922, beklenen: 225 },
    { sku: 'AVE-248636106', alan: 'max_delivery_m3h', deger: 14820, beklenen: 14280 },
  ],
}

let sunucu: Server
let kok = ''
let unopimUrunler: Map<string, Urun>
let canliModeller: Map<string, { sku: string; durum: string; teknik: Json; ad_tr?: string; ad_en?: string }>
let putSayisi = 0
let rpcYazimSayisi = 0
const govdeOku = (q: IncomingMessage) => new Promise<string>((ok) => { let s = ''; q.on('data', (c) => { s += c }); q.on('end', () => ok(s)) })
const yanit = (r: ServerResponse, kod: number, g: unknown) => { r.writeHead(kod, { 'content-type': 'application/json' }); r.end(JSON.stringify(g)) }

beforeAll(async () => {
  sunucu = createServer(async (q, r) => {
    const u = new URL(q.url ?? '/', 'http://x')
    const govde = q.method === 'GET' ? '' : await govdeOku(q)
    if (u.pathname === '/oauth/token') return yanit(r, 200, { access_token: 't' })
    const m = u.pathname.match(/^\/api\/v1\/rest\/products\/(.+)$/)
    if (m) {
      const sku = decodeURIComponent(m[1])
      const p = unopimUrunler.get(sku)
      if (q.method === 'GET') return p ? yanit(r, 200, p) : yanit(r, 404, { message: 'yok' })
      if (q.method === 'PUT') {
        putSayisi += 1
        const g = JSON.parse(govde)
        if (!p) return yanit(r, 404, {})
        unopimUrunler.set(sku, { ...p, values: g.values, updated_at: `b${putSayisi}` })
        return yanit(r, 200, {})
      }
    }
    if (u.pathname === '/rest/v1/katalog_model' && q.method === 'GET') {
      const liste = (u.searchParams.get('sku') ?? '').replace(/^in\.\(|\)$/g, '').split(',')
      return yanit(r, 200, liste.map((s) => canliModeller.get(s)).filter(Boolean))
    }
    if (u.pathname === '/rest/v1/rpc/katalog_yukle' && q.method === 'POST') {
      const g = JSON.parse(govde) as { p_satirlar: Array<{ sku: string; teknik: Json; ad_tr?: string; ad_en?: string }>; p_kuru_kosu: boolean }
      if (!g.p_kuru_kosu) {
        rpcYazimSayisi += 1
        for (const s of g.p_satirlar) { const m0 = canliModeller.get(s.sku); if (m0) canliModeller.set(s.sku, { ...m0, teknik: s.teknik, ...(s.ad_tr !== undefined ? { ad_tr: s.ad_tr } : {}), ...(s.ad_en !== undefined ? { ad_en: s.ad_en } : {}) }) }
      }
      const n = g.p_satirlar.length
      return yanit(r, 200, { ok: true, ozet: { toplam: n, guncelle: n, sil: 0, ekle: 0, hata: 0, uyari: 0 }, satirlar: g.p_satirlar.map((_, i) => ({ sira: i + 1, fark: { teknik: {} } })) })
    }
    return yanit(r, 404, { message: `bilinmeyen ${q.method} ${u.pathname}` })
  })
  await new Promise<void>((ok) => sunucu.listen(0, '127.0.0.1', ok))
  const adres = sunucu.address()
  kok = `http://127.0.0.1:${typeof adres === 'object' && adres ? adres.port : 0}`
})
afterAll(() => new Promise<void>((ok) => { sunucu.close(() => ok()) }))

const geciciDizin = () => mkdtempSync(join(tmpdir(), 'duzeltme4-'))
const dosyalar = (d: string, onek: string) => readdirSync(d).filter((x) => x.startsWith(onek))
const plan = (d: string, ad: string) => JSON.parse(readFileSync(join(d, ad), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; durum: string }> }

beforeEach(() => {
  putSayisi = 0
  rpcYazimSayisi = 0
  onay.izin = true
  onay.yazili = false
  unopimUrunler = new Map([
    ['VRT-11177', urun('VRT-11177', { max_pressure_pa: basinc(76), noise_level_db_a: 17.3 })],
    ['VRT-16257', urun('VRT-16257', { max_pressure_pa: basinc(225) })],
    ['AVE-248636106', urun('AVE-248636106', { max_delivery_m3h: debi(14280) })],
  ])
  canliModeller = new Map([
    ['VRT-11177', { sku: 'VRT-11177', durum: 'yayinda', teknik: { max_pressure_pa: 76, rpm_max: 1 } }],
    ['VRT-16257', { sku: 'VRT-16257', durum: 'yayinda', teknik: { max_pressure_pa: 225 } }],
    ['AVE-248636106', { sku: 'AVE-248636106', durum: 'yayinda', teknik: { max_delivery_m3h: 14280 } }],
  ])
  process.env.UNOPIM_KOK = kok
  process.env.UNOPIM_BEKLE_MS = '0'
  const sir = join(geciciDizin(), 'anahtar.json')
  writeFileSync(sir, JSON.stringify({ username: 'x', password: 'y' }))
  process.env.UNOPIM_SIR = sir
  process.env.SUPABASE_URL = kok
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-anahtari'
})

describe('yazılı onay ONAYLI PAKETE bağlıdır (PR 3281): manifest özeti başlıkla eşleşmeli, yedek bu manifestten olmalı', () => {
  const BASLIK_SHA = /OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(readFileSync(join(__dirname, '..', 'duzeltme4-yaz.mjs'), 'utf8'))?.[1] ?? ''
  const gercekManifestSha = async () => {
    const { createHash } = await import('node:crypto')
    return createHash('sha256').update(readFileSync(join(__dirname, '..', 'duzeltme4-manifest.json'), 'utf8').replace(/\r\n/g, '\n')).digest('hex')
  }
  it('başlıktaki özet gerçek manifestin özetidir (manifest değişirse bu test kırmızı: yeni onay + başlık güncellemesi gerekir)', async () => {
    expect(BASLIK_SHA).toBe(await gercekManifestSha())
  })
  it('yazılı onayla: manifest özeti başlıkla eşleşmezse apply da rollback de atılır, hiçbir şey yazılmaz', async () => {
    onay.yazili = true
    const cikti = geciciDizin()
    await expect(canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('onaylı pakette değil')
    await expect(unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('onaylı pakette değil')
    expect(putSayisi).toBe(0)
    expect(rpcYazimSayisi).toBe(0)
  })
  it('yazılı onayla: --manifest/--kiraci ile paket değiştirilemez', async () => {
    onay.yazili = true
    await expect(canli({ 'beklenen-ozet': BASLIK_SHA, cikti: geciciDizin(), apply: true, manifest: 'x.json' } as Parameters<typeof canli>[0], MAN, { manifest: BASLIK_SHA })).rejects.toThrow('paket değiştirilemez')
    await expect(canli({ 'beklenen-ozet': BASLIK_SHA, cikti: geciciDizin(), apply: true, kiraci: 'baska' }, MAN, { manifest: BASLIK_SHA })).rejects.toThrow('paket değiştirilemez')
  })
  it('yazılı onayla rollback: yedek başka manifestten, manifestte olmayan alan, dolu önceki değer ya da farklı değer içerirse atılır', async () => {
    onay.yazili = true
    const cikti = geciciDizin()
    const yedek = join(cikti, 'yedek.json')
    const disk = JSON.parse(readFileSync(join(__dirname, '..', 'duzeltme4-manifest.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; deger: number; beklenen: number | null }> }
    const s0 = disk.satirlar[0]
    const dene = (govde: unknown) => { writeFileSync(yedek, JSON.stringify(govde)); return canli({ 'beklenen-ozet': BASLIK_SHA, cikti, rollback: yedek }, disk, { manifest: BASLIK_SHA }) }
    await expect(dene({ hedef: 'canli', manifestSha256: 'baska', urunler: [] })).rejects.toThrow('manifestin yazımından değil')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: 'X-1', yazilan: { max_pressure_pa: 1 }, onceki: {} }] })).rejects.toThrow('manifestte yok')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: s0.sku, yazilan: { [s0.alan]: s0.deger }, onceki: { [s0.alan]: 7 } }] })).rejects.toThrow('beklenen eski değer değil')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: s0.sku, yazilan: { [s0.alan]: s0.deger + 1 }, onceki: { [s0.alan]: s0.beklenen } }] })).rejects.toThrow('eşleşmiyor')
    // beklenen: null (NIMUS 401 T2 debisi) satırında yedekteki önceki değer KESİN boş olmalı; dolu ya da çevrilemeyen metin atılır
    const nm = disk.satirlar.find((s) => s.beklenen === null)
    if (!nm) throw new Error('manifestte beklenen: null satırı yok')
    for (const dolu of [9650, '9650 m³/h', { amount: '9650.0000' }]) {
      await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: nm.sku, yazilan: { [nm.alan]: nm.deger }, onceki: { [nm.alan]: dolu } }] })).rejects.toThrow('beklenen eski değer değil')
    }
    expect(rpcYazimSayisi).toBe(0)
  })
  it('yazılı onayla: çağıranın verdiği manifest diskteki dosyadan farklıysa (özet doğru söylense bile) atılır', async () => {
    onay.yazili = true
    await expect(canli({ 'beklenen-ozet': BASLIK_SHA, cikti: geciciDizin(), apply: true }, MAN, { manifest: BASLIK_SHA })).rejects.toThrow('onaylı pakette değil')
  })
  it('--beklenen-ozet: verilen özet manifestle uyuşmuyorsa apply ve rollback her iki onay yolunda da durur, hiçbir şey yazılmaz; uyuşuyorsa geçer', async () => {
    for (const yazili of [false, true]) {
      onay.yazili = yazili
      const once = rpcYazimSayisi
      await expect(canli({ cikti: geciciDizin(), apply: true, 'beklenen-ozet': 'baska-ozet' }, MAN, { manifest: 'abc' })).rejects.toThrow('uyuşmuyor')
      await expect(canli({ cikti: geciciDizin(), rollback: join(geciciDizin(), 'yok.json'), 'beklenen-ozet': 'baska-ozet' }, MAN, { manifest: 'abc' })).rejects.toThrow('uyuşmuyor')
      expect(rpcYazimSayisi).toBe(once)
    }
    onay.yazili = false
    expect(await canli({ cikti: geciciDizin(), apply: true, 'beklenen-ozet': 'abc' }, MAN, { manifest: 'abc' })).toBe(0)
  })
  it('anahtar yolu (eskisi) pakete bağlanmaz: aynı koşullar yazılı olmayan onayla geçer', async () => {
    onay.yazili = false
    expect(await canli({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN, { manifest: 'abc' })).toBe(0)
  })
  it('--beklenen-ozet ZORUNLU: verilmezse apply ve rollback iki onay yolunda da durur, hiçbir şey yazılmaz; kuru koşu özet istemez', async () => {
    for (const yazili of [false, true]) {
      onay.yazili = yazili
      const once = rpcYazimSayisi
      await expect(canli({ cikti: geciciDizin(), apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('--beklenen-ozet')
      await expect(unopim({ cikti: geciciDizin(), apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('--beklenen-ozet')
      await expect(canli({ cikti: geciciDizin(), rollback: join(geciciDizin(), 'yok.json') }, MAN, { manifest: 'abc' })).rejects.toThrow('--beklenen-ozet')
      expect(rpcYazimSayisi).toBe(once)
    }
    onay.yazili = false
    expect(await canli({ cikti: geciciDizin() }, MAN, { manifest: 'abc' })).toBe(0)
  })
})

describe('yazım onayı işlevin içinde aranır', () => {
  it('onay yoksa apply ve rollback atılır, hiçbir şey yazılmaz; kuru koşu onay istemez', async () => {
    onay.izin = false
    const cikti = geciciDizin()
    await expect(unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    await expect(canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    await expect(canli({ 'beklenen-ozet': 'abc', cikti, rollback: join(cikti, 'yok.json') }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    expect(putSayisi + rpcYazimSayisi).toBe(0)
    expect(await unopim({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
    expect(await canli({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
  })
})

describe('UnoPIM yolu (sahte sunucu)', () => {
  it('kuru koşu: yalnız okur, 3 ürün değişecek diye planlar', async () => {
    const cikti = geciciDizin()
    expect(await unopim({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
    expect(putSayisi).toBe(0)
    expect(plan(cikti, 'plan-unopim.json').satirlar.map((s) => s.durum)).toEqual(['degisecek', 'degisecek', 'degisecek'])
  })

  it('beklenmeyen değerde paket DURUR (çıkış 3), kimse yazılmaz', async () => {
    const m = unopimUrunler.get('VRT-16257')
    if (m) unopimUrunler.set('VRT-16257', { ...m, values: { ...m.values, common: { ...m.values.common, max_pressure_pa: basinc(300) } } })
    const cikti = geciciDizin()
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(3)
    expect(putSayisi).toBe(0)
  })

  it('apply: yalnız hedef alan değişir (donor şekliyle), öteki alanlar aynı; geri alma eski ölçü nesnesini döndürür', async () => {
    const cikti = geciciDizin()
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(0)
    expect(putSayisi).toBe(3)
    const p = unopimUrunler.get('VRT-11177')
    expect(p?.values.common.max_pressure_pa).toMatchObject({ unit: 'PASCAL', amount: '86.3000', base_data: '0.000863', symbol: 'Pa' })
    expect(p?.values.common.noise_level_db_a).toBe(17.3)
    expect(unopimUrunler.get('AVE-248636106')?.values.common.max_delivery_m3h).toMatchObject({ amount: '14820.0000', symbol: 'm³/h' })
    const yedek = join(cikti, dosyalar(cikti, 'yedek-unopim-')[0])
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN, { manifest: 'abc' })).toBe(0)
    expect(unopimUrunler.get('VRT-11177')?.values.common.max_pressure_pa).toEqual(basinc(76))
    expect(unopimUrunler.get('AVE-248636106')?.values.common.max_delivery_m3h).toEqual(debi(14280))
  })

  it('UNOPIM_KOK yerel değilse DUR', async () => {
    process.env.UNOPIM_KOK = 'http://uzak.example.com'
    await expect(unopim({ cikti: geciciDizin() }, MAN, { manifest: 'abc' })).rejects.toThrow('yalnız yerel')
  })
})

describe('canlı katalog_model yolu (sahte sunucu)', () => {
  it('kuru koşu: RPC yalnız kuru çağrılır, hiçbir şey yazılmaz', async () => {
    const cikti = geciciDizin()
    expect(await canli({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
    expect(rpcYazimSayisi).toBe(0)
    expect(canliModeller.get('VRT-11177')?.teknik).toEqual({ max_pressure_pa: 76, rpm_max: 1 })
    expect(plan(cikti, 'plan-canli.json').satirlar.every((s) => s.durum === 'degisecek')).toBe(true)
  })

  it('canlıda değer beklenenden farklıysa ya da ürün yoksa DUR (çıkış 3), hiçbir şey yazılmaz', async () => {
    canliModeller.set('VRT-16257', { sku: 'VRT-16257', durum: 'yayinda', teknik: {} })
    expect(await canli({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN, { manifest: 'abc' })).toBe(3)
    canliModeller.delete('VRT-16257')
    expect(await canli({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN, { manifest: 'abc' })).toBe(3)
    expect(rpcYazimSayisi).toBe(0)
  })

  it('apply: yedek yazılır, yalnız hedef anahtar değişir, öteki teknik anahtarlar aynı; geri alma eski değeri yazar; sonradan değişene dokunmaz', async () => {
    const cikti = geciciDizin()
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(0)
    expect(canliModeller.get('VRT-11177')?.teknik).toEqual({ max_pressure_pa: 86.3, rpm_max: 1 })
    expect(canliModeller.get('VRT-16257')?.teknik).toEqual({ max_pressure_pa: 922 })
    expect(canliModeller.get('AVE-248636106')?.teknik).toEqual({ max_delivery_m3h: 14820 })
    expect(dosyalar(cikti, 'yedek-canli-')).toHaveLength(1)
    const yedek = join(cikti, dosyalar(cikti, 'yedek-canli-')[0])
    const m = canliModeller.get('VRT-16257')
    if (m) canliModeller.set('VRT-16257', { ...m, teknik: { max_pressure_pa: 930 } })
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN, { manifest: 'abc' })).toBe(0)
    expect(canliModeller.get('VRT-11177')?.teknik).toEqual({ max_pressure_pa: 76, rpm_max: 1 })
    expect(canliModeller.get('AVE-248636106')?.teknik).toEqual({ max_delivery_m3h: 14280 })
    expect(canliModeller.get('VRT-16257')?.teknik).toEqual({ max_pressure_pa: 930 })
  })
})

describe('metin alanları + beklenen null (NIMUS 401 T2 satırları, sahte sunucu uçtan uca)', () => {
  const MAN2 = {
    satirlar: [
      { sku: 'AVE-NS4012100', alan: 'max_delivery_m3h', deger: 9660, beklenen: null },
      { sku: 'AVE-NS4012100', alan: 'ad_tr', deger: 'NIMUS 401 T2 4kW', beklenen: 'NIMUS 401 T2 3kW' },
      { sku: 'AVE-NS4012100', alan: 'ad_en', deger: 'NIMUS 401 T2 4kW', beklenen: 'NIMUS 401 T2 3kW' },
      { sku: 'AVE-NS4012100', alan: 'image_alt_tr', deger: 'NIMUS 401 T2 4kW · ürün fotoğrafı', beklenen: 'NIMUS 401 T2 3kW · ürün fotoğrafı' },
    ],
  }
  const SKU = 'AVE-NS4012100'
  const nimusUnopim = (ad = 'NIMUS 401 T2 3kW', alt = 'NIMUS 401 T2 3kW · ürün fotoğrafı'): Urun => ({
    sku: SKU, parent: null, family: 'f', additional: null, status: true, updated_at: 'a',
    values: { common: { sku: SKU, image_alt_tr: alt, rated_power_w: olcu('WATT', '3000.0000', 'Power', '3000.000000', 'WATT', 'W') }, channel_locale_specific: { default: { tr_TR: { name: ad }, en_US: { name: 'NIMUS 401 T2 3kW' } } }, categories: ['c'] } as unknown as Urun['values'],
  })
  beforeEach(() => {
    unopimUrunler = new Map([[SKU, nimusUnopim()]])
    canliModeller = new Map([[SKU, { sku: SKU, durum: 'yayinda', teknik: { rated_power_w: 3000 }, ad_tr: 'NIMUS 401 T2 3kW', ad_en: 'NIMUS 401 T2 3kW' }]])
  })

  it('canlı: apply ad_tr/ad_en yazar ve boş debiyi doldurur, image_alt canlı dışıdır; geri alma eski adı döndürür ve debi anahtarını siler', async () => {
    const cikti = geciciDizin()
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN2, { manifest: 'abc' })).toBe(0)
    const m = canliModeller.get(SKU)
    expect(m?.ad_tr).toBe('NIMUS 401 T2 4kW')
    expect(m?.ad_en).toBe('NIMUS 401 T2 4kW')
    expect(m?.teknik).toEqual({ rated_power_w: 3000, max_delivery_m3h: 9660 })
    const yedek = join(cikti, dosyalar(cikti, 'yedek-canli-')[0])
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN2, { manifest: 'abc' })).toBe(0)
    const geri = canliModeller.get(SKU)
    expect(geri?.ad_tr).toBe('NIMUS 401 T2 3kW')
    expect(geri?.ad_en).toBe('NIMUS 401 T2 3kW')
    expect(geri?.teknik).toEqual({ rated_power_w: 3000 })
  })

  it('canlı: ad eski değerden farklıysa ya da debi boş değilse paket DURUR (çıkış 3), hiçbir şey yazılmaz', async () => {
    const m = canliModeller.get(SKU)
    if (m) canliModeller.set(SKU, { ...m, ad_tr: 'NIMUS 401 T2 3 kW' })
    expect(await canli({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN2, { manifest: 'abc' })).toBe(3)
    if (m) canliModeller.set(SKU, { ...m, teknik: { rated_power_w: 3000, max_delivery_m3h: 9650 } })
    expect(await canli({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN2, { manifest: 'abc' })).toBe(3)
    expect(rpcYazimSayisi).toBe(0)
  })

  it('canlı: geri almada ad sonradan başkasınca değiştirilmişse dokunulmaz', async () => {
    const cikti = geciciDizin()
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN2, { manifest: 'abc' })).toBe(0)
    const yedek = join(cikti, dosyalar(cikti, 'yedek-canli-')[0])
    const m = canliModeller.get(SKU)
    if (m) canliModeller.set(SKU, { ...m, ad_tr: 'Elle değişmiş ad' })
    await canli({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN2, { manifest: 'abc' })
    expect(canliModeller.get(SKU)?.ad_tr).toBe('Elle değişmiş ad')
  })

  it('UnoPIM: apply ad, alt metin ve debiyi yazar, güce dokunmaz; geri alma eski metni döndürür ve debiyi siler', async () => {
    const cikti = geciciDizin()
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN2, { manifest: 'abc' })).toBe(0)
    const v = unopimUrunler.get(SKU)?.values as unknown as { common: Json; channel_locale_specific: { default: { tr_TR: { name: string }; en_US: { name: string } } } }
    expect(v.channel_locale_specific.default.tr_TR.name).toBe('NIMUS 401 T2 4kW')
    expect(v.channel_locale_specific.default.en_US.name).toBe('NIMUS 401 T2 4kW')
    expect(v.common.image_alt_tr).toBe('NIMUS 401 T2 4kW · ürün fotoğrafı')
    expect(v.common.max_delivery_m3h).toMatchObject({ amount: '9660.0000', symbol: 'm³/h' })
    expect(v.common.rated_power_w).toMatchObject({ amount: '3000.0000' })
    const yedek = join(cikti, dosyalar(cikti, 'yedek-unopim-')[0])
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN2, { manifest: 'abc' })).toBe(0)
    const g = unopimUrunler.get(SKU)?.values as unknown as typeof v
    expect(g.channel_locale_specific.default.tr_TR.name).toBe('NIMUS 401 T2 3kW')
    expect(g.channel_locale_specific.default.en_US.name).toBe('NIMUS 401 T2 3kW')
    expect(g.common.image_alt_tr).toBe('NIMUS 401 T2 3kW · ürün fotoğrafı')
    expect('max_delivery_m3h' in g.common).toBe(false)
  })

  it('UnoPIM: alt metin ya da ad eski değerden farklıysa paket DURUR (çıkış 3), PUT yok', async () => {
    unopimUrunler.set(SKU, nimusUnopim('NIMUS 401 T2 3kW', 'Elle yazılmış alt metin'))
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN2, { manifest: 'abc' })).toBe(3)
    unopimUrunler.set(SKU, nimusUnopim('NIMUS 401 T2 3 kW'))
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN2, { manifest: 'abc' })).toBe(3)
    expect(putSayisi).toBe(0)
  })
})
