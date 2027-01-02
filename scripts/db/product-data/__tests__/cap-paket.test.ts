/**
 * cap-paket (KTL-193: Lineo ailesi kanal çapı, yalnız BOŞ alana yazım) — saf kurallar ve iki hedefin yolları SAHTE yerel sunucuyla
 * (gerçek UnoPIM ya da Supabase'e çıkmaz): kuru koşu yazmaz, apply yalnız boş alanı yazar, dolu alana dokunmaz, geri alma çevirir, onay kapısı.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BEKLENEN_SAYIM, bosMu, canliHedef, geriAlKarari, manifestIhlalleri, unopimHedef } from '../cap-paket-kurallar.mjs'
import { canli, unopim } from '../cap-paket-yaz.mjs'

const onay = vi.hoisted(() => ({ izin: true, yazili: false }))
vi.mock('../_ops-onay.mjs', () => ({ betikIsNo: () => '805', onayDurumu: () => ({ izin: onay.izin, sebep: onay.izin ? 'test' : 'test: onay yok', yol: onay.yazili ? 'yazili' : 'anahtar' }) }))

type Json = Record<string, unknown>
type Urun = { sku: string; parent: null; family: string; additional: null; status: boolean; updated_at: string; values: { common: Json; categories: string[] } }
const mm = (v: number) => ({ unit: 'MILLIMETER', amount: v.toFixed(4), family: 'Length', base_data: (v / 1000).toFixed(6), base_unit: 'METER', symbol: 'mm' })
const urun = (sku: string, common: Json): Urun => ({ sku, parent: null, family: 'f', additional: null, status: true, updated_at: 'a', values: { common: { sku, ...common }, categories: ['c'] } })

const MANIFEST = JSON.parse(readFileSync(join(__dirname, '..', 'cap-paket-manifest.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; deger: number; kaynak: string }> }
const MAN = {
  satirlar: [
    { sku: 'VRT-17163', alan: 'diameter_mm', deger: 160 },
    { sku: 'VRT-17190', alan: 'diameter_mm', deger: 100 },
    { sku: 'VRT-17194', alan: 'diameter_mm', deger: 200 },
    { sku: 'VRT-99999', alan: 'diameter_mm', deger: 125 },
  ],
}

describe('gerçek manifest ve kurallar', () => {
  it('75 satır (18 Lineo + 57 CA), yalnız diameter_mm, her satırda kaynak; OPS\'un istediği altı SKU içinde', () => {
    expect(manifestIhlalleri(MANIFEST)).toEqual([])
    expect(BEKLENEN_SAYIM).toEqual({ diameter_mm: 75 })
    const skular = MANIFEST.satirlar.map((s) => s.sku)
    for (const s of ['VRT-17163', 'VRT-17190', 'VRT-17191', 'VRT-17192', 'VRT-17193', 'VRT-17194']) expect(skular).toContain(s)
    expect(MANIFEST.satirlar.find((s) => s.sku === 'VRT-17163')?.deger).toBe(160)
    expect(MANIFEST.satirlar).toHaveLength(75)
    expect(MANIFEST.satirlar.filter((s) => s.sku >= 'VRT-16008' && s.sku <= 'VRT-16276' && s.sku !== 'VRT-16277')).toHaveLength(57)
  })
  it('yasak alan, tekrar, yanlış sayım ve kaynaksız satır yakalanır', () => {
    const s = { sku: 'VRT-17163', alan: 'diameter_mm', deger: 160, kaynak: 'Vortice Lineo Range 193047 s.19' }
    expect(manifestIhlalleri({ satirlar: [{ ...s, alan: 'max_delivery_m3h' }] }).join(' ')).toMatch(/pakette yok|paket dışı/)
    expect(manifestIhlalleri({ satirlar: [s, s] }).join(' ')).toMatch(/tekrar/)
    expect(manifestIhlalleri({ satirlar: [s] }).join(' ')).toMatch(/1 satır, beklenen 75/)
    expect(manifestIhlalleri({ satirlar: [{ ...s, kaynak: 'x' }] }).join(' ')).toMatch(/kaynak/)
  })
  it('boş alan yazılır, dolu alan (aynı ya da farklı) yazılmaz', () => {
    const s = { alan: 'diameter_mm', deger: 160 }
    expect(canliHedef({}, s).durum).toBe('yazilacak')
    expect(canliHedef({ diameter_mm: '' }, s).durum).toBe('yazilacak')
    expect(canliHedef({ diameter_mm: 160 }, s).durum).toBe('dolu-ayni')
    expect(canliHedef({ diameter_mm: 150 }, s).durum).toBe('dolu-farkli')
    expect(unopimHedef({ diameter_mm: mm(150) }, s).durum).toBe('dolu-farkli')
    expect(unopimHedef({}, s, mm(150)).yeni).toMatchObject({ unit: 'MILLIMETER', amount: '160.0000', base_data: '0.160000', symbol: 'mm' })
  })
})

let sunucu: Server
let kok = ''
let unopimUrunler: Map<string, Urun>
let canliModeller: Map<string, { sku: string; durum: string; teknik: Json }>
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
      const g = JSON.parse(govde) as { p_satirlar: Array<{ sku: string; teknik: Json }>; p_kuru_kosu: boolean }
      if (!g.p_kuru_kosu) {
        rpcYazimSayisi += 1
        for (const s of g.p_satirlar) { const m0 = canliModeller.get(s.sku); if (m0) canliModeller.set(s.sku, { ...m0, teknik: s.teknik }) }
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

const geciciDizin = () => mkdtempSync(join(tmpdir(), 'cap-paket-'))
const dosyalar = (d: string, onek: string) => readdirSync(d).filter((x) => x.startsWith(onek))
const plan = (d: string, ad: string) => JSON.parse(readFileSync(join(d, ad), 'utf8')) as { satirlar: Array<{ sku: string; durum: string }> }

beforeEach(() => {
  putSayisi = 0
  rpcYazimSayisi = 0
  onay.izin = true
  onay.yazili = false
  unopimUrunler = new Map([
    ['VRT-17162', urun('VRT-17162', { diameter_mm: mm(150) })],
    ['VRT-17163', urun('VRT-17163', { noise_level_db_a: 42.9 })],
    ['VRT-17190', urun('VRT-17190', { diameter_mm: mm(110) })],
    ['VRT-17194', urun('VRT-17194', {})],
  ])
  canliModeller = new Map([
    ['VRT-17163', { sku: 'VRT-17163', durum: 'yayinda', teknik: { rpm_max: 2030 } }],
    ['VRT-17190', { sku: 'VRT-17190', durum: 'yayinda', teknik: { diameter_mm: 110 } }],
    ['VRT-17194', { sku: 'VRT-17194', durum: 'yayinda', teknik: {} }],
  ])
  process.env.UNOPIM_KOK = kok
  process.env.UNOPIM_BEKLE_MS = '0'
  const sir = join(geciciDizin(), 'anahtar.json')
  writeFileSync(sir, JSON.stringify({ username: 'x', password: 'y' }))
  process.env.UNOPIM_SIR = sir
  process.env.SUPABASE_URL = kok
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-anahtari'
})

describe('yazım onayı', () => {
  it('onay yoksa apply ve rollback atılır; kuru koşu onay istemez', async () => {
    onay.izin = false
    const cikti = geciciDizin()
    await expect(unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    await expect(canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).rejects.toThrow('YAZIM ONAYI YOK')
    expect(putSayisi + rpcYazimSayisi).toBe(0)
    expect(await unopim({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
    expect(await canli({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
  })
})

describe('yazılı onay ONAYLI PAKETE bağlıdır (PR 3281): manifest özeti başlıkla eşleşmeli, yedek bu manifestten olmalı', () => {
  const BASLIK_SHA = /OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(readFileSync(join(__dirname, '..', 'cap-paket-yaz.mjs'), 'utf8'))?.[1] ?? ''
  const gercekManifestSha = async () => {
    const { createHash } = await import('node:crypto')
    return createHash('sha256').update(readFileSync(join(__dirname, '..', 'cap-paket-manifest.json'), 'utf8').replace(/\r\n/g, '\n')).digest('hex')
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
    const disk = JSON.parse(readFileSync(join(__dirname, '..', 'cap-paket-manifest.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; deger: number }> }
    const s0 = disk.satirlar[0]
    const dene = (govde: unknown) => { writeFileSync(yedek, JSON.stringify(govde)); return canli({ 'beklenen-ozet': BASLIK_SHA, cikti, rollback: yedek }, disk, { manifest: BASLIK_SHA }) }
    await expect(dene({ hedef: 'canli', manifestSha256: 'baska', urunler: [] })).rejects.toThrow('manifestin yazımından değil')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: 'X-1', yazilan: { diameter_mm: 1 }, onceki: {} }] })).rejects.toThrow('manifestte yok')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: s0.sku, yazilan: { [s0.alan]: s0.deger }, onceki: { [s0.alan]: 7 } }] })).rejects.toThrow('boş değil')
    await expect(dene({ hedef: 'canli', manifestSha256: BASLIK_SHA, urunler: [{ sku: s0.sku, yazilan: { [s0.alan]: s0.deger + 1 }, onceki: {} }] })).rejects.toThrow('eşleşmiyor')
    expect(rpcYazimSayisi).toBe(0)
  })
  it('yazılı onayla rollback (UnoPIM yedeği, ölçü nesnesi): yazılan değer manifestteki değerle eşleşmezse atılır', async () => {
    onay.yazili = true
    const cikti = geciciDizin()
    const yedek = join(cikti, 'yedek-unopim.json')
    const disk = JSON.parse(readFileSync(join(__dirname, '..', 'cap-paket-manifest.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; deger: number }> }
    const s0 = disk.satirlar[0]
    const dene = (yazilan: unknown) => { writeFileSync(yedek, JSON.stringify({ hedef: 'unopim', manifestSha256: BASLIK_SHA, urunler: { [s0.sku]: { yazilan: { [s0.alan]: yazilan }, onceki: {} } } })); return unopim({ 'beklenen-ozet': BASLIK_SHA, cikti, rollback: yedek }, disk, { manifest: BASLIK_SHA }) }
    await expect(dene(mm(s0.deger + 1))).rejects.toThrow('eşleşmiyor')
    expect(putSayisi).toBe(0)
  })
  it('yazılı onayla rollback: boş ama null olmayan önceki değer ("" ya da {amount:null}) geri almayı KİLİTLEMEZ (ARC-432 kalıbı)', async () => {
    onay.yazili = true
    const cikti = geciciDizin()
    const yedek = join(cikti, 'yedek.json')
    const disk = JSON.parse(readFileSync(join(__dirname, '..', 'cap-paket-manifest.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; deger: number }> }
    const s0 = disk.satirlar[0]
    for (const onceki of ['', '  ', { unit: 'MILLIMETER', amount: null }, { amount: '' }]) {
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

describe('UnoPIM yolu', () => {
  it('kuru koşu yazmaz; apply yalnız boş çapı donor şekliyle yazar, dolu çapa ve olmayan ürüne dokunmaz; geri alma siler', async () => {
    const cikti = geciciDizin()
    expect(await unopim({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
    expect(putSayisi).toBe(0)
    const durum = (sku: string) => plan(cikti, 'plan-unopim.json').satirlar.find((s) => s.sku === sku)?.durum
    expect([durum('VRT-17163'), durum('VRT-17190'), durum('VRT-17194'), durum('VRT-99999')]).toEqual(['yazilacak', 'dolu-farkli', 'yazilacak', 'unopimde-yok'])
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(0)
    expect(unopimUrunler.get('VRT-17163')?.values.common.diameter_mm).toMatchObject({ unit: 'MILLIMETER', amount: '160.0000', base_data: '0.160000', symbol: 'mm' })
    expect(unopimUrunler.get('VRT-17163')?.values.common.noise_level_db_a).toBe(42.9)
    expect(unopimUrunler.get('VRT-17190')?.values.common.diameter_mm).toEqual(mm(110))
    const yedek = join(cikti, dosyalar(cikti, 'yedek-unopim-')[0])
    expect(await unopim({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN, { manifest: 'abc' })).toBe(0)
    expect(unopimUrunler.get('VRT-17163')?.values.common.diameter_mm).toBeUndefined()
    expect(unopimUrunler.get('VRT-17194')?.values.common.diameter_mm).toBeUndefined()
  })
})

describe('canlı katalog_model yolu', () => {
  it('kuru koşu yazmaz; apply yalnız boş çapı yazar, dolu çapı ezmez, öteki teknik anahtarlar aynı; geri alma siler', async () => {
    const cikti = geciciDizin()
    expect(await canli({ cikti }, MAN, { manifest: 'abc' })).toBe(0)
    expect(rpcYazimSayisi).toBe(0)
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, apply: true }, MAN, { manifest: 'abc' })).toBe(0)
    expect(canliModeller.get('VRT-17163')?.teknik).toEqual({ rpm_max: 2030, diameter_mm: 160 })
    expect(canliModeller.get('VRT-17190')?.teknik).toEqual({ diameter_mm: 110 })
    expect(canliModeller.get('VRT-17194')?.teknik).toEqual({ diameter_mm: 200 })
    const yedek = join(cikti, dosyalar(cikti, 'yedek-canli-')[0])
    const m = canliModeller.get('VRT-17194')
    if (m) canliModeller.set('VRT-17194', { ...m, teknik: { diameter_mm: 210 } })
    expect(await canli({ 'beklenen-ozet': 'abc', cikti, rollback: yedek }, MAN, { manifest: 'abc' })).toBe(0)
    expect(canliModeller.get('VRT-17163')?.teknik).toEqual({ rpm_max: 2030 })
    expect(canliModeller.get('VRT-17194')?.teknik).toEqual({ diameter_mm: 210 })
  })
})

describe('katı boşluk ve zorunlu özet (OPS kararı 22 Aralık, ARC-432 kalıbı)', () => {
  it('sayıya çevrilemeyen DOLU değer ve amount anahtarı olmayan nesne boş sayılmaz; gerçek boşluk boştur; 0 doludur', () => {
    for (const dolu of ['160/200', 'n/a', '  x ', [1, 2], {}, { min: 100, max: 200 }, { amount: '160/200' }, 0, 0.5, '0']) expect(bosMu(dolu), JSON.stringify(dolu)).toBe(false)
    for (const bos of [undefined, null, '', '   ', { amount: null }, { amount: '' }, { unit: 'MILLIMETER', amount: undefined }]) expect(bosMu(bos), JSON.stringify(bos)).toBe(true)
  })
  it('canlı ve UnoPIM kararı: "160/200" gibi dolu değer ezilmez (dolu-farkli), yazılacak durumuna düşmez', () => {
    const satir = { sku: 'X', alan: 'diameter_mm', deger: 160 }
    expect(canliHedef({ diameter_mm: '160/200' }, satir).durum).toBe('dolu-farkli')
    expect(canliHedef({ diameter_mm: { min: 100, max: 200 } }, satir).durum).toBe('dolu-farkli')
    expect(canliHedef({ diameter_mm: null }, satir).durum).toBe('yazilacak')
    expect(unopimHedef({ diameter_mm: '160/200' }, satir).durum).toBe('dolu-farkli')
    expect(unopimHedef({ diameter_mm: { unit: 'MILLIMETER', amount: null } }, satir).durum).toBe('yazilacak')
  })
  it('geri alma kapısı: yazılan ya da yerindeki değer okunamıyorsa (null === null) dokunulmaz; yazılan yerindeyse silinir ya da eski değer döner', () => {
    expect(geriAlKarari('160/200', 'bozuk', null).eylem).toBe('atla')
    expect(geriAlKarari(null, null, null).eylem).toBe('atla')
    expect(geriAlKarari('160/200', 160, null).eylem).toBe('atla')
    expect(geriAlKarari(160, 160, null).eylem).toBe('sil')
    expect(geriAlKarari('160.0000', 160, '').eylem).toBe('sil')
    expect(geriAlKarari(160, 160, 125)).toEqual({ eylem: 'eski', deger: 125 })
    expect(geriAlKarari(160, 160, { unit: 'MILLIMETER', amount: null })).toEqual({ eylem: 'eski', deger: { unit: 'MILLIMETER', amount: null } })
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
