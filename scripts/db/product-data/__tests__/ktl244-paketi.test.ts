import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BEKLENEN_SAYIM, degerEsit, manifestIhlalleri, teknikGeriAl, teknikKarari } from '../ktl244-kurallar.mjs'
import { manifestOzeti, yazimOnayi } from '../ktl244-yaz.mjs'

const KOK = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(KOK, 'ktl244-manifest.json'), 'utf8'))
const betik = readFileSync(join(KOK, 'ktl244-yaz.mjs'), 'utf8')
const kopya = () => JSON.parse(JSON.stringify(manifest))
type Satir = { sku: string; alan: string; deger: unknown; kaynak: string; alinti: string; not?: string }
const satirlar = manifest.model_teknik as Satir[]
const bul = (sku: string, alan: string) => satirlar.find((s) => s.sku === sku && s.alan === alan)

describe('KTL-244 (OPS-850) paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarasıyla eşleşir; 250 hücre 53 model', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(betik).toMatch(/OPS-ONAY-NO: 850\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(betik)?.[1]).toBe(manifestOzeti())
    expect(satirlar).toHaveLength(250)
    expect(new Set(satirlar.map((s) => s.sku)).size).toBe(53)
    expect(Object.values(BEKLENEN_SAYIM).reduce((a, b) => a + b, 0)).toBe(250)
  })

  it('kaynak ve alıntı her satırda var; kaynaklar yalnız son baskı iki belge', () => {
    for (const s of satirlar) {
      expect(s.alinti.trim().length, `${s.sku}.${s.alan}`).toBeGreaterThan(3)
      expect(s.kaynak).toMatch(/Doc_Pubblicita_(Lineo_Range_193047|Residential_Ventilation2024_186926)\.pdf s\.\d+ satır \d+/)
    }
  })

  it('YAZILMAYAN alanlar pakette yok: legacy ses, faz, tek voltaj, kutup, elektrik sınıfı, nem sensörü', () => {
    const alanlar = new Set(satirlar.map((s) => s.alan))
    for (const yok of ['noise_level_db_a', 'phase', 'voltage_v', 'motor_poles', 'electrical_protection_class', 'has_humidistat']) expect(alanlar.has(yok), yok).toBe(false)
    expect(satirlar.filter((s) => (s.alan === 'has_timer' || s.alan === 'erp_compliant') && s.deger !== true)).toEqual([])
  })

  it('Lineo: LINEO 200 canlı dolu boyut/ağırlık kaynakla çelişse de pakette değil (17180/17181/17182 yalnız boş hücreleri)', () => {
    const alanlar = (sku: string) => satirlar.filter((s) => s.sku === sku).map((s) => s.alan).sort()
    expect(alanlar('VRT-17180')).toEqual(['max_pressure_pa'])
    expect(alanlar('VRT-17181')).toEqual(['max_pressure_pa'])
    expect(alanlar('VRT-17182')).toEqual(['min_delivery_m3h'])
    expect(bul('VRT-17180', 'max_pressure_pa')?.deger).toBe(294.2)
    expect(bul('VRT-17181', 'max_pressure_pa')?.deger).toBe(368.7)
    expect(bul('VRT-17182', 'min_delivery_m3h')?.deger).toBe(1845)
  })

  it('değer-sütun örnekleri: ses Lp max, tablo ucu; ağırlık kg; T varyantı taban hücreyi paylaşır', () => {
    expect(bul('VRT-17144', 'noise_lpa_3m_db')?.deger).toBe(39.4)
    expect(bul('VRT-17144', 'min_delivery_m3h')?.deger).toBe(180)
    expect(bul('VRT-17177', 'weight_kg')?.deger).toBe(4.9)
    expect(bul('VRT-17177', 'ip_rating')?.deger).toBe('IPX5')
    expect(bul('VRT-17188', 'size_c_mm')?.deger).toBe(272.5)
    expect(bul('VRT-17188', 'size_c_mm')?.not).toMatch(/kod 17147 basılı/) // s.29 baskı hatası: ad esas, not kaynakta yazılı
    expect(bul('VRT-17194', 'noise_lpa_3m_db')?.deger).toBe(48)
    expect(bul('VRT-17194', 'ip_rating')?.deger).toBe('IPX5')
    expect(bul('VRT-17163', 'max_delivery_ls')?.deger).toBe(141.7)
    expect(bul('VRT-11525', 'rpm_max')?.deger).toBe(1570)
    expect(bul('VRT-11523', 'rpm_max')?.deger).toBe(1170)
    expect(bul('VRT-11547', 'weight_kg')?.deger).toBe(2.33)
    expect(bul('VRT-11521', 'min_voltage_v')?.deger).toBe(220)
    expect(bul('VRT-11521', 'max_voltage_v')?.deger).toBe(240)
  })

  it('ihlal yakalanır: yanlış sku, yasak alan, negatif, boş kaynak, çift satır, eksik satır, yanlış kiracı, false bool', () => {
    const a = kopya(); a.model_teknik[0].sku = 'NIC-1'
    expect(manifestIhlalleri(a).join(' ')).toMatch(/sku biçimi geçersiz/)
    const b = kopya(); b.model_teknik[0].alan = 'phase'
    expect(manifestIhlalleri(b).join(' ')).toMatch(/alan bu pakette yazılamaz/)
    const c = kopya(); c.model_teknik.find((s: Satir) => s.alan === 'weight_kg').deger = -1
    expect(manifestIhlalleri(c).join(' ')).toMatch(/pozitif sayı/)
    const d = kopya(); d.model_teknik[1].kaynak = ''
    expect(manifestIhlalleri(d).join(' ')).toMatch(/kaynak/)
    const e = kopya(); e.model_teknik.push(e.model_teknik[0])
    expect(manifestIhlalleri(e).join(' ')).toMatch(/iki kez/)
    const f = kopya(); f.model_teknik.pop()
    expect(manifestIhlalleri(f).join(' ')).toMatch(/beklenen/)
    const g = kopya(); g.kiraci = 'x'
    expect(manifestIhlalleri(g).join(' ')).toMatch(/onaylı kiracı değil/)
    const h = kopya(); h.model_teknik.find((s: Satir) => s.alan === 'has_timer').deger = false
    expect(manifestIhlalleri(h).join(' ')).toMatch(/yalnız true/)
    const i = kopya(); i.model_teknik.find((s: Satir) => s.alan === 'frequency_hz').deger = 60
    expect(manifestIhlalleri(i).join(' ')).toMatch(/yalnız tek değer 50/)
  })

  it('yalnız BOŞ alana yazılır: dolu farklı değer ezilmez, aynı değer zaten-yeni; geri alma yalnız yazılan değer yerindeyse', () => {
    const s = { alan: 'weight_kg', deger: 2.33 }
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ weight_kg: null }, s).durum).toBe('yazilacak')
    expect(teknikKarari({ weight_kg: 2.33 }, s).durum).toBe('zaten-yeni')
    expect(teknikKarari({ weight_kg: '2,33' }, s).durum).toBe('zaten-yeni')
    expect(teknikKarari({ weight_kg: 4.3 }, s).durum).toBe('dolu-farkli')
    expect(teknikKarari({ has_timer: true }, { alan: 'has_timer', deger: true }).durum).toBe('zaten-yeni')
    expect(teknikGeriAl({ weight_kg: 2.33, ip: 'IP45' }, s)).toEqual({ durum: 'geri', yeniTeknik: { ip: 'IP45' } })
    expect(teknikGeriAl({ weight_kg: 9 }, s).durum).toBe('atla')
    expect(degerEsit('IPX5', 'IPX5')).toBe(true)
  })

  it('onaysız yazım reddedilir (--apply ve --rollback özet ve onay ister)', () => {
    expect(() => yazimOnayi({ apply: true }, {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, 'beklenen-ozet': 'a'.repeat(64) }, {} as NodeJS.ProcessEnv)).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi({ apply: false }, {} as NodeJS.ProcessEnv)).not.toThrow()
  })
})
