// KTL-296 (onay 899): kademe tablosu paketi (yalnız prototipte hız adı olan modeller: boş hücre + yeni satır + boş alan doldurma): manifest kuralları, kararlar, geri alma, dilimleme, son denetim, yazım kapısı, onaylı düzeltme kapısı. Ağa çıkmaz.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  ALANLAR, dilimDenetle, dilimle, doldurGeriAl, doldurKarari, hucreGeriAl, hucreKarari, manifestIhlalleri, satirGeriAl, satirKarari, sonDenetim,
} from '../ktl296-kademe-bos-kurallar.mjs'
import { argumanlar, birimKur, manifestOzeti, yazimOnayi } from '../ktl296-kademe-bos-yaz.mjs'
import { klasordenOku, onayliDuzeltmeIhlalleri } from '../onayli-duzeltme-kapisi.mjs'

const ALAN_ADLARI = ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa'] as const
type Hucre = { sku: string; kademe_no: number; alan: string; deger: number; kaynak: string; alinti: string }
type Satir = { sku: string; kademe_no: number; etiket_tr: string; etiket_en?: string; kaynak: { tur: string; ref: string }; guc_w?: number; akim_a?: number; devir_dk?: number; debi_m3h?: number; basinc_pa?: number }
type Doldur = { sku: string; kademe_no: number; kaynak: string; alanlar: Record<string, string | number> }
type Manifest = {
  kiraci: string
  beklenen: { alanlar: Record<string, number>; model: number; satir: number; satir_model: number; satir_alanlari: Record<string, number>; doldur: number; doldur_alanlari: Record<string, number> }
  kaynak_dosyalar: { yol: string; sha256: string }[]
  hucreler: Hucre[]
  satirlar: Satir[]
  doldur: Doldur[]
}
const BURASI = dirname(fileURLToPath(import.meta.url))
const MANIFEST_YOLU = join(BURASI, '..', 'ktl296-kademe-bos-manifest.json')
const manifest = (): Manifest => JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
const YAZIM_BAYRAGI = `--${'app'}ly`
const SATIR = (o: Partial<Satir> = {}): Satir => ({ sku: 'VRT-10001', kademe_no: 1, etiket_tr: 'tek hız', etiket_en: 'single speed', kaynak: { tur: 'prototip', ref: 'assets/veri/icerik/x.json D["1"] hız 1' }, debi_m3h: 100, ...o })

describe('KTL-296 kademe tablosu paketi (adlı modeller)', () => {
  it('onaylı pakette ihlal yok, sayımlar tutuyor', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.hucreler).toHaveLength(Object.values(m.beklenen.alanlar).reduce((t, n) => t + n, 0))
    expect(new Set(m.hucreler.map((h) => h.sku)).size).toBe(m.beklenen.model)
    expect(m.satirlar).toHaveLength(m.beklenen.satir)
    expect(new Set(m.satirlar.map((s) => s.sku)).size).toBe(m.beklenen.satir_model)
    expect(m.doldur).toHaveLength(m.beklenen.doldur)
  })
  it('yalnız izinli kolonlar: ses_lp_dba ve ses nesneleri pakette yok, hücre ile satır modeli çakışmaz', () => {
    const m = manifest()
    for (const h of m.hucreler) expect(Object.keys(ALANLAR)).toContain(h.alan)
    expect(m.hucreler.some((h) => h.alan === 'ses_lp_dba')).toBe(false)
    for (const s of m.satirlar) expect(Object.keys(s).filter((k) => !['sku', 'kademe_no', 'etiket_tr', 'etiket_en', 'kaynak', ...Object.keys(ALANLAR)].includes(k))).toEqual([])
    for (const d of m.doldur) expect(Object.keys(d.alanlar).filter((k) => !['etiket_tr', 'etiket_en', ...Object.keys(ALANLAR)].includes(k))).toEqual([])
    const hucreModel = new Set(m.hucreler.map((h) => h.sku))
    expect(m.satirlar.filter((s) => hucreModel.has(s.sku))).toEqual([])
  })
  it('her hücrede kaynak ve alıntı dolu; kaynak dosya sha256 bağlı', () => {
    const m = manifest()
    for (const h of m.hucreler) { expect(h.kaynak.length).toBeGreaterThan(10); expect(h.alinti).toMatch(/canlı .* boş/) }
    expect(m.kaynak_dosyalar.length).toBeGreaterThan(1)
    for (const k of m.kaynak_dosyalar) expect(k.sha256).toMatch(/^[0-9a-f]{64}$/)
  })
  it('yeni satırlar hız adını taşır, kademe_no 1..n sıralı (hız i = kademe i), "n. hız" üretilmez', () => {
    const m = manifest()
    const por = new Map<string, number[]>()
    for (const s of m.satirlar) { expect(s.etiket_tr.length).toBeGreaterThan(0); por.set(s.sku, [...(por.get(s.sku) ?? []), s.kademe_no]) }
    for (const no of por.values()) expect([...no].sort((a, b) => a - b)).toEqual(no.map((_, i) => i + 1))
    expect(m.satirlar.some((s) => /^\d+\. hız$/.test(s.etiket_tr))).toBe(false)
    expect(m.satirlar.some((s) => s.etiket_tr === 'Fan eğrisi')).toBe(false)
  })
  it('manifest bozulursa ihlal: yanlış kiracı, sınır dışı değer, sayım sapması, boş satır, boş etiket, sıra bozuk, çift yazım', () => {
    const m = manifest()
    expect(manifestIhlalleri({ ...m, kiraci: 'x' }).join(' ')).toContain('onaylı kiracı değil')
    expect(manifestIhlalleri({ ...m, hucreler: [{ ...m.hucreler[0], deger: -5 }, ...m.hucreler.slice(1)] }).join(' ')).toContain('izinli aralık')
    expect(manifestIhlalleri({ ...m, hucreler: m.hucreler.slice(1) }).join(' ')).toContain('onaylı sayım')
    expect(manifestIhlalleri({ ...m, satirlar: m.satirlar.slice(1) }).join(' ')).toContain('yeni satır sayısı')
    const bos: Satir = { ...m.satirlar[0] }
    for (const a of ALAN_ADLARI) delete bos[a]
    expect(manifestIhlalleri({ ...m, satirlar: [bos, ...m.satirlar.slice(1)] }).join(' ')).toContain('hiç ölçü değeri yok')
    expect(manifestIhlalleri({ ...m, satirlar: [{ ...m.satirlar[0], etiket_tr: '  ' }, ...m.satirlar.slice(1)] }).join(' ')).toContain('etiket boş')
    expect(manifestIhlalleri({ ...m, satirlar: [{ ...m.satirlar[0], kademe_no: 9 }, ...m.satirlar.slice(1)] }).join(' ')).toContain('1..n sıralı')
    const d0 = m.doldur[0]
    const hucreCift = { sku: d0.sku, kademe_no: d0.kademe_no, alan: 'guc_w', deger: 5, kaynak: 'prototip x uzun kaynak', alinti: 'prototip' }
    expect(manifestIhlalleri({ ...m, hucreler: [...m.hucreler, hucreCift], beklenen: { ...m.beklenen, alanlar: { ...m.beklenen.alanlar, guc_w: (m.beklenen.alanlar.guc_w ?? 0) + 1 } } }).join(' ')).toContain('hücreler listesinde de var')
  })
  it('hücre kararı: boş yazılır, aynı değer zaten-yeni, başka dolu değer dolu-farkli, satır yoksa satir-yok', () => {
    const h = { alan: 'guc_w', deger: 12 }
    expect(hucreKarari({ guc_w: null }, h).durum).toBe('yazilacak')
    expect(hucreKarari({ guc_w: 12 }, h).durum).toBe('zaten-yeni')
    expect(hucreKarari({ guc_w: 15 }, h).durum).toBe('dolu-farkli')
    expect(hucreKarari(undefined, h).durum).toBe('satir-yok')
  })
  it('yeni satır kararı: yoksa eklenecek, aynıysa zaten-yeni, başka değerle varsa dolu-satir, pakette olmayan satır varsa sinif-degisti', () => {
    const s = SATIR()
    expect(satirKarari([], s, [s]).durum).toBe('eklenecek')
    expect(satirKarari([{ kademe_no: 1, etiket_tr: 'tek hız', etiket_en: 'single speed', debi_m3h: 100 }], s, [s]).durum).toBe('zaten-yeni')
    expect(satirKarari([{ kademe_no: 1, etiket_tr: 'tek hız', etiket_en: 'single speed', debi_m3h: 120 }], s, [s]).durum).toBe('dolu-satir')
    expect(satirKarari([{ kademe_no: 2, debi_m3h: 5 }], s, [s]).durum).toBe('sinif-degisti')
    expect(satirKarari([{ kademe_no: 1, etiket_tr: null, etiket_en: null }], s, [s]).durum).toBe('dolu-satir')
  })
  it('doldurma kararı: boş alan yazılır, aynıysa zaten-yeni, başka dolu değer dolu-farkli (hiçbiri yazılmaz), satır yoksa satir-yok', () => {
    const d = { alanlar: { etiket_tr: 'en düşük', debi_m3h: 100 } }
    expect(doldurKarari({ etiket_tr: null, debi_m3h: null }, d)).toEqual({ durum: 'yazilacak', yazilacak: ['etiket_tr', 'debi_m3h'] })
    expect(doldurKarari({ etiket_tr: 'en düşük', debi_m3h: null }, d).yazilacak).toEqual(['debi_m3h'])
    expect(doldurKarari({ etiket_tr: 'en düşük', debi_m3h: 100 }, d).durum).toBe('zaten-yeni')
    expect(doldurKarari({ etiket_tr: 'başka', debi_m3h: null }, d).durum).toBe('dolu-farkli')
    expect(doldurKarari(undefined, d).durum).toBe('satir-yok')
  })
  it('geri alma yalnız yazılan değer yerindeyse: hücre boşalır, eklenen satır arşive, doldurulan alan boşalır', () => {
    expect(hucreGeriAl({ guc_w: 12 }, { alan: 'guc_w', deger: 12 }).durum).toBe('geri')
    expect(hucreGeriAl({ guc_w: 13 }, { alan: 'guc_w', deger: 12 }).durum).toBe('atla')
    expect(hucreGeriAl(undefined, { alan: 'guc_w', deger: 12 }).durum).toBe('atla')
    const s = SATIR()
    expect(satirGeriAl({ kademe_no: 1, etiket_tr: 'tek hız', etiket_en: 'single speed', debi_m3h: 100, durum: 'yayinda' }, s).durum).toBe('geri')
    expect(satirGeriAl({ kademe_no: 1, etiket_tr: 'tek hız', etiket_en: 'single speed', debi_m3h: 101, durum: 'yayinda' }, s).durum).toBe('atla')
    expect(satirGeriAl({ kademe_no: 1, etiket_tr: 'tek hız', etiket_en: 'single speed', debi_m3h: 100, durum: 'arsiv' }, s).durum).toBe('atla')
    expect(doldurGeriAl({ etiket_tr: 'en düşük', debi_m3h: 7 }, { alanlar: { etiket_tr: 'en düşük', debi_m3h: 100 } })).toEqual(['etiket_tr'])
  })
  it('dilimleme: model bölünmez, dilim en çok 50 satır, sığmayan model hata verir', () => {
    const b = (sku: string, n: number) => ({ sku, satirlar: Array.from({ length: n }, (_, i) => ({ model_id: sku, kademe_no: i + 1 })) })
    const dilimler = dilimle([b('A', 30), b('B', 15), b('C', 10), b('D', 5)], 50)
    expect(dilimler.map((d) => d.map((x) => x.sku))).toEqual([['A', 'B'], ['C', 'D']])
    for (const d of dilimler) expect(d.reduce((t, x) => t + x.satirlar.length, 0)).toBeLessThanOrEqual(50)
    expect(() => dilimle([b('X', 51)], 50)).toThrow(/sığmıyor/)
  })
  it('aynı satıra düşen parçalar tek RPC satırında birleşir (satır başına tek yazım)', () => {
    const r = birimKur('m1', [{ kademe_no: 1, alanlar: { etiket_tr: 'tek hız' } }, { kademe_no: 1, alanlar: { debi_m3h: 100 } }, { kademe_no: 2, alanlar: { debi_m3h: 120 } }])
    expect(r).toEqual([{ model_id: 'm1', kademe_no: 1, etiket_tr: 'tek hız', debi_m3h: 100 }, { model_id: 'm1', kademe_no: 2, debi_m3h: 120 }])
  })
  it('RPC kuru koşu denetimi: ekle/güncelle sayısı tam tutmalı, silme ve hedef dışı kolon ihlal', () => {
    const iyi = { ok: true, ozet: { toplam: 3, ekle: 2, guncelle: 1, sil: 0, hata: 0, degismez: 0 }, satirlar: [{ sira: 1, fark: { debi_m3h: 1 } }] }
    const beklenen = { toplam: 3, ekle: 2, guncelle: 1 }
    expect(dilimDenetle(iyi, beklenen, ['debi_m3h'])).toEqual([])
    expect(dilimDenetle(iyi, { toplam: 3, ekle: 1, guncelle: 2 }, ['debi_m3h']).join(' ')).toContain('ekleniyor')
    expect(dilimDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 1 } }, beklenen, ['debi_m3h']).join(' ')).toContain('siliniyor')
    expect(dilimDenetle({ ...iyi, satirlar: [{ sira: 1, fark: { ses_lw: 1 } }] }, beklenen, ['debi_m3h']).join(' ')).toContain('hedef dışı kolon')
    expect(dilimDenetle({ ...iyi, ozet: { ...iyi.ozet, degismez: 1 } }, beklenen, ['debi_m3h']).join(' ')).toContain('değişmiyor')
  })
  it('son denetim: hedef dışı değişiklik, silinen satır ve beklenmeyen yeni satır yakalanır; hedef değişiklik geçer', () => {
    const once = new Map([['m|1', { model_id: 'm', kademe_no: 1, etiket_tr: null, debi_m3h: null, durum: 'yayinda' }], ['n|1', { model_id: 'n', kademe_no: 1, debi_m3h: 50, durum: 'yayinda' }]])
    const hedefH = new Set(['m|1|etiket_tr'])
    const yeni = new Set(['m|2'])
    const sonraIyi = new Map([
      ['m|1', { model_id: 'm', kademe_no: 1, etiket_tr: 'tek hız', debi_m3h: null, durum: 'yayinda' }],
      ['m|2', { model_id: 'm', kademe_no: 2, debi_m3h: 100, durum: 'yayinda' }],
      ['n|1', { model_id: 'n', kademe_no: 1, debi_m3h: 50, durum: 'yayinda' }],
    ])
    expect(sonDenetim(once, sonraIyi, hedefH, yeni)).toEqual([])
    const bozuk = new Map(sonraIyi)
    bozuk.set('n|1', { model_id: 'n', kademe_no: 1, debi_m3h: 51, durum: 'yayinda' })
    expect(sonDenetim(once, bozuk, hedefH, yeni).join(' ')).toContain('hedef dışı değişiklik')
    const silinmis = new Map(sonraIyi)
    silinmis.delete('n|1')
    expect(sonDenetim(once, silinmis, hedefH, yeni).join(' ')).toContain('satır yok oldu')
    const fazla = new Map(sonraIyi)
    fazla.set('x|9', { model_id: 'x', kademe_no: 9, debi_m3h: 1, durum: 'yayinda' })
    expect(sonDenetim(once, fazla, hedefH, yeni).join(' ')).toContain('beklenmeyen yeni satır')
  })
  it('onaylı düzeltme kapısından geçer (hücre, yeni satır ve doldurulan değerler)', () => {
    const m = manifest()
    const hedefler = [
      ...m.hucreler.map((h) => ({ sku: h.sku, alan: h.alan, eski: null, deger: h.deger })),
      ...m.satirlar.flatMap((s) => ALAN_ADLARI.flatMap((a) => { const d = s[a]; return d === undefined ? [] : [{ sku: s.sku, alan: a, eski: null, deger: d }] })),
      ...m.doldur.flatMap((d) => ALAN_ADLARI.flatMap((a) => { const v = d.alanlar[a]; return typeof v === 'number' ? [{ sku: d.sku, alan: a, eski: null, deger: v }] : [] })),
    ]
    expect(onayliDuzeltmeIhlalleri(klasordenOku(), hedefler)).toEqual([])
  })
  it('yazım kapısı: kuru koşu onay istemez; yazım bayrağı özet ve onay ister', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']))).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', YAZIM_BAYRAGI]))).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', YAZIM_BAYRAGI, '--beklenen-ozet', 'a'.repeat(64)]))).toThrow(/özetiyle eşleşmiyor/)
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
    expect(argumanlar(['--cikti', 'x'])['bekle-ms']).toBe('2000')
  })
})
