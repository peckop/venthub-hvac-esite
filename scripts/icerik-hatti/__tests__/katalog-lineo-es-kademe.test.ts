import { describe, expect, it } from 'vitest'
import { argumanlar, geriAlmaSatirlari, raporDenetle, satirlariKur, sonDenetim, veriOku } from '../katalog-lineo-es-kademe.mjs'
import { tanimHedefleri } from '../katalog-vitrin-alanlari.mjs'

const veri = veriOku()
const kimlik = Object.fromEntries(Object.keys(veri.modeller).map((sku, i) => [sku, `id-${i}`]))

describe('katalog-lineo-es-kademe (KTL-168)', () => {
  it('8 model × 4 hız = 32 satır; kademe 1..4, etiket 4 V…10 V, ses nesne, yalnız beklenen kolonlar', () => {
    const s = satirlariKur(veri, kimlik)
    expect(s).toHaveLength(32)
    expect(Object.keys(veri.modeller)).toHaveLength(8)
    expect(s.filter((x) => x.model_id === 'id-0').map((x) => [x.kademe_no, x.etiket_tr])).toEqual([[1, '4 V'], [2, '6 V'], [3, '8 V'], [4, '10 V']])
    for (const x of s) {
      expect(Object.keys(x.ses_lw).sort()).toEqual(['emis', 'govde', 'ufleme'])
      expect(Object.keys(x.ses_lp).sort()).toEqual(['emis', 'govde', 'ufleme'])
      expect(x.ses_lp_dba).toBe(Math.max(x.ses_lp.emis, x.ses_lp.ufleme, x.ses_lp.govde))
      expect(x.durum).toBe('yayinda')
      expect(x.kaynak.pdf_hash).toMatch(/^[0-9a-f]{64}$/)
    }
  })

  it('basılı tablonun kendi içinde tutarsız hücreleri yazılmaz (boş kalır), kaynak hatası listesinde durur', () => {
    const s = satirlariKur(veri, kimlik)
    const sku = (k: string) => kimlik[k]
    const satir = (k: string, no: number) => s.find((x) => x.model_id === sku(k) && x.kademe_no === no)!
    expect('devir_dk' in satir('VRT-17179', 1)).toBe(false)
    expect('debi_m3h' in satir('VRT-17179', 4)).toBe(false)
    expect('devir_dk' in satir('VRT-17168', 2)).toBe(false)
    expect('basinc_pa' in satir('VRT-17183', 1)).toBe(false)
    expect(satir('VRT-17183', 2).basinc_pa).toBe(145.1)
    // Prototip kapağı: VRT-17178 46,6–64 ve VRT-17158 40,2–68,2 dB(A) (kademe başına en yüksek Lp, ilk–son kademe)
    expect([1, 4].map((n) => satir('VRT-17178', n).ses_lp_dba)).toEqual([46.6, 64])
    expect([1, 4].map((n) => satir('VRT-17158', n).ses_lp_dba)).toEqual([40.2, 68.2])
    expect(veri.kaynakHatalari.map((h: { sku: string }) => h.sku).sort()).toEqual(['VRT-17168', 'VRT-17179', 'VRT-17179', 'VRT-17183'])
  })

  it('canlıda olmayan model pakete girmez', () => {
    expect(() => satirlariKur(veri, { 'VRT-17159': 'x' })).toThrow(/canlıda olmayan model/)
  })

  it('kuru koşu raporu: 0 hata, silme yok, beklenen satır sayısı, fazla ekleme ve hedef dışı kolon reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 32, ekle: 25, guncelle: 7, degismez: 0, hata: 0, sil: 0 }, satirlar: [] }
    expect(raporDenetle(iyi, 32, 7)).toEqual([])
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, toplam: 31 } }, 32, 7)[0]).toMatch(/satır sayısı/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 1 } }, 32, 7)[0]).toMatch(/siliniyor/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, ekle: 26 } }, 32, 7)[0]).toMatch(/ekleniyor/)
    expect(raporDenetle({ ...iyi, satirlar: [{ sira: 1, fark: { slug_tr: {} } }] }, 32, 7)[0]).toMatch(/hedef dışı/)
    expect(raporDenetle({ ok: false, ozet: { hata: 1, toplam: 32 }, satirlar: [{ sira: 2, hatalar: ['x'] }] }, 32, 7)[0]).toMatch(/satır 2/)
  })

  it('geri alma: var olan satır yedekteki değere, yeni satır arşive', () => {
    const hedef = satirlariKur(veri, kimlik)
    const yedek = [{ model_id: 'id-0', kademe_no: 1, etiket_tr: null, etiket_en: null, guc_w: null, akim_a: null, devir_dk: null, debi_m3h: null, basinc_pa: null, ses_lp_dba: null, ses_lw: null, ses_lp: null, kaynak: 'eski', durum: 'yayinda' }]
    const g = geriAlmaSatirlari(hedef, yedek)
    expect(g).toHaveLength(32)
    expect(g.find((x: { model_id: string; kademe_no: number }) => x.model_id === 'id-0' && x.kademe_no === 1)).toMatchObject({ guc_w: null, ses_lw: null, kaynak: 'eski', durum: 'yayinda' })
    expect(g.find((x: { model_id: string; kademe_no: number }) => x.model_id === 'id-0' && x.kademe_no === 2)).toEqual({ model_id: 'id-0', kademe_no: 2, kaynak: hedef[1].kaynak, durum: 'arsiv' })
  })

  it('canlıdaki tek eğri (kademe_no 1) en yüksek hıza aittir: 4. satıra taşınır, 1. satırdan silinir, eski kaynağı kaynak.egri_kaynak\'ta kalır', () => {
    const mevcut = [{ model_id: 'id-0', kademe_no: 1, egri_pq: [[0, 300], [370, 0]], egri_pw: null, basinc_turu: null, kalite: null, kaynak: { tur: 'kitapcik_grafik', ref: 's.36' } }]
    const s = satirlariKur(veri, kimlik, mevcut)
    const satir = (m: string, no: number) => s.find((x) => x.model_id === m && x.kademe_no === no)!
    expect(satir('id-0', 1).egri_pq).toBeNull()
    expect(satir('id-0', 4).egri_pq).toEqual([[0, 300], [370, 0]])
    expect(satir('id-0', 4).kaynak.egri_kaynak).toEqual({ tur: 'kitapcik_grafik', ref: 's.36' })
    expect('egri_pq' in satir('id-0', 2)).toBe(false)
    expect('egri_pq' in satir('id-1', 1)).toBe(false) // eğrisi olmayan modelde eğri kolonuna dokunulmaz
  })

  it('yeniden koşuda eğri zaten 4. satırdadır: kaynak olduğu gibi kalır (idempotent)', () => {
    const yerlesik = { model_id: 'id-0', kademe_no: 4, egri_pq: [[0, 300]], kaynak: { tur: 'kitapcik_tablo', egri_kaynak: 'x' } }
    const s = satirlariKur(veri, kimlik, [yerlesik])
    expect(s.find((x) => x.model_id === 'id-0' && x.kademe_no === 4)!.kaynak).toEqual(yerlesik.kaynak)
  })

  it('son denetim: istenmeyen değişiklik ve yazılmamış kolon yakalanır', () => {
    const hedef = [{ model_id: 'a', kademe_no: 1, guc_w: 5, durum: 'yayinda' }]
    const once = [{ model_id: 'a', kademe_no: 1, guc_w: null, durum: 'yayinda' }, { model_id: 'b', kademe_no: 1, guc_w: 1, durum: 'yayinda' }]
    expect(sonDenetim(once, [{ model_id: 'a', kademe_no: 1, guc_w: 5, durum: 'yayinda' }, once[1]], hedef)).toEqual([])
    expect(sonDenetim(once, [once[0], once[1]], hedef)[0]).toMatch(/guc_w/)
    expect(sonDenetim(once, [{ model_id: 'a', kademe_no: 1, guc_w: 5, durum: 'yayinda' }, { ...once[1], guc_w: 2 }], hedef)[0]).toMatch(/beklenmeyen/)
  })

  it('bilinmeyen bayrak ve değersiz bayrak durdurur', () => {
    expect(() => argumanlar(['--yaa'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
    expect(argumanlar(['--kiraci', 'k', '--yaz'])).toEqual({ yaz: true, kiraci: 'k' })
  })
})

describe('kategori tanım hedefleri (KTL-169, GR-27)', () => {
  const grup = {
    konut: { ne: { tr: 'T', en: 'E' } },
    igk: { ne: { tr: 'T2', en: 'E2' } },
    smoke: { ne: { tr: 'yeni', en: 'new' } },
    isitici: { ne: null },
    yarim: { ne: { tr: 'T3', en: null } },
  }
  it('yalnız iki dili de boş ve kaynaklı cümlesi olan kategori yazılır; dolu tanım çatışma olarak döner; kaynaksız atlanır', () => {
    const mevcut = [
      { kod: 'konut', aciklama_tr: null, aciklama_en: '' },
      { kod: 'igk', aciklama_tr: '  ', aciklama_en: null },
      { kod: 'smoke', aciklama_tr: 'eski', aciklama_en: 'old' },
      { kod: 'isitici', aciklama_tr: null, aciklama_en: null },
      { kod: 'yarim', aciklama_tr: null, aciklama_en: null },
      { kod: 'jet-fans', aciklama_tr: null, aciklama_en: null },
    ]
    const { hedef, catisma } = tanimHedefleri(mevcut, grup)
    expect(hedef).toEqual([{ kod: 'konut', aciklama_tr: 'T', aciklama_en: 'E' }, { kod: 'igk', aciklama_tr: 'T2', aciklama_en: 'E2' }])
    expect(catisma.map((c: { kod: string }) => c.kod)).toEqual(['smoke'])
  })
  it('aynı cümle zaten canlıdaysa çatışma sayılmaz ve yazılmaz', () => {
    expect(tanimHedefleri([{ kod: 'konut', aciklama_tr: 'T', aciklama_en: 'E' }], grup)).toEqual({ hedef: [], catisma: [] })
  })
})
