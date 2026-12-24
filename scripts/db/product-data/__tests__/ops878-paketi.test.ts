/**
 * OPS-878 paketi (besleme gerilimi, yalnız canlı, DOLU alanı değiştirir): manifest sayımı, özet, eski değer kilidi (model düzeyinde atlama), alan kaldırma, geri alma, yedek denetimi.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri, modelKarari, yedegeDon } from '../ops878-kurallar.mjs'
import { BAG } from '../ops878-yaz.mjs'
import { argumanlar, manifestOzeti, yedekDenetle, yazimOnayi } from '../ops878-motor.mjs'

type S = { hedef: string; sku: string; alan: string; eski: number | null; yeni: number | null; kaynak: string; alinti: string; dizin: string }
type M = { kiraci: string; satirlar: S[] }
const manifest: M = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
const satirlar = manifest.satirlar
const ORTAM = { NODE_ENV: 'test' } as NodeJS.ProcessEnv
const kopya = (): M => JSON.parse(JSON.stringify(manifest))
const hucre = (sku: string, alan: string) => satirlar.find((s) => s.sku === sku && s.alan === alan)
const ihlaller = (f: (m: M) => void) => { const m = kopya(); f(m); return manifestIhlalleri(m, BAG.kural).join(' | ') }

describe('OPS-878 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 878\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('24 hücre, 10 model: Nordik 7 (voltage_v kaldır + min + max) ve H AD 3 (400 → 380); hepsi canlı ve birebir', () => {
    expect(satirlar).toHaveLength(24)
    expect(new Set(satirlar.map((s) => s.sku)).size).toBe(10)
    expect(satirlar.filter((s) => s.alan === 'voltage_v')).toHaveLength(10)
    expect(satirlar.filter((s) => s.alan === 'min_voltage_v')).toHaveLength(7)
    expect(satirlar.filter((s) => s.alan === 'max_voltage_v')).toHaveLength(7)
    for (const s of satirlar) { expect(s.hedef).toBe('canli'); expect(s.dizin).toBe('birebir'); expect(s.kaynak).toMatch(/dizin: .+ s\.\d+/); expect(s.alinti.length).toBeGreaterThan(20) }
  })

  it('değerler baskıyla: M modelleri 100–240 V, T modelleri 200–480 V, H AD 380 V; alıntı modelin kodunu ve değeri taşır', () => {
    for (const sku of ['VRT-61181', 'VRT-61182']) {
      expect([hucre(sku, 'voltage_v')?.eski, hucre(sku, 'voltage_v')?.yeni, hucre(sku, 'min_voltage_v')?.yeni, hucre(sku, 'max_voltage_v')?.yeni]).toEqual([230, null, 100, 240])
      expect(hucre(sku, 'min_voltage_v')?.alinti).toMatch(/100-240V/)
    }
    for (const sku of ['VRT-61186', 'VRT-61187', 'VRT-61188', 'VRT-61189', 'VRT-61190']) {
      expect([hucre(sku, 'voltage_v')?.eski, hucre(sku, 'voltage_v')?.yeni, hucre(sku, 'min_voltage_v')?.yeni, hucre(sku, 'max_voltage_v')?.yeni]).toEqual([400, null, 200, 480])
      expect(hucre(sku, 'min_voltage_v')?.alinti).toMatch(new RegExp(`${sku.slice(4)} 200-480V`))
    }
    for (const sku of ['VRT-65156', 'VRT-65157', 'VRT-65158']) {
      expect([hucre(sku, 'voltage_v')?.eski, hucre(sku, 'voltage_v')?.yeni]).toEqual([400, 380])
      expect(hucre(sku, 'voltage_v')?.alinti).toMatch(new RegExp(`${sku.slice(4)} 380`))
      expect(hucre(sku, 'min_voltage_v')).toBeUndefined()
    }
  })

  it('ihlaller: eski değer yok, min ≥ max, aralıkla birlikte voltage_v duruyor, yalnız min, dolu min, dizin, yabancı alan, çift satır, kiracı', () => {
    expect(ihlaller((m) => { m.satirlar[0].eski = null })).toMatch(/eski değer/)
    expect(ihlaller((m) => { const s = m.satirlar.find((x) => x.sku === 'VRT-61181' && x.alan === 'min_voltage_v'); if (s) s.yeni = 250 })).toMatch(/min 250 < max 240/)
    expect(ihlaller((m) => { const s = m.satirlar.find((x) => x.sku === 'VRT-61181' && x.alan === 'voltage_v'); if (s) s.yeni = 230 })).toMatch(/voltage_v kaldırılmalı/)
    expect(ihlaller((m) => { m.satirlar = m.satirlar.filter((x) => !(x.sku === 'VRT-61181' && x.alan === 'max_voltage_v')) })).toMatch(/min ve max birlikte/)
    expect(ihlaller((m) => { const s = m.satirlar.find((x) => x.alan === 'min_voltage_v'); if (s) s.eski = 100 })).toMatch(/boş alana/)
    expect(ihlaller((m) => { m.satirlar[0].dizin = 'cevrim' })).toMatch(/birebir/)
    expect(ihlaller((m) => { m.satirlar[0].alan = 'weight_kg' })).toMatch(/yazılamaz/)
    expect(ihlaller((m) => { m.satirlar.push(m.satirlar[0]) })).toMatch(/iki kez/)
    expect(ihlaller((m) => { m.kiraci = 'x' })).toMatch(/onaylı kiracı/)
  })

  it('eski değer kilidi: canlı = eski → yazılır; canlı = yeni → zaten; üçüncü değer → beklenmeyen (model yazılmaz)', () => {
    const v = hucre('VRT-61181', 'voltage_v') as S
    const mn = hucre('VRT-61181', 'min_voltage_v') as S
    expect(hedefKarari(230, v).durum).toBe('yazilacak')
    expect(hedefKarari('230', v).durum).toBe('yazilacak')
    expect(hedefKarari(undefined, v).durum).toBe('zaten-yeni')
    expect(hedefKarari(null, v).durum).toBe('zaten-yeni')
    expect(hedefKarari(220, v).durum).toBe('beklenmeyen')
    expect(hedefKarari(undefined, mn).durum).toBe('yazilacak')
    expect(hedefKarari(100, mn).durum).toBe('zaten-yeni')
    expect(hedefKarari(90, mn).durum).toBe('beklenmeyen')
    const had = hucre('VRT-65156', 'voltage_v') as S
    expect([hedefKarari(400, had).durum, hedefKarari(380, had).durum, hedefKarari(415, had).durum]).toEqual(['yazilacak', 'zaten-yeni', 'beklenmeyen'])
    expect(modelKarari([{ durum: 'yazilacak' }, { durum: 'beklenmeyen' }, { durum: 'yazilacak' }])).toBe('atla')
    expect(modelKarari([{ durum: 'zaten-yeni' }, { durum: 'zaten-yeni' }])).toBe('zaten-yeni')
    expect(modelKarari([{ durum: 'yazilacak' }, { durum: 'zaten-yeni' }])).toBe('yaz')
  })

  it('uygulama: voltage_v alanı KALDIRILIR (null yazılmaz), min/max eklenir, başka alanlar korunur; H AD değeri değişir', () => {
    let t: Record<string, unknown> = { voltage_v: 230, frequency_hz: 50, phase: '1' }
    for (const alan of ['voltage_v', 'min_voltage_v', 'max_voltage_v']) t = canliUygula(t, hucre('VRT-61181', alan) as S)
    expect(t).toEqual({ frequency_hz: 50, phase: '1', min_voltage_v: 100, max_voltage_v: 240 })
    expect('voltage_v' in t).toBe(false)
    expect(canliUygula({ voltage_v: 400, phase: '3' }, hucre('VRT-65156', 'voltage_v') as S)).toEqual({ voltage_v: 380, phase: '3' })
  })

  it('geri alma: canlı = onaylı yeni → geri (alan yedeğe döner, yedek null ise kaldırılır); canlı = eski → zaten eski; üçüncü değer → dur', () => {
    const v = hucre('VRT-61181', 'voltage_v') as S
    const mn = hucre('VRT-61181', 'min_voltage_v') as S
    expect(geriAlKarari(undefined, 230, v).eylem).toBe('geri')
    expect(geriAlKarari(230, 230, v).eylem).toBe('zaten-eski')
    expect(geriAlKarari(215, 230, v).eylem).toBe('dur')
    expect(geriAlKarari(100, null, mn).eylem).toBe('geri')
    expect(geriAlKarari(undefined, null, mn).eylem).toBe('zaten-eski')
    expect(geriAlKarari(95, null, mn).eylem).toBe('dur')
    expect(yedegeDon({ min_voltage_v: 100, phase: '1' }, 'min_voltage_v', null)).toEqual({ phase: '1' })
    expect(yedegeDon({ phase: '1' }, 'voltage_v', 230)).toEqual({ phase: '1', voltage_v: 230 })
  })

  it('yedek denetimi: özet üçlüsü, kiracı, iş; satırlar onaylı pakette ve yedekteki eski değer manifesttekiyle aynı; yabancı satır, çift, farklı eski değer reddedilir', () => {
    const ozet = manifestOzeti(BAG.manifestYolu)
    const a = { apply: false, 'beklenen-ozet': ozet } as never
    const iyi = { is: 'ops878', kiraci: manifest.kiraci, ozet, satirlar: [{ sku: 'VRT-61181', alan: 'voltage_v', onceki: 230 }, { sku: 'VRT-61181', alan: 'min_voltage_v', onceki: null }, { sku: 'VRT-65156', alan: 'voltage_v', onceki: 400 }] }
    expect(() => yedekDenetle(iyi, a, BAG, manifest)).not.toThrow()
    const dene = (f: (y: typeof iyi) => void) => { const y = JSON.parse(JSON.stringify(iyi)); f(y); return () => yedekDenetle(y, a, BAG, manifest) }
    expect(dene((y) => { y.ozet = 'x'.repeat(64) })).toThrow(/özeti/)
    expect(dene((y) => { y.is = 'ops870' })).toThrow(/işi/)
    expect(dene((y) => { y.kiraci = 'x' })).toThrow(/kiracı/)
    expect(dene((y) => { y.satirlar[0].onceki = 999 })).toThrow(/aynı değil/)
    expect(dene((y) => { y.satirlar[1].onceki = 100 })).toThrow(/aynı değil/)
    expect(dene((y) => { y.satirlar.push({ sku: 'VRT-1', alan: 'voltage_v', onceki: 1 }) })).toThrow(/onaylı pakette yok/)
    expect(dene((y) => { y.satirlar.push(y.satirlar[0]) })).toThrow(/iki kez/)
    expect(dene((y) => { y.satirlar = [] })).toThrow(/satır yok/)
  })

  it('yazım onayı: bayraksız kuru koşu serbest; --apply / --rollback beklenen özet ve OPS kapısı ister', () => {
    const bayraksiz = argumanlar(['--hedef', 'canli', '--cikti', 'x'])
    expect(bayraksiz.apply).toBe(false)
    expect(() => yazimOnayi(bayraksiz, BAG, ORTAM)).not.toThrow()
    expect(() => yazimOnayi({ apply: true } as never, BAG, ORTAM)).toThrow(/beklenen-ozet/)
    expect(() => yazimOnayi({ apply: true, 'beklenen-ozet': 'a'.repeat(64) } as never, BAG, ORTAM)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => argumanlar(['--bilinmeyen'])).toThrow(/bilinmeyen/)
  })
})
