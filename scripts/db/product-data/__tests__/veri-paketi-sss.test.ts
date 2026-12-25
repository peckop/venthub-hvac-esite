// KTL-313: genel veri paketi yazıcısına katalog_kategori_sss KÜMESİ desteği (kategori başına sil-yaz). Ağa çıkmaz (sahte fetch).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { calis, sssIcerikIhlalleri } from '../veri-paketi-yaz.mjs'
import { paketIhlalleri } from '../veri-paketi-kurallar.mjs'
import { sssGeriAlKarari, sssGeriAlSatirlari, sssIhlalleri, sssKarari, sssKumeEsit, sssParcala, sssRpcDenetle, sssRpcSatirlari, sssYedekIhlalleri } from '../veri-paketi-sss.mjs'

type Kol = Record<string, unknown>
const satir = (sira: number, ek: Kol = {}) => ({ sira, soru_tr: `Soru ${sira}?`, soru_en: `Question ${sira}?`, cevap_tr: `Cevap ${sira}.`, cevap_en: `Answer ${sira}.`, durum: 'yayinda', kaynak: 'prototip grup-sss.json (acid-resistant-fans)', ...ek })
const ESKI = () => [satir(0), satir(1), satir(2)]
// yeni: 2. soru kaldırıldı, 0 ile 1 yer değiştirdi (sıra), 1. metin güncellendi
const YENI = () => [satir(0, { soru_tr: 'Soru 1?', soru_en: 'Question 1?', cevap_tr: 'Cevap 1.', cevap_en: 'Answer 1.' }), satir(1, { soru_tr: 'Soru 0?', soru_en: 'Question 0?', cevap_tr: 'Cevap 0 (yeni).', cevap_en: 'Answer 0 (new).' })]
const kume = (ek: Kol = {}) => ({ kod: 'acid-resistant-fans', beklenen_eski: ESKI(), yeni: YENI(), alinti: 'grup-sss.json acid-resistant-fans 2 soru', ...ek })
const paket = (kumeler: unknown[] = [kume()], ek: Kol = {}) => ({
  paket: 'deneme-sss', onay_no: '1', kiraci: 'd3b07384-d113-495f-a558-8c38634e0000', kaynak_dosyalar: [], kaynak_dosyasiz_gerekce: 'deneme',
  alan_kurallari: {}, beklenen_sayim: { 'katalog_kategori_sss.(kume)': kumeler.length }, beklenen_hedef: kumeler.length,
  satirlar: [], sss_kume_tavani: kumeler.length, sss_kumeler: kumeler, ...ek,
})
const ihlal = (p: unknown) => paketIhlalleri(p as never).join(' | ')

describe('KTL-313: paket kuralları (sss_kumeler)', () => {
  it('geçerli küme ihlalsiz; yalnız SSS kümesi olan paket "boş" sayılmaz', () => {
    expect(ihlal(paket())).toBe('')
  })
  it('tavan, onaylı sayım ve hedef sayısı kategori sayısıdır', () => {
    expect(ihlal(paket([kume()], { sss_kume_tavani: 2 }))).toMatch(/sss_kume_tavani 2, sss_kumeler 1/)
    expect(ihlal(paket([kume()], { beklenen_sayim: { 'katalog_kategori_sss.(kume)': 4 } }))).toMatch(/\(kume\)\): 1 değer, onaylı sayım 4|kume\): 1 değer, onaylı sayım 4/)
    expect(ihlal(paket([kume()], { beklenen_hedef: 7 }))).toMatch(/hedef .* sayısı 1, onaylı 7/)
  })
  it('aynı kategori iki kez, geçersiz kod, boş yeni küme, değişiklik yok, alıntı yok reddedilir', () => {
    expect(ihlal(paket([kume(), kume()]))).toMatch(/kategori iki kez/)
    expect(ihlal(paket([kume({ kod: 'Geçersiz kod' })]))).toMatch(/kategori kodu geçersiz/)
    expect(ihlal(paket([kume({ yeni: [] })]))).toMatch(/boş küme yazılamaz/)
    expect(ihlal(paket([kume({ yeni: ESKI() })]))).toMatch(/değişiklik yok/)
    expect(ihlal(paket([kume({ alinti: '' })]))).toMatch(/alıntı/)
  })
  it('yeni satır: iki dil dolu, durum yayinda, kaynak, kırpılmış metin, sıra tekrarı, tavan', () => {
    expect(ihlal(paket([kume({ yeni: [satir(0, { cevap_en: '' })] })]))).toMatch(/cevap_en boş/)
    expect(ihlal(paket([kume({ yeni: [satir(0, { durum: 'taslak' })] })]))).toMatch(/durumu yayinda olmalı/)
    expect(ihlal(paket([kume({ yeni: [satir(0, { kaynak: 'x' })] })]))).toMatch(/kaynak/)
    expect(ihlal(paket([kume({ yeni: [satir(0, { soru_tr: ' Soru? ' })] })]))).toMatch(/kırpılmış/)
    expect(ihlal(paket([kume({ yeni: [satir(0), satir(0, { soru_tr: 'Başka?' })] })]))).toMatch(/sira 0 iki kez/)
    expect(ihlal(paket([kume({ yeni: Array.from({ length: 51 }, (_, i) => satir(i)) })]))).toMatch(/en çok 50/)
  })
  it('bilinmeyen kolon (id, tenant_id) reddedilir', () => {
    expect(ihlal(paket([kume({ yeni: [{ ...satir(0), tenant_id: 'x' }] })]))).toMatch(/yazılamaz kolon: tenant_id/)
  })
  it('sağlık beyanı sözcüğü yeni metinde yazıcıda reddedilir (kurallar dosyasında değil: onay kapısı zinciri büyümesin)', () => {
    expect(sssIcerikIhlalleri(paket() as never)).toEqual([])
    const kirli = paket([kume({ yeni: [satir(0, { cevap_tr: 'Fan virüs ve bakteri üretmez.' })] })])
    expect(sssIcerikIhlalleri(kirli as never).join('|')).toMatch(/acid-resistant-fans\.yeni\[0\]\.cevap_tr: sağlık beyanı/)
  })
  it('eski küme boş olabilir (kategoride hiç soru yoktu)', () => {
    expect(sssIhlalleri(paket([kume({ beklenen_eski: [] })]) as never)).toEqual([])
  })
})

describe('KTL-313: küme kararı, geri alma, dilimleme', () => {
  const k = kume() as never
  it('sssKarari: kategori yok, zaten yeni, yazılacak (eskiyle birebir), eski farklı', () => {
    expect(sssKarari(null, k).durum).toBe('kategori-yok')
    expect(sssKarari(YENI(), k).durum).toBe('zaten-yeni')
    expect(sssKarari(ESKI(), k).durum).toBe('yazilacak')
    expect(sssKarari([...ESKI(), satir(3)], k).durum).toBe('sss-eski-farkli')
    expect(sssKarari([satir(0), satir(1), satir(2, { cevap_tr: 'Başka.' })], k).durum).toBe('sss-eski-farkli')
    expect(sssKarari([], k).durum).toBe('sss-eski-farkli')
  })
  it('küme eşitliği sıradan bağımsız, null ve eksik kaynak eşit sayılır', () => {
    expect(sssKumeEsit([satir(1), satir(0)], [satir(0), satir(1)])).toBe(true)
    expect(sssKumeEsit([satir(0, { kaynak: null })], [{ ...satir(0), kaynak: undefined }])).toBe(true)
    expect(sssKumeEsit([satir(0)], [satir(0, { sira: 1 })])).toBe(false)
  })
  it('geri alma: canlı küme yazılan kümeyle aynıysa eski küme PAKETTEN; değişmişse atla; eski boşsa yeni satırlar arsiv', () => {
    expect(sssGeriAlKarari(YENI(), k).durum).toBe('geri')
    expect(sssGeriAlKarari([...YENI(), satir(5)], k).durum).toBe('atla')
    expect(sssGeriAlKarari(null, k).durum).toBe('atla')
    expect(sssGeriAlSatirlari(k, 'K1')).toEqual(ESKI().map((s) => ({ kategori_id: 'K1', ...s })))
    const bos = sssGeriAlSatirlari(kume({ beklenen_eski: [] }) as never, 'K1')
    expect(bos).toHaveLength(2)
    expect(bos.every((s: Kol) => s.durum === 'arsiv')).toBe(true)
  })
  it('dilimleme: kategori hiçbir dilimde bölünmez; tavandan büyük kategori hata', () => {
    const k1 = Array.from({ length: 30 }, (_, i) => ({ kategori_id: 'A', sira: i }))
    const k2 = Array.from({ length: 30 }, (_, i) => ({ kategori_id: 'B', sira: i }))
    const k3 = Array.from({ length: 5 }, (_, i) => ({ kategori_id: 'C', sira: i }))
    const p = sssParcala([...k1, ...k2, ...k3])
    expect(p.map((x) => x.length)).toEqual([30, 35])
    expect(p[0].every((x) => x.kategori_id === 'A')).toBe(true)
    expect(() => sssParcala(Array.from({ length: 51 }, (_, i) => ({ kategori_id: 'Z', sira: i })))).toThrow(/bölünmez/)
  })
  it('sssRpcDenetle: ekleme = yeni satır, silme = eski küme, güncelleme/atlanan 0, silinecek kategori listesi birebir', () => {
    const bek = { toplam: 2, sil: 3, silinecek: new Map([['K1', 3]]) }
    const iyi = { ok: true, ozet: { toplam: 2, ekle: 2, sil: 3, guncelle: 0, hata: 0 }, silinecek_kategoriler: [{ kategori_id: 'K1', mevcut: 3 }] }
    expect(sssRpcDenetle(iyi as never, bek)).toEqual([])
    expect(sssRpcDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 4 } } as never, bek).join('|')).toMatch(/4 satır siliniyor, beklenen eski küme 3/)
    expect(sssRpcDenetle({ ...iyi, ozet: { ...iyi.ozet, ekle: 1 } } as never, bek).join('|')).toMatch(/1 satır ekleniyor/)
    expect(sssRpcDenetle({ ...iyi, ozet: { ...iyi.ozet, guncelle: 1 } } as never, bek).join('|')).toMatch(/güncelleniyor/)
    expect(sssRpcDenetle({ ...iyi, silinecek_kategoriler: [{ kategori_id: 'K1', mevcut: 2 }] } as never, bek).join('|')).toMatch(/silinecek 2, beklenen 3/)
    expect(sssRpcDenetle({ ...iyi, silinecek_kategoriler: [...iyi.silinecek_kategoriler, { kategori_id: 'K9', mevcut: 1 }] } as never, bek).join('|')).toMatch(/pakette olmayan kategori/)
    expect(sssRpcDenetle({ ...iyi, ok: false } as never, bek).join('|')).toMatch(/rapor başarısız/)
  })
  it('sssRpcSatirlari: kategori_id + 7 kolon; kimlik/tenant gitmez', () => {
    expect(Object.keys(sssRpcSatirlari(k, 'K1')[0]).sort()).toEqual(['cevap_en', 'cevap_tr', 'durum', 'kategori_id', 'kaynak', 'sira', 'soru_en', 'soru_tr'])
  })
  it('yedek paketle bağlanır: bilinmeyen kategori, iki kez, eski/yeni küme farkı reddedilir', () => {
    const p = paket() as never
    const y = (ek: Kol = {}) => ({ sss: [{ kod: 'acid-resistant-fans', eski: ESKI(), yeni: YENI(), ...ek }] })
    expect(sssYedekIhlalleri(y(), p)).toEqual([])
    expect(sssYedekIhlalleri(y({ kod: 'baska' }), p).join('|')).toMatch(/pakette yok/)
    expect(sssYedekIhlalleri({ sss: [...y().sss, ...y().sss] }, p).join('|')).toMatch(/iki kez/)
    expect(sssYedekIhlalleri(y({ eski: [satir(0)] }), p).join('|')).toMatch(/eski kümesi/)
    expect(sssYedekIhlalleri(y({ yeni: [satir(9)] }), p).join('|')).toMatch(/yeni kümesi/)
  })
})

describe('KTL-313: yazıcı bağlantısı (calis, sahte ağ, kuru koşu)', () => {
  const kos = async (canli: Kol[], kategoriler: Kol[] = [{ id: 'K1', kod: 'acid-resistant-fans' }], rpcDegis: Kol = {}, p = paket()) => {
    const rpc: { p_satirlar: Kol[]; p_kuru_kosu: boolean; p_tablo: string }[] = []
    vi.stubEnv('SUPABASE_URL', 'http://sahte.test')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'x')
    vi.stubGlobal('fetch', async (u: string, o: { body?: string } = {}) => {
      const yanit = (g: unknown) => ({ ok: true, status: 200, json: async () => g })
      if (String(u).includes('/rest/v1/katalog_kategori?')) return yanit(kategoriler)
      if (String(u).includes('/rest/v1/katalog_kategori_sss?')) { const id = /kategori_id=eq\.([^&]+)/.exec(String(u))?.[1]; return yanit(canli.filter((c) => c.kategori_id === id)) }
      if (String(u).includes('/rest/v1/rpc/katalog_yukle')) {
        const b = JSON.parse(o.body ?? '{}') as { p_satirlar: Kol[]; p_kuru_kosu: boolean; p_tablo: string }
        rpc.push(b)
        const ids = [...new Set(b.p_satirlar.map((x) => x.kategori_id as string))]
        const mevcut = ids.map((id) => ({ kategori_id: id, mevcut: canli.filter((c) => c.kategori_id === id).length })).filter((x) => x.mevcut)
        return yanit({ ok: true, ozet: { toplam: b.p_satirlar.length, ekle: b.p_satirlar.length, sil: mevcut.reduce((t, x) => t + x.mevcut, 0), guncelle: 0, hata: 0, ...rpcDegis }, silinecek_kategoriler: mevcut, satirlar: b.p_satirlar.map((_, i) => ({ sira: i })) })
      }
      throw new Error(`beklenmeyen istek ${u}`)
    })
    const cikti = mkdtempSync(join(tmpdir(), 'ktl313-'))
    const yol = join(cikti, 'p.json')
    writeFileSync(yol, JSON.stringify(p))
    const sessiz = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    try { return { kod: await calis({ cikti, paket: 'deneme-sss' } as never, p as never, yol), rpc } } finally { sessiz.mockRestore(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() }
  }
  const canliEski = () => ESKI().map((s) => ({ kategori_id: 'K1', ...s }))
  it('canlı küme beklenen eskiyle birebir: kuru koşu temiz; RPC yalnız kuru koşu, tek dilim, kategori_id + yeni satırlar', async () => {
    const r = await kos(canliEski())
    expect(r.kod).toBe(0)
    expect(r.rpc).toHaveLength(1)
    expect(r.rpc[0].p_kuru_kosu).toBe(true)
    expect(r.rpc[0].p_tablo).toBe('katalog_kategori_sss')
    expect(r.rpc[0].p_satirlar).toHaveLength(2)
    expect(r.rpc[0].p_satirlar[0].kategori_id).toBe('K1')
  })
  it('canlı küme beklenenden farklı (başka metin, fazla satır): çıkış 3, RPC çağrılmaz', async () => {
    const farkliMetin = canliEski()
    farkliMetin[1] = { ...farkliMetin[1], cevap_tr: 'Başkası değiştirmiş.' }
    for (const c of [farkliMetin, [...canliEski(), { kategori_id: 'K1', ...satir(3) }], []]) {
      const r = await kos(c)
      expect(r.kod).toBe(3)
      expect(r.rpc).toHaveLength(0)
    }
  })
  it('kategori canlıda yok: çıkış 3, RPC çağrılmaz', async () => {
    const r = await kos([], [])
    expect(r.kod).toBe(3)
    expect(r.rpc).toHaveLength(0)
  })
  it('canlı küme zaten yeni: yazılacak satır yok, çıkış 0, RPC çağrılmaz', async () => {
    const r = await kos(YENI().map((s) => ({ kategori_id: 'K1', ...s })))
    expect(r.kod).toBe(0)
    expect(r.rpc).toHaveLength(0)
  })
  it('RPC beklenenden fazla silmeyi ya da güncellemeyi bildirirse kuru koşu reddedilir', async () => {
    expect((await kos(canliEski(), undefined, { sil: 9 })).kod).toBe(3)
    expect((await kos(canliEski(), undefined, { guncelle: 1 })).kod).toBe(3)
    expect((await kos(canliEski(), undefined, { ekle: 5 })).kod).toBe(3)
  })
  it('birden çok kategori 50 satırı aşınca dilimlenir ve kategori bölünmez', async () => {
    const eskiA = Array.from({ length: 30 }, (_, i) => satir(i))
    const yeniA = [...eskiA.slice(1), satir(40)]
    const eskiB = Array.from({ length: 30 }, (_, i) => satir(i, { soru_tr: `B${i}?` }))
    const yeniB = eskiB.slice(1)
    const p = paket([kume({ kod: 'a', beklenen_eski: eskiA, yeni: yeniA }), kume({ kod: 'b', beklenen_eski: eskiB, yeni: yeniB })])
    const canli = [...eskiA.map((s) => ({ kategori_id: 'KA', ...s })), ...eskiB.map((s) => ({ kategori_id: 'KB', ...s }))]
    const r = await kos(canli, [{ id: 'KA', kod: 'a' }, { id: 'KB', kod: 'b' }], {}, p)
    expect(r.kod).toBe(0)
    expect(r.rpc.every((x) => x.p_kuru_kosu)).toBe(true)
    // 29 + 29 satır tek dilime sığmaz: iki dilim, her dilimde tek kategori
    expect(r.rpc).toHaveLength(2)
    for (const d of r.rpc) expect(new Set(d.p_satirlar.map((x) => x.kategori_id)).size).toBe(1)
  })
})
