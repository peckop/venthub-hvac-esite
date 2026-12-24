// KTL-305 (OPS-908): güç, akım, besleme boş hücre paketi (72 değer, 52 model, yalnız boş hücreye): manifest kuralları, akım-katalog bekçisi, özet bağı, onay kapısı, karar.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl305-guc-akim-besleme-yaz.mjs'
import { akimKatalogta, ALANLAR, BEKLENEN_MODEL, BEKLENEN_SAYIM, katalogSayilari, manifestIhlalleri, teknikGeriAl, teknikKarari } from '../ktl305-guc-akim-besleme-kurallar.mjs'

const YOL = join(__dirname, '..', 'ktl305-guc-akim-besleme-manifest.json')
const manifest = () => JSON.parse(readFileSync(YOL, 'utf8'))
type Satir = { sku: string; alan: string; deger: number; kaynak: string; alinti: string; katalog_metni?: string }

describe('manifest', () => {
  it('onaylı pakette ihlal yok: 72 değer, 52 model, anahtar başına onaylı sayım', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.model_teknik).toHaveLength(72)
    expect(new Set(m.model_teknik.map((t: Satir) => t.sku)).size).toBe(BEKLENEN_MODEL)
    for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) expect(m.model_teknik.filter((t: Satir) => t.alan === alan)).toHaveLength(n)
    expect(Object.keys(BEKLENEN_SAYIM).sort()).toEqual(Object.keys(ALANLAR).sort())
  })
  it('pakete girmeyenler yok: NIC-11909, SEA-51253300, VRT-41154 akımı, DAN gerilimi', () => {
    const m = manifest().model_teknik as Satir[]
    expect(m.some((t) => t.sku === 'NIC-11909')).toBe(false)
    expect(m.some((t) => t.sku === 'SEA-51253300')).toBe(false)
    expect(m.some((t) => t.sku === 'VRT-41154' && t.alan === 'absorbed_current_a')).toBe(false)
    expect(m.some((t) => /^DAN-|^AVE-80141$/.test(t.sku))).toBe(false)
  })
  it('besleme: JET-A 12 modelde gerilim 230 ve frekans 50; Vorticel E/MP 11 modelde yalnız frekans 50', () => {
    const m = manifest().model_teknik as Satir[]
    expect(m.filter((t) => t.alan === 'voltage_v' && t.deger === 230)).toHaveLength(12)
    expect(m.filter((t) => t.alan === 'frequency_hz' && t.deger === 50)).toHaveLength(23)
    expect(m.filter((t) => t.alan === 'voltage_v').every((t) => /^VRT-456/.test(t.sku))).toBe(true)
  })
  it('akım: her değer katalog metnindeki sayılardan biri (aralık ya da kademe içinde)', () => {
    for (const t of (manifest().model_teknik as Satir[]).filter((x) => x.alan === 'absorbed_current_a')) expect(akimKatalogta(t.deger, t.katalog_metni)).toBe(true)
    expect(katalogSayilari('0.35/0.20 · 0.40/0.23')).toEqual([0.35, 0.2, 0.4, 0.23])
    expect(akimKatalogta(0.69, '0.74-0.43 · 0.74-0.43')).toBe(false)
  })
  it('sabotaj: katalogda olmayan akım, aralık dışı güç, yabancı anahtar, kiracı, kaynaksız, çift ve eksik satır reddedilir', () => {
    const akim = manifest(); akim.model_teknik.find((t: Satir) => t.alan === 'absorbed_current_a').deger = 9.9
    expect(manifestIhlalleri(akim).join(' ')).toMatch(/katalog metnindeki sayılar arasında değil/)
    const guc = manifest(); guc.model_teknik.find((t: Satir) => t.alan === 'rated_power_w').deger = 0
    expect(manifestIhlalleri(guc).join(' ')).toMatch(/izinli aralık/)
    const yabanci = manifest(); yabanci.model_teknik[0].alan = 'fire_rating'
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
  const s = { sku: 'AVE-ENKEC155', alan: 'rated_power_w', deger: 60 }
  it('boş alana yazar, dolu farklıya dokunmaz (dur), aynıysa zaten', () => {
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ rated_power_w: 90 }, s).durum).toBe('dolu-farkli')
    expect(teknikKarari({ rated_power_w: 60 }, s).durum).toBe('zaten-yeni')
  })
  it('öteki teknik alanlar korunur; geri alma yalnız yazılan değer yerindeyse alanı çıkarır', () => {
    const k = teknikKarari({ voltage_v: 230 }, s) as { yeniTeknik: Record<string, unknown> }
    expect(k.yeniTeknik).toEqual({ voltage_v: 230, rated_power_w: 60 })
    expect(teknikGeriAl(k.yeniTeknik, s)).toEqual({ durum: 'geri', yeniTeknik: { voltage_v: 230 } })
    expect(teknikGeriAl({ rated_power_w: 1 }, s).durum).toBe('atla')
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
  it('başlıktaki özet diskteki manifestle aynı; onay numarası 908', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl305-guc-akim-besleme-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/^\s*\*\s*OPS-ONAY-NO:\s*(\d+)\s*$/m.exec(baslik)?.[1]).toBe('908')
  })
})
