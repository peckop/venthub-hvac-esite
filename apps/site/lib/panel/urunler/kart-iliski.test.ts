import { describe, expect, it } from 'vitest'

import { GIZLI_AYRINTI, iliskiSatiriHam, type KayitliIstek, KIRACI, modelSatiri, sahteIstemci, type YanitSaglayici } from '@/lib/panel/urun-iliskileri/test-destek'

import { KART_ILISKI_SINIRI, kartIliskileriniCoz, kartIliskileriniOku } from './kart-iliski'

/** URN-404 (UK-15, UK-23 (4), EV-8): bir ürünün giden ilişkileri. Gerçek Supabase istemcisi, fetch sahte PostgREST (ağ yok). */
const MODEL = 'm1'
const hedef = (n: number, tur = 'aksesuar', sira = 0): Record<string, unknown> => ({ hedef_model_id: `m${n}`, tur, sira })

describe('kartIliskileriniCoz (saf)', () => {
  it('karşı uç ad ve kodla gelir; sıra tür sırası, sonra sira, sonra kod; karşı ucu olmayan kayıt listelenmez (IM-2)', () => {
    const sonuc = kartIliskileriniCoz(
      [hedef(3, 'yedek', 0), hedef(2, 'aksesuar', 5), hedef(4, 'aksesuar', 1), hedef(9, 'aksesuar', 0)],
      [modelSatiri(2), modelSatiri(3), modelSatiri(4)],
    )
    expect(sonuc?.map((s) => `${s.kod}:${s.tur}`)).toEqual(['SKU-4:aksesuar', 'SKU-2:aksesuar', 'SKU-3:yedek'])
    expect(sonuc?.[0]).toMatchObject({ adTr: 'Model 4', adEn: 'Model 4 en', sira: 1 })
  })

  it('ad_tr null olabilir (null kalır); bozuk satır ya da bilinmeyen tür bütün okumayı null yapar (yarım liste yok)', () => {
    expect(kartIliskileriniCoz([hedef(2)], [{ id: 'm2', sku: 'A-2', ad_tr: null, ad_en: null }])?.[0]).toMatchObject({ kod: 'A-2', adTr: null, adEn: null })
    expect(kartIliskileriniCoz([hedef(2, 'bilinmeyen')], [modelSatiri(2)])).toBeNull()
    expect(kartIliskileriniCoz([hedef(2), { hedef_model_id: 'm3', tur: 'aksesuar', sira: 'x' }], [modelSatiri(2), modelSatiri(3)])).toBeNull()
    expect(kartIliskileriniCoz([hedef(2)], [{ id: 'm2', sku: '', ad_tr: 'x' }])).toBeNull()
    expect(kartIliskileriniCoz({}, [])).toBeNull()
    expect(kartIliskileriniCoz([], {})).toBeNull()
  })
})

describe('kartIliskileriniOku', () => {
  const calis = (saglayici: YanitSaglayici) => {
    const istekler: KayitliIstek[] = []
    return { istemci: sahteIstemci(saglayici, istekler), istekler }
  }

  it('kiracı yoksa hiçbir sorgu atılmaz: yetkisiz', async () => {
    const { istemci, istekler } = calis(() => ({ veri: [] }))
    expect(await kartIliskileriniOku(istemci, null, MODEL)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('iki sorgu da açık kiracı süzgeçlidir; ilişki yalnız bu ürünün GİDEN kayıtlarıdır; yalnız GET', async () => {
    const { istemci, istekler } = calis((i) => (i.kaynak === 'iliski' ? { veri: [hedef(2, 'aksesuar')] } : { veri: [modelSatiri(2)] }))
    const sonuc = await kartIliskileriniOku(istemci, KIRACI, MODEL)
    expect(sonuc).toEqual({ durum: 'tamam', satirlar: [{ kod: 'SKU-2', adTr: 'Model 2', adEn: 'Model 2 en', tur: 'aksesuar', sira: 0 }] })
    expect(istekler.map((i) => i.yontem)).toEqual(['GET', 'GET'])
    for (const i of istekler) expect(i.adres.searchParams.get('tenant_id'), i.kaynak).toBe(`eq.${KIRACI}`)
    expect(istekler[0]?.adres.searchParams.get('kaynak_model_id')).toBe(`eq.${MODEL}`)
    expect(istekler[1]?.adres.searchParams.get('id')).toBe('in.(m2)')
  })

  it('ilişki yoksa `bos` (model sorgusu atılmaz)', async () => {
    const { istemci, istekler } = calis(() => ({ veri: [] }))
    expect(await kartIliskileriniOku(istemci, KIRACI, MODEL)).toEqual({ durum: 'bos' })
    expect(istekler.map((i) => i.kaynak)).toEqual(['iliski'])
  })

  it('42501 yetkisiz; ağ hatası ve başka kod `olculemedi`; ayrıntı hiçbir çıktıda yok', async () => {
    const yetki = await kartIliskileriniOku(calis(() => ({ kod: '42501' })).istemci, KIRACI, MODEL)
    expect(yetki).toEqual({ durum: 'yetkisiz' })
    for (const yanit of [{ ag: true as const }, { kod: 'XX000' }]) {
      const sonuc = await kartIliskileriniOku(calis(() => yanit).istemci, KIRACI, MODEL)
      expect(sonuc).toEqual({ durum: 'olculemedi' })
      expect(JSON.stringify(sonuc)).not.toContain(GIZLI_AYRINTI)
    }
    const modelHata = await kartIliskileriniOku(calis((i) => (i.kaynak === 'iliski' ? { veri: [hedef(2)] } : { kod: '42501' })).istemci, KIRACI, MODEL)
    expect(modelHata).toEqual({ durum: 'yetkisiz' })
  })

  it('kayıtlar var ama karşı uçların hiçbiri çözülemezse "kayıt yok" denmez: olculemedi; sınıra varılan liste de olculemedi (sessiz kesme yok)', async () => {
    const cozulmeyen = await kartIliskileriniOku(calis((i) => (i.kaynak === 'iliski' ? { veri: [hedef(2)] } : { veri: [] })).istemci, KIRACI, MODEL)
    expect(cozulmeyen).toEqual({ durum: 'olculemedi' })
    const cok = Array.from({ length: KART_ILISKI_SINIRI }, (_, n) => ({ ...iliskiSatiriHam(1, n + 2), kaynak_model_id: undefined }))
    const sinir = await kartIliskileriniOku(calis(() => ({ veri: cok })).istemci, KIRACI, MODEL)
    expect(sinir).toEqual({ durum: 'olculemedi' })
  })
})
