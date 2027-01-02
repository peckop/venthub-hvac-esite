/**
 * OPS-856 ikinci eğri paketi (Lineo ES: 17158, 17179, 17183): manifest, kaynak yuvarlaması, tablo önce satır kurulumu, üç işlem ayrı sayım, kilit, geri alma, yazım onayı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { geriHedefi, manifestIhlalleri, satirlariKur, sinamaKarari } from '../ktl244-egri2-kurallar.mjs'
import { manifestOzeti, yazimOnayi } from '../ktl244-egri2-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl244-egri2-manifest.json'), 'utf8'))
type Row = Record<string, unknown> & { model_id: string; kademe_no: number }
const kopya = () => JSON.parse(JSON.stringify(manifest))
const kimlik = Object.fromEntries(Object.keys(manifest.modeller).map((s, i) => [s, `id-${i}`]))

type Kad = { tablo?: Record<string, { eski: number | null; yeni: number }>; egri: { islem: string; eski_pq?: number[][]; pq: number[][]; tablo_debi_m3h: number; tablo_basinc_pa: number } }
/** Manifestin ÖNCESİ gibi davranan canlı satırlar. */
const canli = () => {
  const s: Record<string, unknown>[] = []
  for (const [sku, m] of Object.entries(manifest.modeller) as [string, { kademeler: Record<string, Kad> }][]) {
    for (const [no, k] of Object.entries(m.kademeler)) {
      s.push({
        model_id: kimlik[sku], kademe_no: Number(no), etiket_tr: `k${no}`,
        debi_m3h: k.tablo?.debi_m3h ? k.tablo.debi_m3h.eski : k.egri.tablo_debi_m3h,
        basinc_pa: k.tablo?.basinc_pa ? k.tablo.basinc_pa.eski : k.egri.tablo_basinc_pa,
        devir_dk: k.tablo?.devir_dk ? k.tablo.devir_dk.eski : 1000,
        egri_pq: k.egri.islem === 'degistir' ? k.egri.eski_pq : null,
      })
    }
  }
  return s
}

describe('sınama kuralı: OPS eşiği + kaynak yuvarlaması', () => {
  const pq = (qSon: number, p0: number) => Array.from({ length: 9 }, (_, i) => [i === 0 ? 0 : (qSon * i) / 8, p0 * (1 - i / 9)])
  it('≤%2 geçer', () => expect(sinamaKarari(pq(100, 50), 101, 50.5)).toBe('gecti'))
  it('kitabın basamak çözünürlüğü (≤1 Pa) ile debi ≤%2: kaynak yuvarlaması', () => {
    expect(sinamaKarari(pq(70, 10.8), 70, 11.8)).toBe('gecti-kaynak-yuvarlamasi')
  })
  it('1 Pa üstü ve %5 üstü basınç kalır; modele özel istisna yok', () => {
    expect(sinamaKarari(pq(70, 10.7), 70, 11.8)).toBe('kaldi')
    expect(sinamaKarari(pq(100, 20), 120, 21)).toBe('kaldi')
  })
})

describe('manifest', () => {
  it('temiz; 3 model, 11 satır; üç işlem ayrı sayılır', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller).sort()).toEqual(['VRT-17158', 'VRT-17179', 'VRT-17183'])
    expect(manifest.beklenen_satir).toBe(11)
    expect(manifest.sayim).toEqual({ tablo_hucresi: 9, bos_egri_doldurma: 10, egri_degistirme: 1 })
    expect(manifest.onay_karti).toBe('OPS-856')
  })
  it('17168 ve 17169 pakette yok', () => {
    expect(manifest.modeller['VRT-17168']).toBeUndefined()
    expect(manifest.modeller['VRT-17169']).toBeUndefined()
  })
  it('tablo hücresi: 17179 debi+devir 4 kademe, 17183 4 V basıncı 88,3 Pa; kaynak ve gerekçe zorunlu', () => {
    const k17179 = manifest.modeller['VRT-17179'].kademeler
    expect(Object.values(k17179).map((k) => (k as Kad).tablo!.debi_m3h.yeni)).toEqual([290, 370, 500, 590])
    expect(Object.values(k17179).map((k) => (k as Kad).tablo!.devir_dk.yeni)).toEqual([1260, 1595, 2125, 2480])
    expect(manifest.modeller['VRT-17183'].kademeler['1'].tablo.basinc_pa.yeni).toBe(88.3)
    const a = kopya()
    delete a.modeller['VRT-17179'].kademeler['1'].tablo.devir_dk.kaynak.gerekce
    expect(manifestIhlalleri(a).join()).toMatch(/tablo hücresi kaynağı eksik/)
  })
  it('sayım, kayıtlı sınama, eski_pq kilidi, satır sayısı sapınca ihlal', () => {
    const a = kopya()
    a.sayim.tablo_hucresi = 8
    expect(manifestIhlalleri(a).join()).toMatch(/sayim/)
    const b = kopya()
    b.modeller['VRT-17158'].kademeler['1'].egri.sinama = 'gecti'
    expect(manifestIhlalleri(b).join()).toMatch(/kayıtlı sınama/)
    const c = kopya()
    delete c.modeller['VRT-17158'].kademeler['4'].egri.eski_pq
    expect(manifestIhlalleri(c).join()).toMatch(/eski_pq kilidi/)
    const d = kopya()
    d.beklenen_satir = 10
    expect(manifestIhlalleri(d).join()).toMatch(/beklenen_satir/)
  })
})

describe('satır kurulumu (tablo önce)', () => {
  it('11 satır; tablo hücreleri yeni değerde, egri_pq dolu, diğer kolonlar aynen', () => {
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, canli())
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(11)
    const s = satirlar.find((x: Row) => x.model_id === kimlik['VRT-17183'] && x.kademe_no === 1)!
    expect(s.basinc_pa).toBe(88.3)
    expect(s.etiket_tr).toBe('k1')
    expect(s.egri_pq).toEqual(manifest.modeller['VRT-17183'].kademeler['1'].egri.pq)
    const t = satirlar.find((x: Row) => x.model_id === kimlik['VRT-17179'] && x.kademe_no === 1)!
    expect([t.debi_m3h, t.devir_dk]).toEqual([290, 1260])
  })
  it('eski değer kilidi tutmazsa yazım durur', () => {
    const c = canli()
    const s = c.find((x) => x.model_id === kimlik['VRT-17179'] && x.kademe_no === 1)!
    s.debi_m3h = 123
    expect(satirlariKur(manifest, kimlik, c).celiski.join()).toMatch(/kilit tutmadı/)
  })
  it('eğri değiştirmede canlı eski_pq değişmişse, doldurmada canlı dolu ve farklıysa durur', () => {
    const c = canli()
    c.find((x) => x.model_id === kimlik['VRT-17158'] && x.kademe_no === 4)!.egri_pq = [[0, 1]]
    expect(satirlariKur(manifest, kimlik, c).celiski.join()).toMatch(/eski_pq kilidiyle/)
    const d = canli()
    d.find((x) => x.model_id === kimlik['VRT-17158'] && x.kademe_no === 1)!.egri_pq = [[0, 1]]
    expect(satirlariKur(manifest, kimlik, d).celiski.join()).toMatch(/boş doldurma/)
  })
  it('zaten hedefte olan satır listeye girmez (yeniden koşum değişmez)', () => {
    const ilk = satirlariKur(manifest, kimlik, canli()).satirlar
    const sonra = canli().map((x) => ilk.find((y: { model_id: unknown; kademe_no: unknown }) => y.model_id === x.model_id && y.kademe_no === x.kademe_no) ?? x)
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, sonra)
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(0)
  })
  it('geri alma: yedekteki (yazım öncesi) değere döner, tablo hücreleri dahil', () => {
    const g = geriHedefi(manifest, kimlik, canli())
    expect(g.eksik).toEqual([])
    expect(g.satirlar).toHaveLength(11)
    const t = g.satirlar.find((x: Row) => x.model_id === kimlik['VRT-17179'] && x.kademe_no === 1)!
    expect(t.debi_m3h).toBe(manifest.modeller['VRT-17179'].kademeler['1'].tablo.debi_m3h.eski)
  })
})

describe('yazım onayı kapısı', () => {
  it('onaysız --apply reddedilir; özet yanlışsa reddedilir; kuru koşu onay istemez', () => {
    expect(() => yazimOnayi({ apply: true, rollback: false })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': 'x' })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: false, rollback: false })).not.toThrow()
  })
  it('başlıktaki onay özeti ve numarası manifestle eşit', () => {
    const baslik = readFileSync(join(dizin, 'ktl244-egri2-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-NO: 856\b/.test(baslik)).toBe(true)
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
  })
})
