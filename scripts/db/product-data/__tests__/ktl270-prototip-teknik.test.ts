// KTL-270: prototip teknik değerleri paketi (SEC 75, motor ömrü 18, montaj yüksekliği 8 değer; 100 model, yalnız boş alana): manifest kuralları, özet bağı, onay kapısı, karar.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl270-prototip-teknik-yaz.mjs'
import { BEKLENEN_MODEL, BEKLENEN_SAYIM, manifestIhlalleri, teknikGeriAl, teknikKarari } from '../ktl270-prototip-teknik-kurallar.mjs'

const YOL = join(__dirname, '..', 'ktl270-prototip-teknik-manifest.json')
const manifest = () => JSON.parse(readFileSync(YOL, 'utf8'))
type Satir = { sku: string; alan: string; deger: number | string; kaynak: string; alinti: string }

describe('manifest', () => {
  it('onaylı pakette ihlal yok: 101 değer, 100 model, anahtar başına onaylı sayım', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.model_teknik).toHaveLength(101)
    expect(new Set(m.model_teknik.map((t: Satir) => t.sku)).size).toBe(BEKLENEN_MODEL)
    for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) expect(m.model_teknik.filter((t: Satir) => t.alan === alan)).toHaveLength(n)
  })
  it('her satır prototip kaynağını ve ham değeri taşır, PDF okunmadığını söyler', () => {
    for (const t of manifest().model_teknik as Satir[]) {
      expect(t.kaynak).toMatch(/teknik-degerler-2026-11-03\.json/)
      expect(t.kaynak).toMatch(/PDF'i okunmadı/)
      expect(t.alinti).toMatch(/\[/)
    }
  })
  it('sabotaj: aralık dışı SEC, metin motor ömrü, bozuk montaj biçimi, yabancı anahtar, kiracı, kaynaksız, çift ve eksik satır reddedilir', () => {
    const sec = manifest(); sec.model_teknik.find((t: Satir) => t.alan === 'sec_kwh_m2_yil').deger = 12
    expect(manifestIhlalleri(sec).join(' ')).toMatch(/izinli aralık/)
    const omur = manifest(); omur.model_teknik.find((t: Satir) => t.alan === 'motor_life_h').deger = '30000'
    expect(manifestIhlalleri(omur).join(' ')).toMatch(/sayı olmalı/)
    const montaj = manifest(); montaj.model_teknik.find((t: Satir) => t.alan === 'mounting_height_text').deger = '2,3 m'
    expect(manifestIhlalleri(montaj).join(' ')).toMatch(/metin biçimi/)
    const yabanci = manifest(); yabanci.model_teknik[0].alan = 'weight_kg'
    expect(manifestIhlalleri(yabanci).join(' ')).toMatch(/yazılabilen anahtar değil/)
    const k = manifest(); k.kiraci = 'x'
    expect(manifestIhlalleri(k).join(' ')).toMatch(/kiracı/)
    const s = manifest(); s.model_teknik[1].kaynak = ''
    expect(manifestIhlalleri(s).join(' ')).toMatch(/kaynak/)
    const c = manifest(); c.model_teknik.push({ ...c.model_teknik[0] })
    expect(manifestIhlalleri(c).join(' ')).toMatch(/iki kez/)
    const e = manifest(); e.model_teknik.pop()
    expect(manifestIhlalleri(e).join(' ')).toMatch(/onaylı sayım/)
  })
})

describe('yazma kararı', () => {
  const s = { sku: 'VRT-11201', alan: 'sec_kwh_m2_yil', deger: -6.6 }
  it('boş alana yazar, dolu farklıya dokunmaz (dur), aynıysa zaten', () => {
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ sec_kwh_m2_yil: -5 }, s).durum).toBe('dolu-farkli')
    expect(teknikKarari({ sec_kwh_m2_yil: -6.6 }, s).durum).toBe('zaten-yeni')
  })
  it('öteki teknik alanlar korunur; geri alma yalnız yazılan değer yerindeyse alanı çıkarır', () => {
    const k = teknikKarari({ weight_kg: 0.6 }, s) as { yeniTeknik: Record<string, unknown> }
    expect(k.yeniTeknik).toEqual({ weight_kg: 0.6, sec_kwh_m2_yil: -6.6 })
    expect(teknikGeriAl(k.yeniTeknik, s)).toEqual({ durum: 'geri', yeniTeknik: { weight_kg: 0.6 } })
    expect(teknikGeriAl({ sec_kwh_m2_yil: -1 }, s).durum).toBe('atla')
  })
})

describe('onay kapısı', () => {
  it('bayraksız çalıştırmada onay istemez; yazım özetsiz reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('yanlış özet reddedilir; özet sabit 64 hane', () => {
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('başlıktaki özet diskteki manifestle aynı; manifesttte tek değer değişirse özet değişir', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl270-prototip-teknik-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    const m = manifest(); m.model_teknik[0].deger = 0
    const bozuk = createHash('sha256').update(JSON.stringify(m, null, 1) + '\n').digest('hex')
    expect(bozuk).not.toBe(manifestOzeti())
  })
})
