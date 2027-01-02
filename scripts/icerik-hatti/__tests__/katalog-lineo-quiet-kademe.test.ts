import { describe, expect, it } from 'vitest'
import { argumanlar, geriAlmaSatirlari, raporDenetle, satirlariKur, sonDenetim, veriOku } from '../katalog-lineo-quiet-kademe.mjs'

const veri = veriOku()
const kimlik = Object.fromEntries(Object.keys(veri.modeller).map((sku, i) => [sku, `id-${i}`]))
const satir = (s: ReturnType<typeof satirlariKur>, sku: string, no: number) => s.find((x: { model_id: string; kademe_no: number }) => x.model_id === kimlik[sku] && x.kademe_no === no)!

describe('katalog-lineo-quiet-kademe (KTL-175)', () => {
  it('19 model: 12 AC × 3 + 7 ES × 4 = 64 satır; AC etiketi Min/Orta/Maks, ES 4 V…10 V; ses nesne, yalnız beklenen kolonlar', () => {
    const s = satirlariKur(veri, kimlik)
    expect(Object.keys(veri.modeller)).toHaveLength(19)
    expect(s).toHaveLength(64)
    expect(s.filter((x: { model_id: string }) => x.model_id === kimlik['VRT-17160']).map((x: { kademe_no: number; etiket_tr: string }) => [x.kademe_no, x.etiket_tr])).toEqual([[1, 'Min'], [2, 'Orta'], [3, 'Maks']])
    expect(s.filter((x: { model_id: string }) => x.model_id === kimlik['VRT-17170']).map((x: { etiket_tr: string }) => x.etiket_tr)).toEqual(['4 V', '6 V', '8 V', '10 V'])
    for (const x of s) {
      expect(Object.keys(x.ses_lw).sort()).toEqual(['emis', 'govde', 'ufleme'])
      expect(Object.keys(x.ses_lp).sort()).toEqual(['emis', 'govde', 'ufleme'])
      expect(x.ses_lp_dba).toBe(Math.max(x.ses_lp.emis, x.ses_lp.ufleme, x.ses_lp.govde))
      expect(x.kaynak.pdf_hash).toMatch(/^[0-9a-f]{64}$/)
    }
  })

  it('en yüksek kademe canlı teknik alanla aynı: 17160 maks 35,3 / 28,4 dB(A), 260 m³/h, 147,1 Pa; 17164 gücü 110 W; 17175 10 V 367,8 Pa', () => {
    const s = satirlariKur(veri, kimlik)
    expect(satir(s, 'VRT-17160', 3)).toMatchObject({ debi_m3h: 260, basinc_pa: 147.1, devir_dk: 2260, guc_w: 27, ses_lp: { emis: 35.3, ufleme: 35.1, govde: 28.4 }, ses_lp_dba: 35.3 })
    expect(satir(s, 'VRT-17164', 3).guc_w).toBe(110)
    expect(satir(s, 'VRT-17175', 4).basinc_pa).toBe(367.8)
    expect(satir(s, 'VRT-17176', 4).ses_lp.emis).toBe(56.5)
  })

  it('T\'li model kardeşiyle aynı basılı satırı paylaşır (17190 = 17160, 17194 = 17164)', () => {
    const s = satirlariKur(veri, kimlik)
    for (const [t, ana] of [['VRT-17190', 'VRT-17160'], ['VRT-17193', 'VRT-17163'], ['VRT-17194', 'VRT-17164']]) {
      for (const n of [1, 2, 3]) {
        const { model_id: _a, kaynak: _b, ...a } = satir(s, t, n)
        const { model_id: _c, kaynak: _d, ...b } = satir(s, ana, n)
        expect(a).toEqual(b)
      }
    }
  })

  it('hız arttıkça azalmayan değerler: tutarsız hücre yazılmaz, bu pakette kaynak hatası yok', () => {
    const s = satirlariKur(veri, kimlik)
    expect(veri.kaynakHatalari).toEqual([])
    for (const sku of Object.keys(veri.modeller)) {
      const k = [1, 2, 3, 4].map((n) => s.find((x: { model_id: string; kademe_no: number }) => x.model_id === kimlik[sku] && x.kademe_no === n)).filter(Boolean)
      for (const a of ['devir_dk', 'debi_m3h', 'basinc_pa', 'guc_w']) for (let i = 1; i < k.length; i++) expect(k[i][a]).toBeGreaterThanOrEqual(k[i - 1][a])
    }
  })

  it('canlıda olmayan model pakete girmez', () => {
    expect(() => satirlariKur(veri, { 'VRT-17160': 'x' })).toThrow(/canlıda olmayan model/)
  })

  it('kuru koşu raporu: 0 hata, silme yok, beklenen satır sayısı, fazla ekleme ve hedef dışı kolon reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 64, ekle: 45, guncelle: 19, degismez: 0, hata: 0, sil: 0 }, satirlar: [] }
    expect(raporDenetle(iyi, 64, 19)).toEqual([])
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, toplam: 63 } }, 64, 19)[0]).toMatch(/satır sayısı/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 1 } }, 64, 19)[0]).toMatch(/siliniyor/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, ekle: 46 } }, 64, 19)[0]).toMatch(/ekleniyor/)
    expect(raporDenetle({ ...iyi, satirlar: [{ sira: 1, fark: { slug_tr: {} } }] }, 64, 19)[0]).toMatch(/hedef dışı/)
  })

  it('canlıdaki tek eğri (kademe_no 1) en yüksek hıza aittir: son satıra taşınır; eğrisiz modele dokunulmaz', () => {
    const mevcut = [{ model_id: 'id-0', kademe_no: 1, egri_pq: [[0, 300], [260, 0]], egri_pw: null, basinc_turu: null, kalite: null, kaynak: { tur: 'kitapcik_grafik', ref: 's.18' } }]
    const s = satirlariKur(veri, kimlik, mevcut)
    const a = (m: string, no: number) => s.find((x: { model_id: string; kademe_no: number }) => x.model_id === m && x.kademe_no === no)!
    expect(a('id-0', 1).egri_pq).toBeNull()
    expect(a('id-0', 3).egri_pq).toEqual([[0, 300], [260, 0]])
    expect(a('id-0', 3).kaynak.egri_kaynak).toEqual({ tur: 'kitapcik_grafik', ref: 's.18' })
    expect('egri_pq' in a('id-1', 1)).toBe(false)
  })

  it('geri alma: var olan satır yedekteki değere, yeni satır arşive', () => {
    const hedef = satirlariKur(veri, kimlik)
    const yedek = [{ model_id: 'id-0', kademe_no: 1, etiket_tr: null, guc_w: null, ses_lp: null, kaynak: 'eski', durum: 'yayinda' }]
    const g = geriAlmaSatirlari(hedef, yedek)
    expect(g).toHaveLength(64)
    expect(g.find((x: { model_id: string; kademe_no: number }) => x.model_id === 'id-0' && x.kademe_no === 1)).toMatchObject({ guc_w: null, kaynak: 'eski' })
    expect(g.find((x: { model_id: string; kademe_no: number }) => x.model_id === 'id-0' && x.kademe_no === 2)).toMatchObject({ durum: 'arsiv' })
  })

  it('son denetim ve argümanlar', () => {
    const hedef = [{ model_id: 'a', kademe_no: 1, guc_w: 5, durum: 'yayinda' }]
    const once = [{ model_id: 'a', kademe_no: 1, guc_w: null, durum: 'yayinda' }, { model_id: 'b', kademe_no: 1, guc_w: 1, durum: 'yayinda' }]
    expect(sonDenetim(once, [{ model_id: 'a', kademe_no: 1, guc_w: 5, durum: 'yayinda' }, once[1]], hedef)).toEqual([])
    expect(sonDenetim(once, [once[0], once[1]], hedef)[0]).toMatch(/guc_w/)
    // jsonb anahtar sırası farklı gelse de eşit değer "istenen değerde değil" sayılmaz (22 Aralık yazımı)
    const jh = [{ model_id: 'a', kademe_no: 1, guc_w: 5, egri_pq: { b: 2, aa: 1 } }]
    const jo = [{ model_id: 'a', kademe_no: 1, guc_w: null, egri_pq: null }]
    expect(sonDenetim(jo, [{ model_id: 'a', kademe_no: 1, guc_w: 5, egri_pq: { aa: 1, b: 2 } }], jh)).toEqual([])
    expect(() => argumanlar(['--yaa'])).toThrow(/bilinmeyen/)
    expect(argumanlar(['--kiraci', 'k', '--yaz'])).toEqual({ yaz: true, kiraci: 'k' })
  })
})
