// KTL-296 (onay 899): kademe tablosu paketi (boş hücre + yeni ölçü satırı + eğri etiketi): manifest kuralları, kararlar, geri alma, dilimleme, son denetim, yazım kapısı, onaylı düzeltme kapısı. Ağa çıkmaz.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  ALANLAR, EGRI_ETIKET, ILK_OLCU_KADEME_NO, dilimDenetle, dilimle, egriEtiketGeriAl, egriEtiketKarari, hizEtiketi, hucreGeriAl, hucreKarari, manifestIhlalleri, satirGeriAl, satirKarari, sonDenetim,
} from '../ktl296-kademe-bos-kurallar.mjs'
import { argumanlar, birimKur, manifestOzeti, yazimOnayi } from '../ktl296-kademe-bos-yaz.mjs'
import { klasordenOku, onayliDuzeltmeIhlalleri } from '../onayli-duzeltme-kapisi.mjs'

const ALAN_ADLARI = ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa'] as const
type Hucre = { sku: string; kademe_no: number; alan: string; deger: number; kaynak: string; alinti: string }
type Satir = { sku: string; kademe_no: number; etiket_tr: string; etiket_en: string; kaynak: { tur: string; ref: string }; guc_w?: number; akim_a?: number; devir_dk?: number; debi_m3h?: number; basinc_pa?: number }
type Etiket = { sku: string; kademe_no: number; etiket_tr: string; etiket_en: string }
type Manifest = {
  kiraci: string
  beklenen: { alanlar: Record<string, number>; model: number; satir: number; satir_model: number; satir_alanlari: Record<string, number>; egri_etiket: number }
  kaynak_dosyalar: { yol: string; sha256: string }[]
  hucreler: Hucre[]
  satirlar: Satir[]
  egri_etiketleri: Etiket[]
}
const BURASI = dirname(fileURLToPath(import.meta.url))
const MANIFEST_YOLU = join(BURASI, '..', 'ktl296-kademe-bos-manifest.json')
const manifest = (): Manifest => JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
const YAZIM_BAYRAGI = `--${'app'}ly`
const SATIR = (o: Partial<Satir> = {}): Satir => ({ sku: 'VRT-10001', kademe_no: 2, etiket_tr: '1. hız', etiket_en: 'Speed 1', kaynak: { tur: 'prototip', ref: 'assets/veri/icerik/x.json D["1"] sıra 1' }, debi_m3h: 100, ...o })
const ETIKET = { etiket_tr: EGRI_ETIKET.tr, etiket_en: EGRI_ETIKET.en }

describe('KTL-296 kademe tablosu paketi', () => {
  it('onaylı pakette ihlal yok, sayımlar tutuyor', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.hucreler).toHaveLength(Object.values(m.beklenen.alanlar).reduce((t, n) => t + n, 0))
    expect(new Set(m.hucreler.map((h) => h.sku)).size).toBe(m.beklenen.model)
    expect(m.satirlar).toHaveLength(m.beklenen.satir)
    expect(new Set(m.satirlar.map((s) => s.sku)).size).toBe(m.beklenen.satir_model)
    expect(m.egri_etiketleri).toHaveLength(m.beklenen.egri_etiket)
  })
  it('yalnız izinli kolonlar: ses_lp_dba ve ses nesneleri pakette yok, hücre ile satır modeli çakışmaz', () => {
    const m = manifest()
    for (const h of m.hucreler) expect(Object.keys(ALANLAR)).toContain(h.alan)
    expect(m.hucreler.some((h) => h.alan === 'ses_lp_dba')).toBe(false)
    for (const s of m.satirlar) expect(Object.keys(s).filter((k) => !['sku', 'kademe_no', 'etiket_tr', 'etiket_en', 'kaynak', ...Object.keys(ALANLAR)].includes(k))).toEqual([])
    const hucreModel = new Set(m.hucreler.map((h) => h.sku))
    expect(m.satirlar.filter((s) => hucreModel.has(s.sku))).toEqual([])
  })
  it('her hücrede kaynak ve alıntı dolu; kaynak dosya sha256 bağlı', () => {
    const m = manifest()
    for (const h of m.hucreler) { expect(h.kaynak.length).toBeGreaterThan(10); expect(h.alinti).toMatch(/canlı .* boş/) }
    expect(m.kaynak_dosyalar.length).toBeGreaterThan(1)
    for (const k of m.kaynak_dosyalar) expect(k.sha256).toMatch(/^[0-9a-f]{64}$/)
  })
  it("kademe_no 1 eğriye ayrılır: yeni satırlar 2'den başlar, etiketler sıra numarasıyla uyuşur, eğri etiketi \"Fan eğrisi\"", () => {
    const m = manifest()
    expect(ILK_OLCU_KADEME_NO).toBe(2)
    for (const s of m.satirlar) { expect(s.kademe_no).toBeGreaterThanOrEqual(2); expect(s.etiket_tr).toBe(hizEtiketi(s.kademe_no - 1).tr); expect(s.etiket_en).toBe(hizEtiketi(s.kademe_no - 1).en) }
    for (const e of m.egri_etiketleri) { expect(e.kademe_no).toBe(1); expect(e.etiket_tr).toBe(EGRI_ETIKET.tr); expect(e.etiket_en).toBe(EGRI_ETIKET.en) }
  })
  it('manifest bozulursa ihlal: yanlış kiracı, sınır dışı değer, sayım sapması, kademe_no 1, boş satır, ölçü eklenmeyen modelin eğri etiketi', () => {
    const m = manifest()
    expect(manifestIhlalleri({ ...m, kiraci: 'x' }).join(' ')).toContain('onaylı kiracı değil')
    expect(manifestIhlalleri({ ...m, hucreler: [{ ...m.hucreler[0], deger: -5 }, ...m.hucreler.slice(1)] }).join(' ')).toContain('izinli aralık')
    expect(manifestIhlalleri({ ...m, hucreler: m.hucreler.slice(1) }).join(' ')).toContain('onaylı sayım')
    expect(manifestIhlalleri({ ...m, satirlar: [{ ...m.satirlar[0], kademe_no: 1 }, ...m.satirlar.slice(1)] }).join(' ')).toContain("2'den küçük")
    expect(manifestIhlalleri({ ...m, satirlar: m.satirlar.slice(1) }).join(' ')).toContain('yeni satır sayısı')
    const bos: Satir = { ...m.satirlar[0] }
    for (const a of ALAN_ADLARI) delete bos[a]
    expect(manifestIhlalleri({ ...m, satirlar: [bos, ...m.satirlar.slice(1)] }).join(' ')).toContain('hiç ölçü değeri yok')
    expect(manifestIhlalleri({ ...m, satirlar: [{ ...m.satirlar[0], etiket_tr: '9. hız' }, ...m.satirlar.slice(1)] }).join(' ')).toContain('etiket sıra numarasıyla uyuşmuyor')
    expect(manifestIhlalleri({ ...m, egri_etiketleri: [...m.egri_etiketleri, { sku: 'VRT-00000', kademe_no: 1, ...ETIKET }] }).join(' ')).toContain('ölçü satırı eklenmeyen modelin')
  })
  it('hücre kararı: boş yazılır, aynı değer zaten-yeni, başka dolu değer dolu-farkli, satır yoksa satir-yok', () => {
    const h = { alan: 'guc_w', deger: 12 }
    expect(hucreKarari({ guc_w: null }, h).durum).toBe('yazilacak')
    expect(hucreKarari({ guc_w: 12 }, h).durum).toBe('zaten-yeni')
    expect(hucreKarari({ guc_w: 15 }, h).durum).toBe('dolu-farkli')
    expect(hucreKarari(undefined, h).durum).toBe('satir-yok')
  })
  it('yeni satır kararı: yoksa eklenecek, aynıysa zaten-yeni, başka değerle varsa dolu-satir, pakette olmayan ölçü satırı varsa sinif-degisti', () => {
    const s = SATIR()
    expect(satirKarari([], s, [s]).durum).toBe('eklenecek')
    expect(satirKarari([{ kademe_no: 1, etiket_tr: null, etiket_en: null }], s, [s]).durum).toBe('eklenecek')
    expect(satirKarari([{ kademe_no: 2, etiket_tr: '1. hız', etiket_en: 'Speed 1', debi_m3h: 100 }], s, [s]).durum).toBe('zaten-yeni')
    expect(satirKarari([{ kademe_no: 2, etiket_tr: '1. hız', etiket_en: 'Speed 1', debi_m3h: 120 }], s, [s]).durum).toBe('dolu-satir')
    expect(satirKarari([{ kademe_no: 3, debi_m3h: 5 }], s, [s]).durum).toBe('sinif-degisti')
  })
  it('eğri etiketi kararı: boşsa yazılır, ölçü değeri varsa sinif-degisti, başka etiket dolu-farkli, satır yoksa satir-yok', () => {
    expect(egriEtiketKarari({ kademe_no: 1, etiket_tr: null, etiket_en: null, debi_m3h: null }, ETIKET).durum).toBe('yazilacak')
    expect(egriEtiketKarari({ kademe_no: 1, ...ETIKET }, ETIKET).durum).toBe('zaten-yeni')
    expect(egriEtiketKarari({ kademe_no: 1, etiket_tr: null, etiket_en: null, guc_w: 5 }, ETIKET).durum).toBe('sinif-degisti')
    expect(egriEtiketKarari({ kademe_no: 1, etiket_tr: 'En yüksek hız', etiket_en: null }, ETIKET).durum).toBe('dolu-farkli')
    expect(egriEtiketKarari(undefined, ETIKET).durum).toBe('satir-yok')
  })
  it('geri alma yalnız yazılan değer yerindeyse: hücre boşalır, eklenen satır arşive, eğri etiketi boşalır', () => {
    expect(hucreGeriAl({ guc_w: 12 }, { alan: 'guc_w', deger: 12 }).durum).toBe('geri')
    expect(hucreGeriAl({ guc_w: 13 }, { alan: 'guc_w', deger: 12 }).durum).toBe('atla')
    expect(hucreGeriAl(undefined, { alan: 'guc_w', deger: 12 }).durum).toBe('atla')
    const s = SATIR()
    expect(satirGeriAl({ kademe_no: 2, etiket_tr: '1. hız', etiket_en: 'Speed 1', debi_m3h: 100, durum: 'yayinda' }, s).durum).toBe('geri')
    expect(satirGeriAl({ kademe_no: 2, etiket_tr: '1. hız', etiket_en: 'Speed 1', debi_m3h: 101, durum: 'yayinda' }, s).durum).toBe('atla')
    expect(satirGeriAl({ kademe_no: 2, etiket_tr: '1. hız', etiket_en: 'Speed 1', debi_m3h: 100, durum: 'arsiv' }, s).durum).toBe('atla')
    expect(egriEtiketGeriAl({ ...ETIKET }, ETIKET).durum).toBe('geri')
    expect(egriEtiketGeriAl({ etiket_tr: 'Başka', etiket_en: null }, ETIKET).durum).toBe('atla')
  })
  it('dilimleme: model bölünmez, dilim en çok 50 satır, sığmayan model hata verir', () => {
    const b = (sku: string, n: number) => ({ sku, satirlar: Array.from({ length: n }, (_, i) => ({ model_id: sku, kademe_no: i + 1 })) })
    const dilimler = dilimle([b('A', 30), b('B', 15), b('C', 10), b('D', 5)], 50)
    expect(dilimler.map((d) => d.map((x) => x.sku))).toEqual([['A', 'B'], ['C', 'D']])
    for (const d of dilimler) expect(d.reduce((t, x) => t + x.satirlar.length, 0)).toBeLessThanOrEqual(50)
    expect(() => dilimle([b('X', 51)], 50)).toThrow(/sığmıyor/)
    const modelSatir = new Map<string, number>()
    for (const s of manifest().satirlar) modelSatir.set(s.sku, (modelSatir.get(s.sku) ?? 0) + 1)
    expect(Math.max(...modelSatir.values())).toBeLessThanOrEqual(50)
  })
  it('aynı satıra düşen parçalar tek RPC satırında birleşir (satır başına tek yazım)', () => {
    const r = birimKur('m1', [{ kademe_no: 1, alanlar: { etiket_tr: 'Fan eğrisi' } }, { kademe_no: 1, alanlar: { etiket_en: 'Fan curve' } }, { kademe_no: 2, alanlar: { debi_m3h: 100 } }])
    expect(r).toEqual([{ model_id: 'm1', kademe_no: 1, etiket_tr: 'Fan eğrisi', etiket_en: 'Fan curve' }, { model_id: 'm1', kademe_no: 2, debi_m3h: 100 }])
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
      ['m|1', { model_id: 'm', kademe_no: 1, etiket_tr: 'Fan eğrisi', debi_m3h: null, durum: 'yayinda' }],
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
  it('onaylı düzeltme kapısından geçer (hedefler boş hücre ve yeni satır)', () => {
    const m = manifest()
    const hedefler = [
      ...m.hucreler.map((h) => ({ sku: h.sku, alan: h.alan, eski: null, deger: h.deger })),
      ...m.satirlar.flatMap((s) => ALAN_ADLARI.flatMap((a) => { const d = s[a]; return d === undefined ? [] : [{ sku: s.sku, alan: a, eski: null, deger: d }] })),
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
