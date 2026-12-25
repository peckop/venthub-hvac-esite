/**
 * ktl238 — SEAT boş teknik hücre paketi: manifest tutarlılığı, yalnız boş alana yazım kararı, geri alma, onay başlığı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { BEKLENEN_SAYIM, degerEsit, manifestIhlalleri, teknikGeriAl, teknikKarari } from '../hucre-kurallari.mjs'

const dizin = join(__dirname, '..')
const ham = readFileSync(join(dizin, 'ktl238-manifest.json'), 'utf8')
const manifest = JSON.parse(ham)
type Satir = { sku: string; alan: string; deger: number | string; kaynak: string; alinti: string }
const satirlar: Satir[] = manifest.model_teknik

describe('manifest', () => {
  it('temiz: 27 hücre, alan sayıları beklenen, her satırda broşür sayfası ve alıntı', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(satirlar).toHaveLength(27)
    expect(Object.values(BEKLENEN_SAYIM).reduce((a, b) => a + b, 0)).toBe(27)
    for (const s of satirlar) {
      expect(s.kaynak).toMatch(/^seat-brochure-2024-11\.pdf s\.\d+/)
      expect(s.alinti.length).toBeGreaterThan(10)
    }
  })
  it('değer, alıntı satırındaki kendi sütunundan gelir (ağırlık = sondan 2., akım = sondan 3., son öğe = ürün no)', () => {
    for (const s of satirlar.filter((x) => ['weight_kg', 'absorbed_current_a'].includes(x.alan))) {
      const p = s.alinti.split(' // ')[0].split('|').map((t) => t.trim())
      expect(p[p.length - 1], `${s.sku} ürün no`).toBe(s.sku.slice(4))
      const sutun = s.alan === 'weight_kg' ? p[p.length - 2] : p[p.length - 3]
      expect(Number(sutun.replace(',', '.')), `${s.sku} ${s.alan}`).toBe(s.deger)
    }
  })
  it('debi, basınç, ses, ölçü ve EC akımı pakette yok; 51201003 ve 50 serisi pakette yok', () => {
    const alanlar = new Set(satirlar.map((s) => s.alan))
    for (const yasak of ['max_delivery_m3h', 'min_delivery_m3h', 'max_static_pressure_pa', 'noise_level_db_a', 'diameter_mm', 'rpm_max']) expect(alanlar.has(yasak)).toBe(false)
    const skular = new Set(satirlar.map((s) => s.sku))
    for (const s of ['SEA-51201003', 'SEA-51501000', 'SEA-51502000', 'SEA-51502003']) expect(skular.has(s)).toBe(false)
    const ecAkim = satirlar.filter((s) => s.alan === 'absorbed_current_a').map((s) => s.sku)
    expect(ecAkim).toEqual(['SEA-51203011'])
  })
  it('ihlaller yakalanır: yazılamaz alan, kötü faz, kaynaksız ve alıntısız satır, tekrar, yanlış gerilim', () => {
    const k = () => JSON.parse(ham)
    const a = k(); a.model_teknik[0].alan = 'max_delivery_m3h'
    expect(manifestIhlalleri(a).join()).toMatch(/alan bu pakette yazılamaz/)
    const b = k(); b.model_teknik.find((s: Satir) => s.alan === 'phase').deger = '2'
    expect(manifestIhlalleri(b).join()).toMatch(/faz/)
    const c = k(); c.model_teknik[1].kaynak = ''
    expect(manifestIhlalleri(c).join()).toMatch(/kaynak/)
    const d = k(); d.model_teknik[2].alinti = ''
    expect(manifestIhlalleri(d).join()).toMatch(/alıntı/)
    const e = k(); e.model_teknik.push({ ...e.model_teknik[3] })
    expect(manifestIhlalleri(e).join()).toMatch(/iki kez/)
    const f = k(); f.model_teknik.find((s: Satir) => s.alan === 'voltage_v').deger = 400
    expect(manifestIhlalleri(f).join()).toMatch(/230/)
  })
})

describe('yalnız boş alana yazım', () => {
  it('sayı alanı: boş yazılır, dolu aynı zaten-yeni, dolu farklı ezilmez', () => {
    const s = { alan: 'weight_kg', deger: 13.5 }
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ weight_kg: 13.5 }, s).durum).toBe('zaten-yeni')
    expect(teknikKarari({ weight_kg: '13.5' }, s).durum).toBe('zaten-yeni')
    expect(teknikKarari({ weight_kg: 21.2 }, s).durum).toBe('dolu-farkli')
    expect(teknikKarari({ rpm_max: 2870 }, s).yeniTeknik).toEqual({ rpm_max: 2870, weight_kg: 13.5 })
  })
  it('metin alanı (faz, IP): "1" ile 1 aynı, IP55 ile IP65 farklı', () => {
    expect(teknikKarari({ phase: '1' }, { alan: 'phase', deger: '1' }).durum).toBe('zaten-yeni')
    expect(teknikKarari({ phase: '3' }, { alan: 'phase', deger: '1' }).durum).toBe('dolu-farkli')
    expect(teknikKarari({ ip_rating: 'IP55' }, { alan: 'ip_rating', deger: 'IP65' }).durum).toBe('dolu-farkli')
    expect(degerEsit('IP55', 'IP55')).toBe(true)
    expect(degerEsit('IP55', 55)).toBe(false)
  })
  it('geri alma: yazılan değer yerindeyse alan çıkar, değişmişse dokunulmaz', () => {
    const s = { alan: 'ip_rating', deger: 'IP55' }
    expect(teknikGeriAl({ rpm_max: 1, ip_rating: 'IP55' }, s)).toEqual({ durum: 'geri', yeniTeknik: { rpm_max: 1 } })
    expect(teknikGeriAl({ ip_rating: 'IP44' }, s).durum).toBe('atla')
  })
})

describe('yazım onayı başlığı', () => {
  it('OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özeti, onay numarası 848', () => {
    const kaynak = readFileSync(join(dizin, 'ktl238-yaz.mjs'), 'utf8')
    const ozet = createHash('sha256').update(ham.replace(/\r\n/g, '\n')).digest('hex')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet)
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('848')
  })
})
