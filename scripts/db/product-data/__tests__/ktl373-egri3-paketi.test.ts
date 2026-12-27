/**
 * OPS-959 eğri paketi (Lineo ES 17168 ve 17169, kademe 1-3): manifest, boş doldurma, dolu hücrede durma, kaynak alanı, geri alma, yazım onayı.
 * Eski paket (ktl244-egri2) 17168 ve 17169'u bilerek dışarıda bırakır; o sınav kendi testinde durur.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { geriHedefi as geriHedefiH, manifestIhlalleri, satirlariKur as satirlariKurH } from '../ktl373-egri3-kurallar.mjs'
import { manifestOzeti, yazimOnayi, yedekIhlalleri } from '../ktl373-egri3-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl373-egri3-manifest.json'), 'utf8'))
const eski2 = JSON.parse(readFileSync(join(dizin, 'ktl244-egri2-manifest.json'), 'utf8'))
type Row = Record<string, unknown> & { model_id: string; kademe_no: number; egri_pq: unknown; kaynak: Record<string, unknown> }
type Kur = { satirlar: Row[]; celiski: string[] }
const satirlariKur = (...a: Parameters<typeof satirlariKurH>) => satirlariKurH(...a) as Kur
const geriHedefi = (...a: Parameters<typeof geriHedefiH>) => geriHedefiH(...a) as { satirlar: Row[]; eksik: string[] }
const kopya = () => JSON.parse(JSON.stringify(manifest))
const kimlik = Object.fromEntries(Object.keys(manifest.modeller).map((s, i) => [s, `id-${i}`]))
const ESKI_KAYNAK = { ref: 'Vortice LINEO range kataloğu, s.34', tur: 'kitapcik_tablo', pdf_hash: 'abc' }

/** Canlıya benzeyen satırlar: kademe 1-3 boş, 4. kademe dolu. */
const canli = (): Record<string, unknown>[] => {
  const s: Record<string, unknown>[] = []
  for (const sku of Object.keys(manifest.modeller)) {
    for (const no of [1, 2, 3, 4]) {
      s.push({
        model_id: kimlik[sku], kademe_no: no, etiket_tr: manifest.modeller[sku].kademeler[String(no)]?.etiket_tr ?? '10 V',
        debi_m3h: 100 * no, basinc_pa: 10 * no, devir_dk: 1000, egri_pw: [[0, 1]], kaynak: { ...ESKI_KAYNAK },
        egri_pq: no === 4 ? [[0, 5], [1, 0]] : null,
      })
    }
  }
  return s
}

describe('manifest', () => {
  it('temiz; 2 model, 6 satır, yalnız kademe 1-3; kaynak prototip + OPS-959', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller).sort()).toEqual(['VRT-17168', 'VRT-17169'])
    for (const m of Object.values(manifest.modeller) as { kademeler: object }[]) expect(Object.keys(m.kademeler)).toEqual(['1', '2', '3'])
    expect(manifest.beklenen_satir).toBe(6)
    expect(manifest.onay_karti).toBe('OPS-959')
    expect(manifest.egri_kaynak.tur).toBe('prototip')
    expect(manifest.egri_kaynak.ref).toMatch(/OPS-959/)
  })
  it('17168 ve 17169 eski pakette (OPS-856) yok; yeni paket yalnız onları kapsar', () => {
    expect(eski2.modeller['VRT-17168']).toBeUndefined()
    expect(eski2.modeller['VRT-17169']).toBeUndefined()
    for (const sku of Object.keys(manifest.modeller)) expect(eski2.modeller[sku]).toBeUndefined()
  })
  it('prototipteki eğri değerleri aynen: 17168 4 V başlangıcı 108,1 Pa, 6 V son debisi 934 m³/h (bilinen tablo farkı düzeltilmedi)', () => {
    expect(manifest.modeller['VRT-17168'].kademeler['1'].pq[0]).toEqual([0, 108.1])
    const k2 = manifest.modeller['VRT-17168'].kademeler['2'].pq
    expect(k2[k2.length - 1]).toEqual([934, 0])
    expect(manifest.modeller['VRT-17168'].kademeler['1'].pq).toHaveLength(16)
  })
  it('4. kademe, tablo kolonu ya da egri_pw eklenirse, ya da kaynak bozulursa ihlal', () => {
    const a = kopya()
    a.modeller['VRT-17168'].kademeler['4'] = a.modeller['VRT-17168'].kademeler['3']
    expect(manifestIhlalleri(a).join()).toMatch(/yalnız kademe 1, 2, 3/)
    const b = kopya()
    b.modeller['VRT-17169'].kademeler['1'].debi_m3h = 1
    expect(manifestIhlalleri(b).join()).toMatch(/izinli olmayan alan/)
    const c = kopya()
    c.egri_kaynak.ref = 'katalog'
    expect(manifestIhlalleri(c).join()).toMatch(/egri_kaynak/)
    const d = kopya()
    d.modeller['VRT-17168'].kademeler['1'].pq = [[0, 1]]
    expect(manifestIhlalleri(d).join()).toMatch(/en az 8 nokta/)
  })
})

describe('satır kurulumu (yalnız boş hücre)', () => {
  it('6 satır; egri_pq dolu; diğer kolonlar aynen; kaynak eski anahtarlarını korur ve egri_kaynak ekler', () => {
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, canli())
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(6)
    expect(satirlar.every((s: Row) => s.kademe_no >= 1 && s.kademe_no <= 3)).toBe(true)
    const s = satirlar.find((x: Row) => x.model_id === kimlik['VRT-17168'] && x.kademe_no === 2)!
    expect(s.egri_pq).toEqual(manifest.modeller['VRT-17168'].kademeler['2'].pq)
    expect(s.debi_m3h).toBe(200)
    expect(s.egri_pw).toEqual([[0, 1]])
    expect(s.kaynak).toEqual({ ...ESKI_KAYNAK, egri_kaynak: manifest.egri_kaynak })
  })
  it('dolu ve farklı hücrede durur (hiçbir satır yazılmaz), aynı değerse sessiz geçer', () => {
    const c = canli()
    c.find((x) => x.model_id === kimlik['VRT-17169'] && x.kademe_no === 3)!.egri_pq = [[0, 1], [5, 0]]
    expect(satirlariKur(manifest, kimlik, c).celiski.join()).toMatch(/dolu hücrede durulur/)
    const e = canli()
    e.find((x) => x.model_id === kimlik['VRT-17169'] && x.kademe_no === 3)!.egri_pq = manifest.modeller['VRT-17169'].kademeler['3'].pq
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, e)
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(5)
  })
  it('etiket uyuşmazlığı ya da eksik satır çelişkidir; 4. kademeye dokunulmaz', () => {
    const c = canli()
    c.find((x) => x.model_id === kimlik['VRT-17168'] && x.kademe_no === 1)!.etiket_tr = '5 V'
    expect(satirlariKur(manifest, kimlik, c).celiski.join()).toMatch(/etiket/)
    expect(satirlariKur(manifest, kimlik, canli().filter((x) => x.kademe_no !== 2)).celiski.join()).toMatch(/kademe satırı canlıda yok/)
    expect(satirlariKur(manifest, kimlik, canli()).satirlar.some((s: Row) => s.kademe_no === 4)).toBe(false)
  })
  it('yeniden koşum değişmez: hedefteki satır listeye girmez', () => {
    const ilk = satirlariKur(manifest, kimlik, canli()).satirlar
    const sonra = canli().map((x) => ilk.find((y: Row) => y.model_id === x.model_id && y.kademe_no === x.kademe_no) ?? x)
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, sonra)
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(0)
  })
  it('geri alma: yedekteki (yazım öncesi) değere döner; egri_pq boş, kaynak eski; yedekte eksik satır bildirilir', () => {
    const g = geriHedefi(manifest, kimlik, canli())
    expect(g.eksik).toEqual([])
    expect(g.satirlar).toHaveLength(6)
    const t = g.satirlar.find((x: Row) => x.model_id === kimlik['VRT-17168'] && x.kademe_no === 1)!
    expect(t.egri_pq).toBeNull()
    expect(t.kaynak).toEqual(ESKI_KAYNAK)
    expect(geriHedefi(manifest, kimlik, canli().slice(1)).eksik).toHaveLength(1)
  })
  it('yedek: başka manifestle alınmış ya da pakete ait olmayan model reddedilir', () => {
    const ids = new Set(Object.values(kimlik) as string[])
    expect(yedekIhlalleri({ manifestSha256: manifestOzeti(), satirlar: canli() }, manifestOzeti(), ids)).toEqual([])
    expect(yedekIhlalleri({ manifestSha256: 'x', satirlar: [] }, manifestOzeti(), ids).join()).toMatch(/manifestSha256/)
    expect(yedekIhlalleri({ manifestSha256: manifestOzeti(), satirlar: [{ model_id: 'yabanci', kademe_no: 1 }] }, manifestOzeti(), ids).join()).toMatch(/pakete ait olmayan/)
  })
})

describe('yazım onayı kapısı', () => {
  it('onaysız --apply reddedilir; özet yanlışsa reddedilir; kuru koşu onay istemez', () => {
    expect(() => yazimOnayi({ apply: true, rollback: false })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': 'x' })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: false, rollback: false })).not.toThrow()
  })
  it('başlıktaki onay özeti ve numarası manifestle eşit', () => {
    const baslik = readFileSync(join(dizin, 'ktl373-egri3-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-NO: 959\b/.test(baslik)).toBe(true)
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
  })
})
