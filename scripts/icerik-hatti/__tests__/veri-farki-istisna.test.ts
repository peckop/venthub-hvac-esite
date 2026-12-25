/**
 * KATALOG · üçlü kontrol "kabul edilen fark" listesi (KTL-192): yalnız tam değer çiftinde geçer, değer değişince yeniden kırmızı olur,
 * kayıtta neden ve kanıt dosyası zorunlu, bozma testi kabulü de aşar mı diye bakar. Gerçek DB'ye çıkmaz.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { KABUL_EDILEN_FARKLAR } from '../veri-farki-istisna.mjs'
import { bozmaUygula, ozetle, ucluKarsilastir } from '../veri-farki-kurallar.mjs'

type Kayit = { sku: string; alan: string; icerik: number; unopim: number; canli: number | null; neden: string; kanit: string }
const liste = KABUL_EDILEN_FARKLAR as Kayit[]
const KOK = join(__dirname, '..', '..', '..')

const satir = (sku: string, alan: string, icerik: number) => [{ dosya: 'x-veri-2026-10-16.json', kod: '1', sku, kural: 'debi', alan, nokta: 'en yüksek hız', icerik }]
const taraf = (sku: string, alan: string, d: number | null) => new Map<string, Record<string, number>>([[sku, d == null ? {} : { [alan]: d }]])

describe('kabul listesi içeriği', () => {
  it('34 kayıt: Storm 28 + HRI flat 2 + Vorticel E 2 + tiracamino 2; her kaydın nedeni ve var olan kanıt dosyası var', () => {
    expect(liste).toHaveLength(34)
    expect(liste.filter((k) => k.sku.startsWith('SEA-'))).toHaveLength(28)
    for (const sku of ['VRT-11281', 'VRT-41154', 'VRT-15000']) expect(liste.filter((k) => k.sku === sku)).toHaveLength(2)
    for (const k of liste) {
      expect(k.neden.length, `${k.sku}/${k.alan} neden`).toBeGreaterThanOrEqual(20)
      expect(existsSync(join(KOK, k.kanit)), `${k.kanit} yok`).toBe(true)
      expect(k.icerik, `${k.sku}/${k.alan} iki değer aynı: kabul edilecek fark yok`).not.toBe(k.unopim)
    }
    expect(new Set(liste.map((k) => `${k.sku}/${k.alan}`)).size).toBe(liste.length)
  })
  it('düzeltilecek ve soru bekleyen değerler listede YOK', () => {
    for (const sku of ['AVE-248636106', 'VRT-11177', 'VRT-11903', 'VRT-16257', 'SEA-61103110']) expect(liste.some((k) => k.sku === sku)).toBe(false)
  })
})

describe('kabul davranışı', () => {
  const k = liste.find((x) => x.sku === 'SEA-61123000' && x.alan === 'max_delivery_m3h') as Kayit
  const s = satir(k.sku, k.alan, k.icerik)
  const calis = (icerik: number, unopim: number | null, canli: number | null) => {
    const r = ucluKarsilastir(satir(k.sku, k.alan, icerik), taraf(k.sku, k.alan, unopim), taraf(k.sku, k.alan, canli), { kabul: liste })
    return { r, o: ozetle(r) }
  }
  it('tam değer çiftinde kabul edilir, kırmızı sayılmaz, neden ve kanıt satıra yazılır', () => {
    const { r, o } = calis(k.icerik, k.unopim, k.canli)
    expect(r[0].durum).toBe('kabul_edilen_fark')
    expect(r[0].kabulNeden).toContain('çalışma noktası')
    expect(r[0].kabulKanit).toBe(k.kanit)
    expect(o.kirmizi).toBe(0)
    expect(o.kabul).toBe(1)
  })
  it('kabul listesi verilmezse aynı satır kırmızıdır', () => {
    const r = ucluKarsilastir(s, taraf(k.sku, k.alan, k.unopim), taraf(k.sku, k.alan, k.canli))
    expect(ozetle(r).kirmizi).toBe(1)
  })
  it('İçerik, UnoPIM ya da canlı değeri değişirse yeniden KIRMIZI olur', () => {
    expect(calis(k.icerik + 1, k.unopim, k.canli).o.kirmizi).toBe(1)
    expect(calis(k.icerik, k.unopim + 1, k.canli).o.kirmizi).toBe(1)
    expect(calis(k.icerik, k.unopim, (k.canli as number) + 1).o.kirmizi).toBe(1)
    expect(calis(k.icerik, k.unopim, null).o.kirmizi).toBe(1) // canlıda değer silinmiş: kayıtla aynı değil
  })
  it('canlıda hiç değer olmayan kayıt (SEA-61102010) kendi değer çiftinde kabul edilir', () => {
    const e = liste.find((x) => x.sku === 'SEA-61102010' && x.alan === 'max_delivery_m3h') as Kayit
    expect(e.canli).toBeNull()
    const r = ucluKarsilastir(satir(e.sku, e.alan, e.icerik), taraf(e.sku, e.alan, e.unopim), taraf(e.sku, e.alan, null), { kabul: liste })
    expect(r[0].durum).toBe('kabul_edilen_fark')
  })
  it('nedensiz ya da kanıtsız kayıt yok sayılır', () => {
    const bos = [{ ...k, neden: 'kısa' }, { ...k, kanit: '' }]
    const r = ucluKarsilastir(s, taraf(k.sku, k.alan, k.unopim), taraf(k.sku, k.alan, k.canli), { kabul: bos })
    expect(ozetle(r).kirmizi).toBe(1)
  })
  it('BOZMA: bozulan İçerik değeri kabule rağmen yakalanır (kabul kör nokta açmaz)', () => {
    const bozuk = bozmaUygula(s)
    const r = ucluKarsilastir(bozuk, taraf(k.sku, k.alan, k.unopim), taraf(k.sku, k.alan, k.canli), { kabul: liste })
    expect(ozetle(r).kirmizi).toBe(1)
  })
})
