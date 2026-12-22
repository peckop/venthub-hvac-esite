/**
 * cap-ca-manifest (KTL-196: yedi CA serisinin 57 modeli, kanal çapı, yalnız BOŞ alana): manifest cap-paket kurallarından geçer,
 * Lineo paketiyle (KTL-193) çakışmaz, her satırda sayfa kanıtı ve model adıyla uyuşan nominal çap vardır.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { manifestIhlalleri } from '../cap-paket-kurallar.mjs'

type Satir = { sku: string; alan: string; deger: number; kaynak: string }
type Manifest = { beklenenSayim?: Record<string, number>; satirlar: Satir[] }
const oku = (ad: string) => JSON.parse(readFileSync(join(__dirname, '..', ad), 'utf8')) as Manifest
const CA = oku('cap-ca-manifest.json')
const LINEO = oku('cap-paket-manifest.json')

describe('CA serileri çap manifesti', () => {
  it('57 satır, yalnız diameter_mm, kurallardan temiz geçer', () => {
    expect(CA.satirlar).toHaveLength(57)
    expect(CA.beklenenSayim).toEqual({ diameter_mm: 57 })
    expect(manifestIhlalleri(CA)).toEqual([])
  })
  it('beklenenSayim yoksa Lineo paketinin 18 sayısı geçerlidir (eski manifest davranışı bozulmadı)', () => {
    expect(manifestIhlalleri(LINEO)).toEqual([])
    expect(manifestIhlalleri({ satirlar: CA.satirlar })).toEqual([`diameter_mm: 57 satır, beklenen 18`])
  })
  it('Lineo paketiyle çakışmaz; çaplar bilinen nominal değerler', () => {
    const lineo = new Set(LINEO.satirlar.map((s) => s.sku))
    for (const s of CA.satirlar) expect(lineo.has(s.sku)).toBe(false)
    for (const s of CA.satirlar) expect([100, 125, 150, 160, 200, 250, 315]).toContain(s.deger)
  })
  it('her satırın kaynağı belge, sayfa ve model adını taşır; model adındaki sayı değerle aynı', () => {
    for (const s of CA.satirlar) {
      expect(s.kaynak, s.sku).toMatch(/ s\.\d+: model adı "/)
      const ad = /model adı "([^"]+)"/.exec(s.kaynak)?.[1] ?? ''
      expect(ad.match(/\b\d{3}\b/g) ?? [], s.sku).toContain(String(s.deger))
    }
  })
})
