// KTL-310: genel veri paketi yazıcısına yalnız katalog_model_kademe için "satır yoksa ekle". Ağa çıkmaz (sahte fetch).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { calis } from '../veri-paketi-yaz.mjs'
import { modelDegeriKapisi, paketIhlalleri, rpcDenetle, yeniSatirGeriAl, yeniSatirIhlalleri, yeniSatirKarari } from '../veri-paketi-kurallar.mjs'

type Kol = Record<string, unknown>
const KAYNAK = { ref: 'Prototip lineo-ses-kademe.json (Vortice LINEO kataloğu Mayıs 2026, Lp 3 m)', tur: 'prototip' }
const T = 'katalog_model_kademe'
const yeni = (anahtar: string, kol: Kol = {}) => ({ tablo: T, anahtar, alinti: 'lp: [29.4, 37.9]', kolonlar: { etiket_tr: 'en düşük hız', etiket_en: 'minimum speed', ses_lp_dba: 29.4, ses_lp_mesafe_m: 3, kaynak: KAYNAK, ...kol } })
const IKI = () => [yeni('VRT-17184#1'), yeni('VRT-17184#2', { etiket_tr: 'en yüksek hız', etiket_en: 'maximum speed', ses_lp_dba: 37.9 })]
const paket = (yeniSatirlar: unknown[] = IKI(), ek: Kol = {}) => ({
  paket: 'deneme-satir-ekle', onay_no: '1', kiraci: 'd3b07384-d113-495f-a558-8c38634e0000', kaynak_dosyalar: [], kaynak_dosyasiz_gerekce: 'deneme',
  alan_kurallari: {}, beklenen_sayim: { [`${T}.(yeni_satir)`]: yeniSatirlar.length }, beklenen_hedef: yeniSatirlar.length,
  satirlar: [], yeni_satir_tavani: yeniSatirlar.length, yeni_satirlar: yeniSatirlar, ...ek,
})
const ihlal = (p: unknown) => paketIhlalleri(p as never).join(' | ')

describe('KTL-310: paket kuralları (yeni_satirlar)', () => {
  it('geçerli iki kademe ihlalsiz; yalnız satır ekleyen paket "boş" sayılmaz', () => {
    expect(ihlal(paket())).toBe('')
  })
  it('tavan paketin bildirdiği satır sayısıdır; onaylı sayım ve hedef sayısı yeni satırları da sayar', () => {
    expect(ihlal(paket(IKI(), { yeni_satir_tavani: 3 }))).toMatch(/yeni_satir_tavani 3, yeni_satirlar 2/)
    expect(ihlal(paket(IKI(), { beklenen_sayim: { [`${T}.(yeni_satir)`]: 5 } }))).toMatch(/yeni_satir\): 2 değer, onaylı sayım 5/)
    expect(ihlal(paket(IKI(), { beklenen_hedef: 9 }))).toMatch(/hedef .* sayısı 2, onaylı 9/)
  })
  it('yalnız katalog_model_kademe: başka tabloya satır eklenemez', () => {
    expect(yeniSatirIhlalleri(paket([{ ...yeni('VRT-17184#1'), tablo: 'katalog_model' }]) as never).join('|')).toMatch(/yalnız katalog_model_kademe/)
  })
  it('aynı model+kademe iki kez, aynı anahtar hem hücre hem satır, aynı tabloda hücre doldurma ile karışım reddedilir', () => {
    expect(ihlal(paket([yeni('VRT-17184#1'), yeni('VRT-17184#1', { ses_lp_dba: 30 })]))).toMatch(/iki kez/)
    const karisik = paket(IKI(), { satirlar: [{ tablo: T, anahtar: 'VRT-17143#1', hucre: 'guc_w', yeni: 5, beklenen_eski: null, kaynak: 'Lineo Range s.28', alinti: '5' }] })
    expect(ihlal(karisik)).toMatch(/aynı pakette olamaz/)
  })
  it('izinli olmayan kolon (egri_pq, durum, tenant_id), eksik etiket/kaynak/alıntı reddedilir', () => {
    expect(ihlal(paket([yeni('VRT-17184#1', { egri_pq: [[1, 2]] })]))).toMatch(/yazılamaz kolon: egri_pq/)
    expect(ihlal(paket([yeni('VRT-17184#1', { durum: 'yayinda' })]))).toMatch(/yazılamaz kolon: durum/)
    expect(ihlal(paket([yeni('VRT-17184#1', { etiket_tr: '' })]))).toMatch(/etiket_tr/)
    expect(ihlal(paket([yeni('VRT-17184#1', { kaynak: { ref: 'x', tur: '' } })]))).toMatch(/kaynak/)
    expect(ihlal(paket([{ ...yeni('VRT-17184#1'), alinti: '' }]))).toMatch(/alıntı/)
  })
  it('sayı sınırı ve ondalık: ses 0..200 tek ondalık, mesafe ses olmadan yazılmaz', () => {
    expect(ihlal(paket([yeni('VRT-17184#1', { ses_lp_dba: 29.45 })]))).toMatch(/ondalık/)
    expect(ihlal(paket([yeni('VRT-17184#1', { ses_lp_dba: 250 })]))).toMatch(/aralık/)
    expect(ihlal(paket([yeni('VRT-17184#1', { ses_lp_dba: undefined })]))).toMatch(/ses_lp_mesafe_m ses değeri/)
  })
  it('kademe numaraları 1den aralıksız; hız sırasında azalan ses/güç/debi reddedilir', () => {
    expect(ihlal(paket([yeni('VRT-17184#2')]))).toMatch(/1'den başlayıp aralıksız/)
    expect(ihlal(paket([yeni('VRT-17184#1', { ses_lp_dba: 40 }), yeni('VRT-17184#2', { ses_lp_dba: 30 })]))).toMatch(/ses_lp_dba azalıyor/)
    expect(ihlal(paket([yeni('VRT-17184#1', { debi_m3h: 300 }), yeni('VRT-17184#2', { debi_m3h: 200, ses_lp_dba: 37.9 })]))).toMatch(/debi_m3h azalıyor/)
  })
})

describe('KTL-310: karar işlevleri', () => {
  const model = { id: 'M1', durum: 'yayinda', ses: '37.9' }
  it('yeniSatirKarari: model yok, yayında değil, model kademeli, aynı kademe var, eklenecek', () => {
    expect(yeniSatirKarari(undefined, [], 1).durum).toBe('canlida-yok')
    expect(yeniSatirKarari({ ...model, durum: 'taslak' }, [], 1).durum).toBe('yayinda-degil')
    expect(yeniSatirKarari(model, [{ kademe_no: 1 }], 1).durum).toBe('satir-var')
    expect(yeniSatirKarari(model, [{ kademe_no: 1 }], 2).durum).toBe('model-kademeli')
    expect(yeniSatirKarari(model, [], 1).durum).toBe('eklenecek')
  })
  it('modelDegeriKapisi: en yüksek kademe model değeriyle aynı; yoksa ya da farklıysa model pakete girmez', () => {
    const s = [{ no: 1, kol: { ses_lp_dba: 29.4 } }, { no: 2, kol: { ses_lp_dba: 37.9 } }]
    expect(modelDegeriKapisi(s, '37.9').durum).toBe('tamam')
    expect(modelDegeriKapisi(s, 37.9).durum).toBe('tamam')
    expect(modelDegeriKapisi(s, '38').durum).toBe('model-degeri-farkli')
    expect(modelDegeriKapisi(s, null).durum).toBe('model-degeri-yok')
  })
  it('geri alma yalnız yazılan değerler yerindeyse arşivler; değişmiş, arşivdeki ve olmayan satıra dokunmaz', () => {
    const s = yeni('VRT-17184#1')
    const canli = { etiket_tr: 'en düşük hız', etiket_en: 'minimum speed', ses_lp_dba: '29.4', ses_lp_mesafe_m: '3.0', kaynak: KAYNAK, satir_durum: 'yayinda' }
    expect(yeniSatirGeriAl(canli, s).durum).toBe('geri')
    expect(yeniSatirGeriAl({ ...canli, ses_lp_dba: '30.1' }, s).durum).toBe('atla')
    expect(yeniSatirGeriAl({ ...canli, satir_durum: 'arsiv' }, s).durum).toBe('zaten-arsiv')
    expect(yeniSatirGeriAl(undefined, s).durum).toBe('yok')
  })
  it('rpcDenetle: ekleme yalnız paket bildirdiği sayıda, güncelleme 0; ekleBeklenen yokken ekleme yasak', () => {
    const rapor = (ozet: Kol) => ({ ok: true, ozet: { toplam: 2, ...ozet }, satirlar: [] })
    expect(rpcDenetle(rapor({ ekle: 2 }), 2, { izinli: [], ekleBeklenen: 2 })).toEqual([])
    expect(rpcDenetle(rapor({ ekle: 1, guncelle: 1 }), 2, { izinli: [], ekleBeklenen: 2 }).join('|')).toMatch(/1 satır ekleniyor, paket 2/)
    expect(rpcDenetle(rapor({ ekle: 1, guncelle: 1 }), 2, { izinli: [], ekleBeklenen: 2 }).join('|')).toMatch(/1 satır güncelleniyor/)
    expect(rpcDenetle(rapor({ ekle: 2 }), 2, { izinli: [] }).join('|')).toMatch(/ekleniyor/)
  })
})

describe('KTL-310: yazıcı bağlantısı (calis, sahte ağ, kuru koşu)', () => {
  const kos = async (canliKademe: Kol[], model: Kol = { id: 'M1', sku: 'VRT-17184', durum: 'yayinda', ses: '37.9' }, rpcOzet: Kol = { ekle: 2 }, p = paket()) => {
    const rpc: { p_satirlar: Kol[]; p_kuru_kosu: boolean }[] = []
    vi.stubEnv('SUPABASE_URL', 'http://sahte.test')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'x')
    vi.stubGlobal('fetch', async (u: string, o: { body?: string } = {}) => {
      const yanit = (g: unknown) => ({ ok: true, status: 200, json: async () => g })
      if (String(u).includes('/rest/v1/katalog_model?')) return yanit([model])
      if (String(u).includes('/rest/v1/katalog_model_kademe?')) return yanit(canliKademe)
      if (String(u).includes('/rest/v1/rpc/katalog_yukle')) {
        const b = JSON.parse(o.body ?? '{}') as { p_satirlar: Kol[]; p_kuru_kosu: boolean }
        rpc.push(b)
        return yanit({ ok: true, ozet: { toplam: b.p_satirlar.length, ...rpcOzet }, satirlar: b.p_satirlar.map((x, i) => ({ sira: i, fark: Object.fromEntries(Object.keys(x).map((k) => [k, { eski: null, yeni: x[k] }])) })) })
      }
      throw new Error(`beklenmeyen istek ${u}`)
    })
    const cikti = mkdtempSync(join(tmpdir(), 'ktl310-'))
    const yol = join(cikti, 'p.json')
    writeFileSync(yol, JSON.stringify(p))
    const sessiz = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    try { return { kod: await calis({ cikti, paket: 'deneme-satir-ekle' } as never, p as never, yol), rpc } } finally { sessiz.mockRestore(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() }
  }
  it('model kademesiz: kuru koşu temiz; RPC satırı {model_id, kademe_no, durum yayinda, kolonlar}, yalnız kuru koşu çağrısı', async () => {
    const r = await kos([])
    expect(r.kod).toBe(0)
    expect(r.rpc.every((x) => x.p_kuru_kosu)).toBe(true)
    expect(r.rpc[0].p_satirlar[0]).toEqual({ model_id: 'M1', kademe_no: 1, durum: 'yayinda', etiket_tr: 'en düşük hız', etiket_en: 'minimum speed', ses_lp_dba: 29.4, ses_lp_mesafe_m: 3, kaynak: KAYNAK })
    expect(r.rpc[0].p_satirlar).toHaveLength(2)
  })
  it('aynı model+kademe canlıda var: çıkış 3, RPC çağrılmaz', async () => {
    const r = await kos([{ model_id: 'M1', kademe_no: 1 }])
    expect(r.kod).toBe(3)
    expect(r.rpc).toHaveLength(0)
  })
  it('modelin başka kademesi canlıda var (karışık tablo): çıkış 3', async () => {
    expect((await kos([{ model_id: 'M1', kademe_no: 3 }])).kod).toBe(3)
  })
  it('en yüksek kademe model değeriyle tutmuyor ya da model değeri yok: çıkış 3, RPC çağrılmaz', async () => {
    const farkli = await kos([], { id: 'M1', sku: 'VRT-17184', durum: 'yayinda', ses: '40' })
    expect(farkli.kod).toBe(3)
    expect(farkli.rpc).toHaveLength(0)
    expect((await kos([], { id: 'M1', sku: 'VRT-17184', durum: 'yayinda', ses: null })).kod).toBe(3)
  })
  it('model yayında değil: çıkış 3', async () => {
    expect((await kos([], { id: 'M1', sku: 'VRT-17184', durum: 'taslak', ses: '37.9' })).kod).toBe(3)
  })
  it('RPC güncelleme bildirirse ya da eklenen sayı tutmazsa kuru koşu reddedilir (tavan)', async () => {
    expect((await kos([], undefined, { ekle: 1, guncelle: 1 })).kod).toBe(3)
    expect((await kos([], undefined, { ekle: 3 })).kod).toBe(3)
  })
})
