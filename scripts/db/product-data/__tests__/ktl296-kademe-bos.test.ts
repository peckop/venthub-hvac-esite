// KTL-296 (onay 899): kademe tablosu paketi (yalnız prototipte hız adı olan modeller: boş hücre + yeni satır + boş alan doldurma): manifest kuralları, kararlar, geri alma, dilimleme, son denetim, yazım kapısı, onaylı düzeltme kapısı. Ağa çıkmaz.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  ALANLAR, dilimDenetle, dilimle, doldurGeriAl, doldurKarari, egriBicimiHatalari, egriTasiGeriAl, egriTasiKarari, hucreGeriAl, hucreKarari, manifestIhlalleri, monotonIhlali, satirGeriAl, satirKarari, sonDenetim, yonModeliMi,
} from '../ktl296-kademe-bos-kurallar.mjs'
import { argumanlar, birimKur, manifestOzeti, yazimOnayi } from '../ktl296-kademe-bos-yaz.mjs'
import { klasordenOku, onayliDuzeltmeIhlalleri } from '../onayli-duzeltme-kapisi.mjs'

const ALAN_ADLARI = ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa'] as const
type Hucre = { sku: string; kademe_no: number; alan: string; deger: number; kaynak: string; alinti: string }
type Egri = number[][]
type Satir = { sku: string; kademe_no: number; etiket_tr: string; etiket_en?: string; kaynak: { tur: string; ref: string }; guc_w?: number; akim_a?: number; devir_dk?: number; debi_m3h?: number; basinc_pa?: number; egri_pq?: Egri; egri_kaynak?: Record<string, unknown> }
type Doldur = { sku: string; kademe_no: number; kaynak: string; alanlar: Record<string, string | number> }
type Tasi = { sku: string; kimden: number; kime: number; yeni_egri_pq?: Egri; kaynak: { tur: string; ref: string } }
type Manifest = {
  kiraci: string
  beklenen: { alanlar: Record<string, number>; model: number; satir: number; satir_model: number; satir_alanlari: Record<string, number>; doldur: number; doldur_alanlari: Record<string, number>; egri_satir: number; egri_tasi: number; egri_kimden: number; egri_model: number }
  kaynak_dosyalar: { yol: string; sha256: string }[]
  hucreler: Hucre[]
  satirlar: Satir[]
  doldur: Doldur[]
  egriTasi: Tasi[]
}
const EGRI_OK: Egri = Array.from({ length: 10 }, (_, i) => [i * 10, 100 - i * 9])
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
    for (const s of m.satirlar) expect(Object.keys(s).filter((k) => !['sku', 'kademe_no', 'etiket_tr', 'etiket_en', 'kaynak', 'egri_pq', 'egri_kaynak', ...Object.keys(ALANLAR)].includes(k))).toEqual([])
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
    // yeni satırlar + aynı modelin doldurulan (var olan) satırları birlikte 1..n (eğri satırı kademe 1'de var olan modellerde yeni satırlar 2'den başlar)
    for (const [sku, no] of por) {
      const var_olan = m.doldur.filter((d) => d.sku === sku).map((d) => d.kademe_no).filter((n) => !no.includes(n))
      expect([...no, ...var_olan].sort((a, b) => a - b)).toEqual([...no, ...var_olan].map((_, i) => i + 1))
    }
    // "n. hız" etiketini biz üretmeyiz; yalnız prototipin kendi adı olan modellerde görünür (VRT-12431/12432/12437: hız adları "1. hız" ve "5. hız")
    expect([...new Set(m.satirlar.filter((s) => /^\d+\. hız$/.test(s.etiket_tr)).map((s) => s.sku))].sort()).toEqual(['VRT-12431', 'VRT-12432', 'VRT-12437'])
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
  it('karar B eğri: yazılan her eğri biçim, nokta sayısı ve birim denetiminden geçer (≥8 nokta, debi artan, m³/h ve Pa sınırları)', () => {
    const m = manifest()
    const eğriler = [...m.satirlar.flatMap((s) => (s.egri_pq ? [[`${s.sku}#${s.kademe_no}`, s.egri_pq] as const] : [])), ...m.egriTasi.flatMap((t) => (t.yeni_egri_pq ? [[`${t.sku}#${t.kimden}`, t.yeni_egri_pq] as const] : []))]
    expect(eğriler.length).toBe(m.beklenen.egri_satir + m.beklenen.egri_kimden)
    for (const [ad, pq] of eğriler) expect({ ad, hata: egriBicimiHatalari(pq) }).toEqual({ ad, hata: [] })
    expect(egriBicimiHatalari(EGRI_OK)).toEqual([])
    expect(egriBicimiHatalari(EGRI_OK.slice(0, 7)).join(' ')).toContain('en az 8 nokta')
    expect(egriBicimiHatalari([...EGRI_OK.slice(0, 8), [20, 5]]).join(' ')).toContain('q artmıyor')
    expect(egriBicimiHatalari(EGRI_OK.map(([q, p]) => [q, p * 1000])).join(' ')).toContain('basınç (Pa)')
    expect(egriBicimiHatalari(EGRI_OK.map(([q, p]) => [q * 100000, p])).join(' ')).toContain('debi (m³/h)')
    expect(egriBicimiHatalari([...EGRI_OK.slice(0, 7), [70, Number.NaN]]).join(' ')).toContain('sayı çifti')
  })
  it('karar B taşıma: canlıdaki tek eğri kendi hızının satırına AYNEN taşınır, eski kaynağı kimden satırının dışında kime satırında kalır, kime yeni satırdır', () => {
    const m = manifest()
    expect(m.egriTasi).toHaveLength(m.beklenen.egri_tasi)
    for (const t of m.egriTasi) {
      const kime = m.satirlar.find((s) => s.sku === t.sku && s.kademe_no === t.kime)
      expect(kime?.egri_pq, `${t.sku} kime eğrisi`).toBeDefined()
      expect(kime?.egri_kaynak, `${t.sku} eski eğri kaynağı`).toBeDefined()
      expect(t.kimden).toBe(1)
      expect(t.kime).toBeGreaterThan(1)
      expect(m.doldur.some((d) => d.sku === t.sku && d.kademe_no === t.kimden)).toBe(true)
      // kimden satırına konan yeni eğri (hız 1'in kendi eğrisi) taşınan eğriyle aynı olamaz: ezilme yok
      if (t.yeni_egri_pq) expect(JSON.stringify(t.yeni_egri_pq)).not.toBe(JSON.stringify(kime?.egri_pq))
    }
    // eğri satırı kademe 1'de kalan modelde (taşıma yok) hiçbir yeni satır egri_kaynak taşımaz
    const tasiyan = new Set(m.egriTasi.map((t) => t.sku))
    for (const s of m.satirlar) if (s.egri_kaynak) expect(tasiyan.has(s.sku)).toBe(true)
    // eğri taşıma sayımları manifestte bozulursa ihlal
    expect(manifestIhlalleri({ ...m, egriTasi: m.egriTasi.slice(1) }).join(' ')).toContain('eğri taşıma sayısı')
    expect(manifestIhlalleri({ ...m, satirlar: m.satirlar.map((s) => (s.egri_kaynak ? { ...s, egri_kaynak: undefined } : s)) }).join(' ')).toContain('egri_pq ve egri_kaynak')
    const t0 = m.egriTasi[0]
    expect(manifestIhlalleri({ ...m, egriTasi: [{ ...t0, kime: t0.kimden }, ...m.egriTasi.slice(1)] }).join(' ')).toContain('kimden/kime geçersiz')
  })
  it('eğri taşıma kararı: canlı eğri ve kaynağı manifestteki gibiyse taşınır, yarım kalmış yazım zaten-tasindi, sonradan değişen eğri durdurur', () => {
    const kime = { egri_pq: EGRI_OK, egri_kaynak: { tur: 'kitapcik_grafik', ref: 'eski' } }
    const t = { kimden: 1, kime: 2, kaynak: { tur: 'prototip', ref: 'yeni' } }
    const canli = { egri_pq: EGRI_OK, egri_pw: null, basinc_turu: null, kalite: null, kaynak: { tur: 'kitapcik_grafik', ref: 'eski' } }
    expect(egriTasiKarari(canli, t, kime).durum).toBe('tasinacak')
    expect(egriTasiKarari({ ...canli, egri_pq: null, kaynak: t.kaynak }, t, kime).durum).toBe('zaten-tasindi')
    expect(egriTasiKarari({ ...canli, egri_pq: EGRI_OK.map(([q, p]) => [q, p + 1]) }, t, kime).durum).toBe('egri-degisti')
    expect(egriTasiKarari({ ...canli, kaynak: { tur: 'kitapcik_grafik', ref: 'başka' } }, t, kime).durum).toBe('egri-degisti')
    expect(egriTasiKarari({ ...canli, egri_pw: [[1, 2]] }, t, kime).durum).toBe('egri-degisti')
    expect(egriTasiKarari(undefined, t, kime).durum).toBe('egri-degisti')
    // kimden satırına yeni eğri konduysa yarım kalmış yazım yeni eğriyle tanınır
    const tY = { ...t, yeni_egri_pq: EGRI_OK.map(([q, p]) => [q, p / 2]) }
    expect(egriTasiKarari({ ...canli, egri_pq: tY.yeni_egri_pq, kaynak: t.kaynak }, tY, kime).durum).toBe('zaten-tasindi')
  })
  it('eğri taşıma geri alması: eğri yalnız yazdığımız hâldeyse eski yerine döner, sonradan değişene dokunulmaz', () => {
    const yedek = { egri_pq: EGRI_OK }
    expect(egriTasiGeriAl({ egri_pq: null }, { egri_pq: EGRI_OK }, yedek, {}).durum).toBe('geri')
    expect(egriTasiGeriAl({ egri_pq: [[0, 1]] }, { egri_pq: EGRI_OK }, yedek, {}).durum).toBe('atla')
    expect(egriTasiGeriAl({ egri_pq: null }, { egri_pq: [[0, 1]] }, yedek, {}).durum).toBe('atla')
    expect(egriTasiGeriAl({ egri_pq: [[9, 9]] }, { egri_pq: EGRI_OK }, yedek, { yeni_egri_pq: [[9, 9]] }).durum).toBe('geri')
    expect(egriTasiGeriAl(undefined, { egri_pq: EGRI_OK }, yedek, {}).durum).toBe('atla')
    // nesne anahtar sırası farklı olsa da (jsonb okuma sırayı değiştirir) aynı kaynak aynı sayılır
    expect(egriTasiGeriAl({ egri_pq: null, kaynak: { tur: 'prototip', ref: 'r', not: 'n' } }, { egri_pq: EGRI_OK }, yedek, { kaynak: { not: 'n', ref: 'r', tur: 'prototip' } }).durum).toBe('geri')
    expect(egriTasiKarari({ egri_pq: EGRI_OK, egri_pw: null, basinc_turu: null, kalite: null, kaynak: { ref: 'eski', tur: 'kitapcik_grafik' } }, { kimden: 1, kime: 2, kaynak: { tur: 'prototip', ref: 'y' } }, { egri_pq: EGRI_OK, egri_kaynak: { tur: 'kitapcik_grafik', ref: 'eski' } }).durum).toBe('tasinacak')
    // kimden satırının kaynağı sonradan değişmişse geri alma onun üstüne yazmaz
    expect(egriTasiGeriAl({ egri_pq: null, kaynak: { ref: 'sonradan' } }, { egri_pq: EGRI_OK }, yedek, { kaynak: { ref: 'bizim' } }).durum).toBe('atla')
    expect(egriTasiGeriAl({ egri_pq: null, kaynak: { ref: 'bizim' } }, { egri_pq: EGRI_OK }, yedek, { kaynak: { ref: 'bizim' } }).durum).toBe('geri')
  })
  it('son denetim eğri taşımayı ölçer: eğri kime satırında aynen durmalı, kimden satırında kalmamalı; kayıp ya da ezilme yakalanır', () => {
    const once = new Map<string, Record<string, unknown>>([['m|1', { model_id: 'm', kademe_no: 1, egri_pq: EGRI_OK, kaynak: { ref: 'eski' }, durum: 'yayinda' }]])
    const hedefH = new Set(['m|1|etiket_tr', 'm|1|egri_pq', 'm|1|kaynak'])
    const yeni = new Set(['m|2'])
    const tasi = [{ kimden: 'm|1', kime: 'm|2' }]
    const iyi = new Map<string, Record<string, unknown>>([
      ['m|1', { model_id: 'm', kademe_no: 1, egri_pq: null, etiket_tr: 'düşük hız', kaynak: { ref: 'yeni' }, durum: 'yayinda' }],
      ['m|2', { model_id: 'm', kademe_no: 2, egri_pq: EGRI_OK, durum: 'yayinda' }],
    ])
    expect(sonDenetim(once, iyi, hedefH, yeni, tasi)).toEqual([])
    const kayip = new Map(iyi)
    kayip.set('m|2', { model_id: 'm', kademe_no: 2, egri_pq: null, durum: 'yayinda' })
    expect(sonDenetim(once, kayip, hedefH, yeni, tasi).join(' ')).toContain('eğri kaybı')
    const kaldi = new Map(iyi)
    kaldi.set('m|1', { model_id: 'm', kademe_no: 1, egri_pq: EGRI_OK, etiket_tr: 'düşük hız', kaynak: { ref: 'yeni' }, durum: 'yayinda' })
    expect(sonDenetim(once, kaldi, hedefH, yeni, tasi).join(' ')).toContain('satırda kaldı')
    // kaynak satır kendi yeni eğrisini alırsa (yeni_egri_pq) temizdir; başka eğri ya da eski eğri kalırsa hata
    const yeniEgri = [[100, 50], [200, 40], [300, 30], [400, 20], [500, 10], [600, 8], [700, 6], [800, 4]]
    const tasiYeni = [{ kimden: 'm|1', kime: 'm|2', yeni_egri_pq: yeniEgri }]
    const yeniAlan = new Map(iyi)
    yeniAlan.set('m|1', { model_id: 'm', kademe_no: 1, egri_pq: yeniEgri, etiket_tr: 'düşük hız', kaynak: { ref: 'yeni' }, durum: 'yayinda' })
    expect(sonDenetim(once, yeniAlan, hedefH, yeni, tasiYeni)).toEqual([])
    const eskiKaldi = new Map(iyi)
    eskiKaldi.set('m|1', { model_id: 'm', kademe_no: 1, egri_pq: EGRI_OK, etiket_tr: 'düşük hız', kaynak: { ref: 'yeni' }, durum: 'yayinda' })
    expect(sonDenetim(once, eskiKaldi, hedefH, yeni, tasiYeni).join(' ')).toContain('beklenen yeni eğriden başka eğri')
    const bosKaldi = new Map(iyi)
    expect(sonDenetim(once, bosKaldi, hedefH, yeni, tasiYeni).join(' ')).toContain('beklenen yeni eğriden başka eğri')
    // izlenmeyen taşıma: hedef dışı eğri değişikliği yakalanır
    expect(sonDenetim(once, iyi, new Set(['m|1|etiket_tr']), yeni, tasi).join(' ')).toContain('hedef dışı değişiklik')
  })
  it('monotonluk kapısı: hız artarken güç ya da debi azalırsa yakalanır; yön adlı (emiş/egzoz) modeller istisna; VRT-45639/45640 güç yazılmaz', () => {
    expect(monotonIhlali([1100, 180])).toEqual({ sira: 1, onceki: 1100, deger: 180 })
    expect(monotonIhlali([180, 1100])).toBeNull()
    expect(monotonIhlali([100, 100, 120])).toBeNull()
    expect(monotonIhlali([10, null, 5].map((x) => x as number))).toEqual({ sira: 1, onceki: 10, deger: 5 })
    expect(yonModeliMi([{ tr: 'emiş yönü' }, { tr: 'egzoz yönü' }])).toBe(true)
    expect(yonModeliMi([{ tr: 'düşük hız' }, { tr: 'yüksek hız' }])).toBe(false)
    const m = manifest()
    for (const sku of ['VRT-45639', 'VRT-45640']) {
      const satirlar = m.satirlar.filter((s) => s.sku === sku)
      expect(satirlar.length).toBeGreaterThan(0)
      for (const s of satirlar) expect(s.guc_w, `${sku}#${s.kademe_no} güç`).toBeUndefined()
      expect(satirlar.some((s) => s.debi_m3h !== undefined)).toBe(true)
    }
    // pakete giren hiçbir model hız artarken güç ya da debi düşürmez (yön adlı modeller hariç: hız adı manifestte etiket olarak durur)
    const por = new Map<string, Satir[]>()
    for (const s of m.satirlar) por.set(s.sku, [...(por.get(s.sku) ?? []), s])
    for (const [sku, rows] of por) {
      if (yonModeliMi(rows.map((r) => ({ tr: r.etiket_tr })))) continue
      const sirali = [...rows].sort((a, b) => a.kademe_no - b.kademe_no)
      expect({ sku, guc: monotonIhlali(sirali.map((r) => r.guc_w ?? Number.NaN)) }).toEqual({ sku, guc: null })
      expect({ sku, debi: monotonIhlali(sirali.map((r) => r.debi_m3h ?? Number.NaN)) }).toEqual({ sku, debi: null })
    }
  })
  it('yazım kapısı: kuru koşu onay istemez; yazım bayrağı özet ve onay ister', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']))).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', YAZIM_BAYRAGI]))).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', YAZIM_BAYRAGI, '--beklenen-ozet', 'a'.repeat(64)]))).toThrow(/özetiyle eşleşmiyor/)
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
    expect(argumanlar(['--cikti', 'x'])['bekle-ms']).toBe('2000')
  })
})
