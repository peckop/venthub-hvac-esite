// @vitest-environment node
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { TABLOLAR } from '../../db/product-data/veri-paketi-kurallar.mjs'

/**
 * KTL-341 — köprü kimlik kapısı ve adres dondurma. Gerçek köprü KOŞTURULMAZ (docker + UnoPIM ister);
 * kapı saf işlevle, köprünün kapıyı kullandığı kaynak metniyle ölçülür.
 */
const { SKU_BICIMI, IZINLI_ALANLAR, kimlikKapisi, satirKapisi } = createRequire(import.meta.url)('../kopru-kimlik-kapisi.cjs') as {
  SKU_BICIMI: RegExp
  IZINLI_ALANLAR: readonly string[]
  kimlikKapisi: (u: Array<{ sku?: unknown; n?: number }>) => {
    gecen: Array<{ sku?: unknown; n?: number }>
    atlanan: Array<{ sku: unknown; sebep: string }>
  }
  satirKapisi: (s: Record<string, unknown>) => Record<string, unknown>
}

const KOPRU = fs.readFileSync(path.join(process.cwd(), 'scripts', 'pim', 'unopim-kopru.cjs'), 'utf8')
const alanlar = (metin: string): string[] => metin.split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean)

describe('kimlikKapisi', () => {
  it('kalip, veri paketi anahtar bicimiyle AYNI', () => {
    expect(SKU_BICIMI.source).toBe((TABLOLAR as { katalog_model: { anahtarBicimi: RegExp } }).katalog_model.anahtarBicimi.source)
  })

  it('gecerli sku gecer, sira korunur', () => {
    const r = kimlikKapisi([{ sku: 'VRT-17001' }, { sku: 'AVE-ENKEC155' }, { sku: 'VRT-CA-IL-4020-ES-RECT' }])
    expect(r.gecen.map((u) => u.sku)).toEqual(['VRT-17001', 'AVE-ENKEC155', 'VRT-CA-IL-4020-ES-RECT'])
    expect(r.atlanan).toEqual([])
  })

  it('bicimsiz sku atlanir', () => {
    const bozuk = ['abc', 'VRT-', 'vrt-17001', 'VR-1', 'VRT 17001', 'VRT-17.001', ' VRT-17001', 17001]
    const r = kimlikKapisi(bozuk.map((sku) => ({ sku })))
    expect(r.gecen).toEqual([])
    expect(r.atlanan).toEqual(bozuk.map((sku) => ({ sku, sebep: 'sku-bicimi' })))
  })

  it('bos ya da eksik sku atlanir', () => {
    const r = kimlikKapisi([{}, { sku: null }, { sku: '' }, { sku: '  ' }])
    expect(r.gecen).toEqual([])
    expect(r.atlanan.map((a) => a.sebep)).toEqual(['sku-yok', 'sku-yok', 'sku-yok', 'sku-yok'])
  })

  it('yinelenen sku: ilki gecer, sonrakiler atlanir', () => {
    const r = kimlikKapisi([{ sku: 'VRT-1', n: 1 }, { sku: 'VRT-2', n: 2 }, { sku: 'VRT-1', n: 3 }, { sku: 'VRT-1', n: 4 }])
    expect(r.gecen.map((u) => u.n)).toEqual([1, 2])
    expect(r.atlanan).toEqual([{ sku: 'VRT-1', sebep: 'sku-yinelenen' }, { sku: 'VRT-1', sebep: 'sku-yinelenen' }])
  })
})

describe('adres dondurma', () => {
  const satir = { sku: 'VRT-1', aile: 'a', ad: null, technical_specs: {}, unopim_guncelleme: null }

  it('izinli alanlardan ibaret satir gecer', () => {
    expect([...IZINLI_ALANLAR]).toEqual(['sku', 'aile', 'ad', 'technical_specs', 'unopim_guncelleme'])
    expect(satirKapisi(satir)).toBe(satir)
  })

  it.each(['slug', 'slug_tr', 'slug_en', 'url', 'adres', 'path'])('%s tasiyan satir reddedilir', (alan) => {
    expect(() => satirKapisi({ ...satir, [alan]: 'x' })).toThrow(alan)
  })

  it('kopru kaynagi: yazilan sutunlarin hepsi izinli alanlarda, adres sutunu yok', () => {
    const tablo = /create table if not exists pim_onizleme\.urun \(([\s\S]*?)\n\);/.exec(KOPRU)?.[1]
    const insert = /insert into pim_onizleme\.urun as u \(([^)]*)\)/.exec(KOPRU)?.[1]
    const gelen = /as g\(([^)]*)\)/.exec(KOPRU)?.[1]
    const guncelle = /do update set([\s\S]*?)\n\s*where /.exec(KOPRU)?.[1]
    expect(tablo, 'create table bulunamadi (kol bos evrende kosmasin)').toBeTruthy()
    expect(guncelle, 'update kumesi bulunamadi').toBeTruthy()
    expect(alanlar(insert ?? '')).toEqual([...IZINLI_ALANLAR])
    expect(alanlar(gelen ?? '')).toEqual([...IZINLI_ALANLAR])
    expect(alanlar((tablo ?? '').replace(/\n/g, ' '))).toEqual([...IZINLI_ALANLAR, 'alindi'])
    expect(guncelle).not.toMatch(/slug|url|adres|path/i)
    expect((KOPRU.match(/insert into/gi) ?? []).length, 'ikinci bir yazma yolu acilmis').toBe(1)
  })

  it('kopru kaynagi: satirlar kapidan gecen urunlerden ve satir kapisindan kurulur', () => {
    expect(KOPRU).toMatch(/const \{ gecen, atlanan \} = kimlikKapisi\(urunler\)/)
    expect(KOPRU).toMatch(/for \(const u of gecen\)/)
    expect(KOPRU).toMatch(/satirlar\.push\(satirKapisi\(\{/)
    expect((KOPRU.match(/satirlar\.push/g) ?? []).length).toBe(1)
  })
})
