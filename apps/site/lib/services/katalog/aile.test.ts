// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { aileGetir, kategoriModelSayilari, kategoriSerileri } from './aile'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

function satir(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'id',
    tenant_id: 'kiraci-1',
    marka_id: 'm-vortice',
    kategori_id: 'k-kanal',
    ust_aile_id: null,
    kod: 'kod',
    seri_kodu: null,
    ad_tr: 'Ad',
    ad_en: 'Name',
    kisa_ad_tr: null,
    kisa_ad_en: null,
    slug_tr: 'slug-tr',
    slug_en: 'slug-en',
    aciklama_tr: null,
    aciklama_en: null,
    kapak_gorsel_yol: null,
    sira: 0,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const LINEO = satir({ id: 'a-lineo', kod: 'lineo-quiet', ad_tr: 'Lineo Quiet', ad_en: 'Lineo Quiet', slug_tr: 'lineo-quiet-kanal-fani', slug_en: 'lineo-quiet-duct-fan', seri_kodu: 'LQ' })
const TASLAK = satir({ id: 'a-taslak', kod: 'gizli', slug_tr: 'gizli-seri', slug_en: 'hidden-series', durum: 'taslak' })

describe('aileGetir', () => {
  const tablolar = { katalog_aile: [LINEO, TASLAK] }

  it('Türkçe slug ile seriyi bulur ve ilişki kimliklerini taşır', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, 'lineo-quiet-kanal-fani', 'tr')).toMatchObject({
      id: 'a-lineo',
      marka_id: 'm-vortice',
      kategori_id: 'k-kanal',
      ust_aile_id: null,
      seri_kodu: 'LQ',
    })
  })

  it('İngilizce slug yalnız İngilizce aramada bulunur', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, 'lineo-quiet-duct-fan', 'en')).toMatchObject({ id: 'a-lineo' })
    expect(await aileGetir(istemci, 'lineo-quiet-duct-fan', 'tr')).toBeNull()
    expect(await aileGetir(istemci, 'lineo-quiet-kanal-fani', 'en')).toBeNull()
  })

  it('taslak seri bulunmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, 'gizli-seri', 'tr')).toBeNull()
  })

  it('boş slug sorgu atmadan null verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, '', 'en')).toBeNull()
    expect(cagrilar).toEqual([])
  })

  it('iç kolonlar sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const aile = await aileGetir(istemci, 'lineo-quiet-kanal-fani', 'tr')
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
      expect(aile, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile: { message: 'izin yok', code: '42501' } } })
    await expect(aileGetir(istemci, 'lineo-quiet-kanal-fani', 'tr')).rejects.toMatchObject({ tablo: 'katalog_aile', kod: '42501' })
  })
})

/**
 * URN-189 D1: bir kategorinin yayındaki serileri (`katalog_aile.kategori_id`, birincil yerleşim). Sahte veritabanı taslak
 * ve arşiv satırlarını tabloda TUTAR; servis kendi `durum` süzgecini koymazsa bu testler kırmızı olur.
 */
describe('kategoriSerileri', () => {
  // İki sıra anahtarı davranışla ayrılır: B'nin kodu A ile C arasına düşer (yalnız `kod` sırası A, B, C verir) ve C tabloda
  // A'dan önce gelir (yalnız `sira` sırası C, A, B verir). `.order('sira')` ya da `.order('kod')` kalkarsa sıra sapar.
  const B = satir({ id: 'a-b', kod: 'kanal-b', kategori_id: 'k-kanal', sira: 2 })
  const A = satir({ id: 'a-a', kod: 'kanal-a', kategori_id: 'k-kanal', sira: 1 })
  const C = satir({ id: 'a-c', kod: 'kanal-c', kategori_id: 'k-kanal', sira: 1 })
  const KTASLAK = satir({ id: 'a-t', kod: 'kanal-gizli', kategori_id: 'k-kanal', sira: 0, durum: 'taslak' })
  const KARSIV = satir({ id: 'a-r', kod: 'kanal-eski', kategori_id: 'k-kanal', sira: 0, durum: 'arsiv' })
  const BANYO = satir({ id: 'a-banyo', kod: 'banyo', kategori_id: 'k-banyo', sira: 0 })
  const tablolar = { katalog_aile: [B, BANYO, KTASLAK, C, KARSIV, A] }

  it('yalnız o kategoriye bağlı ve yayındaki serileri verir, sira sonra kod sırasıyla', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect((await kategoriSerileri(istemci, 'k-kanal')).map((s) => s.id)).toEqual(['a-a', 'a-c', 'a-b'])
  })

  it('başka kategoriye bağlı, taslak ve arşiv seri girmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const kimlikler = (await kategoriSerileri(istemci, 'k-kanal')).map((s) => s.id)
    for (const girmemeli of ['a-banyo', 'a-t', 'a-r']) expect(kimlikler).not.toContain(girmemeli)
    expect((await kategoriSerileri(istemci, 'k-banyo')).map((s) => s.id)).toEqual(['a-banyo'])
  })

  it('bağlı seri yoksa boş liste; boş kimlik sorgu atmaz', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await kategoriSerileri(istemci, 'k-yok')).toEqual([])
    const once = cagrilar.length
    expect(await kategoriSerileri(istemci, '')).toEqual([])
    expect(cagrilar).toHaveLength(once)
  })

  it('tek sorgu atar: katalog_aile tablosuna, kategori_id ve yayında süzgeciyle, sira sonra kod sırasıyla', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await kategoriSerileri(istemci, 'k-kanal')
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toMatchObject({ tablo: 'katalog_aile', tekil: false })
    expect(cagrilar[0]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'kategori_id', deger: 'k-kanal' },
      { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
    ])
    expect(cagrilar[0]?.siralar).toEqual([
      { kolon: 'sira', artan: true },
      { kolon: 'kod', artan: true },
    ])
  })

  it('iç kolonlar sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    for (const s of await kategoriSerileri(istemci, 'k-kanal')) {
      for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
        expect(s, `${yasak} sızdı`).not.toHaveProperty(yasak)
      }
    }
  })

  it('veritabanı hatası yutulmaz: boş listeye çevrilmez, KatalogOkumaHatasi olarak yükselir', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile: { message: 'koptu', code: '08006' } } })
    await expect(kategoriSerileri(istemci, 'k-kanal')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_aile', kod: '08006' })
  })
})

/**
 * URN-213: mega menü sayıları. `katalog_aile` + gömülü `katalog_model(id)` TEK sorguda gelir, sayıyı dizi uzunluğu verir (gömülü `(count)` canlıda 42501: anon'da tablo düzeyi SELECT yok) (satır satır model çekilmez: katalog_model
 * 1306 satır, PostgREST tek istekte 1000'de keser; sahte motor da keser). Sahte veritabanı taslak ve arşivi tabloda TUTAR; servis kendi
 * `durum` süzgecini (ebeveyn ve gömülü) koymazsa bu testler kırmızı olur.
 */
describe('kategoriModelSayilari', () => {
  const model = (o: SatirVerisi): SatirVerisi => ({ id: 'm', tenant_id: 'kiraci-1', aile_id: 'a-a', sku: 'SKU', durum: 'yayinda', kaynak: 'ic-kaynak', ...o })
  const A = satir({ id: 'a-a', kod: 'a', kategori_id: 'k-kanal' })
  const B = satir({ id: 'a-b', kod: 'b', kategori_id: 'k-kanal' })
  const BANYO = satir({ id: 'a-banyo', kod: 'banyo', kategori_id: 'k-banyo' })
  const BOS = satir({ id: 'a-bos', kod: 'bos', kategori_id: 'k-bos' })
  const TASLAK = satir({ id: 'a-taslak', kod: 'taslak', kategori_id: 'k-banyo', durum: 'taslak' })
  const ARSIV = satir({ id: 'a-arsiv', kod: 'arsiv', kategori_id: 'k-arsiv', durum: 'arsiv' })
  const MODELLER = [
    model({ id: 'm1', aile_id: 'a-a' }),
    model({ id: 'm2', aile_id: 'a-a' }),
    model({ id: 'm3', aile_id: 'a-a' }),
    model({ id: 'm4', aile_id: 'a-a', durum: 'taslak' }),
    model({ id: 'm5', aile_id: 'a-a', durum: 'arsiv' }),
    model({ id: 'm6', aile_id: 'a-b' }),
    model({ id: 'm7', aile_id: 'a-b' }),
    model({ id: 'm8', aile_id: 'a-banyo' }),
    // Taslak ve arşiv serinin YAYINDAKİ modelleri de sayılmaz (seri yayında değilken menüde olmaz).
    model({ id: 'm9', aile_id: 'a-taslak' }),
    model({ id: 'm10', aile_id: 'a-arsiv' }),
  ]
  const tablolar = { katalog_aile: [A, B, BANYO, BOS, TASLAK, ARSIV], katalog_model: MODELLER }

  it('kategori başına yayındaki serilerin yayındaki model sayısını verir; aynı kategorinin serileri toplanır', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await kategoriModelSayilari(istemci)).toEqual([
      { kategori_id: 'k-banyo', model_sayisi: 1 },
      { kategori_id: 'k-kanal', model_sayisi: 5 },
    ])
  })

  it('taslak ve arşiv model ile taslak ve arşiv seri sayılmaz; modeli olmayan kategori listede yoktur', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const sayilar = await kategoriModelSayilari(istemci)
    const kategoriler = sayilar.map((s) => s.kategori_id)
    expect(kategoriler).not.toContain('k-arsiv')
    expect(kategoriler).not.toContain('k-bos')
    // k-banyo: yayındaki seri `a-banyo` (1 model); taslak seri `a-taslak` bu sayıya girmez.
    expect(sayilar.find((s) => s.kategori_id === 'k-banyo')?.model_sayisi).toBe(1)
    // k-kanal: a-a 3 yayında model (taslak ve arşiv model girmez) + a-b 2.
    expect(sayilar.find((s) => s.kategori_id === 'k-kanal')?.model_sayisi).toBe(5)
  })

  it('aynı seri iki kez gelse bile bir kez sayılır (sayfa kayması, tekrar eden satır)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: [A, A, B], katalog_model: MODELLER } })
    expect(await kategoriModelSayilari(istemci)).toEqual([{ kategori_id: 'k-kanal', model_sayisi: 5 }])
  })

  it('veri boşken boş liste verir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {} })
    expect(await kategoriModelSayilari(istemci)).toEqual([])
    const seriVarModelYok = sahteVeritabani({ tablolar: { katalog_aile: [A], katalog_model: [] } })
    expect(await kategoriModelSayilari(seriVarModelYok.istemci)).toEqual([])
  })

  it('tek sorgu atar: yalnız katalog_aile (model tablosuna ayrı sorgu yok), gömülü sayım ve iki süzgeç, kararlı sıra ve aralık', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await kategoriModelSayilari(istemci)
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toMatchObject({ tablo: 'katalog_aile', secim: 'id,kategori_id,katalog_model(id)', tekil: false, gomulu: ['katalog_model'] })
    expect(cagrilar[0]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
      { tur: 'eq', kolon: 'katalog_model.durum', deger: 'yayinda' },
    ])
    expect(cagrilar[0]?.siralar).toEqual([{ kolon: 'id', artan: true }])
    expect(cagrilar[0]?.aralik).toEqual({ bas: 0, son: 499 })
  })

  it('1000 satır sınırı: 1306 seri sayfa sayfa okunur ve hiçbiri düşmez (sahte motor 1000\'de keser)', async () => {
    const seriler = Array.from({ length: 1306 }, (_, i) => satir({ id: `a-${String(i).padStart(4, '0')}`, kod: `s${i}`, kategori_id: i % 2 === 0 ? 'k-cift' : 'k-tek' }))
    const modeller = seriler.map((s, i) => model({ id: `m-${i}`, aile_id: s['id'] }))
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_aile: seriler, katalog_model: modeller } })
    expect(await kategoriModelSayilari(istemci)).toEqual([
      { kategori_id: 'k-cift', model_sayisi: 653 },
      { kategori_id: 'k-tek', model_sayisi: 653 },
    ])
    expect(cagrilar.map((c) => c.aralik)).toEqual([
      { bas: 0, son: 499 },
      { bas: 500, son: 999 },
      { bas: 1000, son: 1499 },
    ])
  })

  it('iç kolonlar sızmaz: sonuç yalnız kategori kimliği ve sayıdır; seçim iç kolon taşımaz', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    for (const s of await kategoriModelSayilari(istemci)) {
      expect(Object.keys(s).sort()).toEqual(['kategori_id', 'model_sayisi'])
    }
    expect(cagrilar[0]?.secim).not.toMatch(/tenant_id|kaynak|created_at|updated_at/)
  })

  it('veritabanı hatası yutulmaz: boş listeye çevrilmez, KatalogOkumaHatasi olarak yükselir', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile: { message: 'koptu', code: '08006' } } })
    await expect(kategoriModelSayilari(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_aile', kod: '08006' })
  })
})
