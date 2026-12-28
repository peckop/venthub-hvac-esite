// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aileModelSiralari, aileModelleri, fotografliModeller, modelAdresiylaGetir, modelGetir, modelGorselleri, teklifModundakiSkular, topluAileModelleri, topluModelGorselleri, yayindakiModelAdlari } from './model'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

/** Tablo satırı: fiyat ailesinden `kdv_orani` ve iç kaynak kolonları da vardır; servis bunları sızdırmamalı. */
function model(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'id',
    tenant_id: 'kiraci-1',
    aile_id: 'a-lineo',
    sku: 'VRT-1',
    model_kodu: null,
    ad_tr: 'Ad',
    ad_en: 'Name',
    kisa_aciklama_tr: null,
    kisa_aciklama_en: null,
    slug_tr: 'slug-tr',
    slug_en: 'slug-en',
    teknik: { debi_m3h: 260 },
    ekstra: [{ etiket: { tr: 'Not', en: 'Note' }, deger: 'x' }],
    kontrol: 'kademeli',
    hiz_profili: { kademeler: [1, 2] },
    hiz_profili_kaynak: { sayfa: 12 },
    isi_egrisi: { x: [0], y: [1] },
    isi_egrisi_kaynak: { sayfa: 13 },
    teklif_modu: true,
    kdv_orani: 20,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const M2 = model({ id: 'm-2', sku: 'VRT-2', slug_tr: 'lineo-125-kanal-fani', slug_en: 'lineo-125-duct-fan', ad_tr: 'Lineo 125' })
const M1 = model({ id: 'm-1', sku: 'VRT-1', slug_tr: 'lineo-100-kanal-fani', slug_en: 'lineo-100-duct-fan', ad_tr: 'Lineo 100' })
const BASKA_AILE = model({ id: 'm-baska', aile_id: 'a-baska', sku: 'ZZZ-1', slug_tr: 'baska', slug_en: 'other' })
const TASLAK = model({ id: 'm-taslak', sku: 'VRT-9', slug_tr: 'gizli', slug_en: 'hidden', durum: 'taslak' })
// Slug tekil değildir: aynı slug iki farklı SKU'da bulunabilir (M1 yorumu).
const ORTAK_A = model({ id: 'm-ortak-a', sku: 'ORT-A', slug_tr: 'ortak-slug', slug_en: 'shared-slug' })
const ORTAK_B = model({ id: 'm-ortak-b', sku: 'ORT-B', slug_tr: 'ortak-slug', slug_en: 'shared-slug' })

const IC_ALANLAR = ['tenant_id', 'durum', 'kaynak', 'hiz_profili_kaynak', 'isi_egrisi_kaynak', 'kdv_orani', 'created_at', 'updated_at']

afterEach(() => {
  vi.useRealTimers()
})

describe('aileModelleri', () => {
  const tablolar = { katalog_model: [M2, BASKA_AILE, TASLAK, M1] }

  it('yalnız o ailenin yayındaki modellerini SKU sırasıyla verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const liste = await aileModelleri(istemci, 'a-lineo')
    expect(liste.map((m) => m.sku)).toEqual(['VRT-1', 'VRT-2'])
  })

  it('liste görünümü teknik özelliği taşır, ağır eğrileri ve iç alanları taşımaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const [ilk] = await aileModelleri(istemci, 'a-lineo')
    expect(ilk).toMatchObject({ id: 'm-1', aile_id: 'a-lineo', teknik: { debi_m3h: 260 }, teklif_modu: true })
    for (const yasak of [...IC_ALANLAR, 'hiz_profili', 'isi_egrisi', 'ekstra']) {
      expect(ilk, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('ailesi boş ya da bilinmiyorsa boş liste verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await aileModelleri(istemci, 'a-yok')).toEqual([])
  })

  // URN-199: 57014 artık geçicidir ve iki kez yeniden denenir; hata HÂLÂ yutulmaz, denemeler tükenince tipli hata olarak yükselir.
  it('veritabanı hatası yutulmaz: kalıcı 57014, iki yeniden denemeden sonra KatalogOkumaHatasi olarak yükselir (üç istek)', async () => {
    vi.useFakeTimers()
    const { istemci, istekler } = sahteVeritabani({ tablolar, hatalar: { katalog_model: { message: 'zaman aşımı', code: '57014' } } })
    const hata = aileModelleri(istemci, 'a-lineo').then(() => null, (h: unknown) => h)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(await hata).toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_model', kod: '57014' })
    expect(istekler).toHaveLength(3)
  })

  it('veritabanı hatası yutulmaz: kalıcı hata (42501) ilk denemede yükselir, yeniden deneme yok', async () => {
    const { istemci, istekler } = sahteVeritabani({ tablolar, hatalar: { katalog_model: { message: 'izin yok', code: '42501' } } })
    await expect(aileModelleri(istemci, 'a-lineo')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_model', kod: '42501' })
    expect(istekler).toHaveLength(1)
  })
})

describe('teklifModundakiSkular (STS-103)', () => {
  const SATILIK = model({ id: 'm-satilik', sku: 'SAT-1', teklif_modu: false })

  it('yalnız yayındaki ve teklif_modu true olan modellerin SKU\'larını SKU sırasıyla verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model: [M2, SATILIK, TASLAK, M1] } })
    expect(await teklifModundakiSkular(istemci)).toEqual(['VRT-1', 'VRT-2'])
  })

  it('teklif bayraklı model yoksa boş dizi döner (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model: [SATILIK] } })
    expect(await teklifModundakiSkular(istemci)).toEqual([])
  })

  it('1000 satırı aşan küme sayfalanır, yarım liste dönmez', async () => {
    const cok = Array.from({ length: 1306 }, (_, i) => model({ id: `m-${i}`, sku: `S-${String(i).padStart(4, '0')}` }))
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model: cok } })
    expect(await teklifModundakiSkular(istemci)).toHaveLength(1306)
  })

  it('okuma hatası KatalogOkumaHatasi fırlatır', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model: [M1] }, hatalar: { katalog_model: { message: 'zaman aşımı', code: '57014' } } })
    await expect(teklifModundakiSkular(istemci)).rejects.toThrow()
  })
})

describe('aileModelSiralari (URN-286, SR-45)', () => {
  const sira = (id: string, sku: string, deger: SatirVerisi[string], ek: SatirVerisi = {}): SatirVerisi => model({ id, sku, sira: deger, ...ek })
  const tablolar = {
    katalog_model: [
      sira('m-1', 'VRT-1', 2),
      sira('m-2', 'VRT-2', 1),
      sira('m-3', 'VRT-3', null),
      sira('m-4', 'VRT-4', 0),
      sira('m-5', 'VRT-5', 1.5),
      sira('m-6', 'VRT-6', '3'),
      sira('m-taslak', 'VRT-8', 1, { durum: 'taslak' }),
      sira('m-baska', 'ZZZ-1', 1, { aile_id: 'a-baska' }),
    ],
  }

  it('yalnız id ve sira okunur; yalnız geçerli tam sayı (>=1), yayındaki ve o serinin modelleri haritaya girer', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    const harita = await aileModelSiralari(istemci, 'a-lineo')
    expect([...harita.entries()].sort()).toEqual([
      ['m-1', 2],
      ['m-2', 1],
    ])
    expect(cagrilar[0]?.secim).toBe('id,sira')
  })

  it('hiç sırası olmayan ya da bilinmeyen seri: boş harita', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect((await aileModelSiralari(istemci, 'a-yok')).size).toBe(0)
  })
})

/**
 * ALT-460 madde 5 (ikinci PR): ürün türü sayfası her seri için `aileModelleri` + `aileModelSiralari` atıyordu. `topluAileModelleri` aynı sonucu TEK `in(aile_id)` okumasıyla verir;
 * her serinin listesi ve sıra haritası tek tek okumayla BİREBİR aynıdır.
 */
describe('topluAileModelleri (ALT-460 madde 5, ikinci PR)', () => {
  const B1 = model({ id: 'b-1', aile_id: 'a-baska', sku: 'BSK-1', sira: 3, slug_tr: 'b1', slug_en: 'b1' })
  const tablolar = {
    katalog_model: [
      model({ ...M2, sira: 1 }),
      model({ ...M1, sira: 2 }),
      model({ id: 'm-3', sku: 'VRT-3', sira: null }),
      model({ id: 'm-4', sku: 'VRT-4', sira: 0 }),
      B1,
      TASLAK,
      model({ id: 'm-dis', aile_id: 'a-dis', sku: 'DIS-1' }),
    ],
  }

  it('istenen serilerin yayındaki modellerini TEK okumada verir; her serinin listesi ve sırası aileModelleri/aileModelSiralari ile aynıdır', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    const { modeller, siralar } = await topluAileModelleri(istemci, ['a-baska', 'a-lineo', 'a-lineo'])
    expect(cagrilar).toHaveLength(1)
    expect([...modeller.keys()].sort()).toEqual(['a-baska', 'a-lineo'])
    for (const aile of ['a-lineo', 'a-baska']) {
      const tek = sahteVeritabani({ tablolar })
      expect(modeller.get(aile)).toEqual(await aileModelleri(tek.istemci, aile))
      const tekSira = sahteVeritabani({ tablolar })
      expect(siralar.get(aile) ?? new Map()).toEqual(await aileModelSiralari(tekSira.istemci, aile))
    }
    expect(modeller.get('a-lineo')?.map((m) => m.sku)).toEqual(['VRT-1', 'VRT-2', 'VRT-3', 'VRT-4'])
    expect(siralar.get('a-lineo')).toEqual(new Map([['m-1', 2], ['m-2', 1]]))
  })

  it('modeli olmayan seri haritada yoktur; boş girdi sorgu atmaz; iç alanlar ve sıra kolonu modele sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect((await topluAileModelleri(istemci, ['a-yok'])).modeller.size).toBe(0)
    const bos = sahteVeritabani({ tablolar })
    expect((await topluAileModelleri(bos.istemci, [])).modeller.size).toBe(0)
    expect(bos.cagrilar).toHaveLength(0)
    const ilk = (await topluAileModelleri(istemci, ['a-lineo'])).modeller.get('a-lineo')?.[0]
    for (const yasak of [...IC_ALANLAR, 'hiz_profili', 'isi_egrisi', 'ekstra', 'sira']) expect(ilk, `${yasak} sızdı`).not.toHaveProperty(yasak)
  })

  it('süzgeçler: in(aile_id) ve yayında; sıra sku, id (kararlı sayfalama)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await topluAileModelleri(istemci, ['a-lineo', 'a-baska'])
    expect(cagrilar[0]?.suzgecler).toEqual(expect.arrayContaining([{ tur: 'in', kolon: 'aile_id', deger: ['a-baska', 'a-lineo'] }, { tur: 'eq', kolon: 'durum', deger: 'yayinda' }]))
    expect(cagrilar[0]?.siralar).toEqual([{ kolon: 'sku', artan: true }, { kolon: 'id', artan: true }])
  })

  it('1000 satır sınırı: 1206 model sayfa sayfa okunur ve hiçbiri düşmez; hata yutulmaz', async () => {
    const cok = Array.from({ length: 1206 }, (_, i) => model({ id: `m-${i}`, sku: `S-${String(i).padStart(4, '0')}` }))
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_model: cok } })
    expect((await topluAileModelleri(istemci, ['a-lineo'])).modeller.get('a-lineo')).toHaveLength(1206)
    expect(cagrilar).toHaveLength(3)
    const hatali = sahteVeritabani({ tablolar, hatalar: { katalog_model: { message: 'izin yok', code: '42501' } } })
    await expect(topluAileModelleri(hatali.istemci, ['a-lineo'])).rejects.toMatchObject({ tablo: 'katalog_model', kod: '42501' })
  })
})

describe('modelGetir', () => {
  const tablolar = { katalog_model: [M1, M2, TASLAK] }

  it('SKU ile modeli bulur; ürün sayfası alanları (eğriler, ekstra, kontrol) gelir', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await modelGetir(istemci, 'VRT-1')).toMatchObject({
      id: 'm-1',
      sku: 'VRT-1',
      kontrol: 'kademeli',
      hiz_profili: { kademeler: [1, 2] },
      isi_egrisi: { x: [0], y: [1] },
      ekstra: [{ etiket: { tr: 'Not', en: 'Note' }, deger: 'x' }],
    })
  })

  it('fiyat ailesi (kdv_orani) ve iç kaynak alanları sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const bulunan = await modelGetir(istemci, 'VRT-1')
    for (const yasak of IC_ALANLAR) expect(bulunan, `${yasak} sızdı`).not.toHaveProperty(yasak)
  })

  it('bilinmeyen SKU, taslak model ve boş SKU null verir; boş SKU sorgu atmaz', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await modelGetir(istemci, 'YOK-1')).toBeNull()
    expect(await modelGetir(istemci, 'VRT-9')).toBeNull()
    const once = cagrilar.length
    expect(await modelGetir(istemci, '')).toBeNull()
    expect(cagrilar).toHaveLength(once)
  })

  it('veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_model: { message: 'izin yok', code: '42501' } } })
    await expect(modelGetir(istemci, 'VRT-1')).rejects.toMatchObject({ tablo: 'katalog_model', kod: '42501' })
  })
})

describe('modelAdresiylaGetir', () => {
  const tablolar = { katalog_model: [M1, M2, TASLAK, ORTAK_A, ORTAK_B] }

  it('Türkçe adres parçasını (slug-p-sku) slug_tr ve SKU ile çözer', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await modelAdresiylaGetir(istemci, 'lineo-100-kanal-fani-p-vrt-1', 'tr')).toMatchObject({ id: 'm-1', sku: 'VRT-1' })
  })

  it('İngilizce adres parçasını slug_en ile çözer; Türkçe slug İngilizce aramada bulunmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await modelAdresiylaGetir(istemci, 'lineo-100-duct-fan-p-vrt-1', 'en')).toMatchObject({ id: 'm-1' })
    expect(await modelAdresiylaGetir(istemci, 'lineo-100-kanal-fani-p-vrt-1', 'en')).toBeNull()
  })

  it('slug yanlışsa SKU doğru olsa da bulunmaz (kanonik olmayan adres sayfa üretmez)', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await modelAdresiylaGetir(istemci, 'yanlis-slug-p-vrt-1', 'tr')).toBeNull()
  })

  it('aynı slug iki SKU taşırken SKU doğru modeli seçer', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await modelAdresiylaGetir(istemci, 'ortak-slug-p-ort-a', 'tr')).toMatchObject({ id: 'm-ortak-a' })
    expect(await modelAdresiylaGetir(istemci, 'ortak-slug-p-ort-b', 'tr')).toMatchObject({ id: 'm-ortak-b' })
  })

  it('taslak model bulunmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await modelAdresiylaGetir(istemci, 'gizli-p-vrt-9', 'tr')).toBeNull()
  })

  it('kanonik olmayan parça sorgu atmadan null verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    for (const parca of ['', 'lineo-100-kanal-fani', 'Lineo-100-p-VRT-1', '-p-vrt-1']) {
      expect(await modelAdresiylaGetir(istemci, parca, 'tr'), parca).toBeNull()
    }
    expect(cagrilar).toEqual([])
  })

  it('fiyat ve iç alanlar sızmaz; veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const bulunan = await modelAdresiylaGetir(istemci, 'lineo-100-kanal-fani-p-vrt-1', 'tr')
    for (const yasak of IC_ALANLAR) expect(bulunan, `${yasak} sızdı`).not.toHaveProperty(yasak)
    const hatali = sahteVeritabani({ tablolar, hatalar: { katalog_model: { message: 'izin yok', code: '42501' } } })
    await expect(modelAdresiylaGetir(hatali.istemci, 'lineo-100-kanal-fani-p-vrt-1', 'tr')).rejects.toMatchObject({ kod: '42501' })
  })
})

describe('modelGorselleri', () => {
  const gorsel = (ozellik: SatirVerisi): SatirVerisi => ({
    id: 'g',
    tenant_id: 'kiraci-1',
    model_id: 'm-1',
    yol: 'https://medya.venthub.com.tr/a.jpg',
    foto_turu: 'model',
    sira: 0,
    alt_tr: null,
    alt_en: null,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  })
  const tablolar = {
    katalog_model_gorsel: [
      gorsel({ id: 'g-2', sira: 2, yol: 'https://medya.venthub.com.tr/b.jpg' }),
      gorsel({ id: 'g-1', sira: 1, foto_turu: 'seri', yol: 'https://medya.venthub.com.tr/c.jpg' }),
      gorsel({ id: 'g-taslak', sira: 0, durum: 'taslak' }),
      gorsel({ id: 'g-baska', model_id: 'm-baska' }),
    ],
  }

  it('yalnız o modelin yayındaki görsellerini sıra ile verir; fotoğraf türü (model/seri) korunur', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const liste = await modelGorselleri(istemci, 'm-1')
    expect(liste.map((g) => [g.id, g.foto_turu])).toEqual([
      ['g-1', 'seri'],
      ['g-2', 'model'],
    ])
  })

  it('iç alanlar sızmaz; görseli olmayan model boş liste alır; hata yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const [ilk] = await modelGorselleri(istemci, 'm-1')
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) expect(ilk, `${yasak} sızdı`).not.toHaveProperty(yasak)
    expect(await modelGorselleri(istemci, 'm-yok')).toEqual([])
    const hatali = sahteVeritabani({ tablolar, hatalar: { katalog_model_gorsel: { message: 'koptu', code: '08006' } } })
    await expect(modelGorselleri(hatali.istemci, 'm-1')).rejects.toMatchObject({ tablo: 'katalog_model_gorsel', kod: '08006' })
  })
})

/**
 * Model fotoğrafı olan model kimlikleri (URN-212 üçüncü tur: ana sayfa şerit seçimi "fotoğraflı seri/model önce" için). Tek tablo
 * (`katalog_model_gorsel`, yalnız anon'a açık kolonlar), `foto_turu = 'model'`; seri fotoğrafı model fotoğrafı sayılmaz. 1000 satır
 * sınırı (PostgREST sessiz keser) `id` sırasıyla 500'lük sayfalarla aşılır.
 */
/**
 * ALT-460 madde 5: soğuk tür/seri sayfası model başına bir galeri okuması atıyordu. `topluModelGorselleri` aynı sonucu TEK `in(model_id)` okumasıyla verir:
 * sonuç `modelGorselleri` ile birebir aynıdır (yayında filtresi, `sira, id` sırası, iç kolon yok), tek fark istek sayısıdır.
 */
describe('topluModelGorselleri (ALT-460 madde 5)', () => {
  const gorsel = (ozellik: SatirVerisi): SatirVerisi => ({
    id: 'g',
    tenant_id: 'kiraci-1',
    model_id: 'm-1',
    yol: 'https://medya.venthub.com.tr/a.jpg',
    foto_turu: 'model',
    sira: 0,
    alt_tr: null,
    alt_en: null,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  })
  const tablolar = {
    katalog_model_gorsel: [
      gorsel({ id: 'g-2', model_id: 'm-1', sira: 2 }),
      gorsel({ id: 'g-1', model_id: 'm-1', sira: 1, foto_turu: 'seri' }),
      gorsel({ id: 'g-3', model_id: 'm-2', sira: 0 }),
      gorsel({ id: 'g-taslak', model_id: 'm-1', sira: 0, durum: 'taslak' }),
      gorsel({ id: 'g-baska', model_id: 'm-baska' }),
    ],
  }

  it('istenen modellerin yayındaki galerisini TEK okumada, modele göre gruplu ve sira/id sırasıyla verir; her modelin sonucu modelGorselleri ile aynıdır', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    const harita = await topluModelGorselleri(istemci, ['m-2', 'm-1', 'm-1'])
    expect(cagrilar).toHaveLength(1)
    expect([...harita.keys()].sort()).toEqual(['m-1', 'm-2'])
    for (const kimlik of ['m-1', 'm-2']) {
      const tek = sahteVeritabani({ tablolar })
      expect(harita.get(kimlik)).toEqual(await modelGorselleri(tek.istemci, kimlik))
    }
    expect(harita.get('m-1')?.map((g) => g.id)).toEqual(['g-1', 'g-2'])
  })

  it('galerisi olmayan model haritada yoktur; boş girdi sorgu atmaz; iç alanlar sızmaz', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect((await topluModelGorselleri(istemci, ['m-yok'])).size).toBe(0)
    expect(cagrilar).toHaveLength(1)
    const bos = sahteVeritabani({ tablolar })
    expect((await topluModelGorselleri(bos.istemci, [])).size).toBe(0)
    expect(bos.cagrilar).toHaveLength(0)
    const harita = await topluModelGorselleri(istemci, ['m-1'])
    const ilk = harita.get('m-1')?.[0]
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) expect(ilk, `${yasak} sızdı`).not.toHaveProperty(yasak)
  })

  it('süzgeçler: in(model_id) ve yayında; sıra id (kararlı sayfalama)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await topluModelGorselleri(istemci, ['m-1', 'm-2'])
    expect(cagrilar[0]?.suzgecler).toEqual(expect.arrayContaining([{ tur: 'in', kolon: 'model_id', deger: ['m-1', 'm-2'] }, { tur: 'eq', kolon: 'durum', deger: 'yayinda' }]))
    expect(cagrilar[0]?.siralar).toEqual([{ kolon: 'id', artan: true }])
  })

  it('1000 satır sınırı: 1206 satır sayfa sayfa okunur ve hiçbiri düşmez; hata yutulmaz', async () => {
    const satirlar = Array.from({ length: 1206 }, (_, i) => gorsel({ id: `g-${String(i).padStart(4, '0')}`, model_id: 'm-1', sira: i }))
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_model_gorsel: satirlar } })
    const harita = await topluModelGorselleri(istemci, ['m-1'])
    expect(harita.get('m-1')).toHaveLength(1206)
    expect(cagrilar).toHaveLength(3)
    const hatali = sahteVeritabani({ tablolar, hatalar: { katalog_model_gorsel: { message: 'koptu', code: '08006' } } })
    await expect(topluModelGorselleri(hatali.istemci, ['m-1'])).rejects.toMatchObject({ tablo: 'katalog_model_gorsel', kod: '08006' })
  })
})

describe('fotografliModeller', () => {
  const gorsel = (ozellik: SatirVerisi): SatirVerisi => ({
    id: 'g',
    tenant_id: 'kiraci-1',
    model_id: 'm-1',
    yol: 'https://medya.venthub.com.tr/a.jpg',
    foto_turu: 'model',
    sira: 0,
    alt_tr: null,
    alt_en: null,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  })

  it('yalnız yayındaki MODEL fotoğrafı olan modellerin kimliklerini verir: seri fotoğrafı, taslak ve boş yol sayılmaz; her model bir kez, sıralı', async () => {
    const { istemci } = sahteVeritabani({
      tablolar: {
        katalog_model_gorsel: [
          gorsel({ id: 'g-1', model_id: 'm-b' }),
          gorsel({ id: 'g-2', model_id: 'm-b', sira: 2 }),
          gorsel({ id: 'g-3', model_id: 'm-a' }),
          gorsel({ id: 'g-4', model_id: 'm-yalniz-seri', foto_turu: 'seri' }),
          gorsel({ id: 'g-5', model_id: 'm-taslak', durum: 'taslak' }),
          gorsel({ id: 'g-6', model_id: 'm-bos-yol', yol: '   ' }),
        ],
      },
    })
    expect(await fotografliModeller(istemci)).toEqual(['m-a', 'm-b'])
  })

  it('fotoğraf yoksa boş liste; hata yutulmaz', async () => {
    expect(await fotografliModeller(sahteVeritabani({ tablolar: { katalog_model_gorsel: [] } }).istemci)).toEqual([])
    const hatali = sahteVeritabani({ tablolar: { katalog_model_gorsel: [] }, hatalar: { katalog_model_gorsel: { message: 'koptu', code: '08006' } } })
    await expect(fotografliModeller(hatali.istemci)).rejects.toMatchObject({ tablo: 'katalog_model_gorsel', kod: '08006' })
  })

  it('1000 satır sınırı: 1206 fotoğraf sayfa sayfa okunur ve hiçbir model düşmez (sahte motor 1000\'de keser)', async () => {
    const satirlar = Array.from({ length: 1206 }, (_, i) => gorsel({ id: `g-${String(i).padStart(4, '0')}`, model_id: `m-${String(i).padStart(4, '0')}` }))
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_model_gorsel: satirlar } })
    const kimlikler = await fotografliModeller(istemci)
    expect(kimlikler).toHaveLength(1206)
    expect(kimlikler[0]).toBe('m-0000')
    expect(kimlikler[1205]).toBe('m-1205')
    expect(cagrilar.map((c) => c.aralik)).toEqual([
      { bas: 0, son: 499 },
      { bas: 500, son: 999 },
      { bas: 1000, son: 1499 },
    ])
  })

  it('seçim yalnız izinli kolonlar (iç kolon yok), süzgeçler yayında + model fotoğrafı, sıra id (kararlı sayfalama)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_model_gorsel: [gorsel({})] } })
    await fotografliModeller(istemci)
    expect(cagrilar[0]?.secim).not.toMatch(/tenant_id|kaynak|created_at|updated_at/)
    expect(cagrilar[0]?.suzgecler).toEqual(expect.arrayContaining([{ tur: 'eq', kolon: 'durum', deger: 'yayinda' }, { tur: 'eq', kolon: 'foto_turu', deger: 'model' }]))
    expect(cagrilar[0]?.siralar).toEqual([{ kolon: 'id', artan: true }])
  })
})

describe('yayindakiModelAdlari (seri ölçü tablosu: başka seride duran kardeş modelin adı)', () => {
  const H1 = model({ id: 'h1', sku: 'VRT-65155', ad_tr: 'Air Door H AD 900 M', ad_en: 'Vortice Air Door H AD 900 M' })
  const H2 = model({ id: 'h2', sku: 'VRT-65156', ad_tr: 'Air Door H AD 900 T', ad_en: null })
  const TASLAK_H = model({ id: 'h3', sku: 'VRT-65157', durum: 'taslak' })
  const DIGER = model({ id: 'x', sku: 'VRT-1' })

  it('yalnız istenen ve yayındaki SKU, yalnız sku ve iki dilin adı döner; taslak düşer; ağır alan sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model: [H2, H1, TASLAK_H, DIGER] } })
    const adlar = await yayindakiModelAdlari(istemci, ['VRT-65155', 'VRT-65156', 'VRT-65157'])
    expect(adlar).toEqual([
      { sku: 'VRT-65155', ad_tr: 'Air Door H AD 900 M', ad_en: 'Vortice Air Door H AD 900 M' },
      { sku: 'VRT-65156', ad_tr: 'Air Door H AD 900 T', ad_en: null },
    ])
  })

  it('boş SKU listesi sorgu atmaz', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_model: [H1] } })
    expect(await yayindakiModelAdlari(istemci, [])).toEqual([])
    expect(cagrilar).toEqual([])
  })
})
