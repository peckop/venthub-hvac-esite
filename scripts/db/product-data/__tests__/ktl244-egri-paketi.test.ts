/**
 * ktl244 eğri paketi (egri_pq): manifest tutarlılığı, OPS eşik kuralı, satır kurulumu (yalnız egri_pq değişir), çelişki, geri alma, yazım onayı kapısı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { KOLONLAR, egriBicimiHatalari, geriHedefi, manifestIhlalleri, satirlariKur, sinamaKarari } from '../ktl244-egri-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl244-egri-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl244-egri-manifest.json'), 'utf8'))
const kimlik = Object.fromEntries(Object.keys(manifest.modeller).map((s, i) => [s, `id-${i}`]))
const kopya = () => JSON.parse(JSON.stringify(manifest))
const ilkSku = Object.keys(manifest.modeller)[0]
const ilkNo = Object.keys(manifest.modeller[ilkSku].kademeler)[0]

describe('sınama kuralı (OPS eşiği)', () => {
  const pq = (qSon: number, p0: number) => Array.from({ length: 9 }, (_, i) => [i === 0 ? 0 : (qSon * i) / 8, p0 * (1 - i / 9)])
  it('debi ve basınç ≤%2 geçer', () => expect(sinamaKarari(pq(100, 50), 101, 50.5)).toBe('gecti'))
  it('%2-5 arası yalnız basınç farkı ≤5 Pa ise okuma payıyla geçer', () => {
    expect(sinamaKarari(pq(100, 50), 104, 50 + 2)).toBe('gecti-okuma-payi')
    expect(sinamaKarari(pq(100, 200), 104, 200 + 8)).toBe('kaldi')
  })
  it('%5 üstü kalır, tablo değeri yoksa ölçülemez', () => {
    expect(sinamaKarari(pq(100, 50), 120, 50)).toBe('kaldi')
    expect(sinamaKarari(pq(100, 50), null, 50)).toBe('olcemedi')
  })
})

describe('manifest', () => {
  it('temiz: 30 model, 61 kademe, 5 kaynak; her kaynakta tablo ve grafik sayfası', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller)).toHaveLength(30)
    expect(manifest.beklenen_satir).toBe(61)
    expect(Object.keys(manifest.kaynaklar).sort()).toEqual(['lineo', 'lineo-es', 'lineo-quiet', 'lineo-quiet-es', 'vort-commercial-in-line-circular'])
  })
  it('OPS grafikten-okunacaklar listesi pakette yok', () => {
    for (const s of ['VRT-17158', 'VRT-17181', 'VRT-16153', 'VRT-16155', 'VRT-17168', 'VRT-17179']) expect(manifest.modeller[s]).toBeUndefined()
  })
  it('güç eğrisi pakette yok (yalnız pq)', () => {
    for (const m of Object.values(manifest.modeller) as { kademeler: Record<string, Record<string, unknown>> }[]) for (const k of Object.values(m.kademeler)) expect('pw' in k).toBe(false)
  })
  it('sınamadan geçmeyen eğri, kayıtlı sonucu tutmayan eğri, kısa eğri, tanımsız kaynak ihlaldir', () => {
    const a = kopya()
    a.modeller[ilkSku].kademeler[ilkNo].tablo_debi_m3h *= 2
    expect(manifestIhlalleri(a).join()).toMatch(/sınamasından geçmiyor/)
    const b = kopya()
    b.modeller[ilkSku].kademeler[ilkNo].sinama = b.modeller[ilkSku].kademeler[ilkNo].sinama === 'gecti' ? 'gecti-okuma-payi' : 'gecti'
    expect(manifestIhlalleri(b).join()).toMatch(/kayıtlı sınama/)
    const c = kopya()
    c.modeller[ilkSku].kademeler[ilkNo].pq = c.modeller[ilkSku].kademeler[ilkNo].pq.slice(0, 3)
    expect(manifestIhlalleri(c).join()).toMatch(/en az 8 nokta/)
    const d = kopya()
    d.modeller[ilkSku].kaynak = 'yok'
    expect(manifestIhlalleri(d).join()).toMatch(/tanımsız/)
    const e = kopya()
    e.beklenen_satir = 60
    expect(manifestIhlalleri(e).join()).toMatch(/beklenen_satir/)
  })
  it('eğri biçimi: q sıfırdan başlar ve artar', () => {
    expect(egriBicimiHatalari(manifest.modeller[ilkSku].kademeler[ilkNo].pq)).toEqual([])
    expect(egriBicimiHatalari([[1, 5], ...Array.from({ length: 8 }, (_, i) => [i + 2, 4])]).join()).toMatch(/q=0/)
  })
})

describe('satır kurulumu', () => {
  const canli = (sku: string, no: number, egri: unknown) => {
    const k = manifest.modeller[sku].kademeler[String(no)]
    return { model_id: kimlik[sku], kademe_no: no, debi_m3h: String(k.tablo_debi_m3h), basinc_pa: String(k.tablo_basinc_pa), guc_w: 10, devir_dk: 900, etiket_tr: 'x', etiket_en: 'y', egri_pq: egri, egri_pw: null, kaynak: { s: 1 }, durum: 'yayinda' }
  }
  const tumu = (egri: (sku: string, no: number) => unknown) => Object.entries(manifest.modeller).flatMap(([sku, m]) => Object.keys((m as { kademeler: object }).kademeler).map((no) => canli(sku, Number(no), egri(sku, Number(no)))))
  it('boş egri_pq satırları girer; diğer kolonlar aynen taşınır', () => {
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, tumu(() => null)) as { satirlar: Record<string, unknown>[]; celiski: string[] }
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(61)
    expect(satirlar[0].guc_w).toBe(10)
    expect(satirlar[0].egri_pw).toBeNull()
    for (const k of KOLONLAR) expect(k in satirlar[0]).toBe(true)
  })
  it('canlıda zaten aynı eğri varsa satır girmez; farklıysa çelişkidir', () => {
    const ayni = satirlariKur(manifest, kimlik, tumu((s, n) => manifest.modeller[s].kademeler[String(n)].pq))
    expect(ayni.satirlar).toHaveLength(0)
    expect(ayni.celiski).toEqual([])
    const farkli = satirlariKur(manifest, kimlik, tumu(() => [[0, 1], [1, 0]]))
    expect(farkli.satirlar).toHaveLength(0)
    expect(farkli.celiski.length).toBe(61)
  })
  it('canlı tablo değeri sınamadan farklıysa çelişkidir (sınama bayat)', () => {
    const mevcut = tumu(() => null)
    mevcut[0].debi_m3h = '9999'
    const { celiski } = satirlariKur(manifest, kimlik, mevcut)
    expect(celiski.join()).toMatch(/tablo değişmiş/)
  })
  it('kademe satırı canlıda yoksa çelişkidir', () => {
    const { celiski } = satirlariKur(manifest, kimlik, tumu(() => null).slice(1))
    expect(celiski.join()).toMatch(/canlıda yok/)
  })
  it('geri alma: egri_pq yazım öncesi değere (boş) döner; yedekte eksik satır bildirilir', () => {
    const once = tumu(() => null)
    const g = geriHedefi(manifest, kimlik, once)
    expect(g.eksik).toEqual([])
    expect(g.satirlar).toHaveLength(61)
    expect((g.satirlar as Record<string, unknown>[]).every((s) => s.egri_pq === null)).toBe(true)
    expect(geriHedefi(manifest, kimlik, once.slice(1)).eksik).toHaveLength(1)
  })
})

describe('yazım onayı kapısı', () => {
  it('betik başlığındaki OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özetiyle aynı', () => {
    const kaynak = readFileSync(join(dizin, 'ktl244-egri-yaz.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('855')
    expect(manifest.onay_karti).toBe('OPS-855')
  })
  it('--apply özetsiz durur; argümanlar doğrulanır', () => {
    expect(() => (yazimOnayi as (...a: unknown[]) => void)({ apply: true, rollback: false }, {}, undefined)).toThrow()
    expect(() => argumanlar(['--rollback'])).toThrow(/--yedek/)
  })
})
