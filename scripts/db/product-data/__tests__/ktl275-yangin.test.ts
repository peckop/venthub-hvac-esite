// KTL-275 (OPS-891): yangın dayanımı paketi (fire_rating, 37 model, yalnız boş hücre): manifest kuralları, karar, özet bağı, kaynak dosya kapısı, onay.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { kaynakDosyaIhlalleri } from '../_kaynak-ozeti.mjs'
import { BEKLENEN_DEGER, manifestIhlalleri, teknikGeriAl, teknikKarari } from '../ktl275-yangin-kurallar.mjs'
import { manifestOzeti } from '../ktl275-yangin-yaz.mjs'

type Satir = { sku: string; alan: string; deger: string; kural: string; kaynak: string; alinti: string }
const BURASI = dirname(fileURLToPath(import.meta.url))
const manifest = () => JSON.parse(readFileSync(join(BURASI, '..', 'ktl275-yangin-manifest.json'), 'utf8'))

describe('KTL-275 yangın dayanımı paketi', () => {
  it('onaylı pakette ihlal yok: 37 değer, F400/120 27 + F300/120 10', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.model_teknik).toHaveLength(BEKLENEN_DEGER)
    expect(new Set(m.model_teknik.map((s: Satir) => s.alan))).toEqual(new Set(['fire_rating']))
  })
  it('manifest kaynak dosyasını sha256 ile bağlıyor', () => {
    const k = manifest().kaynak_dosyalar
    expect(k).toHaveLength(1)
    expect(k[0].sha256).toMatch(/^[0-9a-f]{64}$/)
  })
  // Prototip klasörü yalnız yazımı hazırlayan makinede vardır (depoda değil); CI'da yoksa atlanır, yazıcı her koşuda kapıyı zaten çalıştırır.
  it.skipIf(!existsSync(manifest().kaynak_dosyalar[0].yol))('kaynak dosya özeti tutuyor (prototip dosyası değişmemiş)', () => {
    expect(kaynakDosyaIhlalleri(manifest())).toEqual([])
  })
  it('sabotaj: kötü biçim, ikinci anahtar, kiracı, eksik değer, sözlük satırı reddedilir', () => {
    const kotu = manifest(); kotu.model_teknik[0].deger = 'F400'
    expect(manifestIhlalleri(kotu).join(' ')).toMatch(/biçim geçersiz/)
    const alan = manifest(); alan.model_teknik[0].alan = 'weight_kg'
    expect(manifestIhlalleri(alan).join(' ')).toMatch(/yazılabilen anahtar değil/)
    const kiraci = manifest(); kiraci.kiraci = 'x'
    expect(manifestIhlalleri(kiraci).join(' ')).toMatch(/kiracı/)
    const eksik = manifest(); eksik.model_teknik.pop()
    expect(manifestIhlalleri(eksik).join(' ')).toMatch(/değer sayısı/)
    const sozluk = manifest(); sozluk.ozellik_sozluk = [{ anahtar: 'fire_rating' }]
    expect(manifestIhlalleri(sozluk).join(' ')).toMatch(/sözlük satırı/)
  })
  it('karar: boş hücre yazılır, aynı değer zaten-yeni, farklı dolu değer dolu-farklı (ezilmez)', () => {
    const s = manifest().model_teknik[0] as Satir
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ fire_rating: s.deger }, s).durum).toBe('zaten-yeni')
    expect(teknikKarari({ fire_rating: 'F400' }, s).durum).toBe('dolu-farkli')
  })
  it('geri alma: yazılan değer yerindeyse çıkarır, sonradan değişene dokunmaz', () => {
    const s = manifest().model_teknik[0] as Satir
    expect(teknikGeriAl({ fire_rating: s.deger, weight_kg: 5 }, s).durum).toBe('geri')
    expect(teknikGeriAl({ fire_rating: 'F900/60' }, s).durum).not.toBe('geri')
  })
  it('başlıktaki özet diskteki manifestle aynı, onay no 891', () => {
    const baslik = readFileSync(join(BURASI, '..', 'ktl275-yangin-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/^\s*\*\s*OPS-ONAY-NO:\s*(\d+)\s*$/m.exec(baslik)?.[1]).toBe('891')
  })
})
