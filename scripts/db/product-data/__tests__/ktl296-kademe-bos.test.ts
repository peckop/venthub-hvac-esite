// KTL-296 (onay 899): kademe tablosu BOŞ hücre paketi: manifest kuralları, hücre kararı, geri alma, yazım kapısı, onaylı düzeltme kapısı. Ağa çıkmaz.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ALANLAR, hucreGeriAl, hucreKarari, manifestIhlalleri } from '../ktl296-kademe-bos-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl296-kademe-bos-yaz.mjs'
import { klasordenOku, onayliDuzeltmeIhlalleri } from '../onayli-duzeltme-kapisi.mjs'

type Hucre = { sku: string; kademe_no: number; alan: string; deger: number; kaynak: string; alinti: string }
type Manifest = { kiraci: string; beklenen: { alanlar: Record<string, number>; model: number }; kaynak_dosyalar: { yol: string; sha256: string }[]; hucreler: Hucre[] }
const BURASI = dirname(fileURLToPath(import.meta.url))
const MANIFEST_YOLU = join(BURASI, '..', 'ktl296-kademe-bos-manifest.json')
const manifest = (): Manifest => JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
const YAZIM_BAYRAGI = `--${'app'}ly`

describe('KTL-296 kademe boş hücre paketi', () => {
  it('onaylı pakette ihlal yok, sayımlar tutuyor', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.hucreler).toHaveLength(Object.values(m.beklenen.alanlar).reduce((t, n) => t + n, 0))
    expect(new Set(m.hucreler.map((h) => h.sku)).size).toBe(m.beklenen.model)
  })
  it('yalnız izinli kolonlar: ses_lp_dba pakette yok', () => {
    for (const h of manifest().hucreler) expect(Object.keys(ALANLAR)).toContain(h.alan)
    expect(manifest().hucreler.some((h) => h.alan === 'ses_lp_dba')).toBe(false)
  })
  it('her hücrede kaynak ve alıntı dolu; kaynak dosya sha256 bağlı', () => {
    const m = manifest()
    for (const h of m.hucreler) { expect(h.kaynak.length).toBeGreaterThan(10); expect(h.alinti).toMatch(/canlı .* boş/) }
    expect(m.kaynak_dosyalar.length).toBeGreaterThan(1)
    for (const k of m.kaynak_dosyalar) expect(k.sha256).toMatch(/^[0-9a-f]{64}$/)
  })
  it('manifest bozulursa ihlal: yanlış kiracı, sınır dışı değer, sayım sapması', () => {
    const m = manifest()
    expect(manifestIhlalleri({ ...m, kiraci: 'x' }).join(' ')).toContain('onaylı kiracı değil')
    expect(manifestIhlalleri({ ...m, hucreler: [{ ...m.hucreler[0], deger: -5 }, ...m.hucreler.slice(1)] }).join(' ')).toContain('izinli aralık')
    expect(manifestIhlalleri({ ...m, hucreler: m.hucreler.slice(1) }).join(' ')).toContain('onaylı sayım')
  })
  it('hücre kararı: boş yazılır, aynı değer zaten-yeni, başka dolu değer dolu-farkli, satır yoksa satir-yok', () => {
    const h = { alan: 'guc_w', deger: 12 }
    expect(hucreKarari({ guc_w: null }, h).durum).toBe('yazilacak')
    expect(hucreKarari({ guc_w: 12 }, h).durum).toBe('zaten-yeni')
    expect(hucreKarari({ guc_w: 15 }, h).durum).toBe('dolu-farkli')
    expect(hucreKarari(undefined, h).durum).toBe('satir-yok')
  })
  it('geri alma yalnız yazılan değer yerindeyse', () => {
    expect(hucreGeriAl({ guc_w: 12 }, { alan: 'guc_w', deger: 12 }).durum).toBe('geri')
    expect(hucreGeriAl({ guc_w: 13 }, { alan: 'guc_w', deger: 12 }).durum).toBe('atla')
    expect(hucreGeriAl(undefined, { alan: 'guc_w', deger: 12 }).durum).toBe('atla')
  })
  it('onaylı düzeltme kapısından geçer (hedefler boş hücre)', () => {
    const hedefler = manifest().hucreler.map((h) => ({ sku: h.sku, alan: h.alan, eski: null, deger: h.deger }))
    expect(onayliDuzeltmeIhlalleri(klasordenOku(), hedefler)).toEqual([])
  })
  it('yazım kapısı: kuru koşu onay istemez; yazım bayrağı özet ve onay ister', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']))).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', YAZIM_BAYRAGI]))).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', YAZIM_BAYRAGI, '--beklenen-ozet', 'a'.repeat(64)]))).toThrow(/özetiyle eşleşmiyor/)
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
  })
})
