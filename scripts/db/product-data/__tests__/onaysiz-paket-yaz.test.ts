/**
 * onaysiz-paket-yaz.mjs — iki hedefin tüm yolları SAHTE yerel sunucuyla (gerçek UnoPIM ya da Supabase'e çıkmaz):
 * kuru koşu hiçbir şey yazmaz; apply yalnız boş alanı yazar, dolu alana ve olmayan ürüne dokunmaz; yazım sonrası doğrulama;
 * geri alma yalnız yazılan alanı çevirir; PUT hatasında DUR.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { canli, unopim } from '../onaysiz-paket-yaz.mjs'
import { bosMu, canliHedef, geriAlKarari, unopimHedef } from '../onaysiz-paket-kurallar.mjs'

/** OPS onay anahtarı testte taklit edilir: gerçek anahtar dosyasına dokunulmaz; kapı davranışı aşağıda ayrıca sınanır. */
const onay = vi.hoisted(() => ({ izin: true, yazili: false }))
vi.mock('../_ops-onay.mjs', () => ({ betikIsNo: () => '805', onayDurumu: () => ({ izin: onay.izin, sebep: onay.izin ? 'test' : 'test: onay yok', yol: onay.yazili ? 'yazili' : 'anahtar' }) }))

type Json = Record<string, unknown>
type Urun = { sku: string; parent: null; family: string; additional: null; status: boolean; updated_at: string; values: { common: Json; categories: string[] } }
const olcu = (unit: string, amount: string, family: string, base: string, baseUnit: string, symbol: string) => ({ unit, amount, family, base_data: base, base_unit: baseUnit, symbol })
const donorDebi = olcu('CUBIC_METER_PER_HOUR', '260.0000', 'VolumeFlow', '0.072222', 'CUBIC_METER_PER_SECOND', 'm³/h')
const donorBasinc = olcu('PASCAL', '147.1000', 'Pressure', '0.001471', 'BAR', 'Pa')
const donorGerilim = olcu('VOLT', '400.0000', 'Voltage', '400.000000', 'VOLT', 'V')
const urun = (sku: string, common: Json): Urun => ({ sku, parent: null, family: 'f', additional: null, status: true, updated_at: 'a', values: { common: { sku, ...common }, categories: ['c'] } })

const MAN = {
  satirlar: [
    { sku: 'VRT-15161', alan: 'max_delivery_m3h', deger: 1100 },
    { sku: 'VRT-15161', alan: 'max_pressure_pa', deger: 206 },
    { sku: 'VRT-15163', alan: 'max_delivery_m3h', deger: 1400 },
    { sku: 'VRT-15165', alan: 'max_delivery_m3h', deger: 2200 },
    { sku: 'AVE-NS311471', alan: 'voltage_v', deger: 400 },
    { sku: 'VRT-99999', alan: 'max_delivery_m3h', deger: 5 },
  ],
}

let sunucu: Server
let kok = ''
let unopimUrunler: Map<string, Urun>
let canliModeller: Map<string, { sku: string; durum: string; teknik: Json }>
let putSayisi = 0
let rpcYazimSayisi = 0
let putHatasi: string | null = null
let rpcYazimiYut = false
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
        if (putHatasi === sku) return yanit(r, 500, { message: 'hata' })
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
      const g = JSON.parse(govde) as { p_satirlar: Array<{ sku: string; teknik: Json }>; p_kuru_kosu: boolean; p_tablo: string; p_kaynak: string }
      if (g.p_tablo !== 'katalog_model' || g.p_kaynak !== 'katalog_betigi') return yanit(r, 400, { message: 'tablo/kaynak' })
      if (!g.p_kuru_kosu) {
        rpcYazimSayisi += 1
        if (!rpcYazimiYut) for (const s of g.p_satirlar) { const m0 = canliModeller.get(s.sku); if (m0) canliModeller.set(s.sku, { ...m0, teknik: s.teknik }) }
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

const geciciDizin = () => mkdtempSync(join(tmpdir(), 'ops803-'))
const dosyalar = (d: string, onek: string) => readdirSync(d).filter((x) => x.startsWith(onek))

beforeEach(() => {
  putSayisi = 0
  rpcYazimSayisi = 0
  putHatasi = null
  rpcYazimiYut = false
  onay.izin = true
  onay.yazili = false
  unopimUrunler = new Map([
    ['VRT-17160', urun('VRT-17160', { max_delivery_m3h: donorDebi, max_pressure_pa: donorBasinc })],
    ['AVE-NS10014225', urun('AVE-NS10014225', { voltage_v: donorGerilim })],
    ['VRT-15161', urun('VRT-15161', { noise_level_db_a: 56 })],
    ['VRT-15163', urun('VRT-15163', { max_delivery_m3h: olcu('CUBIC_METER_PER_HOUR', '1400.0000', 'VolumeFlow', '0.388889', 'CUBIC_METER_PER_SECOND', 'm³/h') })],
    ['VRT-15165', urun('VRT-15165', { max_delivery_m3h: olcu('CUBIC_METER_PER_HOUR', '999.0000', 'VolumeFlow', '0.2775', 'CUBIC_METER_PER_SECOND', 'm³/h') })],
    ['AVE-NS311471', urun('AVE-NS311471', { absorbed_current_a: 1.07 })],
  ])
  canliModeller = new Map([
    ['VRT-15161', { sku: 'VRT-15161', durum: 'yayinda', teknik: { rpm_max: 1400 } }],
    ['VRT-15163', { sku: 'VRT-15163', durum: 'yayinda', teknik: { max_delivery_m3h: 1400, rpm_max: 1400 } }],
    ['VRT-15165', { sku: 'VRT-15165', durum: 'yayinda', teknik: { max_delivery_m3h: 999 } }],
    ['AVE-NS311471', { sku: 'AVE-NS311471', durum: 'yayinda', teknik: { absorbed_current_a: 1.07 } }],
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
  const BASLIK_SHA = /OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(readFileSync(join(__dirname, '..', 'onaysiz-paket-yaz.mjs'), 'utf8'))?.[1] ?? ''
  const gercekManifestSha = async () => {
    const { createHash } = await import('node:crypto')
    return createHash('sha256').update(readFileSync(join(__dirname, '..', 'onaysiz-paket-manifest.json'), 'utf8').replace(/\r\n/g, '\n')).digest('hex')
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
    const disk = JSON.parse(readFileSync(join(__dirname, '..', 'onaysiz-paket-manifest.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; deger: number }> }
    const s0 = disk.satirlar[0]
    const dene = (govde: unknown) => { writeFileSync(yedek, JSON.stringify(govde)); return canli({ 'beklenen-ozet': BASLIK_SHA, cikti, rollback: yedek }, disk, { manifest: BASLIK_SHA }) }
    await expect(dene({ hedef: 'canli', manifestSha256: 'baska', urunler: [] })).rejects.toThrow('manifestin yazımından değil')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: 'X-1', yazilan: { max_absorbed_power_w: 1 }, onceki: {} }] })).rejects.toThrow('manifestte yok')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: s0.sku, yazilan: { [s0.alan]: s0.deger }, onceki: { [s0.alan]: 7 } }] })).rejects.toThrow('boş değil')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: s0.sku, yazilan: { [s0.alan]: s0.deger + 1 }, onceki: {} }] })).rejects.toThrow('eşleşmiyor')
    expect(rpcYazimSayisi).toBe(0)
  })
  it('yazılı onayla rollback: boş ama null olmayan önceki değer ("" ya da {amount:null}) geri almayı KİLİTLEMEZ (ARC-432 kalıbı)', async () => {
    onay.yazili = true
    const cikti = geciciDizin()
    const yedek = join(cikti, 'yedek.json')
    const disk = JSON.parse(readFileSync(join(__dirname, '..', 'onaysiz-paket-manifest.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; deger: number }> }
    const s0 = disk.satirlar[0]
    for (const onceki of ['', '  ', { unit: 'WATT', amount: null }, { amount: '' }]) {
      writeFileSync(yedek, JSON.stringify({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: s0.sku, yazilan: { [s0.alan]: s0.deger }, onceki: { [s0.alan]: onceki } }] }))
      const sonuc = await canli({ 'beklenen-ozet': BASLIK_SHA, cikti, rollback: yedek }, disk, { manifest: BASLIK_SHA }).then(() => '', (e: Error) => e.message)
      expect(sonuc, JSON.stringify(onceki)).not.toContain('boş değil')
    }
  })
  it('yazılı onayla: çağıranın verdiği manifest diskteki dosyadan farklıysa (özet doğru söylense bile) atılır', async () => {
    onay.yazili = true
    await expect(canli({ 'beklenen-ozet': BASLIK_SHA, cikti: geciciDizin(), apply: true }, MAN, { manifest: BASLIK_SHA })).rejects.toThrow('onaylı pakette değil')
  })
  it('anahtar yolu (eskisi) pakete bağlanmaz: aynı koşullar yazılı olmayan onayla geçer', async () => {
    onay.yazili = false
    expect(await canli({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN, { manifest: 'abc' })).toBe(0)
  })
})

describe('yazım onayı işlevin içinde aranır (dışa aktarılan işlevler onaysız yazamaz)', () => {
  it('onay yoksa apply ve rollback hiçbir şey okumadan/yazmadan atılır; kuru koşu onay istemez', async () => {
    onay.izin = false
    const cikti = geciciDizin()
    await expect(unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    await expect(canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    await expect(unopim({ 'beklenen-ozet': 'abc', cikti, rollback: join(cikti, 'yok.json') }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    await expect(canli({ 'beklenen-ozet': 'abc', cikti, rollback: join(cikti, 'yok.json') }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    expect(putSayisi).toBe(0)
    expect(rpcYazimSayisi).toBe(0)
    expect(await unopim({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
    expect(await canli({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
  })
})

describe('UnoPIM yolu (sahte sunucu)', () => {
  it('kuru koşu: yalnız okur, hiçbir şey yazmaz, planı ve sayımı çıkarır', async () => {
    const cikti = geciciDizin()
    const k = await unopim({ cikti }, MAN, { manifest: 'abc' })
    expect(k).toBe(0)
    expect(putSayisi).toBe(0)
    const plan = JSON.parse(readFileSync(join(cikti, 'plan-unopim.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; durum: string }> }
    const durum = (sku: string, alan: string) => plan.satirlar.find((s) => s.sku === sku && s.alan === alan)?.durum
    expect(durum('VRT-15161', 'max_delivery_m3h')).toBe('yazilacak')
    expect(durum('VRT-15161', 'max_pressure_pa')).toBe('yazilacak')
    expect(durum('VRT-15163', 'max_delivery_m3h')).toBe('dolu-ayni')
    expect(durum('VRT-15165', 'max_delivery_m3h')).toBe('dolu-farkli')
    expect(durum('VRT-99999', 'max_delivery_m3h')).toBe('unopimde-yok')
    expect(durum('AVE-NS311471', 'voltage_v')).toBe('yazilacak')
  })

  it('apply: yalnız boş alanı yazar (donor şekliyle), dolu ve olmayan ürüne dokunmaz, öteki alanlar aynı kalır', async () => {
    const cikti = geciciDizin()
    const once15161 = JSON.parse(JSON.stringify(unopimUrunler.get('VRT-15161'))) as Urun
    const once15165 = JSON.stringify(unopimUrunler.get('VRT-15165'))
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(0)
    expect(putSayisi).toBe(2)
    const p = unopimUrunler.get('VRT-15161')
    expect(p?.values.common.max_delivery_m3h).toEqual({ unit: 'CUBIC_METER_PER_HOUR', amount: '1100.0000', family: 'VolumeFlow', base_data: '0.305556', base_unit: 'CUBIC_METER_PER_SECOND', symbol: 'm³/h' })
    expect(p?.values.common.max_pressure_pa).toMatchObject({ unit: 'PASCAL', amount: '206.0000', base_data: '0.002060', symbol: 'Pa' })
    expect(p?.values.common.noise_level_db_a).toBe(56)
    expect(p?.values.categories).toEqual(once15161.values.categories)
    expect(unopimUrunler.get('AVE-NS311471')?.values.common.voltage_v).toMatchObject({ unit: 'VOLT', amount: '400.0000', symbol: 'V' })
    expect(JSON.stringify(unopimUrunler.get('VRT-15165'))).toBe(once15165)
    expect(dosyalar(cikti, 'yedek-unopim-')).toHaveLength(1)
  })

  it('geri alma: yazılan alanı siler, ürün yazımdan öncekiyle aynı alanlara döner; sonradan değişen değere dokunmaz', async () => {
    const cikti = geciciDizin()
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(0)
    const yedek = join(cikti, dosyalar(cikti, 'yedek-unopim-')[0])
    const sonradan = unopimUrunler.get('AVE-NS311471')
    if (sonradan) unopimUrunler.set('AVE-NS311471', { ...sonradan, values: { ...sonradan.values, common: { ...sonradan.values.common, voltage_v: olcu('VOLT', '230.0000', 'Voltage', '230.000000', 'VOLT', 'V') } } })
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN, { manifest: 'abc' })).toBe(0)
    const p = unopimUrunler.get('VRT-15161')
    expect(p?.values.common.max_delivery_m3h).toBeUndefined()
    expect(p?.values.common.max_pressure_pa).toBeUndefined()
    expect(p?.values.common.noise_level_db_a).toBe(56)
    expect((unopimUrunler.get('AVE-NS311471')?.values.common.voltage_v as { amount: string }).amount).toBe('230.0000')
  })

  it('PUT hatası: DUR, hata kodu 1, sonraki ürün yazılmaz', async () => {
    putHatasi = 'VRT-15161'
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN, { manifest: 'abc' })).toBe(1)
    expect(unopimUrunler.get('AVE-NS311471')?.values.common.voltage_v).toBeUndefined()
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
    expect(canliModeller.get('VRT-15161')?.teknik).toEqual({ rpm_max: 1400 })
    const plan = JSON.parse(readFileSync(join(cikti, 'plan-canli.json'), 'utf8')) as { satirlar: Array<{ sku: string; durum: string }>; planSha256: string }
    expect(plan.satirlar.filter((s) => s.durum === 'yazilacak')).toHaveLength(3)
    expect(plan.satirlar.find((s) => s.sku === 'VRT-99999')?.durum).toBe('canlida-yok')
    expect(plan.planSha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('apply: yedek ÖNCE yazılır, yalnız boş alan dolar, dolu ve farklı olan ezilmez, öteki teknik anahtarlar aynı', async () => {
    const cikti = geciciDizin()
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(0)
    expect(canliModeller.get('VRT-15161')?.teknik).toEqual({ rpm_max: 1400, max_delivery_m3h: 1100, max_pressure_pa: 206 })
    expect(canliModeller.get('VRT-15163')?.teknik).toEqual({ max_delivery_m3h: 1400, rpm_max: 1400 })
    expect(canliModeller.get('VRT-15165')?.teknik).toEqual({ max_delivery_m3h: 999 })
    expect(canliModeller.get('AVE-NS311471')?.teknik).toEqual({ absorbed_current_a: 1.07, voltage_v: 400 })
    const y = JSON.parse(readFileSync(join(cikti, dosyalar(cikti, 'yedek-canli-')[0]), 'utf8')) as { urunler: Array<{ sku: string; onceTeknik: Json }> }
    expect(y.urunler.map((u) => u.sku).sort()).toEqual(['AVE-NS311471', 'VRT-15161'])
    expect(y.urunler.find((u) => u.sku === 'VRT-15161')?.onceTeknik).toEqual({ rpm_max: 1400 })
  })

  it('geri alma: yazılan anahtarlar silinir; sonradan değişen değer yerinde kalır', async () => {
    const cikti = geciciDizin()
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(0)
    const yedek = join(cikti, dosyalar(cikti, 'yedek-canli-')[0])
    const m = canliModeller.get('AVE-NS311471')
    if (m) canliModeller.set('AVE-NS311471', { ...m, teknik: { ...m.teknik, voltage_v: 230 } })
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN, { manifest: 'abc' })).toBe(0)
    expect(canliModeller.get('VRT-15161')?.teknik).toEqual({ rpm_max: 1400 })
    expect(canliModeller.get('AVE-NS311471')?.teknik).toEqual({ absorbed_current_a: 1.07, voltage_v: 230 })
  })

  it('yazım sonrası okuma beklenen değilse hata kodu 1 (geri alma komutu yedekle birlikte basılır)', async () => {
    rpcYazimiYut = true
    expect(await canli({ 'beklenen-ozet': 'abc', cikti: geciciDizin(), apply: true }, MAN, { manifest: 'abc' })).toBe(1)
  })
})

describe('katı boşluk ve zorunlu özet (OPS kararı 22 Aralık, ARC-432 kalıbı)', () => {
  it('sayıya çevrilemeyen DOLU değer ve amount anahtarı olmayan nesne boş sayılmaz; gerçek boşluk boştur; 0 doludur', () => {
    for (const dolu of ['160/200', 'n/a', '  x ', [1, 2], {}, { min: 100, max: 200 }, { amount: '160/200' }, 0, 0.5, '0']) expect(bosMu(dolu), JSON.stringify(dolu)).toBe(false)
    for (const bos of [undefined, null, '', '   ', { amount: null }, { amount: '' }, { unit: 'WATT', amount: undefined }]) expect(bosMu(bos), JSON.stringify(bos)).toBe(true)
  })
  it('canlı ve UnoPIM kararı: "160/200" gibi dolu değer ezilmez (dolu-farkli), yazılacak durumuna düşmez', () => {
    const satir = { sku: 'X', alan: 'max_absorbed_power_w', deger: 160 }
    expect(canliHedef({ max_absorbed_power_w: '160/200' }, satir).durum).toBe('dolu-farkli')
    expect(canliHedef({ max_absorbed_power_w: { min: 100, max: 200 } }, satir).durum).toBe('dolu-farkli')
    expect(canliHedef({ max_absorbed_power_w: null }, satir).durum).toBe('yazilacak')
    expect(unopimHedef({ max_absorbed_power_w: '160/200' }, satir).durum).toBe('dolu-farkli')
    expect(unopimHedef({ max_absorbed_power_w: { unit: 'WATT', amount: null } }, satir).durum).toBe('yazilacak')
  })
  it('geri alma kapısı: okunamayan değerde (null === null) dokunulmaz; yazılan yerindeyse silinir ya da eski değer döner', () => {
    expect(geriAlKarari('160/200', 'bozuk', null).eylem).toBe('atla')
    expect(geriAlKarari(null, null, null).eylem).toBe('atla')
    expect(geriAlKarari('160/200', 160, null).eylem).toBe('atla')
    expect(geriAlKarari(160, 160, null).eylem).toBe('sil')
    expect(geriAlKarari('160.0000', 160, '').eylem).toBe('sil')
    expect(geriAlKarari(160, 160, 125)).toEqual({ eylem: 'eski', deger: 125 })
    expect(geriAlKarari(160, 160, { unit: 'WATT', amount: null })).toEqual({ eylem: 'eski', deger: { unit: 'WATT', amount: null } })
    expect(geriAlKarari(160, 160, undefined).eylem).toBe('sil')
  })
  it('--beklenen-ozet ZORUNLU: verilmezse ya da yanlışsa apply ve rollback iki onay yolunda da durur; kuru koşu özet istemez', async () => {
    const cikti = geciciDizin()
    for (const yazili of [false, true]) {
      onay.yazili = yazili
      await expect(canli({ cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('--beklenen-ozet')
      await expect(unopim({ cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('--beklenen-ozet')
      await expect(canli({ cikti, rollback: join(cikti, 'yok.json') }, MAN, { manifest: 'abc' })).rejects.toThrow('--beklenen-ozet')
      await expect(canli({ 'beklenen-ozet': 'baska', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('uyuşmuyor')
    }
    onay.yazili = false
    expect(await canli({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
  })
})
