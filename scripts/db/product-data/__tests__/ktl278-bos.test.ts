// KTL-278 / onay 893: kalan boşlar paketi (teknik hücreler + aile kısa ad): kurallar, manifest, özet bağı, kapı. Ağa çıkmaz; kaynak dosya yoksa özet adımı atlanır.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { kaynakDosyaIhlalleri } from '../_kaynak-ozeti.mjs'
import { ALANLAR, BEKLENEN_MODEL, aileKarari, caprazCeliski, degerIhlali, manifestIhlalleri, teknikGeriAl, teknikKarari } from '../ktl278-bos-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl278-bos-yaz.mjs'

type TSatir = { sku: string; alan: string; deger: unknown }
const BURASI = dirname(fileURLToPath(import.meta.url))
const manifest = () => JSON.parse(readFileSync(join(BURASI, '..', 'ktl278-bos-manifest.json'), 'utf8'))

describe('KTL-278 kurallar', () => {
  it('değer türü ve sınırı: sayı, aralık, izin listesi, desen', () => {
    expect(degerIhlali('frequency_hz', 50)).toBeNull()
    expect(degerIhlali('frequency_hz', 55)).toMatch(/izinli değer/)
    expect(degerIhlali('motor_efficiency_class', 'IE3')).toBeNull()
    expect(degerIhlali('motor_efficiency_class', 'IE9')).toMatch(/biçim/)
    expect(degerIhlali('voltage_v', 3)).toMatch(/aralık/)
    expect(degerIhlali('max_delivery_ls', '5')).toMatch(/sayı olmalı/)
    expect(degerIhlali('noise_level_db_a', 50)).toMatch(/yazılabilen anahtar değil/)
  })
  it('çapraz tutarlılık: l/s ↔ m³/h, statik ↔ en yüksek basınç, nominal ↔ en yüksek', () => {
    expect(caprazCeliski({ max_delivery_m3h: 1800 }, 'max_delivery_ls', 500)).toBeNull()
    expect(caprazCeliski({ max_delivery_m3h: 1135 }, 'max_delivery_ls', 294.44)).toMatch(/l\/s×3,6/)
    expect(caprazCeliski({}, 'max_delivery_ls', 500)).toBeNull()
    expect(caprazCeliski({ max_pressure_pa: 922 }, 'max_static_pressure_pa', 225)).toMatch(/max_pressure_pa/)
    expect(caprazCeliski({ max_delivery_m3h: 1000 }, 'nominal_delivery_m3h', 1500)).toMatch(/max debi/)
    expect(caprazCeliski({ phase: '3' }, 'voltage_v', 230)).toMatch(/faz 3/)
  })
  it('karar: yalnız boş hücreye yazılır; dolu-farklı durur; geri alma yalnız yazılan değerde', () => {
    const s = { sku: 'X', alan: 'frequency_hz', deger: 50 }
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ frequency_hz: 60 }, s).durum).toBe('dolu-farkli')
    expect(teknikKarari({ frequency_hz: 50 }, s).durum).toBe('zaten-yeni')
    expect(teknikGeriAl({ frequency_hz: 50, a: 1 }, s)).toEqual({ durum: 'geri', yeniTeknik: { a: 1 } })
    expect(teknikGeriAl({ frequency_hz: 60 }, s).durum).toBe('atla')
    expect(aileKarari({ kisa_ad_tr: null }, { alan: 'kisa_ad_tr', deger: 'CA ES' }).durum).toBe('yazilacak')
    expect(aileKarari({ kisa_ad_tr: 'Başka' }, { alan: 'kisa_ad_tr', deger: 'CA ES' }).durum).toBe('dolu-farkli')
  })
})

describe('KTL-278 manifest', () => {
  it('onaylı pakette ihlal yok; 17 anahtar, 345 model, 13 aile', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(new Set(m.model_teknik.map((t: TSatir) => t.sku)).size).toBe(BEKLENEN_MODEL)
    expect(new Set(m.model_teknik.map((t: TSatir) => t.alan))).toEqual(new Set(Object.keys(ALANLAR)))
    expect(m.satirlar.every((s: { onceki: unknown }) => s.onceki === null)).toBe(true)
  })
  it('pakette ses, 887 hücresi ve alias hücresi yok', () => {
    const m = manifest()
    const alanlar = new Set(m.model_teknik.map((t: TSatir) => t.alan))
    expect(alanlar.has('noise_level_db_a')).toBe(false)
    expect(alanlar.has('rated_power_w')).toBe(false)
    const m887 = JSON.parse(readFileSync(join(BURASI, '..', 'ktl270-prototip-teknik-manifest.json'), 'utf8')).model_teknik
    const k887 = new Set(m887.map((t: TSatir) => `${t.sku}.${t.alan}`))
    expect(m.model_teknik.filter((t: TSatir) => k887.has(`${t.sku}.${t.alan}`))).toEqual([])
    const m891 = JSON.parse(readFileSync(join(BURASI, '..', 'ktl275-yangin-manifest.json'), 'utf8')).model_teknik
    const k891 = new Set(m891.map((t: TSatir) => `${t.sku}.${t.alan}`))
    expect(m.model_teknik.filter((t: TSatir) => k891.has(`${t.sku}.${t.alan}`))).toEqual([])
  })
  it('sabotaj: kötü değer, ikinci anahtar, kiracı, sayım, sözlük satırı reddedilir', () => {
    const kotu = manifest(); kotu.model_teknik[0].deger = 'x'
    expect(manifestIhlalleri(kotu).length).toBeGreaterThan(0)
    const fazla = manifest(); fazla.model_teknik[0].alan = 'noise_level_db_a'
    expect(manifestIhlalleri(fazla).join(' ')).toMatch(/yazılabilen anahtar değil/)
    const kiraci = manifest(); kiraci.kiraci = 'x'
    expect(manifestIhlalleri(kiraci).join(' ')).toMatch(/kiracı/)
    const eksik = manifest(); eksik.model_teknik.pop()
    expect(manifestIhlalleri(eksik).join(' ')).toMatch(/onaylı sayım/)
    const sozluk = manifest(); sozluk.ozellik_sozluk = [{ anahtar: 'x' }]
    expect(manifestIhlalleri(sozluk).join(' ')).toMatch(/sözlük satırı olmamalı/)
    const aile = manifest(); aile.satirlar[0].onceki = 'dolu'
    expect(manifestIhlalleri(aile).join(' ')).toMatch(/onceki null/)
  })
  it('manifest kaynak dosyasını sha256 ile bağlıyor', () => {
    const k = manifest().kaynak_dosyalar
    expect(k).toHaveLength(1)
    expect(k[0].sha256).toMatch(/^[0-9a-f]{64}$/)
  })
  // Prototip klasörü yalnız yazımı hazırlayan makinede vardır; CI'da yoksa atlanır, yazıcı kapıyı her koşuda zaten çalıştırır.
  it.skipIf(!existsSync(manifest().kaynak_dosyalar[0].yol))('kaynak dosya özeti tutuyor (prototip dosyası değişmemiş)', () => {
    expect(kaynakDosyaIhlalleri(manifest())).toEqual([])
  })
})

describe('KTL-278 yazım kapısı', () => {
  it('başlıktaki onay özeti ve numarası diskteki manifestle aynı; kapı çağrılıyor', () => {
    const baslik = readFileSync(join(BURASI, '..', 'ktl278-bos-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:\s*893\b/.test(baslik)).toBe(true)
    expect(baslik).toMatch(/kaynakDosyaKapisi\(manifest\)/)
  })
  it('kuru koşu onay istemez; yazım ve geri alma özetsiz reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--rollback', 'y.json', '--beklenen-ozet', 'yanlis']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
})
