/**
 * ktl215 — KTL-215 seri_kaydi düzeltmeleri: kurallar (ileri/geri, kilit), manifest tutarlılığı, yazım onayı kapısı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { geriKarar, ileriKarar, kanonik, manifestIhlalleri, opsUygula, ozet } from '../ktl215-kurallar.mjs'
import { manifestOzeti, yazimOnayi, argumanlar } from '../ktl215-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl215-manifest.json'), 'utf8'))

const canli = { a: { x: 'bir', y: ['iki', { z: 'üç' }] }, b: 1 }
const ops = [
  { yol: ['a', 'x'], eski: 'bir', yeni: 'BİR', neden: 's.1' },
  { yol: ['a', 'y', 1, 'z'], eski: 'üç', yeni: 'ÜÇ', neden: 's.2' },
]
const aile = { kod: 'vortice-lineo-quiet', ops, onceki_sha256: ozet(canli), hedef_sha256: ozet(opsUygula(canli, ops, 'ileri')) }

describe('kanonik özet', () => {
  it('anahtar sırasından bağımsız, değer farkına duyarlı', () => {
    expect(ozet({ a: 1, b: 2 })).toBe(ozet({ b: 2, a: 1 }))
    expect(ozet({ a: 1 })).not.toBe(ozet({ a: 2 }))
    expect(kanonik([1, { b: 1, a: 2 }])).toBe('[1,{"a":2,"b":1}]')
  })
})

describe('düzeltmeleri uygulama', () => {
  it('ileri uygular, geri alır ve girdiyi değiştirmez', () => {
    const yeni = opsUygula(canli, ops, 'ileri')
    expect(yeni.a.x).toBe('BİR')
    expect(yeni.a.y[1].z).toBe('ÜÇ')
    expect(canli.a.x).toBe('bir')
    expect(opsUygula(yeni, ops, 'geri')).toEqual(canli)
  })
  it('beklenen değer yerinde değilse kilitler', () => {
    expect(() => opsUygula({ ...canli, a: { ...canli.a, x: 'başka' } }, ops, 'ileri')).toThrow(/kilit/)
    expect(() => opsUygula({ b: 1 }, ops, 'ileri')).toThrow(/kilit/)
  })
})

describe('yazım ve geri alma kararı', () => {
  it('önceki hâl yazılır, hedef hâl zaten-yeni, başkası kilit', () => {
    expect(ileriKarar(canli, aile).durum).toBe('yazilacak')
    expect(ileriKarar(opsUygula(canli, ops, 'ileri'), aile).durum).toBe('zaten-yeni')
    expect(ileriKarar({ ...canli, b: 2 }, aile).durum).toBe('kilit')
  })
  it('düzeltmeler manifestteki hedef özetine götürmüyorsa durur', () => {
    expect(ileriKarar(canli, { ...aile, hedef_sha256: 'f'.repeat(64) }).durum).toBe('manifest-uyumsuz')
  })
  it('geri alma yalnız yazılan hâl yerindeyse çalışır', () => {
    const yazilan = opsUygula(canli, ops, 'ileri')
    expect(geriKarar(yazilan, aile)).toMatchObject({ durum: 'geri', hedef: canli })
    expect(geriKarar(canli, aile).durum).toBe('zaten-eski')
    expect(geriKarar({ ...yazilan, b: 9 }, aile).durum).toBe('kilit')
  })
})

describe('manifest', () => {
  it('gerçek manifest ihlalsiz, iki aile, her düzeltmenin nedeni ve farkı var', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.aileler.map((a: { kod: string }) => a.kod)).toEqual(['vortice-lineo-quiet', 'vortice-vort-commercial-in-line-circular'])
    expect(manifest.aileler.map((a: { ops: unknown[] }) => a.ops.length)).toEqual([12, 11])
  })
  it('1253/2014 yalnız çıkarılan metinde geçer, yeni metinde geçmez', () => {
    const op = manifest.aileler[0].ops.filter((o: { yeni: string }) => /327\/2011/.test(o.yeni))
    expect(op.length).toBe(2)
    for (const o of op) expect(o.yeni).not.toMatch(/1253/)
  })
  it('bozuk manifest ihlal verir', () => {
    const k = JSON.parse(JSON.stringify(manifest))
    k.aileler[0].ops[0].yeni = k.aileler[0].ops[0].eski
    k.aileler[1].kod = 'baska-aile'
    const h = manifestIhlalleri(k)
    expect(h.some((x: string) => /eski ile yeni aynı/.test(x))).toBe(true)
    expect(h.some((x: string) => /izinli aile değil/.test(x))).toBe(true)
  })
})

describe('yazım onayı kapısı', () => {
  it('kuru koşu onay istemez; yazım özetsiz, yanlış özetle ve onaysız reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {})).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {})).toThrow(/beklenen-ozet/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'f'.repeat(64)]), {})).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--rollback', '--beklenen-ozet', manifestOzeti()]), {})).toThrow(/YAZIM ONAYI YOK/)
  })
  it('başlıktaki onaylı özet diskteki manifestle aynı, onay numarası 818', () => {
    const baslik = readFileSync(join(dizin, 'ktl215-yaz.mjs'), 'utf8')
    expect(/^ \* OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})$/m.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/^ \* OPS-ONAY-NO: 818$/m.test(baslik)).toBe(true)
  })
  it('--apply ile --rollback birlikte verilemez', () => {
    expect(() => argumanlar(['--apply', '--rollback'])).toThrow()
  })
})
