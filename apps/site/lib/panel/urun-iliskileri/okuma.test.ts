import { describe, expect, it } from 'vitest'

import { iliskiSatirlariniCoz, iliskileriOku } from './okuma'
import { diziyiKes, GIZLI_AYRINTI, iliskiSatiriHam, type KayitliIstek, KIRACI, modelSatiri, sahteIstemci, type YanitSaglayici } from './test-destek'
import { ILISKI_TURLERI, iliskiTuruMu } from './tipler'

/** URN-383: ilişki okumasının SAF eşlemesi (`iliskiSatirlariniCoz`; ham satırlar `unknown` gelir) ve gerçek okuma (`iliskileriOku`, dosyanın sonu). */
const model = (id: string, sku: string, adTr: string | null, adEn: string | null = null) => ({ id, sku, ad_tr: adTr, ad_en: adEn })
const iliski = (kaynak: string, hedef: string, tur: string, sira = 0) => ({ kaynak_model_id: kaynak, hedef_model_id: hedef, tur, sira })

const MODELLER = [model('m1', 'FAN-1', 'Fan bir', 'Fan one'), model('m2', 'KLAPE-2', 'Klape iki'), model('m3', 'KUMANDA-3', 'Kumanda üç', '  ')]

describe('iliskiSatirlariniCoz', () => {
  it('beş tür kapalı kümedir; bilinmeyen değer türden sayılmaz', () => {
    expect([...ILISKI_TURLERI]).toEqual(['aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz'])
    expect(iliskiTuruMu('yedek')).toBe(true)
    expect(iliskiTuruMu('Aksesuar')).toBe(false)
    expect(iliskiTuruMu(undefined)).toBe(false)
  })

  it('kayıt + model adları → satır: kod, TR/EN ad, tür, sıra; EN boş ya da yalnız boşluksa null; kimlik kaynak:hedef:tur', () => {
    const sonuc = iliskiSatirlariniCoz([iliski('m1', 'm3', 'aksesuar', 2)], MODELLER)
    expect(sonuc).toEqual([
      { id: 'm1:m3:aksesuar', kaynakKodu: 'FAN-1', kaynakAdTr: 'Fan bir', kaynakAdEn: 'Fan one', hedefKodu: 'KUMANDA-3', hedefAdTr: 'Kumanda üç', hedefAdEn: null, tur: 'aksesuar', sira: 2 },
    ])
  })

  it('IM-2: aynı çift için birden çok tür ayrı satırdır', () => {
    const sonuc = iliskiSatirlariniCoz([iliski('m1', 'm2', 'aksesuar'), iliski('m1', 'm2', 'zorunlu')], MODELLER)
    expect(sonuc?.map((s) => s.id)).toEqual(['m1:m2:aksesuar', 'm1:m2:zorunlu'])
  })

  it('IM-2: hedef ya da kaynak modeli bulunamayan kayıt listelenmez (kod uydurulmaz)', () => {
    const sonuc = iliskiSatirlariniCoz([iliski('m1', 'yok', 'aksesuar'), iliski('yok', 'm2', 'yedek'), iliski('m2', 'm1', 'alternatif')], MODELLER)
    expect(sonuc?.map((s) => s.id)).toEqual(['m2:m1:alternatif'])
  })

  it('kayıt yoksa boş dizi (null değil): "kayıt yok" ile "okunamadı" ayrıdır', () => {
    expect(iliskiSatirlariniCoz([], MODELLER)).toEqual([])
  })

  it('okunamayan girdi null: dizi olmayan, bilinmeyen tür, sayı olmayan sıra, kimliksiz kayıt, kodsuz ya da adsız model (yarım liste gösterilmez)', () => {
    expect(iliskiSatirlariniCoz(null, MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz([], undefined)).toBeNull()
    expect(iliskiSatirlariniCoz([iliski('m1', 'm2', 'bilinmeyen')], MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz([{ ...iliski('m1', 'm2', 'aksesuar'), sira: 'x' }], MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz([{ kaynak_model_id: 'm1', tur: 'aksesuar', sira: 0 }], MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz(['metin'], MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz([iliski('m1', 'm2', 'aksesuar')], [{ id: 'm1', sku: '', ad_tr: 'x' }])).toBeNull()
    expect(iliskiSatirlariniCoz([iliski('m1', 'm2', 'aksesuar')], [{ id: 'm1', sku: 'A', ad_tr: 7 }])).toBeNull()
  })

  it('model adı TR yoksa (null) ad null kalır; çağıran koda düşer (IM-3), burada ad uydurulmaz', () => {
    const sonuc = iliskiSatirlariniCoz([iliski('m1', 'm2', 'yedek')], [model('m1', 'A-1', null), model('m2', 'B-2', 'Ad')])
    expect(sonuc?.[0]).toMatchObject({ kaynakKodu: 'A-1', kaynakAdTr: null, hedefAdTr: 'Ad' })
  })

  it('girdiyi değiştirmez', () => {
    const k = [iliski('m1', 'm2', 'aksesuar')]
    const m = [...MODELLER]
    const once = JSON.stringify([k, m])
    iliskiSatirlariniCoz(k, m)
    expect(JSON.stringify([k, m])).toBe(once)
  })
})

/** `iliskileriOku`: sahte PostgREST (fetch); yalnız GET, her sorguda kiracı süzgeci, sayfalı tarama, hata yolları ve ayrıntı sızmaması. */
const MODEL_N = 7
const MODELLER_HAM = Array.from({ length: MODEL_N }, (_, i) => modelSatiri(i + 1))
const ILISKILER_HAM = [iliskiSatiriHam(1, 2, 'aksesuar', 1), iliskiSatiriHam(1, 3, 'zorunlu', 2), iliskiSatiriHam(2, 1, 'alternatif', 0)]

function saglayici(iliskiler: readonly unknown[], modeller: readonly unknown[] = MODELLER_HAM, maxSatir = 1000): YanitSaglayici {
  return (istek) => (istek.kaynak === 'iliski' ? diziyiKes(iliskiler, istek, maxSatir) : istek.kaynak === 'model' ? diziyiKes(modeller, istek, maxSatir) : undefined)
}

describe('iliskileriOku: kapı ve kiracı', () => {
  it('kiracı yoksa hiçbir sorgu atılmaz ve durum yetkisiz olur', async () => {
    const istekler: KayitliIstek[] = []
    expect(await iliskileriOku(sahteIstemci(saglayici(ILISKILER_HAM), istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('her sorgu (ilişki ve model, her sayfa) kiracı süzgeciyle, id sırasıyla ve yalnız GET ile atılır', async () => {
    const istekler: KayitliIstek[] = []
    const cok = Array.from({ length: 1300 }, (_, i) => iliskiSatiriHam((i % MODEL_N) + 1, ((i + 1) % MODEL_N) + 1, 'aksesuar', i))
    const sonuc = await iliskileriOku(sahteIstemci(saglayici(cok), istekler), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    expect(istekler.length).toBeGreaterThanOrEqual(4)
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.adres.searchParams.get('tenant_id'), i.adres.href).toBe(`eq.${KIRACI}`)
      expect(i.adres.searchParams.get('order'), i.adres.href).toBe(i.adres.pathname.endsWith('katalog_model_iliski') ? 'created_at.asc,id.asc' : 'id.asc')
    }
  })
})

describe('iliskileriOku: sonuçlar', () => {
  it('ilişkiler model adlarıyla eşlenir (kod, TR/EN ad, tür, sıra)', async () => {
    const sonuc = await iliskileriOku(sahteIstemci(saglayici(ILISKILER_HAM)), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.satirlar).toHaveLength(3)
    expect(sonuc.satirlar[0]).toEqual({ id: 'm1:m2:aksesuar', kaynakKodu: 'SKU-1', kaynakAdTr: 'Model 1', kaynakAdEn: 'Model 1 en', hedefKodu: 'SKU-2', hedefAdTr: 'Model 2', hedefAdEn: 'Model 2 en', tur: 'aksesuar', sira: 1 })
  })

  it('kayıt yoksa `bos` döner ve model taraması atılmaz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await iliskileriOku(sahteIstemci(saglayici([]), istekler), KIRACI)).toEqual({ durum: 'bos' })
    expect(istekler.every((i) => i.kaynak === 'iliski')).toBe(true)
  })

  it('1300 ilişki ve 1306 model 500 satır tavanıyla kesilse de bütün satırlar toplanır (kaydırmalı aralık)', async () => {
    const modeller = Array.from({ length: 1306 }, (_, i) => modelSatiri(i + 1))
    const iliskiler = Array.from({ length: 1300 }, (_, i) => iliskiSatiriHam(i + 1, i + 2, 'yedek', i))
    const istekler: KayitliIstek[] = []
    const sonuc = await iliskileriOku(sahteIstemci(saglayici(iliskiler, modeller, 500), istekler), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.satirlar).toHaveLength(1300)
    expect(new Set(sonuc.satirlar.map((s) => s.id)).size).toBe(1300)
    expect(istekler.filter((i) => i.kaynak === 'iliski').map((i) => i.adres.searchParams.get('offset'))).toEqual(['0', '500', '1000'])
    expect(istekler.filter((i) => i.kaynak === 'iliski').every((i) => i.adres.searchParams.get('limit') === '500')).toBe(true)
  })

  it('sunucu sayfayı istenenden küçük keserse (200) satır atlanmaz: bir sonraki aralık toplanan sayıdan başlar', async () => {
    const iliskiler = Array.from({ length: 900 }, (_, i) => iliskiSatiriHam((i % MODEL_N) + 1, ((i + 1) % MODEL_N) + 1, 'uyumsuz', i))
    const sonuc = await iliskileriOku(sahteIstemci(saglayici(iliskiler, MODELLER_HAM, 200)), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.satirlar).toHaveLength(900)
  })
})

describe('iliskileriOku: hata yolları (ayrıntı hiçbir yere sızmaz)', () => {
  const sizdirmaz = (sonuc: unknown): void => expect(JSON.stringify(sonuc)).not.toContain(GIZLI_AYRINTI)

  it('42501 (ilişki ya da model okuması) yetkisizdir', async () => {
    const a = await iliskileriOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI)
    expect(a).toEqual({ durum: 'yetkisiz' })
    const b = await iliskileriOku(sahteIstemci((i) => (i.kaynak === 'iliski' ? diziyiKes(ILISKILER_HAM, i) : { kod: '42501' })), KIRACI)
    expect(b).toEqual({ durum: 'yetkisiz' })
    sizdirmaz(a)
    sizdirmaz(b)
  })

  it('başka veritabanı hatası, ağ hatası ve tanımsız yanıt `olculemedi`dir; "kayıt yok" ile karışmaz', async () => {
    const saglayicilar: YanitSaglayici[] = [() => ({ kod: '57014' }), () => ({ ag: true }), () => undefined]
    for (const s of saglayicilar) {
      const sonuc = await iliskileriOku(sahteIstemci(s), KIRACI)
      expect(sonuc).toEqual({ durum: 'olculemedi' })
      sizdirmaz(sonuc)
    }
    expect(await iliskileriOku(sahteIstemci((i) => (i.kaynak === 'iliski' ? diziyiKes(ILISKILER_HAM, i) : { kod: '57014' })), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('toplam bildirilmemişse, dizi olmayan gövdede, boş sayfada ve çözülemeyen satırda `olculemedi`', async () => {
    expect(await iliskileriOku(sahteIstemci(() => ({ veri: ILISKILER_HAM })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await iliskileriOku(sahteIstemci(() => ({ veri: { x: 1 }, toplam: 1 })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await iliskileriOku(sahteIstemci((i) => (i.kaynak === 'iliski' ? { veri: [], toplam: 5 } : undefined)), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await iliskileriOku(sahteIstemci(saglayici([{ ...iliskiSatiriHam(1, 2), tur: 'bilinmeyen' }])), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await iliskileriOku(sahteIstemci(saglayici(ILISKILER_HAM, [{ id: 'm1', sku: '', ad_tr: 'x' }])), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('kayıtlar var ama hiçbirinin modeli okunamadıysa (IM-2 hepsini eler) boş liste değil `olculemedi`', async () => {
    expect(await iliskileriOku(sahteIstemci(saglayici(ILISKILER_HAM, [])), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})
