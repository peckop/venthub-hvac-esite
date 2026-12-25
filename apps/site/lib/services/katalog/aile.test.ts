// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { aileAgirGetir, aileGetir, kategoriModelSayilari, kategoriSerileri, tumAileAgirlari, tumAileler, turSirasiylaDiz } from './aile'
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
    tur_sira: 0,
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

  it('KTL-225 (URN-337): tur_sira verilenler önce (1, 2, 3...), tur_sira 0 olanlar SONDA (sira, kod sırasıyla); kolonun tümü 0 ise bugünkü sira, kod sırası', async () => {
    const T3 = satir({ id: 'a-t3', kod: 'z-uc', kategori_id: 'k-tur', sira: 9, tur_sira: 3 })
    const T1 = satir({ id: 'a-t1', kod: 'y-bir', kategori_id: 'k-tur', sira: 5, tur_sira: 1 })
    const S0A = satir({ id: 'a-s0a', kod: 'a-sifir', kategori_id: 'k-tur', sira: 2, tur_sira: 0 })
    const S0B = satir({ id: 'a-s0b', kod: 'b-sifir', kategori_id: 'k-tur', sira: 1, tur_sira: 0 })
    const T2 = satir({ id: 'a-t2', kod: 'x-iki', kategori_id: 'k-tur', sira: 7, tur_sira: 2 })
    const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: [T3, S0A, T1, S0B, T2] } })
    expect((await kategoriSerileri(istemci, 'k-tur')).map((s) => s.id)).toEqual(['a-t1', 'a-t2', 'a-t3', 'a-s0b', 'a-s0a'])
    // Eşit tur_sira'da sira, sonra kod korunur.
    const E1 = satir({ id: 'a-e1', kod: 'b', kategori_id: 'k-es', sira: 2, tur_sira: 1 })
    const E2 = satir({ id: 'a-e2', kod: 'a', kategori_id: 'k-es', sira: 2, tur_sira: 1 })
    const E3 = satir({ id: 'a-e3', kod: 'c', kategori_id: 'k-es', sira: 1, tur_sira: 1 })
    const es = sahteVeritabani({ tablolar: { katalog_aile: [E1, E2, E3] } })
    expect((await kategoriSerileri(es.istemci, 'k-es')).map((s) => s.id)).toEqual(['a-e3', 'a-e2', 'a-e1'])
    // Hepsi 0: bugünkü sıra (sira, kod): A(1) C(1) B(2).
    const { istemci: bugun } = sahteVeritabani({ tablolar })
    expect((await kategoriSerileri(bugun, 'k-kanal')).map((s) => s.id)).toEqual(['a-a', 'a-c', 'a-b'])
  })

  it('turSirasiylaDiz: eksik ya da null tur_sira 0 sayılır (sonda), girdiyi değiştirmez', () => {
    const girdi = [{ id: 'a', tur_sira: null }, { id: 'b', tur_sira: 2 }, { id: 'c' }, { id: 'd', tur_sira: 1 }]
    expect(turSirasiylaDiz(girdi).map((s) => s.id)).toEqual(['d', 'b', 'a', 'c'])
    expect(girdi.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd'])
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
 * URN-213: mega menü sayıları. `katalog_aile` + gömülü `katalog_model(id)` TEK sorguda gelir, sayıyı dizi uzunluğu verir (PostgREST'in gömülü `(count)` biçimi canlıda anon için 42501 verir; düz SQL `count(*)` vermez) (satır satır model çekilmez: katalog_model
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
    expect(await kategoriModelSayilari(istemci)).toMatchObject([
      { kategori_id: 'k-banyo', model_sayisi: 1, kapak_gorsel_yol: null },
      { kategori_id: 'k-kanal', model_sayisi: 5, kapak_gorsel_yol: null },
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
    const sayilar = await kategoriModelSayilari(istemci)
    expect(sayilar).toMatchObject([{ kategori_id: 'k-kanal', model_sayisi: 5, kapak_gorsel_yol: null }])
    // Aynı seri kategorinin seri listesinde de bir kez yer alır.
    expect(sayilar[0]?.seriler?.map((s) => s.id)).toEqual(['a-a', 'a-b'])
  })

  it('KTL-225 (URN-337): kategori kapağı tür sayfasındaki seri sırasıyla ilk DOLU kapaktır (tur_sira > 0 önce, 0 sonda)', async () => {
    const K0 = satir({ id: 'a-k0', kod: 'a-sifir', kategori_id: 'k-tur', sira: 1, tur_sira: 0, kapak_gorsel_yol: 'sifir.jpg' })
    const K2 = satir({ id: 'a-k2', kod: 'z-iki', kategori_id: 'k-tur', sira: 9, tur_sira: 2, kapak_gorsel_yol: 'iki.jpg' })
    const K1 = satir({ id: 'a-k1', kod: 'y-bir', kategori_id: 'k-tur', sira: 8, tur_sira: 1, kapak_gorsel_yol: '  ' })
    const modeller = ['a-k0', 'a-k1', 'a-k2'].map((aile, i) => model({ id: `mk${i}`, aile_id: aile }))
    const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: [K0, K2, K1], katalog_model: modeller } })
    // tur_sira 1 serisinin kapağı boş: sıradaki dolu (tur_sira 2) kazanır; 0 olan sonda kalır.
    const sirali = await kategoriModelSayilari(istemci)
    expect(sirali).toMatchObject([{ kategori_id: 'k-tur', model_sayisi: 3, kapak_gorsel_yol: 'iki.jpg' }])
    // Seri listesi de AYNI sıradadır (tur_sira 1, 2, sonra sıra verilmemiş 0): menünün seri kademesi tür sayfasındaki sırayı izler.
    expect(sirali[0]?.seriler?.map((s) => s.id)).toEqual(['a-k1', 'a-k2', 'a-k0'])
    // Hepsi 0: bugünkü sıra (sira, kod): ilk dolu kapak.
    const hepsi0 = [{ ...K0, kapak_gorsel_yol: 'sifir.jpg' }, { ...K2, tur_sira: 0 }, { ...K1, tur_sira: 0, kapak_gorsel_yol: 'bir.jpg' }]
    const bugun = sahteVeritabani({ tablolar: { katalog_aile: hepsi0, katalog_model: modeller } })
    const bugunku = await kategoriModelSayilari(bugun.istemci)
    expect(bugunku).toMatchObject([{ kategori_id: 'k-tur', model_sayisi: 3, kapak_gorsel_yol: 'sifir.jpg' }])
    expect(bugunku[0]?.seriler?.map((s) => s.id)).toEqual(['a-k0', 'a-k1', 'a-k2'])
  })

  it('veri boşken boş liste verir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {} })
    expect(await kategoriModelSayilari(istemci)).toEqual([])
    const seriVarModelYok = sahteVeritabani({ tablolar: { katalog_aile: [A], katalog_model: [] } })
    expect(await kategoriModelSayilari(seriVarModelYok.istemci)).toEqual([])
  })

  // Sayfalama sırası TAM sıradır (`id` benzersiz son anahtar): iki sayfa arasında satır ne atlanır ne tekrarlanır. İlk üç anahtar kategori sayfasının seri
  // listesiyle (`kategoriSerileri`: `sira`, `kod`) aynıdır, yani seri kapağı seçimi o sayfadaki ilk serinin sırasını izler.
  const SAYIM_SIRASI = [
    { kolon: 'sira', artan: true },
    { kolon: 'kod', artan: true },
    { kolon: 'id', artan: true },
  ]

  it('tek sorgu atar: yalnız katalog_aile (model tablosuna ayrı sorgu yok), gömülü sayım ve iki süzgeç, kararlı sıra (sira, kod, id) ve aralık', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await kategoriModelSayilari(istemci)
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toMatchObject({
      tablo: 'katalog_aile',
      secim: 'id,kategori_id,kod,ad_tr,ad_en,kisa_ad_tr,kisa_ad_en,kisa_ad_kayit:seri_kaydi->kisaAd,slug_tr,slug_en,kapak_gorsel_yol,tur_sira,katalog_model(id)',
      tekil: false,
      gomulu: ['katalog_model'],
    })
    expect(cagrilar[0]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
      { tur: 'eq', kolon: 'katalog_model.durum', deger: 'yayinda' },
    ])
    expect(cagrilar[0]?.siralar).toEqual(SAYIM_SIRASI)
    expect(cagrilar[0]?.aralik).toEqual({ bas: 0, son: 499 })
  })

  it('1000 satır sınırı: 1306 seri sayfa sayfa okunur ve hiçbiri düşmez (sahte motor 1000\'de keser)', async () => {
    const seriler = Array.from({ length: 1306 }, (_, i) => satir({ id: `a-${String(i).padStart(4, '0')}`, kod: `s${i}`, kategori_id: i % 2 === 0 ? 'k-cift' : 'k-tek' }))
    const modeller = seriler.map((s, i) => model({ id: `m-${i}`, aile_id: s['id'] }))
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_aile: seriler, katalog_model: modeller } })
    const tumu = await kategoriModelSayilari(istemci)
    expect(tumu).toMatchObject([
      { kategori_id: 'k-cift', model_sayisi: 653, kapak_gorsel_yol: null },
      { kategori_id: 'k-tek', model_sayisi: 653, kapak_gorsel_yol: null },
    ])
    // Seri listesi de 1000 satır sınırına takılmaz: her kategoride 653 seri, hiçbiri düşmemiş.
    expect(tumu.map((s) => s.seriler?.length)).toEqual([653, 653])
    expect(cagrilar.map((c) => c.aralik)).toEqual([
      { bas: 0, son: 499 },
      { bas: 500, son: 999 },
      { bas: 1000, son: 1499 },
    ])
    // Üç sayfa AYNI tam sırayı kullanır: sıra sayfadan sayfaya değişirse satır atlanır ya da tekrarlanır.
    for (const c of cagrilar) expect(c.siralar).toEqual(SAYIM_SIRASI)
  })

  it('kapak sırası sunucuda uygulanır: sira en küçük olan seri id sırasına göre 1306. satır olsa da kapağı onunundur', async () => {
    const KAPAK_ILK = 'https://medya.venthub.com.tr/id-sirasinda-ilk.jpg'
    const KAPAK_SIRALI = 'https://medya.venthub.com.tr/sira-sirasinda-ilk.jpg'
    const seriler = Array.from({ length: 1306 }, (_, i) => {
      const id = `a-${String(i).padStart(4, '0')}`
      if (i === 0) return satir({ id, kod: `s${i}`, kategori_id: 'k-tek', sira: 5, kapak_gorsel_yol: KAPAK_ILK })
      if (i === 1305) return satir({ id, kod: `s${i}`, kategori_id: 'k-tek', sira: 1, kapak_gorsel_yol: KAPAK_SIRALI })
      return satir({ id, kod: `s${i}`, kategori_id: 'k-tek', sira: 5 })
    })
    const modeller = seriler.map((s, i) => model({ id: `m-${i}`, aile_id: s['id'] }))
    const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: seriler, katalog_model: modeller } })
    expect(await kategoriModelSayilari(istemci)).toMatchObject([{ kategori_id: 'k-tek', model_sayisi: 1306, kapak_gorsel_yol: KAPAK_SIRALI }])
  })

  it('iç kolonlar sızmaz: sonuç yalnız kategori kimliği, sayı, seri kapağı ve seri listesidir; seçim iç kolon taşımaz', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    for (const s of await kategoriModelSayilari(istemci)) {
      expect(Object.keys(s).sort()).toEqual(['kapak_gorsel_yol', 'kategori_id', 'model_sayisi', 'seriler'])
      for (const seri of s.seriler ?? []) {
        expect(Object.keys(seri).sort()).toEqual(['ad_en', 'ad_tr', 'id', 'kapak_gorsel_yol', 'kisa_ad_en', 'kisa_ad_kayit', 'kisa_ad_tr', 'kod', 'model_sayisi', 'slug_en', 'slug_tr'])
      }
    }
    expect(cagrilar[0]?.secim).not.toMatch(/tenant_id|kaynak|created_at|updated_at/)
  })

  describe('seri kapağı (kategorinin menü fotoğrafı için yedek, aynı sorgudan)', () => {
    const KAPAK_A = 'https://medya.venthub.com.tr/a.jpg'
    const KAPAK_B = 'https://medya.venthub.com.tr/b.jpg'
    const kapakli = (o: SatirVerisi): SatirVerisi => satir({ kategori_id: 'k-kanal', ...o })
    const kapagi = async (aileler: SatirVerisi[], kategori = 'k-kanal'): Promise<string | null | undefined> => {
      const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: aileler, katalog_model: MODELLER } })
      return (await kategoriModelSayilari(istemci)).find((s) => s.kategori_id === kategori)?.kapak_gorsel_yol
    }

    it('kategorinin serileri arasında sıradaki İLK dolu kapak seçilir (okuma sırası değil, sira-kod-id sırası)', async () => {
      expect(await kapagi([kapakli({ id: 'a-b', kod: 'b', kapak_gorsel_yol: KAPAK_B }), kapakli({ id: 'a-a', kod: 'a', kapak_gorsel_yol: KAPAK_A })])).toBe(KAPAK_A)
      // a-a kapağı boşsa sıradaki dolu olan (a-b) alınır.
      expect(await kapagi([kapakli({ id: 'a-a', kod: 'a', kapak_gorsel_yol: null }), kapakli({ id: 'a-b', kod: 'b', kapak_gorsel_yol: KAPAK_B })])).toBe(KAPAK_B)
    })

    // Kapak, kategori sayfasının seri listesindeki (`kategoriSerileri`: sira, kod) İLK dolu kapaklı seridir. Her testte kazanan ölçütten SONRAKİ
    // ölçütler ters sonuç verecek biçimde veri kurulur: anahtar sırası yanlışsa (ya da bir anahtar eksikse) test kırmızı olur.
    describe('sıra: sira, sonra kod, sonra id', () => {
      const modelli = (aileler: SatirVerisi[]): SatirVerisi[] => aileler.map((a) => model({ id: `m-${String(a['id'])}`, aile_id: a['id'] }))
      const sirayla = async (aileler: SatirVerisi[]): Promise<string | null | undefined> => {
        const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: aileler, katalog_model: modelli(aileler) } })
        return (await kategoriModelSayilari(istemci)).find((s) => s.kategori_id === 'k-kanal')?.kapak_gorsel_yol
      }

      it('sira önce gelir: küçük sira, büyük kod ve büyük id taşısa da kazanır', async () => {
        const aileler = [
          kapakli({ id: 'a-1', kod: 'a', sira: 2, kapak_gorsel_yol: KAPAK_B }),
          kapakli({ id: 'a-9', kod: 'z', sira: 1, kapak_gorsel_yol: KAPAK_A }),
        ]
        expect(await sirayla(aileler)).toBe(KAPAK_A)
        expect(await sirayla([...aileler].reverse())).toBe(KAPAK_A)
      })

      it('sira eşitse kod belirler: küçük kod, büyük id taşısa da kazanır', async () => {
        const aileler = [
          kapakli({ id: 'a-1', kod: 'z', sira: 1, kapak_gorsel_yol: KAPAK_B }),
          kapakli({ id: 'a-9', kod: 'b', sira: 1, kapak_gorsel_yol: KAPAK_A }),
        ]
        expect(await sirayla(aileler)).toBe(KAPAK_A)
        expect(await sirayla([...aileler].reverse())).toBe(KAPAK_A)
      })

      it('sira ve kod eşitse id belirler (gerçekte kod kiracıda tekildir; id son anahtardır ve sayfalamayı kesin sıralı tutar)', async () => {
        const aileler = [
          kapakli({ id: 'a-2', kod: 'x', sira: 1, kapak_gorsel_yol: KAPAK_B }),
          kapakli({ id: 'a-1', kod: 'x', sira: 1, kapak_gorsel_yol: KAPAK_A }),
        ]
        expect(await sirayla(aileler)).toBe(KAPAK_A)
        expect(await sirayla([...aileler].reverse())).toBe(KAPAK_A)
      })

      it('sıradaki seri kapaksızsa kapak, sıradaki İLK DOLU olandan gelir (sira ya da kod önde diye boş kapak kazanmaz)', async () => {
        const aileler = [
          kapakli({ id: 'a-1', kod: 'a', sira: 1, kapak_gorsel_yol: null }),
          kapakli({ id: 'a-2', kod: 'b', sira: 2, kapak_gorsel_yol: '  ' }),
          kapakli({ id: 'a-3', kod: 'c', sira: 3, kapak_gorsel_yol: KAPAK_B }),
          kapakli({ id: 'a-4', kod: 'd', sira: 4, kapak_gorsel_yol: KAPAK_A }),
        ]
        expect(await sirayla(aileler)).toBe(KAPAK_B)
      })
    })

    it('hiçbir serinin kapağı yoksa null; boşluktan ibaret kapak da boştur', async () => {
      expect(await kapagi([kapakli({ id: 'a-a', kod: 'a' }), kapakli({ id: 'a-b', kod: 'b' })])).toBeNull()
      expect(await kapagi([kapakli({ id: 'a-a', kod: 'a', kapak_gorsel_yol: '   ' }), kapakli({ id: 'a-b', kod: 'b', kapak_gorsel_yol: KAPAK_B })])).toBe(KAPAK_B)
    })

    it('kapak yalnız YAYINDAKİ ve yayında modeli olan serinin kapağıdır: taslak/arşiv seri ve modeli kalmayan seri kapak vermez', async () => {
      // a-taslak ve a-arsiv MODELLER'de yayında modele sahip ama seri yayında değil; a-bos serinin modeli yok.
      const aileler = [
        kapakli({ id: 'a-arsiv', kod: 'arsiv', durum: 'arsiv', kapak_gorsel_yol: 'https://medya.venthub.com.tr/arsiv.jpg' }),
        kapakli({ id: 'a-bos', kod: 'bos', kapak_gorsel_yol: 'https://medya.venthub.com.tr/bos.jpg' }),
        kapakli({ id: 'a-taslak', kod: 'taslak', durum: 'taslak', kapak_gorsel_yol: 'https://medya.venthub.com.tr/taslak.jpg' }),
        kapakli({ id: 'a-z', kod: 'z', kapak_gorsel_yol: KAPAK_B }),
      ]
      const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: aileler, katalog_model: [...MODELLER, model({ id: 'mz', aile_id: 'a-z' })] } })
      expect((await kategoriModelSayilari(istemci)).find((s) => s.kategori_id === 'k-kanal')?.kapak_gorsel_yol).toBe(KAPAK_B)
    })

    it('kapak kategoriye aittir: başka kategorinin serisinin kapağı karışmaz', async () => {
      const aileler = [kapakli({ id: 'a-a', kod: 'a', kapak_gorsel_yol: KAPAK_A }), satir({ id: 'a-banyo', kod: 'banyo', kategori_id: 'k-banyo' })]
      expect(await kapagi(aileler, 'k-kanal')).toBe(KAPAK_A)
      expect(await kapagi(aileler, 'k-banyo')).toBeNull()
    })

    it('kapak yeni sorgu açmaz: aynı tek sorgu ve seçimde kapak kolonu vardır, sızan iç kolon yoktur', async () => {
      const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_aile: [kapakli({ id: 'a-a', kod: 'a', kapak_gorsel_yol: KAPAK_A })], katalog_model: MODELLER } })
      await kategoriModelSayilari(istemci)
      expect(cagrilar).toHaveLength(1)
      expect(cagrilar[0]?.secim).toContain('kapak_gorsel_yol')
      expect(cagrilar[0]?.secim).not.toMatch(/tenant_id|kaynak|created_at|updated_at/)
    })
  })

  describe('seriler (URN-244: menünün seri kademesi, aynı sorgudan)', () => {
    it('kategorinin yayındaki ve yayında modeli olan serileri; ad, kısa ad, iki dilin slug\'ı, kapak ve model sayısı ham taşınır', async () => {
      const seri = satir({
        id: 'a-lq', kod: 'lineo-quiet', kategori_id: 'k-kanal', ad_tr: 'Vortice Lineo Quiet', ad_en: 'Vortice Lineo Quiet EN', kisa_ad_tr: 'Lineo Quiet', kisa_ad_en: null, kisa_ad_kayit: null,
        slug_tr: 'lineo-quiet-kanal-fani', slug_en: 'lineo-quiet-duct-fan', kapak_gorsel_yol: ' https://medya.venthub.com.tr/lq.webp ',
      })
      const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: [seri, ...[A, BOS, TASLAK, ARSIV]], katalog_model: [...MODELLER, model({ id: 'mlq1', aile_id: 'a-lq' }), model({ id: 'mlq2', aile_id: 'a-lq' })] } })
      const kanal = (await kategoriModelSayilari(istemci)).find((s) => s.kategori_id === 'k-kanal')
      // Sıra: tur_sira hepsi 0 → (sira, kod): `a` (kod 'a') önce, `lineo-quiet` sonra. Ham değerler değişmeden taşınır (kırpma ve dil seçimi kurucudadır).
      expect(kanal?.seriler).toEqual([
        { id: 'a-a', kod: 'a', ad_tr: 'Ad', ad_en: 'Name', kisa_ad_tr: null, kisa_ad_en: null, kisa_ad_kayit: null, slug_tr: 'slug-tr', slug_en: 'slug-en', kapak_gorsel_yol: null, model_sayisi: 3 },
        {
          id: 'a-lq', kod: 'lineo-quiet', ad_tr: 'Vortice Lineo Quiet', ad_en: 'Vortice Lineo Quiet EN', kisa_ad_tr: 'Lineo Quiet', kisa_ad_en: null, kisa_ad_kayit: null,
          slug_tr: 'lineo-quiet-kanal-fani', slug_en: 'lineo-quiet-duct-fan', kapak_gorsel_yol: ' https://medya.venthub.com.tr/lq.webp ', model_sayisi: 2,
        },
      ])
    })

    it('taslak ve arşiv seri, modeli kalmayan seri listede yoktur; başka kategorinin serisi karışmaz', async () => {
      const { istemci } = sahteVeritabani({ tablolar })
      const sayilar = await kategoriModelSayilari(istemci)
      const kimlikler = (kategori: string): string[] => (sayilar.find((s) => s.kategori_id === kategori)?.seriler ?? []).map((s) => s.id)
      expect(kimlikler('k-kanal')).toEqual(['a-a', 'a-b'])
      expect(kimlikler('k-banyo')).toEqual(['a-banyo'])
      const hepsi = sayilar.flatMap((s) => s.seriler ?? []).map((s) => s.id)
      for (const yok of ['a-taslak', 'a-arsiv', 'a-bos']) expect(hepsi).not.toContain(yok)
    })

    it('kategorinin toplam model sayısı serilerin model sayıları toplamıdır', async () => {
      const { istemci } = sahteVeritabani({ tablolar })
      for (const s of await kategoriModelSayilari(istemci)) {
        expect((s.seriler ?? []).reduce((t, x) => t + x.model_sayisi, 0)).toBe(s.model_sayisi)
      }
    })
  })

  it('veritabanı hatası yutulmaz: boş listeye çevrilmez, KatalogOkumaHatasi olarak yükselir', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile: { message: 'koptu', code: '08006' } } })
    await expect(kategoriModelSayilari(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_aile', kod: '08006' })
  })
})

/**
 * ALT-460: liste okumaları ağır jsonb kolonlarını (`olcu_cizimi`, `seri_kaydi`) TAŞIMAZ; tek seri okumaları (`aileGetir`, `aileAgirGetir`) taşır. Sahte veritabanı
 * seçilmeyen kolonu döndürmez, yani bu testler "seçime ağır kolon girdi mi" ve "kısa ad yedeği JSON yolundan geliyor mu" sorularını ölçer.
 */
describe('ağır jsonb kolonlar (ALT-460)', () => {
  const OLCU = { harf: ['A'], olcu: { 'VRT-1': { A: 100 } } }
  const KAYIT = { kisaAd: { tr: 'Lineo Quiet', en: 'Lineo Quiet EN' }, sss: [{ s: 'x', c: 'y' }], bloklar: [] }
  const AGIR = satir({ id: 'a-agir', kod: 'agir', kategori_id: 'k-kanal', slug_tr: 'agir-tr', slug_en: 'agir-en', olcu_cizimi: OLCU, seri_kaydi: KAYIT })
  const TASLAK_AGIR = satir({ id: 'a-agir-taslak', kod: 'agir-taslak', durum: 'taslak', olcu_cizimi: OLCU, seri_kaydi: KAYIT })
  const tablolar = { katalog_aile: [AGIR, TASLAK_AGIR] }
  const AGIR_ALANLAR = ['olcu_cizimi', 'seri_kaydi']

  it('aileGetir (tek seri) ağır iki alanı taşır', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, 'agir-tr', 'tr')).toMatchObject({ id: 'a-agir', olcu_cizimi: OLCU, seri_kaydi: KAYIT })
  })

  it('aileAgirGetir: yalnız iki ağır alanı, kimlikle ve yayındaki seri için verir; taslak, bilinmeyen ve boş kimlik null (boş kimlik sorgu atmaz)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await aileAgirGetir(istemci, 'a-agir')).toEqual({ olcu_cizimi: OLCU, seri_kaydi: KAYIT })
    expect(cagrilar[0]).toMatchObject({ tablo: 'katalog_aile', secim: 'olcu_cizimi,seri_kaydi', tekil: true })
    expect(await aileAgirGetir(istemci, 'a-agir-taslak')).toBeNull()
    expect(await aileAgirGetir(istemci, 'a-yok')).toBeNull()
    const once = cagrilar.length
    expect(await aileAgirGetir(istemci, '')).toBeNull()
    expect(cagrilar).toHaveLength(once)
  })

  it('aileAgirGetir hatayı yutmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile: { message: 'izin yok', code: '42501' } } })
    await expect(aileAgirGetir(istemci, 'a-agir')).rejects.toMatchObject({ tablo: 'katalog_aile', kod: '42501' })
  })

  it('tumAileAgirlari: kimlik ve ağır alanlar, yalnız yayındakiler, id sırasıyla (derleme anlık görüntüsünün tek ağır okuması)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_aile: [AGIR, TASLAK_AGIR, satir({ id: 'a-0', kod: 'sifir' })] } })
    expect(await tumAileAgirlari(istemci)).toEqual([
      { id: 'a-0', olcu_cizimi: null, seri_kaydi: null },
      { id: 'a-agir', olcu_cizimi: OLCU, seri_kaydi: KAYIT },
    ])
    expect(cagrilar[0]).toMatchObject({ secim: 'id,olcu_cizimi,seri_kaydi' })
  })

  const OKUMALAR: Array<[string, (i: Parameters<typeof kategoriSerileri>[0]) => Promise<Array<{ id: string }>>]> = [
    ['kategoriSerileri', (i) => kategoriSerileri(i, 'k-kanal')],
    ['tumAileler', (i) => tumAileler(i)],
  ]

  it.each(OKUMALAR)('%s liste okumasıdır: seçime ağır alan girmez, satırda yoktur, kısa ad yedeği kisa_ad_kayit gelir', async (_ad, oku) => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    const satirlar = await oku(istemci)
    expect(satirlar.map((s) => s.id)).toEqual(['a-agir'])
    for (const alan of AGIR_ALANLAR) {
      expect(satirlar[0], `${alan} liste satırında`).not.toHaveProperty(alan)
      expect(cagrilar[0]?.secim?.split(','), `${alan} seçimde`).not.toContain(alan)
    }
    expect(cagrilar[0]?.secim).toContain('kisa_ad_kayit:seri_kaydi->kisaAd')
    expect(satirlar[0]).toMatchObject({ kisa_ad_kayit: KAYIT.kisaAd })
  })
})
