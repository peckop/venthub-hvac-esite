// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
// test-destek, `next/cache`i içe alan './yukleyici'den ÖNCE gelir (AsyncLocalStorage kurulumu, test-destek.ts başı).
import { sahteNextOnbellegi, sahteVeritabani, type SatirVerisi, type SahteVeritabani } from './test-destek'

/**
 * URN-188 D3: RSC yükleyicileri (`React.cache` sarmalı). URN-193: katalog yükleyicilerinin içinde kalıcı veri önbelleği de
 * vardır (`unstable_cache`, gerçek; depo `sahteNextOnbellegi` ile taklit). Bu dosya `React.cache` katmanını ve yükleyici
 * davranışını sınar, önce her testte kalıcı depo boşaltılır (kalıcı önbellek testler arasında taşınmaz). Etiket, anahtar ve
 * webhook uyumu `yukleyici.tazeleme.test.ts`'tedir. Not: `React.cache` yalnız bir sunucu render'ı (RSC) içinde
 * önbellekler; vitest'te React'in istemci derlemesi yüklenir ve `cache` her çağrıda işlevi yeniden çalıştırır. Bu yüzden
 * `react` burada, React.cache'in sözleşmesini aynen taklit eden bir bellekleyiciyle değiştirilir: sonuç, ARGÜMANLARIN
 * `Object.is` ile eşitliğine göre saklanır (nesne argümanı her çağrıda yeni olduğundan hiç isabet etmez; yükleyici bu
 * yüzden yalnız dizgi argüman alır). Gerçek RSC önbelleğinin isabeti vitest'te ölçülemez; bu test sarmalın DOĞRU
 * argümanlarla ve her yükleyicide kurulduğunu kanıtlar.
 */
const { bellekleyici, sunucuIstemcisi, okumaIstemcisi } = vi.hoisted(() => {
  const depolar: Array<Array<{ args: unknown[]; sonuc: unknown }>> = []
  return {
    bellekleyici: {
      cache: <A extends unknown[], R>(islev: (...args: A) => R) => {
        const depo: Array<{ args: unknown[]; sonuc: unknown }> = []
        depolar.push(depo)
        return (...args: A): R => {
          const isabet = depo.find((g) => g.args.length === args.length && g.args.every((a, i) => Object.is(a, args[i])))
          if (isabet !== undefined) return isabet.sonuc as R
          const sonuc = islev(...args)
          depo.push({ args, sonuc })
          return sonuc
        }
      },
      /** Her testin başında istek sınırını taklit eder: tüm bellekleri boşaltır. */
      temizle: () => {
        for (const depo of depolar) depo.length = 0
      },
      depoSayisi: () => depolar.length,
    },
    sunucuIstemcisi: vi.fn(),
    okumaIstemcisi: vi.fn(),
  }
})

vi.mock('react', async (asil) => ({ ...(await asil<typeof import('react')>()), cache: bellekleyici.cache }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: sunucuIstemcisi }))
vi.mock('@/lib/supabase/okuma', () => ({ supabaseOkumaIstemcisi: okumaIstemcisi }))

import * as yukleyici from './yukleyici'

const ICLER = { tenant_id: 'kiraci-1', durum: 'yayinda', kaynak: 'ic-kaynak', created_at: 'x', updated_at: 'x' }
const KATEGORI: SatirVerisi = {
  id: 'k-fan', ust_id: null, kademe: 1, kod: 'fanlar', baslik: false, slug_tr: 'fanlar', slug_en: 'fans', ad_tr: 'Fanlar', ad_en: 'Fans',
  kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 1, ...ICLER,
}
const MARKA: SatirVerisi = {
  id: 'm-v', kod: 'vortice', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
  yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1, ...ICLER,
}
const AILE: SatirVerisi = {
  id: 'a-l', marka_id: 'm-v', kategori_id: 'k-fan', ust_aile_id: null, kod: 'lineo', seri_kodu: null, ad_tr: 'Lineo', ad_en: 'Lineo',
  kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'lineo-tr', slug_en: 'lineo-en', aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 1, ...ICLER,
}
const UST_AILE: SatirVerisi = {
  id: 'ua-l', marka_id: 'm-v', kod: 'lineo-hat', ad: 'Lineo', slug_tr: 'lineo-serisi', slug_en: 'lineo-range', sira: 1, ...ICLER,
}
const MODEL: SatirVerisi = {
  id: 'mo-1', aile_id: 'a-l', sku: 'VRT-1', model_kodu: null, ad_tr: 'M1', ad_en: 'M1', kisa_aciklama_tr: null, kisa_aciklama_en: null,
  slug_tr: 'm1-tr', slug_en: 'm1-en', teknik: { debi_m3h: 260 }, ekstra: null, kontrol: null, hiz_profili: null, isi_egrisi: null,
  teklif_modu: true, kdv_orani: 20, hiz_profili_kaynak: null, isi_egrisi_kaynak: null, ...ICLER,
}
const GORSEL: SatirVerisi = { id: 'g-1', model_id: 'mo-1', yol: 'https://medya.venthub.com.tr/a.jpg', foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null, ...ICLER }
const OZELLIK_GRUP: SatirVerisi = { id: 'og', kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1, ...ICLER }
const OZELLIK: SatirVerisi = { id: 'oz', anahtar: 'debi_m3h', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'performans', birim: 'm³/h', bicim: null, sira: 1, ...ICLER }
const ALAN: SatirVerisi = { id: 'u-1', kume_id: null, kod: 'mutfak', sira: 1, ad_tr: 'Mutfak', ad_en: 'Kitchen', adres_tr: null, adres_en: null, onay: 'x', ...ICLER }
const BAGLANTI: SatirVerisi = { id: 'b-1', aile_id: 'a-l', alan_id: 'u-1', ...ICLER }
const MAHAL: SatirVerisi = { id: 'h-1', kod: 'konut', tip: 'bina', ad_tr: 'Konut', ad_en: 'Residential', mekanlar: [], baslik_tr: null, baslik_en: null, alt_tr: null, alt_en: null, hikaye_metin_tr: null, hikaye_metin_en: null, ...ICLER }
const PARCA: SatirVerisi = { id: 'p-1', mahal_id: 'h-1', bolum_id: 'bo-1', sira: 0, ...ICLER }
const BOLUM: SatirVerisi = { id: 'bo-1', alan_id: 'u-1', kod: 'banyo', sira: 0, ad_tr: 'Banyo', ad_en: 'Bath', kural_etiket: null, kural_tur: [], ...ICLER }
const KALEM: SatirVerisi = { id: 'kl-1', bolum_id: 'bo-1', aile_id: 'a-l', sira: 0, haric: false, ...ICLER }
const KADEME: SatirVerisi = {
  id: 'kd-1', model_id: 'mo-1', kademe_no: 1, etiket_tr: 'En düşük', etiket_en: 'Lowest', guc_w: 12, akim_a: null, devir_dk: null, debi_m3h: 180, basinc_pa: null,
  ses_lp_dba: 28, ses_lp_mesafe_m: 2, egri_pq: null, egri_pw: null, ses_lw: null, ses_lp: null, basinc_turu: 'statik', kalite: 'B', ...ICLER,
}
/** `React.cache` argümanları kimlikle karşılaştırır: aynı render'da aynı dizi örneği tek okuma sayılır (liste testi bunu ölçer). */
const SERI_MODEL_KIMLIKLERI: readonly string[] = ['mo-1']
const SSS: SatirVerisi = { id: 's-1', kategori_id: 'k-fan', sira: 1, soru_tr: 'Soru', soru_en: 'Question', cevap_tr: 'Cevap', cevap_en: 'Answer', ...ICLER }
const AYAR: SatirVerisi = {
  id: 'va-1', garanti_yil: 2, stok_gosterimi: 'gizle', sosyal: [], sirket: { unvan: 'ic' }, yasal_deger: {}, satis_kipi: 'ic', ...ICLER,
}

const YASAL: SatirVerisi = {
  id: 'y-1', kod: 'kvkk', baslik_tr: 'KVKK', baslik_en: 'Privacy', govde_tr: 'Gövde', govde_en: 'Body', surum: '1.0', yururluk: '2026-01-01', ...ICLER,
}
/** Yasal metin okumalarının sabit günü (sürüm kuralının "bugün"ü; yükleyici anahtarında gün vardır). */
const BUGUN = '2026-12-14'

const TABLOLAR = {
  katalog_kategori: [KATEGORI],
  katalog_marka: [MARKA],
  katalog_aile: [AILE, { ...AILE, id: 'a-l-ust', kod: 'lineo-ust', slug_tr: 'lineo-ust-tr', slug_en: 'lineo-ust-en', ust_aile_id: 'ua-l' }],
  katalog_ust_aile: [UST_AILE],
  katalog_model: [MODEL],
  katalog_model_gorsel: [GORSEL],
  katalog_ozellik_grup: [OZELLIK_GRUP],
  katalog_ozellik: [OZELLIK],
  katalog_ozellik_deger: [],
  uygulama_alani: [ALAN],
  katalog_aile_uygulama: [BAGLANTI],
  uygulama_mahal: [MAHAL],
  uygulama_mahal_parca: [PARCA],
  uygulama_bolumu: [BOLUM],
  uygulama_bolum_kalemi: [KALEM],
  katalog_model_kademe: [KADEME],
  katalog_kategori_sss: [SSS],
  vitrin_ayari: [AYAR],
  icerik_yasal: [YASAL, { ...YASAL, id: 'y-2', surum: '2.0', yururluk: '2027-01-01' }],
  icerik_yazi: [{ id: 'yz-1', kod: 'fan', tur: 'rehber', slug_tr: 'fan', slug_en: null, baslik_tr: 'Fan', baslik_en: null, kart_ozeti_tr: 'Özet', kart_ozeti_en: null, raf: 'konfor', ...ICLER }],
  icerik_yazi_aile: [{ id: 'ya-1', yazi_id: 'yz-1', aile_id: 'a-l', sira: 10, ...ICLER }],
}

let sahte: SahteVeritabani
const kalici = sahteNextOnbellegi()
afterAll(() => kalici.sok())

/**
 * Bellekli (React.cache) 34 katalog yükleyicisi (URN-202: markaSerileriYukle; URN-212 D4: rehberListesiYukle ve rehberAileBaglariYukle;URN-212 D3: mahalListesiYukle, mahalParcalariYukle, uygulamaBolumleriYukle, bolumKalemleriYukle, aileUygulamaEtiketleriYukle ve yayindakiSerilerYukle; URN-212: fotografliModellerYukle; URN-213: kategoriModelSayilariYukle ve menuKategoriAgaciYukle; URN-189 D1: kategoriSerileriYukle; URN-190: ustAileYukle ve ustAileSerileriYukle; URN-195: modelKademeleriYukle,
 * kategoriSssYukle ve vitrinAyariYukle; URN-197: yasalMetniYukle ve yasalMetinleriYukle dahil), her biri tek çağrıyla. Hem sarmal testleri hem hata yolu testi (URN-189 D0)
 * buradan beslenir: yeni yükleyici eklenince iki test birden kapsar, listede unutulması "sarmal sayısı" testini düşürür.
 * Fiyat yükleyicileri (vitrinFiyatlariYukle, modelFiyatiYukle) bu listede DEĞİLDİR: çerezli sunucu istemcisi kullanırlar.
 */
const YUKLEYICILER: Array<[string, () => Promise<unknown>]> = [
  ['kategoriAgaciYukle', () => yukleyici.kategoriAgaciYukle()],
  ['kategoriYukle', () => yukleyici.kategoriYukle('fanlar', 'tr')],
  ['markaListesiYukle', () => yukleyici.markaListesiYukle()],
  ['markaYukle', () => yukleyici.markaYukle('vortice')],
  ['markaSerileriYukle', () => yukleyici.markaSerileriYukle()],
  ['aileYukle', () => yukleyici.aileYukle('lineo-tr', 'tr')],
  ['aileAgirYukle', () => yukleyici.aileAgirYukle('a-l')],
  ['aileModelleriYukle', () => yukleyici.aileModelleriYukle('a-l')],
  ['aileModelSiralariYukle', () => yukleyici.aileModelSiralariYukle('a-l')],
  ['seriModelleriTopluYukle', () => yukleyici.seriModelleriTopluYukle(['a-l'])],
  ['yayindakiSkularYukle', () => yukleyici.yayindakiSkularYukle(SERI_MODEL_KIMLIKLERI)],
  ['yayindakiModelAdlariYukle', () => yukleyici.yayindakiModelAdlariYukle(SERI_MODEL_KIMLIKLERI)],
  ['ustAileYukle', () => yukleyici.ustAileYukle('lineo-serisi', 'tr')],
  ['ustAileKimlikleYukle', () => yukleyici.ustAileKimlikleYukle('ua-l')],
  ['ustAileIcerikYukle', () => yukleyici.ustAileIcerikYukle('ua-l')],
  ['ustAileSerileriYukle', () => yukleyici.ustAileSerileriYukle('ua-l')],
  ['kategoriSerileriYukle', () => yukleyici.kategoriSerileriYukle('k-fan')],
  ['kategoriModelSayilariYukle', () => yukleyici.kategoriModelSayilariYukle()],
  ['menuKategoriAgaciYukle', () => yukleyici.menuKategoriAgaciYukle()],
  ['modelYukle', () => yukleyici.modelYukle('VRT-1')],
  ['modelAdresiyleYukle', () => yukleyici.modelAdresiyleYukle('m1-tr-p-vrt-1', 'tr')],
  ['modelGorselleriYukle', () => yukleyici.modelGorselleriYukle('mo-1')],
  ['modelGalerileriYukle', () => yukleyici.modelGalerileriYukle(['mo-1'])],
  ['fotografliModellerYukle', () => yukleyici.fotografliModellerYukle()],
  ['seriGorselYollariYukle', () => yukleyici.seriGorselYollariYukle()],
  ['ozellikSozlugunuYukle', () => yukleyici.ozellikSozlugunuYukle()],
  ['uygulamaAlanlariYukle', () => yukleyici.uygulamaAlanlariYukle()],
  ['aileUygulamaAlanlariYukle', () => yukleyici.aileUygulamaAlanlariYukle('a-l')],
  ['mahalListesiYukle', () => yukleyici.mahalListesiYukle()],
  ['mahalParcalariYukle', () => yukleyici.mahalParcalariYukle()],
  ['uygulamaBolumleriYukle', () => yukleyici.uygulamaBolumleriYukle()],
  ['bolumKalemleriYukle', () => yukleyici.bolumKalemleriYukle()],
  ['aileUygulamaEtiketleriYukle', () => yukleyici.aileUygulamaEtiketleriYukle()],
  ['yayindakiSerilerYukle', () => yukleyici.yayindakiSerilerYukle()],
  ['modelKademeleriYukle', () => yukleyici.modelKademeleriYukle('mo-1')],
  ['seriSesKademeleriYukle', () => yukleyici.seriSesKademeleriYukle(SERI_MODEL_KIMLIKLERI, 'tr')],
  ['seriEgriKademeleriYukle', () => yukleyici.seriEgriKademeleriYukle(SERI_MODEL_KIMLIKLERI, 'tr')],
  ['kategoriSssYukle', () => yukleyici.kategoriSssYukle('k-fan')],
  ['tumSssYukle', () => yukleyici.tumSssYukle()],
  ['vitrinAyariYukle', () => yukleyici.vitrinAyariYukle()],
  ['yasalMetniYukle', () => yukleyici.yasalMetniYukle('kvkk', BUGUN)],
  ['yasalMetinleriYukle', () => yukleyici.yasalMetinleriYukle(BUGUN)],
  ['rehberListesiYukle', () => yukleyici.rehberListesiYukle()],
  ['rehberAileBaglariYukle', () => yukleyici.rehberAileBaglariYukle()],
  ['yaziOzetleriYukle', () => yukleyici.yaziOzetleriYukle()],
  ['yaziYukle', () => yukleyici.yaziYukle('a-yazi')],
]

beforeEach(() => {
  bellekleyici.temizle()
  kalici.temizle()
  sunucuIstemcisi.mockReset()
  sahte = sahteVeritabani({ tablolar: TABLOLAR })
  sunucuIstemcisi.mockImplementation(async () => sahte.istemci)
  okumaIstemcisi.mockReset()
  okumaIstemcisi.mockImplementation(() => sahte.istemci)
})

describe('yükleyici sarmalı', () => {
  it('aynı argümanla iki çağrı tek veritabanı sorgusu atar (art arda ve eşzamanlı)', async () => {
    const ilk = await yukleyici.kategoriYukle('fanlar', 'tr')
    const ikinci = await yukleyici.kategoriYukle('fanlar', 'tr')
    expect(ikinci).toBe(ilk)
    expect(sahte.cagrilar).toHaveLength(1)
    expect(okumaIstemcisi).toHaveBeenCalledTimes(1)
    expect(sunucuIstemcisi).not.toHaveBeenCalled()

    const [a, b] = await Promise.all([yukleyici.markaYukle('vortice'), yukleyici.markaYukle('vortice')])
    expect(a).toBe(b)
    expect(sahte.cagrilar.filter((c) => c.tablo === 'katalog_marka')).toHaveLength(1)
  })

  it('farklı dil ayrı sorgudur ve doğru slug kolonunu okur (önbellek anahtarında dil var)', async () => {
    const tr = await yukleyici.kategoriYukle('fanlar', 'tr')
    const en = await yukleyici.kategoriYukle('fans', 'en')
    expect(tr).toMatchObject({ id: 'k-fan' })
    expect(en).toMatchObject({ id: 'k-fan' })
    expect(sahte.cagrilar).toHaveLength(2)
    expect(sahte.cagrilar.map((c) => c.suzgecler.find((s) => s.kolon.startsWith('slug'))?.kolon)).toEqual(['slug_tr', 'slug_en'])

    // Aynı slug, başka dil: Türkçe slug İngilizce kolonda yoktur; ayrı sorgu ve ayrı sonuç.
    expect(await yukleyici.kategoriYukle('fanlar', 'en')).toBeNull()
    expect(sahte.cagrilar).toHaveLength(3)
  })

  it('farklı slug ayrı sorgudur', async () => {
    await yukleyici.aileYukle('lineo-tr', 'tr')
    await yukleyici.aileYukle('baska-tr', 'tr')
    expect(sahte.cagrilar).toHaveLength(2)
  })

  it('ustAileYukle: dil önbellek anahtarındadır, doğru slug kolonunu okur ve başka dilin slug\'ını bulmaz', async () => {
    const tr = await yukleyici.ustAileYukle('lineo-serisi', 'tr')
    const en = await yukleyici.ustAileYukle('lineo-range', 'en')
    expect(tr).toMatchObject({ id: 'ua-l', ad: 'Lineo' })
    expect(en).toMatchObject({ id: 'ua-l', ad: 'Lineo' })
    expect(sahte.cagrilar.map((c) => c.suzgecler.find((s) => s.kolon.startsWith('slug'))?.kolon)).toEqual(['slug_tr', 'slug_en'])
    expect(await yukleyici.ustAileYukle('lineo-range', 'tr')).toBeNull()
    expect(sahte.cagrilar).toHaveLength(3)
    expect(sahte.cagrilar.every((c) => c.tablo === 'katalog_ust_aile')).toBe(true)
  })

  it('ustAileKimlikleYukle (URN-260): kimlikle okur, yayında olmayan ya da olmayan kimlik null verir; kimlik başına ayrı sorgudur', async () => {
    expect(await yukleyici.ustAileKimlikleYukle('ua-l')).toMatchObject({ id: 'ua-l', ad: 'Lineo', slug_tr: 'lineo-serisi', slug_en: 'lineo-range' })
    expect(await yukleyici.ustAileKimlikleYukle('ua-yok')).toBeNull()
    expect(sahte.cagrilar).toHaveLength(2)
    expect(sahte.cagrilar.every((c) => c.tablo === 'katalog_ust_aile' && c.suzgecler.some((s) => s.kolon === 'id'))).toBe(true)
  })

  it('ustAileSerileriYukle: üst aile kimliğine bağlı serileri verir; farklı kimlik ayrı sorgudur', async () => {
    const seriler = await yukleyici.ustAileSerileriYukle('ua-l')
    expect(seriler.map((s) => s.id)).toEqual(['a-l-ust'])
    expect(await yukleyici.ustAileSerileriYukle('ua-yok')).toEqual([])
    expect(sahte.cagrilar).toHaveLength(2)
    expect(sahte.cagrilar.every((c) => c.tablo === 'katalog_aile')).toBe(true)
  })

  it('kategoriSerileriYukle: kategori kimliğine bağlı serileri verir; farklı kimlik ayrı sorgudur (URN-189 D1)', async () => {
    const seriler = await yukleyici.kategoriSerileriYukle('k-fan')
    expect(seriler.map((s) => s.id).sort()).toEqual(['a-l', 'a-l-ust'])
    expect(await yukleyici.kategoriSerileriYukle('k-yok')).toEqual([])
    expect(sahte.cagrilar).toHaveLength(2)
    expect(sahte.cagrilar.every((c) => c.tablo === 'katalog_aile')).toBe(true)
    expect(sahte.cagrilar[0]?.suzgecler).toContainEqual({ tur: 'eq', kolon: 'kategori_id', deger: 'k-fan' })
  })

  it('kategoriModelSayilariYukle: kategori başına yayındaki model sayısı, TEK sorgu (katalog_aile + gömülü model sayımı); argümansız tekrarda sorgu atmaz (URN-213)', async () => {
    const ilk = await yukleyici.kategoriModelSayilariYukle()
    expect(ilk).toMatchObject([{ kategori_id: 'k-fan', model_sayisi: 1, kapak_gorsel_yol: null }])
    // URN-244: aynı tek sorgudan kategorinin seri listesi de gelir (yeni sorgu yok).
    expect(ilk[0]?.seriler).toHaveLength(1)
    expect(await yukleyici.kategoriModelSayilariYukle()).toBe(ilk)
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['katalog_aile'])
    expect(sahte.cagrilar[0]?.gomulu).toEqual(['katalog_model'])
    expect(sunucuIstemcisi).not.toHaveBeenCalled()
  })

  it('fotografliModellerYukle: model fotoğrafı olan model kimlikleri, argümansız (tüm şeritler tek okuma); tekrarda sorgu atmaz (URN-212)', async () => {
    const ilk = await yukleyici.fotografliModellerYukle()
    expect(ilk).toEqual(['mo-1'])
    expect(await yukleyici.fotografliModellerYukle()).toBe(ilk)
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['katalog_model_gorsel'])
    expect(sunucuIstemcisi).not.toHaveBeenCalled()
  })

  it('menuKategoriAgaciYukle: sayfaların ağacıyla AYNI servis ve AYNI veri, ama AYRI önbellek girdisi (menü etiketi sayfa etiketinden ayrıdır, URN-213)', async () => {
    const sayfaAgaci = await yukleyici.kategoriAgaciYukle()
    const menuAgaci = await yukleyici.menuKategoriAgaciYukle()
    expect(menuAgaci).toEqual(sayfaAgaci)
    expect(await yukleyici.menuKategoriAgaciYukle()).toBe(menuAgaci)
    // Ayrı girdi: iki okuma da veritabanına gider (tek girdi olsaydı ikincisi önbellekten gelir ve 1 sorgu olurdu).
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['katalog_kategori', 'katalog_kategori'])
    expect(sunucuIstemcisi).not.toHaveBeenCalled()
  })

  it('seriSesKademeleriYukle (URN-260, URN-341): TEK sorgu, yalnız model_id/kademe_no/etiketler/ses_lp_dba/ses_lp_mesafe_m; Lp boş satır ve başka model gelmez; boş liste sorgu atmaz', async () => {
    const bos = { ...KADEME, id: 'kd-2', kademe_no: 2, ses_lp_dba: null }
    const baska = { ...KADEME, id: 'kd-3', model_id: 'mo-2', kademe_no: 1, ses_lp_dba: 31, ses_lp_mesafe_m: null }
    const dis = { ...KADEME, id: 'kd-4', model_id: 'mo-9', kademe_no: 1, ses_lp_dba: 40 }
    sahte = sahteVeritabani({ tablolar: { ...TABLOLAR, katalog_model_kademe: [KADEME, bos, baska, dis] } })
    okumaIstemcisi.mockImplementation(() => sahte.istemci)
    const satirlar = await yukleyici.seriSesKademeleriYukle(['mo-2', 'mo-1'], 'tr')
    // Ölçüm mesafesi kademe satırından okunur (URN-341): 2 m ve bilinmeyen (null) ayrı gelir, sabit 3 m yok.
    expect(satirlar.map((s) => [s.model_id, s.kademe_no, s.ses_lp_dba, s.ses_lp_mesafe_m])).toEqual([['mo-1', 1, 28, 2], ['mo-2', 1, 31, null]])
    expect(Object.keys(satirlar[0] ?? {}).sort()).toEqual(['etiket_en', 'etiket_tr', 'kademe_no', 'model_id', 'ses_lp', 'ses_lp_dba', 'ses_lp_mesafe_m'])
    // İki model, TEK sorgu (model başına değil).
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['katalog_model_kademe'])
    sahte.cagrilar.length = 0
    expect(await yukleyici.seriSesKademeleriYukle([], 'tr')).toEqual([])
    expect(sahte.cagrilar).toHaveLength(0)
  })

  it('seriEgriKademeleriYukle (URN-278): TEK sorgu, yalnız model_id/kademe_no/etiketler/egri_pq; eğrisi boş satır ve başka model gelmez; boş liste sorgu atmaz', async () => {
    const egrili = { ...KADEME, egri_pq: [[0, 60], [180, 0]] }
    const bos = { ...KADEME, id: 'kd-2', kademe_no: 2, egri_pq: null }
    const baska = { ...KADEME, id: 'kd-3', model_id: 'mo-2', kademe_no: 1, egri_pq: [[0, 40], [90, 0]] }
    const dis = { ...KADEME, id: 'kd-4', model_id: 'mo-9', kademe_no: 1, egri_pq: [[0, 40], [90, 0]] }
    sahte = sahteVeritabani({ tablolar: { ...TABLOLAR, katalog_model_kademe: [egrili, bos, baska, dis] } })
    okumaIstemcisi.mockImplementation(() => sahte.istemci)
    const satirlar = await yukleyici.seriEgriKademeleriYukle(['mo-2', 'mo-1'], 'tr')
    expect(satirlar.map((s) => [s.model_id, s.kademe_no])).toEqual([['mo-1', 1], ['mo-2', 1]])
    expect(Object.keys(satirlar[0] ?? {}).sort()).toEqual(['egri_pq', 'etiket_en', 'etiket_tr', 'kademe_no', 'model_id'])
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['katalog_model_kademe'])
    sahte.cagrilar.length = 0
    expect(await yukleyici.seriEgriKademeleriYukle([], 'tr')).toEqual([])
    expect(sahte.cagrilar).toHaveLength(0)
  })

  it('modelKademeleriYukle ve kategoriSssYukle: ebeveyn kimliğine bağlıdır, farklı kimlik ayrı sorgudur, kendi tablosunu okur (URN-195)', async () => {
    expect((await yukleyici.modelKademeleriYukle('mo-1')).map((k) => k.id)).toEqual(['kd-1'])
    expect(await yukleyici.modelKademeleriYukle('mo-yok')).toEqual([])
    expect((await yukleyici.kategoriSssYukle('k-fan')).map((s) => s.id)).toEqual(['s-1'])
    expect(await yukleyici.kategoriSssYukle('k-yok')).toEqual([])
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['katalog_model_kademe', 'katalog_model_kademe', 'katalog_kategori_sss', 'katalog_kategori_sss'])
    expect(sahte.cagrilar.map((c) => c.suzgecler[0])).toEqual([
      { tur: 'eq', kolon: 'model_id', deger: 'mo-1' },
      { tur: 'eq', kolon: 'model_id', deger: 'mo-yok' },
      { tur: 'eq', kolon: 'kategori_id', deger: 'k-fan' },
      { tur: 'eq', kolon: 'kategori_id', deger: 'k-yok' },
    ])
  })

  it('vitrinAyariYukle: tek sorgu, iç kolon sızmaz (şirket, yasal değer, satış kipi); argümansız tekrarda sorgu atmaz (URN-195)', async () => {
    const ilk = await yukleyici.vitrinAyariYukle()
    expect(ilk).toEqual({ id: 'va-1', garanti_yil: 2, stok_gosterimi: 'gizle', sosyal: [] })
    expect(await yukleyici.vitrinAyariYukle()).toBe(ilk)
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['vitrin_ayari'])
  })

  it('yasalMetniYukle: yürürlükteki sürümü verir (gelecek tarihli gelmez), iç kolon sızmaz; aynı gün tek sorgu, başka gün ayrı sorgu; kod ayrı sorgudur (URN-197)', async () => {
    const ilk = await yukleyici.yasalMetniYukle('kvkk', BUGUN)
    expect(ilk).toEqual({ id: 'y-1', kod: 'kvkk', baslik_tr: 'KVKK', baslik_en: 'Privacy', govde_tr: 'Gövde', govde_en: 'Body', surum: '1.0', yururluk: '2026-01-01' })
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toBe(ilk)
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['icerik_yasal'])

    // Yürürlük günü: 2027-01-01'de 2.0 görünür; bu ayrı bir gün anahtarıdır, dünkü girdi onu yanıtlamaz.
    expect((await yukleyici.yasalMetniYukle('kvkk', '2027-01-01'))?.surum).toBe('2.0')
    expect(sahte.cagrilar).toHaveLength(2)
    expect(await yukleyici.yasalMetniYukle('cerez', BUGUN)).toBeNull()
    expect(sahte.cagrilar).toHaveLength(3)
    expect(sahte.cagrilar.map((c) => c.suzgecler[0])).toEqual([
      { tur: 'eq', kolon: 'kod', deger: 'kvkk' },
      { tur: 'eq', kolon: 'kod', deger: 'kvkk' },
      { tur: 'eq', kolon: 'kod', deger: 'cerez' },
    ])
  })

  it('yürürlük tarihi null olan sürüm hiç gösterilmez: metin yükleyicisi null verir, liste yükleyicisi o kodu dışarıda bırakır (OPS kararı c, URN-197)', async () => {
    const tarihsizYeni = { ...YASAL, id: 'y-n9', surum: '9.0', yururluk: null }
    const yalnizTarihsiz = { ...YASAL, id: 'y-t1', kod: 'tarihsiz-metin', yururluk: null }
    sahte = sahteVeritabani({ tablolar: { ...TABLOLAR, icerik_yasal: [tarihsizYeni, YASAL, yalnizTarihsiz] } })
    expect((await yukleyici.yasalMetniYukle('kvkk', BUGUN))?.id).toBe('y-1')
    expect(await yukleyici.yasalMetniYukle('tarihsiz-metin', BUGUN)).toBeNull()
    expect((await yukleyici.yasalMetinleriYukle(BUGUN)).map((m) => [m.kod, m.surum])).toEqual([['kvkk', '1.0']])
  })

  it('yasalMetniYukle: bugün verilmezse gerçek tarih kullanılır ve aynı gün içinde tekrar sorgu atmaz', async () => {
    await yukleyici.yasalMetniYukle('kvkk')
    await yukleyici.yasalMetniYukle('kvkk')
    expect(sahte.cagrilar).toHaveLength(1)
  })

  it('yasalMetinleriYukle: gövdesiz özet verir, aynı gün tek sorgu; sürümü gelecekte olan kod yok (URN-197)', async () => {
    const liste = await yukleyici.yasalMetinleriYukle(BUGUN)
    expect(liste).toEqual([{ id: 'y-1', kod: 'kvkk', baslik_tr: 'KVKK', baslik_en: 'Privacy', surum: '1.0', yururluk: '2026-01-01' }])
    expect(await yukleyici.yasalMetinleriYukle(BUGUN)).toBe(liste)
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['icerik_yasal'])
    expect((await yukleyici.yasalMetinleriYukle('2027-01-01')).map((m) => m.surum)).toEqual(['2.0'])
  })

  it('dil bağımsız yükleyiciler argümansız çağrılıp tekrarlandığında tek sorgu atar', async () => {
    await yukleyici.kategoriAgaciYukle()
    await yukleyici.kategoriAgaciYukle()
    await yukleyici.markaListesiYukle()
    await yukleyici.markaListesiYukle()
    await yukleyici.uygulamaAlanlariYukle()
    await yukleyici.uygulamaAlanlariYukle()
    expect(sahte.cagrilar.map((c) => c.tablo)).toEqual(['katalog_kategori', 'katalog_marka', 'uygulama_alani'])
  })

  it.each(YUKLEYICILER)('%s: gerçekten sorgular ve ikinci çağrıda yeni sorgu atmaz', async (_ad, cagir) => {
    const ilk = await cagir()
    const sorguSayisi = sahte.cagrilar.length
    expect(sorguSayisi).toBeGreaterThan(0)
    const ikinci = await cagir()
    expect(sahte.cagrilar).toHaveLength(sorguSayisi)
    expect(ikinci).toBe(ilk)
  })

  it('her yükleyici React.cache ile sarılıdır (sarmal sayısı = bellekli yükleyici sayısı)', () => {
    // 30 bellekli yükleyici (`YUKLEYICILER.length`) + fiyat için TEK dizgi anahtarlı sarmal (D4: vitrinFiyatlariYukle ve modelFiyatiYukle onu paylaşır);
    // modelOzellikleriYukle sözlüğü bellekli yükleyiciden alan düz işlevdir; yasalMetniYukle ve yasalMetinleriYukle "bugün" varsayılanını
    // sarmalın DIŞINDA çözüp günü argüman olarak bellekli sarmala verir (URN-197), yani her biri tek sarmaldır.
    expect(bellekleyici.depoSayisi()).toBe(YUKLEYICILER.length + 1)
  })

  it('modelOzellikleriYukle: nesne argümanı bellek anahtarı değildir; sözlük iki çağrıda bir kez okunur', async () => {
    const ilk = await yukleyici.modelOzellikleriYukle({ debi_m3h: 260 }, 'tr')
    const ikinci = await yukleyici.modelOzellikleriYukle({ debi_m3h: 260 }, 'en')
    expect(ilk[0]).toMatchObject({ etiket: 'Performans', ozellikler: [{ anahtar: 'debi_m3h', etiket: 'Debi', deger: 260 }] })
    expect(ikinci[0]).toMatchObject({ etiket: 'Performance', ozellikler: [{ etiket: 'Airflow' }] })
    // Üç sözlük tablosu, bir kez.
    expect(sahte.cagrilar.map((c) => c.tablo).sort()).toEqual(['katalog_ozellik', 'katalog_ozellik_deger', 'katalog_ozellik_grup'])
  })
})

describe('fiyat yükleyicileri (D4)', () => {
  const FIYATLI = { model_id: 'mo-1', net: 1000, brut: 1200, para_birimi: 'TRY' }
  const TEKLIFLI = { model_id: 'mo-2', net: null, brut: null, para_birimi: null }

  beforeEach(() => {
    sahte = sahteVeritabani({ tablolar: TABLOLAR, rpcler: { vitrin_fiyat: () => ({ data: [FIYATLI, TEKLIFLI], error: null }) } })
  })

  it('modelFiyatiYukle: tek modelin fiyatını verir; aynı kimlik ikinci çağrıda yeni RPC atmaz', async () => {
    const ilk = await yukleyici.modelFiyatiYukle('mo-1')
    expect(ilk).toEqual({ durum: 'fiyat', net: 1000, brut: 1200, para: 'TRY' })
    expect(await yukleyici.modelFiyatiYukle('mo-1')).toBe(ilk)
    expect(sahte.rpcCagrilari).toHaveLength(1)
  })

  it('modelFiyatiYukle: teklif modundaki model teklif döner ve fiyat alanı taşımaz', async () => {
    expect(await yukleyici.modelFiyatiYukle('mo-2')).toEqual({ durum: 'teklif' })
  })

  it('vitrinFiyatlariYukle: aynı küme, sıra ve yineleme farkına rağmen tek RPC atar (dizi argümanı Object.is ile isabet etmezdi)', async () => {
    const ilk = await yukleyici.vitrinFiyatlariYukle(['mo-2', 'mo-1'])
    const ikinci = await yukleyici.vitrinFiyatlariYukle(['mo-1', 'mo-2', 'mo-1'])
    expect(ikinci).toBe(ilk)
    expect(sahte.rpcCagrilari).toHaveLength(1)
    expect([...ilk.keys()].sort()).toEqual(['mo-1', 'mo-2'])
  })

  it('farklı küme ayrı RPC atar; tek model ile onu içeren kümenin önbelleği ayrıdır', async () => {
    await yukleyici.vitrinFiyatlariYukle(['mo-1', 'mo-2'])
    await yukleyici.vitrinFiyatlariYukle(['mo-1'])
    expect(sahte.rpcCagrilari).toHaveLength(2)
  })

  it('modelFiyatiYukle ve vitrinFiyatlariYukle([id]) aynı önbelleği paylaşır', async () => {
    await yukleyici.modelFiyatiYukle('mo-1')
    await yukleyici.vitrinFiyatlariYukle(['mo-1'])
    expect(sahte.rpcCagrilari).toHaveLength(1)
  })

  it('vitrinFiyatlariYukle([]) RPC atmaz ve boş sonuç verir', async () => {
    const sonuc = await yukleyici.vitrinFiyatlariYukle([])
    expect(sonuc.size).toBe(0)
    expect(sahte.rpcCagrilari).toHaveLength(0)
  })

  it('101 benzersiz kimlik tipli hatayla reddedilir ve RPC atılmaz', async () => {
    const cok = Array.from({ length: 101 }, (_, i) => `mo-${i}`)
    await expect(yukleyici.vitrinFiyatlariYukle(cok)).rejects.toMatchObject({ name: 'FiyatKimlikSinirHatasi', istenen: 101 })
    expect(sahte.rpcCagrilari).toHaveLength(0)
  })

  it('RPC hatası yutulmaz: KatalogOkumaHatasi olarak yükselir', async () => {
    sahte = sahteVeritabani({
      tablolar: TABLOLAR,
      rpcler: { vitrin_fiyat: () => ({ data: null, error: { message: 'koptu', code: '08006' } }) },
    })
    await expect(yukleyici.modelFiyatiYukle('mo-1')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'vitrin_fiyat', kod: '08006' })
  })

  it('fiyat ÇEREZLİ sunucu istemcisinden okunur, çerezsiz okuma istemcisinden ASLA (bayi fiyatı sessizce standarda düşmesin)', async () => {
    await yukleyici.modelFiyatiYukle('mo-1')
    expect(sunucuIstemcisi).toHaveBeenCalledTimes(1)
    expect(okumaIstemcisi).not.toHaveBeenCalled()
  })

  it('katalog yükleyicileri çerezsiz okuma istemcisini kullanır, çerezli sunucu istemcisini değil (statik/ISR vitrin)', async () => {
    await Promise.all([
      yukleyici.kategoriAgaciYukle(),
      yukleyici.kategoriYukle('fanlar', 'tr'),
      yukleyici.markaListesiYukle(),
      yukleyici.markaYukle('vortice'),
      yukleyici.aileYukle('lineo-tr', 'tr'),
      yukleyici.aileModelleriYukle('a-l'),
      yukleyici.ustAileYukle('lineo-serisi', 'tr'),
      yukleyici.ustAileSerileriYukle('ua-l'),
      yukleyici.kategoriSerileriYukle('k-fan'),
      yukleyici.kategoriModelSayilariYukle(),
      yukleyici.modelYukle('VRT-1'),
      yukleyici.modelGorselleriYukle('mo-1'),
      yukleyici.fotografliModellerYukle(),
      yukleyici.seriGorselYollariYukle(),
      yukleyici.ozellikSozlugunuYukle(),
      yukleyici.uygulamaAlanlariYukle(),
      yukleyici.aileUygulamaAlanlariYukle('a-l'),
      yukleyici.mahalListesiYukle(),
      yukleyici.mahalParcalariYukle(),
      yukleyici.uygulamaBolumleriYukle(),
      yukleyici.bolumKalemleriYukle(),
      yukleyici.aileUygulamaEtiketleriYukle(),
      yukleyici.yayindakiSerilerYukle(),
      yukleyici.yasalMetniYukle('kvkk', BUGUN),
      yukleyici.yasalMetinleriYukle(BUGUN),
      yukleyici.rehberListesiYukle(),
      yukleyici.rehberAileBaglariYukle(),
    ])
    expect(okumaIstemcisi).toHaveBeenCalledTimes(27)
    expect(sunucuIstemcisi).not.toHaveBeenCalled()
  })

  it('sunucu istemcisi kurulamazsa hata aynen yükselir', async () => {
    sunucuIstemcisi.mockRejectedValue(new Error('Supabase ortam değişkeni eksik: NEXT_PUBLIC_SUPABASE_URL'))
    await expect(yukleyici.modelFiyatiYukle('mo-1')).rejects.toThrow('NEXT_PUBLIC_SUPABASE_URL')
  })
})

describe('yükleyici hata yolları', () => {
  // 31 yükleyicinin (`YUKLEYICILER.length`) HEPSİ: okuma istemcisi kurulamazsa hata aynen yükselir ve bir REDDEDİLEN SÖZ olarak gelir. Çağrı `async`
  // değilse atış eşzamanlı olur (`cagir()` satırı testi düşürür): `.then/.catch` ile ya da `await` olmadan kullanan çağıranlar
  // reddedilen söz yerine istisna alır, hata yolu çağırana göre ayrışır.
  it.each(YUKLEYICILER)('%s: okuma istemcisi kurulamazsa (ortam eksik) hata aynen yükselir (reddedilen söz)', async (_ad, cagir) => {
    okumaIstemcisi.mockImplementation(() => {
      throw new Error('Supabase ortam değişkeni eksik: NEXT_PUBLIC_SUPABASE_URL')
    })
    const sonuc = cagir()
    expect(sonuc).toBeInstanceOf(Promise)
    await expect(sonuc).rejects.toThrow('NEXT_PUBLIC_SUPABASE_URL')
    // Hata istemci kurulumunda doğdu: veritabanına hiç sorgu gitmedi.
    expect(sahte.cagrilar).toHaveLength(0)
  })

  it('veritabanı hatası tipli hata olarak yükselir, boş sonuca çevrilmez', async () => {
    sahte = sahteVeritabani({ tablolar: TABLOLAR, hatalar: { katalog_kategori: { message: 'koptu', code: '08006' } } })
    await expect(yukleyici.kategoriAgaciYukle()).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_kategori', kod: '08006' })
  })

  it('veri boşken yükleyiciler boş dizi ya da null verir (hata değil)', async () => {
    sahte = sahteVeritabani({ tablolar: {} })
    expect(await yukleyici.kategoriAgaciYukle()).toEqual([])
    expect(await yukleyici.kategoriModelSayilariYukle()).toEqual([])
    expect(await yukleyici.kategoriYukle('yok', 'tr')).toBeNull()
    expect(await yukleyici.modelAdresiyleYukle('yok-p-x-1', 'tr')).toBeNull()
    // URN-195: kademe ve SSS boş dizi, ayar satırı yoksa null (hata değil).
    expect(await yukleyici.modelKademeleriYukle('mo-1')).toEqual([])
    expect(await yukleyici.kategoriSssYukle('k-fan')).toEqual([])
    expect(await yukleyici.vitrinAyariYukle()).toBeNull()
    // URN-197: yürürlükte sürüm yoksa metin null (boş metin değil), liste boş dizi.
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toBeNull()
    expect(await yukleyici.yasalMetinleriYukle(BUGUN)).toEqual([])
  })
})

describe('yukleyici.ts kaynağı', () => {
  const kaynak = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'yukleyici.ts'), 'utf8')
  // Yorumlar çıkarılır: kural kodu ölçer (açıklama unstable_cache'i anabilir).
  const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  // URN-193: bu dosyanın eski sözleşmesi "unstable_cache kullanmaz (veri önbelleği yok)" idi. Yeni sözleşme: kalıcı önbellek
  // YALNIZ katalog yükleyicilerinde ve YALNIZ `./onbellek` sarmalı üzerinden; fiyat sarmalı ona girmez. Gevşetme değil, bölünme:
  // `unstable_cache` bu dosyada hâlâ geçmez, fiyat hâlâ önbelleksizdir ve ikisi de aşağıda ölçülür.
  it('unstable_cache bu dosyada geçmez; kalıcı önbellek ./onbellek üzerinden ve her katalog yükleyicisinde vardır', () => {
    expect(kod).not.toContain('unstable_cache')
    expect(kod).toContain("from 'react'")
    expect(kod).toContain("from './onbellek'")
    expect(kod.match(/katalogOnbellegi\(/g) ?? []).toHaveLength(YUKLEYICILER.length)
  })

  it('fiyat sarmalı kalıcı önbelleğe ve etiketlere HİÇ girmez (oturuma bağlı sonuç kullanıcılar arasında paylaşılmaz)', () => {
    const baslangic = kod.indexOf('const fiyatlariAnahtarlaYukle')
    expect(baslangic).toBeGreaterThan(0)
    const fiyatBolumu = kod.slice(baslangic)
    expect(fiyatBolumu).not.toMatch(/katalogOnbellegi|unstable_cache|etiket\.|onbellek/)
    // Dosyanın tamamında fiyat etiketi, stok etiketi ve satış kipi etiketi hiç kurulmaz.
    expect(kod).not.toMatch(/etiket\.(fiyat|stok|satisKipi)\(/)
  })

  it('kalıcı önbellekteki her okuma çerezsiz istemciyi kullanır; çerezli fabrika yalnız fiyat sarmalındadır', () => {
    // İki biçim: doğrudan `oku: () => servis(vitrinOkumaIstemcisi()…` ve Map sonucunu diziye çeviren `oku: async () => [...(await servis(vitrinOkumaIstemcisi()…` (aileModelSiralariYukle).
    const okumalar = kod.match(/oku: (?:async )?\(\) => (?:\[\.\.\.\(await )?\w+\((\w+)\(\)/g) ?? []
    expect(okumalar).toHaveLength(YUKLEYICILER.length)
    for (const okuma of okumalar) expect(okuma).toContain('(vitrinOkumaIstemcisi()')
    expect(kod.match(/fiyatOkumaIstemcisi/g) ?? []).toHaveLength(2)
    expect(kod.slice(0, kod.indexOf('const fiyatlariAnahtarlaYukle'))).not.toMatch(/fiyatOkumaIstemcisi\(\)\s*[,)]/)
  })

  it('istemciyi modül düzeyinde değil, her yüklemede fabrikadan alır (kural 2)', () => {
    expect(kod).toMatch(/\(vitrinOkumaIstemcisi\(\)/)
    expect(kaynak).not.toMatch(/^const\s+\w+\s*=\s*(await\s+)?supabaseSunucuIstemcisi/m)
  })

  it('iki giriş, her fabrika tek yerden: katalog çerezsiz, fiyat çerezli (OPS kararı, URN-188; ALT-280)', () => {
    expect(kod).toMatch(/^const vitrinOkumaIstemcisi = \(\) => supabaseOkumaIstemcisi\(\)$/m)
    expect(kod).toMatch(/^const fiyatOkumaIstemcisi = \(\) => supabaseSunucuIstemcisi\(\)$/m)
    expect(kod.match(/supabaseOkumaIstemcisi\(\)/g) ?? []).toHaveLength(1)
    expect(kod.match(/supabaseSunucuIstemcisi\(\)/g) ?? []).toHaveLength(1)
    expect(kod.match(/await fiyatOkumaIstemcisi\(\)/g) ?? []).toHaveLength(1)
  })

  it('fiyat yükleyicisi istemciyi çerezli girişten alır ve RPC adını taşımaz (yalnız fiyat.ts bilir)', () => {
    expect(kod).toMatch(/vitrinFiyatlari\(await fiyatOkumaIstemcisi\(\)/)
    expect(kod).not.toMatch(/vitrinFiyatlari\((await )?vitrinOkumaIstemcisi/)
    expect(kod).not.toContain('vitrin_fiyat')
    expect(kod).not.toMatch(/\.rpc\s*\(/)
  })
})
