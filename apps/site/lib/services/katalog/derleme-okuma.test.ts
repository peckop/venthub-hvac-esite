// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { aileAgirGetir, aileGetir, kategoriSerileri } from './aile'
import { derlemeKataloguKur } from './derleme-okuma'
import { KatalogOkumaHatasi } from './hata'
import { kategoriGetir } from './kategori'
import { aileModelleri, modelAdresiylaGetir, modelGetir, yayindakiSkular } from './model'
import { sahteVeritabani, type SatirVerisi } from './test-destek'
import { ustAileGetir, ustAileKimlikleGetir, ustAileSerileri } from './ust-aile'

/**
 * ALT-426 (Dilim A): derleme anlık görüntüsü, doğrudan servis işlevleriyle AYNI sonucu verir (eşitlik testi: aynı sahte veri iki yoldan okunur), tablo başına
 * sayfalı tek okumayla çalışır (satır kaybı yok: 500/501/1000/1001 satır sınırları), hatayı yutmaz, çağırana paylaşılan satırı vermez (mutasyon haritayı bozmaz).
 */

const ORTAK = { tenant_id: 'kiraci-1', kaynak: 'ic-kaynak', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }

function kategori(oz: SatirVerisi): SatirVerisi {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'k', baslik: false, slug_tr: 'k-tr', slug_en: 'k-en', ad_tr: 'K', ad_en: 'K', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null,
    aciklama_tr: null, aciklama_en: null, kart_kolonlari: null, sira: 0, durum: 'yayinda', ...ORTAK, ...oz,
  }
}
function ustAile(oz: SatirVerisi): SatirVerisi {
  return { id: 'u', marka_id: 'm', kod: 'u', ad: 'U', slug_tr: 'u-tr', slug_en: 'u-en', sira: 0, icerik: null, durum: 'yayinda', ...ORTAK, ...oz }
}
function aile(oz: SatirVerisi): SatirVerisi {
  return {
    id: 'a', marka_id: 'm', kategori_id: 'k-1', ust_aile_id: null, kod: 'a', seri_kodu: null, ad_tr: 'A', ad_en: 'A', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'a-tr', slug_en: 'a-en',
    aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, olcu_cizimi: null, seri_kaydi: null, sira: 0, tur_sira: 0, durum: 'yayinda', ...ORTAK, ...oz,
  }
}
function model(oz: SatirVerisi): SatirVerisi {
  return {
    id: 'm', aile_id: 'a-1', sku: 'SKU-1', model_kodu: null, ad_tr: 'M', ad_en: 'M', kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: 'm-tr', slug_en: 'm-en',
    teknik: { debi: 100 }, teklif_modu: false, ekstra: { a: 1 }, kontrol: null, hiz_profili: [[0, 1]], isi_egrisi: null, durum: 'yayinda', ...ORTAK, ...oz,
  }
}

/** Her özelliği deneyen küçük katalog: başlık düğümü, taslaklar, `tur_sira` 0 / dolu karışımı, kapağı boş ve dolu seri, modeli olmayan seri. */
function katalog(): Record<string, SatirVerisi[]> {
  return {
    katalog_kategori: [
      kategori({ id: 'k-1', kademe: 1, kod: 'konut', slug_tr: 'konut', slug_en: 'residential', sira: 1 }),
      kategori({ id: 'k-2', kademe: 2, ust_id: 'k-1', kod: 'banyo', slug_tr: 'banyo-fanlari', slug_en: 'bathroom-fans', sira: 1 }),
      kategori({ id: 'k-3', kademe: 2, ust_id: 'k-1', kod: 'baslik', baslik: true, slug_tr: 'baslik', slug_en: 'header', sira: 2 }),
      kategori({ id: 'k-4', kademe: 1, kod: 'gizli', slug_tr: 'gizli', slug_en: 'hidden', durum: 'taslak' }),
      kategori({ id: 'k-5', kademe: 2, ust_id: 'k-4', kod: 'yetim', slug_tr: 'yetim', slug_en: 'orphan', sira: 1 }),
    ],
    katalog_ust_aile: [
      ustAile({ id: 'u-1', kod: 'lineo', ad: 'Lineo', slug_tr: 'lineo', slug_en: 'lineo-en' }),
      ustAile({ id: 'u-2', kod: 'punto', ad: 'Punto', slug_tr: 'punto', slug_en: 'punto-en' }),
      ustAile({ id: 'u-3', kod: 'gizli', ad: 'Gizli', slug_tr: 'gizli-ust', slug_en: 'hidden-ust', durum: 'taslak' }),
    ],
    katalog_aile: [
      aile({ id: 'a-1', kod: 'b-seri', kategori_id: 'k-2', ust_aile_id: 'u-1', slug_tr: 'b-seri', slug_en: 'b-range', sira: 2, tur_sira: 0, kapak_gorsel_yol: '   ', seri_kaydi: { kisaAd: { tr: 'B', en: 'B' }, x: 1 } }),
      aile({ id: 'a-2', kod: 'a-seri', kategori_id: 'k-2', ust_aile_id: 'u-1', slug_tr: 'a-seri', slug_en: 'a-range', sira: 2, tur_sira: 2, kapak_gorsel_yol: 'https://m.test/a.webp', seri_kaydi: { olcu: 1 } }),
      aile({ id: 'a-3', kod: 'c-seri', kategori_id: 'k-2', ust_aile_id: 'u-2', slug_tr: 'c-seri', slug_en: 'c-range', sira: 1, tur_sira: 1, kapak_gorsel_yol: 'https://m.test/c.webp' }),
      aile({ id: 'a-4', kod: 'd-seri', kategori_id: 'k-1', slug_tr: 'd-seri', slug_en: 'd-range', sira: 3 }),
      aile({ id: 'a-5', kod: 'modelsiz', kategori_id: 'k-1', slug_tr: 'modelsiz', slug_en: 'no-models', sira: 4 }),
      aile({ id: 'a-6', kod: 'taslak', kategori_id: 'k-2', ust_aile_id: 'u-1', slug_tr: 'taslak-seri', slug_en: 'draft-range', durum: 'taslak' }),
    ],
    katalog_model: [
      model({ id: 'm-1', aile_id: 'a-1', sku: 'AAA-2', slug_tr: 'iki', slug_en: 'two' }),
      model({ id: 'm-2', aile_id: 'a-1', sku: 'AAA-1', slug_tr: 'bir', slug_en: 'one' }),
      model({ id: 'm-3', aile_id: 'a-2', sku: 'BBB-1', slug_tr: 'bbb', slug_en: 'bbb-en' }),
      model({ id: 'm-4', aile_id: 'a-3', sku: 'CCC-1', slug_tr: 'ccc', slug_en: 'ccc-en' }),
      model({ id: 'm-5', aile_id: 'a-4', sku: 'DDD-1', slug_tr: 'ddd', slug_en: 'ddd-en' }),
      model({ id: 'm-6', aile_id: 'a-1', sku: 'TASLAK-1', slug_tr: 'taslak', slug_en: 'draft', durum: 'taslak' }),
      model({ id: 'm-7', aile_id: 'a-6', sku: 'GIZLI-1', slug_tr: 'gizli', slug_en: 'hidden' }),
    ],
  }
}

/** Aynı veriden iki bağımsız istemci: biri anlık görüntüyü, biri doğrudan servisi sınar (istek sayıları karışmaz). */
function ikiYol(tablolar: Record<string, SatirVerisi[]> = katalog()) {
  const derleme = sahteVeritabani({ tablolar })
  const dogrudan = sahteVeritabani({ tablolar })
  return { derleme, dogrudan, katalogu: derlemeKataloguKur() }
}

describe('doğrudan servisle eşitlik (aynı veri, iki yol)', () => {
  it('kategori: slug ile (iki dil, başlık düğümü ve taslak bulunmaz)', async () => {
    const { derleme, dogrudan, katalogu } = ikiYol()
    for (const [slug, dil] of [['konut', 'tr'], ['residential', 'en'], ['banyo-fanlari', 'tr'], ['bathroom-fans', 'en'], ['baslik', 'tr'], ['gizli', 'tr'], ['residential', 'tr'], ['yok', 'en'], ['', 'tr']] as const) {
      expect(await katalogu.kategoriGetir(derleme.istemci, slug, dil)).toEqual(await kategoriGetir(dogrudan.istemci, slug, dil))
    }
    expect(await katalogu.kategoriGetir(derleme.istemci, 'konut', 'tr')).not.toBeNull()
    expect(await katalogu.kategoriGetir(derleme.istemci, 'baslik', 'tr')).toBeNull()
  })

  it('seri: slug ile tek seri (AILE_KOLONLARI, tur_sira yok), kategori serileri (tur_sira ile, tür sırasıyla) ve üst aile serileri', async () => {
    const { derleme, dogrudan, katalogu } = ikiYol()
    for (const [slug, dil] of [['b-seri', 'tr'], ['b-range', 'en'], ['b-seri', 'en'], ['taslak-seri', 'tr'], ['yok', 'tr'], ['', 'en']] as const) {
      expect(await katalogu.aileGetir(derleme.istemci, slug, dil)).toEqual(await aileGetir(dogrudan.istemci, slug, dil))
    }
    expect(Object.keys((await katalogu.aileGetir(derleme.istemci, 'b-seri', 'tr')) ?? {})).not.toContain('tur_sira')
    for (const kimlik of ['k-1', 'k-2', 'k-9', '']) {
      expect(await katalogu.kategoriSerileri(derleme.istemci, kimlik)).toEqual(await kategoriSerileri(dogrudan.istemci, kimlik))
    }
    // tur_sira 1, 2 önce; 0 sonda (turSirasiylaDiz): c-seri, a-seri, sonra b-seri.
    expect((await katalogu.kategoriSerileri(derleme.istemci, 'k-2')).map((s) => s.kod)).toEqual(['c-seri', 'a-seri', 'b-seri'])
    for (const kimlik of ['u-1', 'u-2', 'u-9', '']) {
      expect(await katalogu.ustAileSerileri(derleme.istemci, kimlik)).toEqual(await ustAileSerileri(dogrudan.istemci, kimlik))
    }
    expect(Object.keys((await katalogu.ustAileSerileri(derleme.istemci, 'u-1'))[0] ?? {})).not.toContain('tur_sira')
  })

  it('ALT-460: ağır alanlar yalnız tek seri çıktılarındadır (aileGetir, aileAgirGetir); liste çıktıları (kategori ve üst aile serileri) taşımaz, kısa ad yedeği kisa_ad_kayit gelir', async () => {
    const { derleme, dogrudan, katalogu } = ikiYol()
    expect(await katalogu.aileGetir(derleme.istemci, 'b-seri', 'tr')).toMatchObject({ id: 'a-1', olcu_cizimi: null, seri_kaydi: { kisaAd: { tr: 'B', en: 'B' }, x: 1 } })
    expect(await katalogu.aileGetir(derleme.istemci, 'a-seri', 'tr')).toMatchObject({ id: 'a-2', seri_kaydi: { olcu: 1 } })
    for (const kimlik of ['a-1', 'a-2', 'a-3', 'a-4', 'a-6', 'a-9', '']) {
      expect(await katalogu.aileAgirGetir(derleme.istemci, kimlik)).toEqual(await aileAgirGetir(dogrudan.istemci, kimlik))
    }
    expect(await katalogu.aileAgirGetir(derleme.istemci, 'a-1')).toEqual({ olcu_cizimi: null, seri_kaydi: { kisaAd: { tr: 'B', en: 'B' }, x: 1 } })
    expect(await katalogu.aileAgirGetir(derleme.istemci, 'a-6')).toBeNull()
    const listeler = [...(await katalogu.kategoriSerileri(derleme.istemci, 'k-2')), ...(await katalogu.ustAileSerileri(derleme.istemci, 'u-1'))]
    expect(listeler.length).toBeGreaterThan(0)
    for (const satir of listeler) {
      expect(satir).not.toHaveProperty('olcu_cizimi')
      expect(satir).not.toHaveProperty('seri_kaydi')
      expect(satir).toHaveProperty('kisa_ad_kayit')
    }
    expect(listeler.find((s) => s.id === 'a-1')?.kisa_ad_kayit).toEqual({ tr: 'B', en: 'B' })
  })

  it('ALT-460: liste okuması ağır alanı OKUMAZ (tek katalog_aile isteği); ağır okuma ayrı, süreç başına BİR kez (id, olcu_cizimi, seri_kaydi)', async () => {
    const sahte = sahteVeritabani({ tablolar: katalog() })
    const katalogu = derlemeKataloguKur()
    const agirMi = (secim: string | undefined): boolean => (secim ?? '').split(',').includes('olcu_cizimi')
    await katalogu.kategoriSerileri(sahte.istemci, 'k-2')
    await katalogu.ustAileSerileri(sahte.istemci, 'u-1')
    expect(sahte.cagrilar.filter((c) => c.tablo === 'katalog_aile').map((c) => agirMi(c.secim))).toEqual([false])
    await katalogu.aileGetir(sahte.istemci, 'b-seri', 'tr')
    await katalogu.aileAgirGetir(sahte.istemci, 'a-2')
    await katalogu.aileGetir(sahte.istemci, 'a-seri', 'tr')
    expect(sahte.cagrilar.filter((c) => c.tablo === 'katalog_aile').map((c) => agirMi(c.secim))).toEqual([false, true])
    expect(sahte.cagrilar.find((c) => agirMi(c.secim))?.secim).toBe('id,olcu_cizimi,seri_kaydi')
  })

  it('üst aile: slug ve kimlikle (taslak bulunmaz)', async () => {
    const { derleme, dogrudan, katalogu } = ikiYol()
    for (const [slug, dil] of [['lineo', 'tr'], ['lineo-en', 'en'], ['lineo', 'en'], ['gizli-ust', 'tr'], ['', 'tr']] as const) {
      expect(await katalogu.ustAileGetir(derleme.istemci, slug, dil)).toEqual(await ustAileGetir(dogrudan.istemci, slug, dil))
    }
    for (const kimlik of ['u-1', 'u-3', 'u-9', '']) {
      expect(await katalogu.ustAileKimlikleGetir(derleme.istemci, kimlik)).toEqual(await ustAileKimlikleGetir(dogrudan.istemci, kimlik))
    }
    expect(await katalogu.ustAileKimlikleGetir(derleme.istemci, 'u-3')).toBeNull()
  })

  it('model: serinin özetleri (SKU sırası, taslak yok), SKU listesi, SKU ve adresle tam model', async () => {
    const { derleme, dogrudan, katalogu } = ikiYol()
    for (const kimlik of ['a-1', 'a-2', 'a-5', 'a-6', 'a-9']) {
      expect(await katalogu.aileModelleri(derleme.istemci, kimlik)).toEqual(await aileModelleri(dogrudan.istemci, kimlik))
    }
    expect((await katalogu.aileModelleri(derleme.istemci, 'a-1')).map((m) => m.sku)).toEqual(['AAA-1', 'AAA-2'])
    const skular = ['BBB-1', 'TASLAK-1', 'YOK-1', 'AAA-1', 'AAA-1']
    expect([...(await katalogu.yayindakiSkular(derleme.istemci, skular))].sort()).toEqual([...(await yayindakiSkular(dogrudan.istemci, skular))].sort())
    expect(await katalogu.yayindakiSkular(derleme.istemci, skular)).toEqual(['BBB-1', 'AAA-1'])
    expect(await katalogu.yayindakiSkular(derleme.istemci, [])).toEqual([])
    for (const sku of ['AAA-1', 'TASLAK-1', 'YOK', '']) {
      expect(await katalogu.modelGetir(derleme.istemci, sku)).toEqual(await modelGetir(dogrudan.istemci, sku))
    }
    for (const [parca, dil] of [['bir-p-aaa-1', 'tr'], ['one-p-aaa-1', 'en'], ['one-p-aaa-1', 'tr'], ['bozuk', 'tr'], ['bir-p-AAA-1', 'tr']] as const) {
      expect(await katalogu.modelAdresiylaGetir(derleme.istemci, parca, dil)).toEqual(await modelAdresiylaGetir(dogrudan.istemci, parca, dil))
    }
    expect(await katalogu.modelAdresiylaGetir(derleme.istemci, 'bir-p-aaa-1', 'tr')).toMatchObject({ id: 'm-2', hiz_profili: [[0, 1]] })
  })
})

describe('sayfalı okuma: satır kaybı yok (PostgREST 1000 satırda sessizce keser)', () => {
  const modeller = (n: number): SatirVerisi[] =>
    Array.from({ length: n }, (_, i) => model({ id: `mod-${String(i).padStart(5, '0')}`, aile_id: `ail-${i % 7}`, sku: `SKU-${String(i).padStart(5, '0')}`, slug_tr: `m-${i}`, slug_en: `m-${i}` }))
  const toplamModel = async (n: number) => {
    const sahte = sahteVeritabani({ tablolar: { katalog_model: modeller(n) } })
    const katalogu = derlemeKataloguKur()
    let toplam = 0
    for (let a = 0; a < 7; a += 1) toplam += (await katalogu.aileModelleri(sahte.istemci, `ail-${a}`)).length
    return { toplam, istek: sahte.istekler.filter((t) => t === 'katalog_model').length, aralik: sahte.cagrilar.map((c) => c.aralik) }
  }

  it.each([
    [0, 1],
    [499, 1],
    [500, 2],
    [501, 2],
    [999, 2],
    [1000, 3],
    [1001, 3],
    [1250, 3],
  ])('%i model satırı eksiksiz gelir; istek sayısı %i (aile sayısından bağımsız)', async (n, beklenenIstek) => {
    const sonuc = await toplamModel(n)
    expect(sonuc.toplam).toBe(n)
    expect(sonuc.istek).toBe(beklenenIstek)
  })

  it('sayfalar sıralı ve ardışık aralıklarla istenir (0-499, 500-999, 1000-1499)', async () => {
    const sonuc = await toplamModel(1001)
    expect(sonuc.aralik).toEqual([{ bas: 0, son: 499 }, { bas: 500, son: 999 }, { bas: 1000, son: 1499 }])
  })

  it('1000 ve 1001 kategori / seri / üst aile satırı da eksiksiz (her tablo kendi sayfa kuralıyla)', async () => {
    for (const n of [1000, 1001]) {
      const sahte = sahteVeritabani({
        tablolar: {
          katalog_kategori: Array.from({ length: n }, (_, i) => kategori({ id: `kat-${String(i).padStart(5, '0')}`, kod: `kod-${String(i).padStart(5, '0')}`, slug_tr: `s-${i}`, slug_en: `e-${i}`, sira: i })),
          katalog_aile: Array.from({ length: n }, (_, i) => aile({ id: `ail-${String(i).padStart(5, '0')}`, kod: `kod-${String(i).padStart(5, '0')}`, slug_tr: `s-${i}`, slug_en: `e-${i}`, sira: i })),
          katalog_ust_aile: Array.from({ length: n }, (_, i) => ustAile({ id: `ust-${String(i).padStart(5, '0')}`, kod: `kod-${String(i).padStart(5, '0')}`, slug_tr: `s-${i}`, slug_en: `e-${i}` })),
        },
      })
      const katalogu = derlemeKataloguKur()
      // İlk, orta ve SON satır bulunur: sayfa sınırında satır düşmemiştir.
      for (const i of [0, 499, 500, 999, n - 1]) {
        expect(await katalogu.kategoriGetir(sahte.istemci, `s-${i}`, 'tr')).toMatchObject({ id: `kat-${String(i).padStart(5, '0')}` })
        expect(await katalogu.aileGetir(sahte.istemci, `e-${i}`, 'en')).toMatchObject({ id: `ail-${String(i).padStart(5, '0')}` })
        expect(await katalogu.ustAileGetir(sahte.istemci, `s-${i}`, 'tr')).toMatchObject({ id: `ust-${String(i).padStart(5, '0')}` })
      }
      for (const tablo of ['katalog_kategori', 'katalog_aile', 'katalog_ust_aile']) expect(sahte.istekler.filter((t) => t === tablo)).toHaveLength(tablo === 'katalog_aile' ? 6 : 3)
    }
  })

  it('satır sınırı sahtede gerçekten kesiyor: sayfa boyutu 1000 olsaydı 1001 satırın sonu düşerdi (sahte sınama aracının kendisi sağlam)', async () => {
    const sahte = sahteVeritabani({ tablolar: { katalog_model: modeller(1001) } })
    const sayfa = await sahte.istemci.from('katalog_model').select('id').order('id').range(0, 1999)
    expect(sayfa.data).toHaveLength(1000)
  })
})

describe('paylaşım, hata ve eşzamanlılık', () => {
  it('50 eşzamanlı çağrı her tablo için TEK okumayı paylaşır; sonradan gelen çağrı da yeni istek atmaz', async () => {
    const sahte = sahteVeritabani({ tablolar: katalog() })
    const katalogu = derlemeKataloguKur()
    await Promise.all(Array.from({ length: 50 }, () => Promise.all([katalogu.aileGetir(sahte.istemci, 'b-seri', 'tr'), katalogu.kategoriGetir(sahte.istemci, 'konut', 'tr'), katalogu.aileModelleri(sahte.istemci, 'a-1')])))
    await katalogu.ustAileGetir(sahte.istemci, 'lineo', 'tr')
    // seri tablosu İKİ okumadır (ALT-460): liste anlık görüntüsü ve ağır alanlar; her biri süreç başına bir kez.
    expect(sahte.istekler.sort()).toEqual(['katalog_aile', 'katalog_aile', 'katalog_kategori', 'katalog_model', 'katalog_ust_aile'])
  })

  it('yalnız gereken tablo okunur: üst aile araması model ve seri tablolarına dokunmaz', async () => {
    const sahte = sahteVeritabani({ tablolar: katalog() })
    await derlemeKataloguKur().ustAileGetir(sahte.istemci, 'lineo', 'tr')
    expect(sahte.istekler).toEqual(['katalog_ust_aile'])
  })

  it('okuma hatası yutulmaz (KatalogOkumaHatasi), yarım harita saklanmaz: düzelince sonraki çağrı yeniden okur', async () => {
    const katalogu = derlemeKataloguKur()
    const bozuk = sahteVeritabani({ tablolar: katalog(), hatalar: { katalog_aile: { message: 'permission denied', code: '42501' } } })
    await expect(katalogu.aileGetir(bozuk.istemci, 'b-seri', 'tr')).rejects.toBeInstanceOf(KatalogOkumaHatasi)
    const saglam = sahteVeritabani({ tablolar: katalog() })
    expect(await katalogu.aileGetir(saglam.istemci, 'b-seri', 'tr')).toMatchObject({ id: 'a-1' })
  })

  it('ikinci sayfa düşerse bütün okuma düşer (1001 satır, 2. sayfa hata): yarım liste dönmez', async () => {
    const katalogu = derlemeKataloguKur()
    const satirlar = Array.from({ length: 1001 }, (_, i) => aile({ id: `ail-${String(i).padStart(5, '0')}`, kod: `kod-${String(i).padStart(5, '0')}`, slug_tr: `s-${i}`, slug_en: `e-${i}`, sira: i }))
    const saglam = sahteVeritabani({ tablolar: { katalog_aile: satirlar } })
    const ikinciSayfadaDusen = sahteVeritabani({ tablolar: {}, hatalar: { katalog_aile: { message: 'baglanti koptu', code: '08006' } } })
    let cagri = 0
    const bozuk = { from: (tablo: string) => ((cagri += 1) === 2 ? ikinciSayfadaDusen.istemci.from(tablo as 'katalog_aile') : saglam.istemci.from(tablo as 'katalog_aile')) }
    await expect(katalogu.aileGetir(bozuk as never, 's-0', 'tr')).rejects.toBeInstanceOf(KatalogOkumaHatasi)
  })

  it('aynı slug iki yayında satırda: maybeSingle gibi PGRST116 ile reddeder (sorgu yoluyla aynı)', async () => {
    const tablolar = { katalog_aile: [aile({ id: 'a-1', kod: 'x', slug_tr: 'ayni' }), aile({ id: 'a-2', kod: 'y', slug_tr: 'ayni' })] }
    const { derleme, dogrudan, katalogu } = ikiYol(tablolar)
    await expect(aileGetir(dogrudan.istemci, 'ayni', 'tr')).rejects.toMatchObject({ kod: 'PGRST116' })
    await expect(katalogu.aileGetir(derleme.istemci, 'ayni', 'tr')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', kod: 'PGRST116' })
  })

  it('sıfırla: bellek boşalır, sonraki çağrı yeniden okur', async () => {
    const sahte = sahteVeritabani({ tablolar: katalog() })
    const katalogu = derlemeKataloguKur()
    await katalogu.kategoriGetir(sahte.istemci, 'konut', 'tr')
    katalogu.sifirla()
    await katalogu.kategoriGetir(sahte.istemci, 'konut', 'tr')
    expect(sahte.istekler).toEqual(['katalog_kategori', 'katalog_kategori'])
  })
})

describe('tüketici dönen satırı değiştiremez (derin kopya)', () => {
  it('tek satır, liste, iç içe jsonb: mutasyon sonraki çağrıyı bozmaz', async () => {
    const sahte = sahteVeritabani({ tablolar: katalog() })
    const katalogu = derlemeKataloguKur()
    const once = {
      aile: await katalogu.aileGetir(sahte.istemci, 'b-seri', 'tr'),
      seriler: await katalogu.kategoriSerileri(sahte.istemci, 'k-2'),
      modeller: await katalogu.aileModelleri(sahte.istemci, 'a-1'),
      model: await katalogu.modelGetir(sahte.istemci, 'AAA-1'),
      skular: await katalogu.yayindakiSkular(sahte.istemci, ['AAA-1', 'BBB-1']),
    }
    const dogru = structuredClone(once)

    // Tüketici her şeyi bozar: alan siler, dizi sıralar/boşaltır, iç içe nesneyi değiştirir.
    if (once.aile !== null) {
      ;(once.aile as unknown as Record<string, unknown>).ad_tr = 'BOZUK'
      ;(once.aile.seri_kaydi as Record<string, unknown>).x = 999
    }
    once.seriler.reverse().splice(0, 2)
    ;(once.modeller[0] as { teknik: Record<string, unknown> }).teknik.debi = -1
    once.modeller.length = 0
    if (once.model !== null) (once.model.hiz_profili as unknown[]).push('bozuk')
    once.skular.length = 0

    const sonra = {
      aile: await katalogu.aileGetir(sahte.istemci, 'b-seri', 'tr'),
      seriler: await katalogu.kategoriSerileri(sahte.istemci, 'k-2'),
      modeller: await katalogu.aileModelleri(sahte.istemci, 'a-1'),
      model: await katalogu.modelGetir(sahte.istemci, 'AAA-1'),
      skular: await katalogu.yayindakiSkular(sahte.istemci, ['AAA-1', 'BBB-1']),
    }
    expect(sonra).toEqual(dogru)
    // Aynı çağrı iki kez: farklı nesne (paylaşım yok).
    expect(await katalogu.aileGetir(sahte.istemci, 'b-seri', 'tr')).not.toBe(await katalogu.aileGetir(sahte.istemci, 'b-seri', 'tr'))
  })
})
