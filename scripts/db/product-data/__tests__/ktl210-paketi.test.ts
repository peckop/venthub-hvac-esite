/**
 * ktl210 — KTL-210 biriken veri düzeltmeleri: kurallar (aile adı, SSS kaynak adı 812 ve 812+815 hâli, boş teknik alan) ve manifest tutarlılığı.
 */
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { aileKarari, kaynakDegistir, manifestIhlalleri, rpcDenetle, sssKarari, teknikGeriAl, teknikKarari } from '../ktl210-kurallar.mjs'

const oku = (ad: string) => readFileSync(join(__dirname, '..', ad), 'utf8')
const manifest = JSON.parse(oku('ktl210-manifest.json'))
const m812 = JSON.parse(oku('sss-manifest.json'))
const m815 = JSON.parse(oku('sss2-manifest.json'))

const satir = (sira: number, kaynak: string) => ({ sira, soru_tr: `s${sira}`, soru_en: `q${sira}`, cevap_tr: 'c', cevap_en: 'a', durum: 'yayinda', kaynak })
const ESKI = 'Vortice Roof Fans kataloğu 194503 (2026) s.5, s.31'
const YENI = 'Vortice Torrette kataloğu 194503 (2026) s.5, s.31'
const s = { kategori: 'roof-fans', eski: 'Roof Fans', yeni: 'Torrette', durumlar: [{ ad: '812', satirlar: [satir(0, ESKI)] }, { ad: '812+815', satirlar: [satir(0, ESKI), satir(1, 'Vortice Torrette kataloğu 194503 (2026) s.31')] }] }

describe('aile adı', () => {
  const x = { kod: 'seat-serisi', beklenen: 'SEAT Storm Jet Acid-Resistant Fans', deger: 'SEAT Series' }
  it('eski değer yazılır, yeni değer değişmez, başkası kilit', () => {
    expect(aileKarari(x.beklenen, x).durum).toBe('yazilacak')
    expect(aileKarari('SEAT Series', x).durum).toBe('zaten-yeni')
    expect(aileKarari('Başka', x).durum).toBe('kilit')
    expect(aileKarari(null, x).durum).toBe('kilit')
  })
})

describe('SSS kaynak adı (812 ve 812+815 hâli)', () => {
  it('kaynak adı yalnız eski adı geçen satırda değişir', () => {
    const r = kaynakDegistir(s.durumlar[1].satirlar, 'Roof Fans', 'Torrette')
    expect(r[0].kaynak).toBe(YENI)
    expect(r[1]).toEqual(s.durumlar[1].satirlar[1])
  })
  it('812 hâli de 812+815 hâli de yazılacak, düzeltilmişi zaten-yeni, başkası kilit', () => {
    expect(sssKarari(s.durumlar[0].satirlar, s)).toMatchObject({ durum: 'yazilacak', durumAdi: '812' })
    expect(sssKarari(s.durumlar[1].satirlar, s)).toMatchObject({ durum: 'yazilacak', durumAdi: '812+815' })
    expect(sssKarari(kaynakDegistir(s.durumlar[1].satirlar, 'Roof Fans', 'Torrette'), s).durum).toBe('zaten-yeni')
    expect(sssKarari([satir(0, 'başka')], s).durum).toBe('kilit')
    expect(sssKarari([], s).durum).toBe('kilit')
  })
})

describe('teknik alan', () => {
  const t = { sku: 'X', alan: 'diameter_mm', deger: 100, kaynak: 'k' }
  it('boş alana yazar, aynı değeri bırakır, dolu farklıyı ezmez', () => {
    expect(teknikKarari({}, t)).toMatchObject({ durum: 'yazilacak', yeniTeknik: { diameter_mm: 100 } })
    expect(teknikKarari({ diameter_mm: null }, t).durum).toBe('yazilacak')
    expect(teknikKarari({ diameter_mm: 100 }, t).durum).toBe('zaten-yeni')
    expect(teknikKarari({ diameter_mm: '100' }, t).durum).toBe('zaten-yeni')
    expect(teknikKarari({ diameter_mm: 120 }, t).durum).toBe('dolu-farkli')
  })
  it('geri alma yalnız yazılan değer yerindeyse alanı çıkarır', () => {
    expect(teknikGeriAl({ diameter_mm: 100, a: 1 }, t)).toEqual({ durum: 'geri', yeniTeknik: { a: 1 } })
    expect(teknikGeriAl({ diameter_mm: 90 }, t).durum).toBe('atla')
  })
})

describe('RPC kuru koşu denetimi', () => {
  it('hedef dışı kolon ve silme/ekleme reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 1, sil: 0, ekle: 0 }, satirlar: [{ sira: 1, fark: { ad_en: 1 } }] }
    expect(rpcDenetle(iyi, 1, { izinli: ['ad_en'] })).toEqual([])
    expect(rpcDenetle({ ...iyi, satirlar: [{ sira: 1, fark: { ad_tr: 1 } }] }, 1, { izinli: ['ad_en'] })).toHaveLength(1)
    expect(rpcDenetle({ ...iyi, ozet: { toplam: 1, sil: 1, ekle: 0 } }, 1, { izinli: ['ad_en'] })).toHaveLength(1)
    expect(rpcDenetle({ ...iyi, ozet: { toplam: 1, sil: 1, ekle: 1 } }, 1, { izinli: [], silEkle: true })).toEqual([])
  })
})

describe('ktl210 manifesti', () => {
  it('ihlalsiz', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
  })
  it('SSS bilinen durumları 812 ve 815 manifestlerinden türer', () => {
    const roof = (m: { kategoriler: { kod: string; mevcut?: unknown[]; yeni: unknown[] }[] }) => m.kategoriler.find((k) => k.kod === 'roof-fans')!
    const d = Object.fromEntries(manifest.sss_kaynak_adi.durumlar.map((x: { ad: string; satirlar: unknown[] }) => [x.ad, x.satirlar]))
    expect(d['812']).toEqual([...(roof(m812).mevcut ?? []), ...roof(m812).yeni])
    expect(d['812+815']).toEqual([...(roof(m815).mevcut ?? []), ...roof(m815).yeni])
  })
  it('SEAT adları OPS kararıyla aynı, slug alanına dokunulmaz', () => {
    const v = Object.fromEntries(manifest.aile_ad_en.map((x: { kod: string; deger: string }) => [x.kod, x.deger]))
    expect(v).toEqual({ 'seat-serisi': 'SEAT Series', 'storm-serisi': 'SEAT STORM Series', 'jet-serisi': 'SEAT JET Series' })
  })
  it('betik başlığındaki özet manifestle aynı', () => {
    const ham = oku('ktl210-manifest.json').replace(/\r\n/g, '\n')
    const baslik = /OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(oku('ktl210-yaz.mjs'))?.[1]
    expect(baslik).toBe(createHash('sha256').update(ham).digest('hex'))
  })
})
