// KTL-282: dolu-farklı 16 hücrenin düzeltme paketi (ip_rating 12, voltage_v 3, weight_kg 1): manifest kuralları, ESKİ DEĞER KİLİDİ, geri alma, kaynak dosya kapısı, yazım kapısı.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { kaynakDosyaIhlalleri } from '../_kaynak-ozeti.mjs'
import { BEKLENEN_MODEL, BEKLENEN_SAYIM, duzeltmeGeriAl, duzeltmeKarari, manifestIhlalleri } from '../ktl282-duzeltme-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl282-duzeltme-yaz.mjs'

type Satir = { sku: string; alan: string; eski: string | number; deger: string | number; kaynak: string; alinti: string }
const BURASI = dirname(fileURLToPath(import.meta.url))
const manifest = () => JSON.parse(readFileSync(join(BURASI, '..', 'ktl282-duzeltme-manifest.json'), 'utf8'))

describe('KTL-282 düzeltme paketi', () => {
  it('onaylı pakette ihlal yok: 16 hücre, 15 model, alan başına sayım tutuyor', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.model_teknik).toHaveLength(16)
    expect(new Set(m.model_teknik.map((s: Satir) => s.sku)).size).toBe(BEKLENEN_MODEL)
    for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) expect(m.model_teknik.filter((s: Satir) => s.alan === alan)).toHaveLength(n)
  })
  it('her satırda eski ve yeni farklı, kaynak ve alıntı dolu', () => {
    for (const s of manifest().model_teknik as Satir[]) {
      expect(s.eski).not.toEqual(s.deger)
      expect(s.kaynak.length).toBeGreaterThan(10)
      expect(s.alinti).toMatch(/prototip .*UnoPIM .*canlı/)
    }
  })
  it('manifest iki kaynak dosyayı sha256 ile bağlıyor', () => {
    const k = manifest().kaynak_dosyalar
    expect(k).toHaveLength(2)
    for (const x of k) expect(x.sha256).toMatch(/^[0-9a-f]{64}$/)
  })
  // Prototip ve UnoPIM dökümü yalnız yazımı hazırlayan makinede vardır; CI'da yoksa atlanır, yazıcı her koşuda kapıyı çalıştırır.
  it.skipIf(!manifest().kaynak_dosyalar.every((k: { yol: string }) => existsSync(k.yol)))('kaynak dosya özetleri tutuyor', () => {
    expect(kaynakDosyaIhlalleri(manifest())).toEqual([])
  })
  it('sabotaj: eski=yeni, kötü biçim, yabancı anahtar, kiracı, eksik hücre, çift hücre reddedilir', () => {
    const a = manifest(); a.model_teknik[0].eski = a.model_teknik[0].deger
    expect(manifestIhlalleri(a).join(' ')).toMatch(/eski ile yeni aynı/)
    const b = manifest(); b.model_teknik[0].deger = 'IP4'
    expect(manifestIhlalleri(b).join(' ')).toMatch(/metin biçimi geçersiz/)
    const c = manifest(); c.model_teknik[0].alan = 'phase'
    expect(manifestIhlalleri(c).join(' ')).toMatch(/yazılabilen anahtar değil/)
    const d = manifest(); d.kiraci = 'x'
    expect(manifestIhlalleri(d).join(' ')).toMatch(/kiracı/)
    const e = manifest(); e.model_teknik.pop()
    expect(manifestIhlalleri(e).join(' ')).toMatch(/onaylı sayım|model sayısı/)
    const f = manifest(); f.model_teknik.push({ ...f.model_teknik[0] })
    expect(manifestIhlalleri(f).join(' ')).toMatch(/iki kez/)
  })
  it('ESKİ DEĞER KİLİDİ: yalnız beklenen eski değer değişir; boş ve üçüncü değer beklenmeyen, yazılmaz', () => {
    const s = manifest().model_teknik.find((x: Satir) => x.alan === 'ip_rating') as Satir
    expect(duzeltmeKarari({ ip_rating: s.eski, weight_kg: 5 }, s)).toMatchObject({ durum: 'yazilacak', yeniTeknik: { ip_rating: s.deger, weight_kg: 5 } })
    expect(duzeltmeKarari({ ip_rating: s.deger }, s).durum).toBe('zaten-yeni')
    expect(duzeltmeKarari({ ip_rating: 'IP66' }, s).durum).toBe('beklenmeyen')
    expect(duzeltmeKarari({}, s).durum).toBe('beklenmeyen')
    expect(duzeltmeKarari(null, s).durum).toBe('beklenmeyen')
  })
  it('sayısal hücre: 380 (sayı ya da metin) eski olarak tanınır, 400 yeni', () => {
    const s = manifest().model_teknik.find((x: Satir) => x.alan === 'voltage_v') as Satir
    expect(duzeltmeKarari({ voltage_v: '380' }, s).durum).toBe('yazilacak')
    expect(duzeltmeKarari({ voltage_v: 400 }, s).durum).toBe('zaten-yeni')
  })
  it('geri alma: yazılan değer yerindeyse eski değere döner, sonradan değişene dokunmaz', () => {
    const s = manifest().model_teknik[0] as Satir
    expect(duzeltmeGeriAl({ ip_rating: s.deger, weight_kg: 5 }, s)).toMatchObject({ durum: 'geri', yeniTeknik: { ip_rating: s.eski, weight_kg: 5 } })
    expect(duzeltmeGeriAl({ ip_rating: 'IP66' }, s).durum).toBe('atla')
  })
  it('başlıktaki özet diskteki manifestle aynı, onay no 894', () => {
    const baslik = readFileSync(join(BURASI, '..', 'ktl282-duzeltme-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/^\s*\*\s*OPS-ONAY-NO:\s*(\d+)\s*$/m.exec(baslik)?.[1]).toBe('894')
  })
  it('yazım kapısı: onay numarası ve özet olmadan yazım ve geri alma reddedilir, kuru koşu serbest', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']))).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']))).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]))).toThrow(/YAZIM ONAYI YOK/)
  })
})
