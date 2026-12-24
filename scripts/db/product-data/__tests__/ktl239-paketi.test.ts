/**
 * ktl239 — Nicotra DD boş teknik hücre paketi: manifest tutarlılığı, yalnız boş alana yazım kararı, geri alma, onay başlığı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { BEKLENEN_SAYIM, degerEsit, manifestIhlalleri, teknikGeriAl, teknikKarari } from '../ktl239-kurallar.mjs'

const dizin = join(__dirname, '..')
const ham = readFileSync(join(dizin, 'ktl239-manifest.json'), 'utf8')
const manifest = JSON.parse(ham)
type Satir = { sku: string; alan: string; deger: number | string; kaynak: string; alinti: string }
const satirlar: Satir[] = manifest.model_teknik

describe('manifest', () => {
  it('temiz: 305 hücre, alan sayıları beklenen, her satırda iki belge sayfası ve alıntı', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(satirlar).toHaveLength(305)
    expect(Object.values(BEKLENEN_SAYIM).reduce((a, b) => a + b, 0)).toBe(305)
    for (const s of satirlar) {
      expect(s.kaynak).toMatch(/493-series-dd\.pdf s\.\d+ ve Katalog-DDMB-DDM-DD-eng\.pdf s\.\d+/)
      expect(s.alinti).toContain('//')
    }
  })
  it('değer, alıntı satırındaki kendi sütunundan gelir (ağırlık = ikinci satırın sondan 4. öğesi, IP = IP işareti, ürün no = son öğe)', () => {
    // Eski kontrol yalnız sayının satırda geçmesine bakıyordu; boş kondansatör/yalıtım sütunu olan satırda (6M0656) 1.2 ağırlık sanılmıştı.
    for (const s of satirlar.filter((x) => ['weight_kg', 'ip_rating'].includes(x.alan))) {
      const t2 = s.alinti.split(' // ')[1].trim().split(/\s+/)
      expect(t2[t2.length - 1], `${s.sku} motor kodu son öğe`).toMatch(/^[0-9A-Z]{4,6}$/)
      if (s.alan === 'weight_kg') expect(Number(t2[t2.length - 4]), `${s.sku} ağırlık`).toBe(s.deger)
      else expect(t2.find((t) => /^IP\d\d$/.test(t)), `${s.sku} IP`).toBe(s.deger)
    }
    expect(satirlar.find((s) => s.sku === 'NIC-6M0656' && s.alan === 'weight_kg')?.deger).toBe(25)
  })
  it('kaynakta olmayan dört model pakette yok (11905, 11908, 11909, 11910)', () => {
    const skular = new Set(satirlar.map((s) => s.sku))
    for (const s of ['NIC-11905', 'NIC-11908', 'NIC-11909', 'NIC-11910']) expect(skular.has(s)).toBe(false)
  })
  it('frekans yalnız tek değer 50; voltaj, debi, basınç, ses, ölçü alanları pakette yok', () => {
    for (const s of satirlar.filter((x) => x.alan === 'frequency_hz')) expect(s.deger).toBe(50)
    const alanlar = new Set(satirlar.map((s) => s.alan))
    for (const yasak of ['voltage_v', 'max_delivery_m3h', 'max_static_pressure_pa', 'max_total_pressure_pa', 'noise_level_db_a', 'diameter_mm', 'size_a_mm']) expect(alanlar.has(yasak)).toBe(false)
  })
  it('ihlaller yakalanır: yazılamaz alan, kötü faz, kaynaksız ve alıntısız satır, tekrar', () => {
    const k = () => JSON.parse(ham)
    const a = k(); a.model_teknik[0].alan = 'voltage_v'
    expect(manifestIhlalleri(a).join()).toMatch(/alan bu pakette yazılamaz/)
    const b = k(); b.model_teknik.find((s: Satir) => s.alan === 'phase').deger = '2'
    expect(manifestIhlalleri(b).join()).toMatch(/faz/)
    const c = k(); c.model_teknik[1].kaynak = ''
    expect(manifestIhlalleri(c).join()).toMatch(/kaynak/)
    const d = k(); d.model_teknik[2].alinti = ''
    expect(manifestIhlalleri(d).join()).toMatch(/alıntı/)
    const e = k(); e.model_teknik.push({ ...e.model_teknik[3] })
    expect(manifestIhlalleri(e).join()).toMatch(/iki kez/)
  })
})

describe('yalnız boş alana yazım', () => {
  it('sayı alanı: boş yazılır, dolu aynı zaten-yeni, dolu farklı ezilmez', () => {
    const s = { alan: 'weight_kg', deger: 6 }
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ weight_kg: 6 }, s).durum).toBe('zaten-yeni')
    expect(teknikKarari({ weight_kg: '6' }, s).durum).toBe('zaten-yeni')
    expect(teknikKarari({ weight_kg: 7 }, s).durum).toBe('dolu-farkli')
    expect(teknikKarari({ rpm_max: 1280 }, s).yeniTeknik).toEqual({ rpm_max: 1280, weight_kg: 6 })
  })
  it('metin alanı (faz, IP): "1" ile 1 aynı, IP20 ile IP32 farklı', () => {
    expect(teknikKarari({ phase: '1' }, { alan: 'phase', deger: '1' }).durum).toBe('zaten-yeni')
    expect(teknikKarari({ phase: '3' }, { alan: 'phase', deger: '1' }).durum).toBe('dolu-farkli')
    expect(teknikKarari({ ip_rating: 'IP20' }, { alan: 'ip_rating', deger: 'IP32' }).durum).toBe('dolu-farkli')
    expect(degerEsit('IP20', 'IP20')).toBe(true)
    expect(degerEsit('IP20', 20)).toBe(false)
  })
  it('geri alma: yazılan değer yerindeyse alan çıkar, değişmişse dokunulmaz', () => {
    const s = { alan: 'ip_rating', deger: 'IP20' }
    expect(teknikGeriAl({ rpm_max: 1, ip_rating: 'IP20' }, s)).toEqual({ durum: 'geri', yeniTeknik: { rpm_max: 1 } })
    expect(teknikGeriAl({ ip_rating: 'IP44' }, s).durum).toBe('atla')
  })
})

describe('yazım onayı başlığı', () => {
  it('OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özeti, onay numarası 849', () => {
    const kaynak = readFileSync(join(dizin, 'ktl239-yaz.mjs'), 'utf8')
    const ozet = createHash('sha256').update(ham.replace(/\r\n/g, '\n')).digest('hex')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet)
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('849')
  })
})
