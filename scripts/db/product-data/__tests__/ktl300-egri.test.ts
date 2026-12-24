// KTL-300 (OPS-904): eğri paketi: sınama kuralları, egriDoldur kararları, manifest kapısı, geri alma, son denetim, yazım kapısı. Ağa çıkmaz.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { egriBasinci, egriDoldurGeriAl, egriDoldurKarari, manifestIhlalleri, noktaSinamasi, sonDenetim, ucSinamasi } from '../ktl300-egri-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl300-egri-yaz.mjs'

type Pq = number[][]
type Yeni = { sku: string; kademe_no: number; etiket_tr: string; egri_pq?: Pq; kaynak: { tur: string; ref: string } } & Record<string, unknown>
type Egri = { sku: string; kademe_no: number; egri_pq: Pq; kaynak: { tur: string; ref: string } }
type Manifest = { kiraci: string; beklenen: Record<string, unknown> & { egri_doldur: number; egri_doldur_model: number; satir: number }; kaynak_dosyalar: { yol: string; sha256: string }[]; kapsam_sku: string[]; satirlar: Yeni[]; egriDoldur: Egri[] }
const BURASI = dirname(fileURLToPath(import.meta.url))
const manifest = (): Manifest => JSON.parse(readFileSync(join(BURASI, '..', 'ktl300-egri-manifest.json'), 'utf8'))
const YAZIM_BAYRAGI = `--${'app'}ly`
const EGRI: Pq = [[100, 500], [200, 450], [300, 400], [400, 340], [500, 280], [600, 200], [700, 110], [800, 0]]

describe('KTL-300 eğri paketi', () => {
  it('onaylı pakette ihlal yok; sayımlar tutuyor; kapsam 83 model ve her model en çok bir kez', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.egriDoldur).toHaveLength(m.beklenen.egri_doldur)
    expect(new Set(m.egriDoldur.map((e) => e.sku)).size).toBe(m.beklenen.egri_doldur_model)
    expect(m.satirlar).toHaveLength(m.beklenen.satir)
    expect(m.kapsam_sku).toHaveLength(83)
    const paketteki = [...m.egriDoldur.map((e) => e.sku), ...m.satirlar.map((s) => s.sku)]
    for (const sku of paketteki) expect(m.kapsam_sku).toContain(sku)
    expect(new Set(m.satirlar.map((s) => s.sku)).size).toBe(m.satirlar.length)
  })
  it('paketteki hiçbir model hem yeni satır hem egriDoldur olmaz; yeni satırların kademe_no değeri 1', () => {
    const m = manifest()
    const yeni = new Set(m.satirlar.map((s) => s.sku))
    for (const e of m.egriDoldur) expect(yeni.has(e.sku)).toBe(false)
    for (const s of m.satirlar) expect(s.kademe_no).toBe(1)
  })
  it('bozuk manifest ihlal verir: yanlış kiracı, sayım sapması, kısa eğri, kaynaksız, aynı satır iki kez, boş paket', () => {
    const m = manifest()
    expect(manifestIhlalleri({ ...m, kiraci: 'x' }).join(' ')).toContain('onaylı kiracı değil')
    expect(manifestIhlalleri({ ...m, egriDoldur: m.egriDoldur.slice(1) }).join(' ')).toContain('onaylı')
    const e0 = m.egriDoldur[0]
    expect(manifestIhlalleri({ ...m, egriDoldur: [{ ...e0, egri_pq: EGRI.slice(0, 3) }, ...m.egriDoldur.slice(1)] }).join(' ')).toContain('en az 8 nokta')
    expect(manifestIhlalleri({ ...m, egriDoldur: [{ ...e0, kaynak: { tur: 'prototip', ref: 'x' } }, ...m.egriDoldur.slice(1)] }).join(' ')).toContain('kaynak')
    expect(manifestIhlalleri({ ...m, egriDoldur: [e0, e0, ...m.egriDoldur.slice(1)] }).join(' ')).toContain('iki kez')
    expect(manifestIhlalleri({ ...m, satirlar: [], egriDoldur: [], beklenen: { ...m.beklenen, satir: 0, egri_doldur: 0, egri_doldur_model: 0 } }).join(' ')).toContain('paket boş')
  })
  it('tablo noktası sınaması: debide eğrinin basıncı tablodaki basınca ±%5; aralık dışı ve boş tablo ayrı', () => {
    expect(egriBasinci(EGRI, 250)).toBe(425)
    expect(noktaSinamasi(EGRI, 250, 425).durum).toBe('tutar')
    expect(noktaSinamasi(EGRI, 250, 440).durum).toBe('tutar')
    expect(noktaSinamasi(EGRI, 250, 380).durum).toBe('tutmaz')
    expect(noktaSinamasi(EGRI, 50, 500).durum).toBe('nokta-disi')
    expect(noktaSinamasi(EGRI, null, null).durum).toBe('tablo-yok')
  })
  it('uç sınaması: son debi ve ilk basınç ≤%2, ya da ikisi ≤%5 ve basınç farkı ≤5 Pa', () => {
    expect(ucSinamasi(EGRI, 800, 500).durum).toBe('tutar')
    expect(ucSinamasi(EGRI, 790, 500).durum).toBe('tutar')
    expect(ucSinamasi(EGRI, 700, 500).durum).toBe('tutmaz')
    expect(ucSinamasi(EGRI, 800, 480).durum).toBe('tutmaz')
    expect(ucSinamasi(EGRI, 800, 0).durum).toBe('tablo-yok')
  })
  it('egriDoldur kararı: boşsa yazılır, aynıysa zaten-yeni, başka eğri varsa DURUR, eşlik alanı doluysa DURUR, satır yoksa DURUR', () => {
    const e = { egri_pq: EGRI }
    expect(egriDoldurKarari({ egri_pq: null }, e).durum).toBe('yazilacak')
    expect(egriDoldurKarari({ egri_pq: [] }, e).durum).toBe('yazilacak')
    expect(egriDoldurKarari({ egri_pq: EGRI }, e).durum).toBe('zaten-yeni')
    expect(egriDoldurKarari({ egri_pq: [[1, 2]] }, e).durum).toBe('dolu-farkli')
    expect(egriDoldurKarari({ egri_pq: null, egri_pw: [[1, 2]] }, e).durum).toBe('esli-alan-dolu')
    expect(egriDoldurKarari({ egri_pq: null, basinc_turu: 'statik' }, e).durum).toBe('esli-alan-dolu')
    expect(egriDoldurKarari(undefined, e).durum).toBe('satir-yok')
  })
  it('geri alma: yalnız yazılan eğri hâlâ yerindeyse boşalır; sonradan değişene dokunulmaz', () => {
    const e = { egri_pq: EGRI }
    expect(egriDoldurGeriAl({ egri_pq: EGRI }, e).durum).toBe('geri')
    expect(egriDoldurGeriAl({ egri_pq: [[1, 2]] }, e).durum).toBe('atla')
    expect(egriDoldurGeriAl({ egri_pq: null }, e).durum).toBe('atla')
    expect(egriDoldurGeriAl(undefined, e).durum).toBe('atla')
  })
  it('son denetim (KTL-299 düzeltmeli): hedef eğri dışında bir hücre değişirse, satır kaybolursa ya da beklenmeyen satır gelirse kırmızı', () => {
    type Satir = Record<string, unknown>
    const once = new Map<string, Satir>([['m1|1', { egri_pq: null, debi_m3h: 100, durum: 'yayinda' }]])
    const iyi = new Map<string, Satir>([['m1|1', { egri_pq: EGRI, debi_m3h: 100, durum: 'yayinda' }]])
    const hedef = new Set(['m1|1|egri_pq'])
    expect(sonDenetim(once, iyi, hedef, new Set(), [])).toEqual([])
    const hedefDisi = new Map<string, Satir>([['m1|1', { egri_pq: EGRI, debi_m3h: 101, durum: 'yayinda' }]])
    expect(sonDenetim(once, hedefDisi, hedef, new Set(), []).join(' ')).toContain('hedef dışı')
    expect(sonDenetim(once, new Map<string, Satir>(), hedef, new Set(), []).join(' ')).toContain('satır yok oldu')
    const fazla = new Map<string, Satir>([...iyi, ['m1|2', { egri_pq: null }]])
    expect(sonDenetim(once, fazla, hedef, new Set(), []).join(' ')).toContain('beklenmeyen yeni satır')
  })
  it('yazım kapısı: bayrak onaysız çalışmaz (özet yok, yanlış özet); onay başlığı manifest özetini taşır', () => {
    const a = argumanlar(['--cikti', 'x', YAZIM_BAYRAGI])
    expect(() => yazimOnayi(a, {})).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ ...a, 'beklenen-ozet': 'a'.repeat(64) }, {})).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {})).not.toThrow()
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
    const betik = readFileSync(join(BURASI, '..', 'ktl300-egri-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(betik)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:\s*904/.test(betik)).toBe(true)
  })
})
