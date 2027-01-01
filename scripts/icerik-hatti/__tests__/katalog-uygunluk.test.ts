import { describe, expect, it } from 'vitest'
import { argumanlar, kovaDenetle, modelSatirlari, MODEL_ALANI, raporDenetle, seriSatirlari, veriOku } from '../katalog-uygunluk.mjs'

const veri = veriOku()
const tumKodlar = [
  ...Object.keys(veri.seri), ...veri.bekletilen.aileler, ...Object.keys(veri.seriKaydiBos.aileler), ...veri.arastirilmadi, ...veri.kapsamDisi,
]

describe('katalog-uygunluk (KTL-398)', () => {
  it('105 canlı aile tam bir kovaya düşer; sözlük dışı değer ve kaynaksız satır yok', () => {
    expect(tumKodlar).toHaveLength(105)
    expect(kovaDenetle(veri, tumKodlar)).toEqual([])
  })

  it('kovada olmayan, iki kovada olan ya da canlıda olmayan aile reddedilir', () => {
    expect(kovaDenetle(veri, [...tumKodlar, 'yeni-aile'])).toContain('yeni-aile: hiçbir kovada yok')
    const cift = { ...veri, kapsamDisi: [...veri.kapsamDisi, 'seat-serisi'] }
    expect(kovaDenetle(cift, tumKodlar).join()).toContain('seat-serisi: birden çok kovada')
    expect(kovaDenetle(veri, tumKodlar.slice(1)).join()).toContain('canlıda yok')
  })

  it('Mevzuat beklemesindeki aileler seri kovasında değil', () => {
    for (const k of veri.bekletilen.aileler) expect(veri.seri[k]).toBeUndefined()
    expect(veri.bekletilen.aileler).toEqual(expect.arrayContaining(['vortice-ca-v0', 'vortice-vort-commercial-in-line-circular']))
  })

  it('seri aşaması yalnız uygunluk anahtarı ekler, mevcut anahtarları korur, null seri_kaydi olan aileye dokunmaz', () => {
    const canli = [
      { kod: 'seat-serisi', seri_kaydi: { kisaAd: 'SEAT', bloklar: [1] } },
      { kod: 'vortice-ca-we-d', seri_kaydi: null },
      { kod: 'vortice-ca-v0', seri_kaydi: { kisaAd: 'V0' } },
    ]
    const s = seriSatirlari(canli, veri)
    expect(s.map((x: { kod: string }) => x.kod)).toEqual(['seat-serisi'])
    expect(s[0].seri_kaydi).toMatchObject({ kisaAd: 'SEAT', bloklar: [1] })
    expect(Object.keys(s[0].seri_kaydi).sort()).toEqual(['bloklar', 'kisaAd', 'uygunluk'])
    expect(s[0].seri_kaydi.uygunluk.motorKonumu).toBe('hava_akimi_disinda')
    expect(() => seriSatirlari([{ kod: 'seat-serisi', seri_kaydi: null }], veri)).toThrow(/nesne değil/)
  })

  it('aynı değer varsa satır üretilmez (ikinci koşu boş)', () => {
    const ilk = seriSatirlari([{ kod: 'storm-serisi', seri_kaydi: { kisaAd: 'S' } }], veri)
    expect(seriSatirlari([{ kod: 'storm-serisi', seri_kaydi: ilk[0].seri_kaydi }], veri)).toEqual([])
  })

  it('model aşaması: QBK yalnız üç fazlı T modelleri, beklenen sayı tutmazsa hata, mevcut alanlar korunur', () => {
    const kural = veri.model.kurallar.find((k: { aile: string }) => k.aile === 'vortice-vort-qbk-sal-kc-evo')
    const mk = (sku: string, ad: string, phase: string | null) => ({ sku, ad_tr: ad, teknik: { phase, max_operating_temperature_c: 50 } })
    const { satirlar, hatalar } = modelSatirlari({
      'vortice-vort-qbk-sal-kc-evo': [mk('A', 'X 315 M4 0,25kW', '1'), mk('B', 'X 355 T4 0,25kW', '3'), mk('C', 'X 400 T4/8', '3')],
    }, [{ ...kural, beklenen: 2 }])
    expect(hatalar).toEqual([])
    expect(satirlar.map((s: { sku: string }) => s.sku)).toEqual(['B', 'C'])
    expect(satirlar[0].teknik).toMatchObject({ phase: '3', max_operating_temperature_c: 50, [MODEL_ALANI]: 120 })
    const yanlis = modelSatirlari({ 'vortice-vort-qbk-sal-kc-evo': [mk('B', 'X 355 T4', '3')] }, [kural])
    expect(yanlis.hatalar[0]).toMatch(/1 model seçildi, beklenen 18/)
  })

  it('Heatmaster değeri modelin mevcut max_operating_temperature_c değerinden gelir; CMS P/R modelleri hariç', () => {
    const heat = veri.model.kurallar.find((k: { aile: string }) => k.aile === 'vortice-heatmaster-f400')
    const m = [{ sku: 'H1', ad_tr: 'H', teknik: { max_operating_temperature_c: 80 } }, { sku: 'H2', ad_tr: 'H', teknik: { max_operating_temperature_c: 120 } }]
    const r = modelSatirlari({ 'vortice-heatmaster-f400': m }, [{ ...heat, beklenen: 2 }])
    expect(r.satirlar.map((s: { teknik: Record<string, number> }) => s.teknik[MODEL_ALANI])).toEqual([80, 120])
    const cms = veri.model.kurallar.find((k: { aile: string }) => k.aile === 'vortice-vorticent-cms')
    expect(cms.secim.haric_sku).toEqual(expect.arrayContaining(['VRT-30185', 'VRT-30190']))
    const bozuk = modelSatirlari({ 'vortice-heatmaster-f400': [{ sku: 'H3', ad_tr: 'H', teknik: {} }] }, [{ ...heat, beklenen: 1 }])
    expect(bozuk.hatalar[0]).toMatch(/değer çözülemedi/)
  })

  it('kuru koşu raporu: silme, ekleme ve hedef dışı kolon reddedilir', () => {
    const temiz = { ok: true, ozet: { toplam: 1 }, satirlar: [{ sira: 1, fark: { seri_kaydi: {} } }] }
    expect(raporDenetle(temiz, 1, 'seri_kaydi')).toEqual([])
    expect(raporDenetle({ ...temiz, ozet: { toplam: 1, sil: 1, ekle: 1 } }, 1, 'seri_kaydi')).toHaveLength(2)
    expect(raporDenetle({ ...temiz, satirlar: [{ sira: 1, fark: { ad_tr: 1 } }] }, 1, 'seri_kaydi')[0]).toMatch(/hedef dışı kolon/)
  })

  it('argümanlar: yaz bayrağı ve değerli bayraklar; bilinmeyen reddedilir', () => {
    expect(argumanlar(['--kiraci', 'k', '--cikti', 'd', '--yaz'])).toMatchObject({ kiraci: 'k', cikti: 'd', yaz: true })
    expect(() => argumanlar(['--x'])).toThrow(/bilinmeyen/)
  })
})
