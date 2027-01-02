// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { sahteVeritabani, type SatirVerisi } from './test-destek'
import { ustAileGetir, ustAileIcerikGetir, ustAileKimlikleGetir, ustAileSerileri } from './ust-aile'

/**
 * URN-190: üst aile okuma servisi (`katalog_ust_aile`) ve üst aileye bağlı seriler (`katalog_aile.ust_aile_id`).
 * Sahte veritabanı taslak ve arşiv satırlarını tabloda TUTAR; servis kendi `durum` süzgecini koymazsa bu testler kırmızı olur.
 */
function ustAile(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'ua',
    tenant_id: 'kiraci-1',
    marka_id: 'm-vortice',
    kod: 'kod',
    ad: 'Ad',
    slug_tr: 'slug-tr',
    slug_en: 'slug-en',
    sira: 0,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

function seri(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'a',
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

const LINEO = ustAile({ id: 'ua-lineo', kod: 'lineo', ad: 'Lineo', slug_tr: 'vortice-lineo-serisi', slug_en: 'vortice-lineo-range', sira: 1 })
const PUNTO = ustAile({ id: 'ua-punto', kod: 'punto', ad: 'Punto', slug_tr: 'vortice-punto-serisi', slug_en: 'vortice-punto-range', sira: 2 })
const TASLAK = ustAile({ id: 'ua-taslak', kod: 'gizli', ad: 'Gizli', slug_tr: 'vortice-gizli-serisi', slug_en: 'vortice-gizli-range', durum: 'taslak' })
const ARSIV = ustAile({ id: 'ua-arsiv', kod: 'eski', ad: 'Eski', slug_tr: 'vortice-eski-serisi', slug_en: 'vortice-eski-range', durum: 'arsiv' })

describe('ustAileGetir', () => {
  const tablolar = { katalog_ust_aile: [LINEO, PUNTO, TASLAK, ARSIV] }

  it('Türkçe slug ile üst aileyi bulur ve marka kimliğini taşır', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileGetir(istemci, 'vortice-lineo-serisi', 'tr')).toEqual({
      id: 'ua-lineo',
      marka_id: 'm-vortice',
      kod: 'lineo',
      ad: 'Lineo',
      slug_tr: 'vortice-lineo-serisi',
      slug_en: 'vortice-lineo-range',
      sira: 1,
    })
  })

  it('İngilizce slug yalnız İngilizce aramada bulunur (slug dile göre kolon seçer)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await ustAileGetir(istemci, 'vortice-lineo-range', 'en')).toMatchObject({ id: 'ua-lineo' })
    expect(await ustAileGetir(istemci, 'vortice-lineo-range', 'tr')).toBeNull()
    expect(await ustAileGetir(istemci, 'vortice-lineo-serisi', 'en')).toBeNull()
    expect(cagrilar.map((c) => c.suzgecler.find((s) => s.kolon.startsWith('slug'))?.kolon)).toEqual(['slug_en', 'slug_tr', 'slug_en'])
  })

  it('İngilizce slug kolonu boş olan satır İngilizce aramada bulunmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_ust_aile: [ustAile({ id: 'ua-bos', slug_tr: 'tek-dilli', slug_en: null })] } })
    expect(await ustAileGetir(istemci, 'tek-dilli', 'tr')).toMatchObject({ id: 'ua-bos', slug_en: null })
    expect(await ustAileGetir(istemci, 'tek-dilli', 'en')).toBeNull()
  })

  it('taslak ve arşiv üst aile bulunmaz (RLS\'e ek savunma: servis süzgeci kendisi koyar)', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileGetir(istemci, 'vortice-gizli-serisi', 'tr')).toBeNull()
    expect(await ustAileGetir(istemci, 'vortice-eski-range', 'en')).toBeNull()
  })

  it('tabloda olmayan slug null verir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileGetir(istemci, 'olmayan-seri', 'tr')).toBeNull()
  })

  it('tablo boşken null verir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {} })
    expect(await ustAileGetir(istemci, 'vortice-lineo-serisi', 'tr')).toBeNull()
  })

  it('boş slug sorgu atmadan null verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await ustAileGetir(istemci, '', 'tr')).toBeNull()
    expect(await ustAileGetir(istemci, '', 'en')).toBeNull()
    expect(cagrilar).toEqual([])
  })

  it('tek sorgu atar: katalog_ust_aile tablosuna, slug ve yayında süzgeciyle', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await ustAileGetir(istemci, 'vortice-punto-serisi', 'tr')
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toMatchObject({ tablo: 'katalog_ust_aile', tekil: true })
    expect(cagrilar[0]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'slug_tr', deger: 'vortice-punto-serisi' },
      { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
    ])
  })

  it('iç kolonlar sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const sonuc = await ustAileGetir(istemci, 'vortice-lineo-serisi', 'tr')
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
      expect(sonuc, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('veritabanı hatası yutulmaz: KatalogOkumaHatasi olarak yükselir', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_ust_aile: { message: 'izin yok', code: '42501' } } })
    await expect(ustAileGetir(istemci, 'vortice-lineo-serisi', 'tr')).rejects.toMatchObject({
      name: 'KatalogOkumaHatasi',
      tablo: 'katalog_ust_aile',
      kod: '42501',
    })
  })
})

describe('ustAileKimlikleGetir (URN-260)', () => {
  const tablolar = { katalog_ust_aile: [LINEO, PUNTO, TASLAK, ARSIV] }

  it('kimlikle üst aileyi bulur (ad, iki dilin slug\'ı ve marka kimliği)', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileKimlikleGetir(istemci, 'ua-lineo')).toMatchObject({ id: 'ua-lineo', ad: 'Lineo', marka_id: 'm-vortice', slug_tr: 'vortice-lineo-serisi', slug_en: 'vortice-lineo-range' })
  })

  it('taslak, arşiv ve olmayan kimlik null verir; tablo boşken de hata değil', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileKimlikleGetir(istemci, 'ua-taslak')).toBeNull()
    expect(await ustAileKimlikleGetir(istemci, 'ua-arsiv')).toBeNull()
    expect(await ustAileKimlikleGetir(istemci, 'ua-yok')).toBeNull()
    const { istemci: bos } = sahteVeritabani({ tablolar: {} })
    expect(await ustAileKimlikleGetir(bos, 'ua-lineo')).toBeNull()
  })

  it('boş kimlik sorgu atmadan null verir; dolu kimlik tek sorgu atar', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await ustAileKimlikleGetir(istemci, '')).toBeNull()
    expect(cagrilar).toEqual([])
    await ustAileKimlikleGetir(istemci, 'ua-lineo')
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]?.tablo).toBe('katalog_ust_aile')
  })
})

describe('ustAileSerileri', () => {
  // Fikstür iki sıra anahtarını davranışla ayırır: LQ'nun kodu L ile LES arasına düşer (yalnız `kod` sırası
  // L, LQ, LES verir) ve LES tabloda L'den önce gelir (yalnız `sira` sırası LES, L, LQ verir). Böylece
  // `.order('sira')` ya da `.order('kod')` tek başına kalkarsa sonuç beklenen sıradan sapar.
  const LQ = seri({ id: 'a-lq', kod: 'vortice-lineo-akustik', ust_aile_id: 'ua-lineo', sira: 2, slug_tr: 'lq-tr', slug_en: 'lq-en' })
  const L = seri({ id: 'a-l', kod: 'vortice-lineo', ust_aile_id: 'ua-lineo', sira: 1, slug_tr: 'l-tr', slug_en: 'l-en' })
  // Aynı `sira`: ikinci anahtar `kod` kararlı sıra verir.
  const LES = seri({ id: 'a-les', kod: 'vortice-lineo-es', ust_aile_id: 'ua-lineo', sira: 1, slug_tr: 'les-tr', slug_en: 'les-en' })
  const LTASLAK = seri({ id: 'a-lt', kod: 'vortice-lineo-gizli', ust_aile_id: 'ua-lineo', sira: 0, durum: 'taslak' })
  const LARSIV = seri({ id: 'a-la', kod: 'vortice-lineo-eski', ust_aile_id: 'ua-lineo', sira: 0, durum: 'arsiv' })
  const PUNTO_SERI = seri({ id: 'a-p', kod: 'vortice-punto', ust_aile_id: 'ua-punto', sira: 1 })
  const BAGSIZ = seri({ id: 'a-b', kod: 'avens-bagsiz', ust_aile_id: null, sira: 0 })
  const tablolar = { katalog_aile: [LQ, PUNTO_SERI, LTASLAK, LES, BAGSIZ, LARSIV, L] }

  it('yalnız o üst aileye bağlı ve yayındaki serileri verir, sira sonra kod sırasıyla', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const seriler = await ustAileSerileri(istemci, 'ua-lineo')
    expect(seriler.map((s) => s.id)).toEqual(['a-l', 'a-les', 'a-lq'])
  })

  it('başka üst aileye bağlı, bağsız, taslak ve arşiv seri girmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const kimlikler = (await ustAileSerileri(istemci, 'ua-lineo')).map((s) => s.id)
    for (const girmemeli of ['a-p', 'a-b', 'a-lt', 'a-la']) expect(kimlikler).not.toContain(girmemeli)
    expect((await ustAileSerileri(istemci, 'ua-punto')).map((s) => s.id)).toEqual(['a-p'])
  })

  it('seri satırları vitrin seri tipidir: ilişki kimlikleri ve slug kolonları taşınır', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const [ilk] = await ustAileSerileri(istemci, 'ua-lineo')
    expect(ilk).toMatchObject({
      id: 'a-l',
      marka_id: 'm-vortice',
      kategori_id: 'k-kanal',
      ust_aile_id: 'ua-lineo',
      slug_tr: 'l-tr',
      slug_en: 'l-en',
    })
  })

  it('üst aileye bağlı seri yoksa ya da tablo boşsa boş liste verir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileSerileri(istemci, 'ua-yok')).toEqual([])
    expect(await ustAileSerileri(sahteVeritabani({ tablolar: {} }).istemci, 'ua-lineo')).toEqual([])
  })

  it('yalnız taslak serisi olan üst aile boş liste verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: [LTASLAK, LARSIV] } })
    expect(await ustAileSerileri(istemci, 'ua-lineo')).toEqual([])
  })

  it('boş kimlik sorgu atmadan boş liste verir (bağsız seriler üst aile sayılmaz)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await ustAileSerileri(istemci, '')).toEqual([])
    expect(cagrilar).toEqual([])
  })

  it('tek sorgu atar: katalog_aile tablosuna, ust_aile_id ve yayında süzgeciyle, sira sonra kod sırasıyla', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await ustAileSerileri(istemci, 'ua-lineo')
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toMatchObject({ tablo: 'katalog_aile', tekil: false })
    expect(cagrilar[0]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'ust_aile_id', deger: 'ua-lineo' },
      { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
    ])
    expect(cagrilar[0]?.siralar).toEqual([
      { kolon: 'sira', artan: true },
      { kolon: 'kod', artan: true },
    ])
  })

  it('iç kolonlar sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    for (const satir of await ustAileSerileri(istemci, 'ua-lineo')) {
      for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
        expect(satir, `${yasak} sızdı`).not.toHaveProperty(yasak)
      }
    }
  })

  it('veritabanı hatası yutulmaz: boş listeye çevrilmez, KatalogOkumaHatasi olarak yükselir', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile: { message: 'koptu', code: '08006' } } })
    await expect(ustAileSerileri(istemci, 'ua-lineo')).rejects.toMatchObject({
      name: 'KatalogOkumaHatasi',
      tablo: 'katalog_aile',
      kod: '08006',
    })
  })
})

describe('ustAileIcerikGetir (URN-333, KTL-224)', () => {
  const ICERIK = { iddia: { tr: 'İddia', en: 'Claim' }, sss: [{ s: { tr: 'S', en: 'Q' }, c: { tr: 'C', en: 'A' } }] }
  const DOLU = ustAile({ id: 'ua-dolu', icerik: ICERIK })
  const BOS = ustAile({ id: 'ua-bos', icerik: null })
  const TASLAK_DOLU = ustAile({ id: 'ua-taslak', durum: 'taslak', icerik: ICERIK })
  const ARSIV_DOLU = ustAile({ id: 'ua-arsiv', durum: 'arsiv', icerik: ICERIK })
  const tablolar = { katalog_ust_aile: [DOLU, BOS, TASLAK_DOLU, ARSIV_DOLU] }

  it('yayındaki üst ailenin icerik değerini AYNEN verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileIcerikGetir(istemci, 'ua-dolu')).toEqual(ICERIK)
  })

  it('kolon null ise, kimlik yoksa ve tablo boşken null verir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileIcerikGetir(istemci, 'ua-bos')).toBeNull()
    expect(await ustAileIcerikGetir(istemci, 'ua-yok')).toBeNull()
    const { istemci: bos } = sahteVeritabani({ tablolar: {} })
    expect(await ustAileIcerikGetir(bos, 'ua-dolu')).toBeNull()
  })

  it('taslak ve arşiv üst ailenin içeriği sızmaz (yayında süzgeci)', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await ustAileIcerikGetir(istemci, 'ua-taslak')).toBeNull()
    expect(await ustAileIcerikGetir(istemci, 'ua-arsiv')).toBeNull()
  })

  it('boş kimlik sorgu atmaz; dolu kimlik tek sorgu atar ve YALNIZ icerik kolonunu seçer', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await ustAileIcerikGetir(istemci, '')).toBeNull()
    expect(cagrilar).toEqual([])
    await ustAileIcerikGetir(istemci, 'ua-dolu')
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toMatchObject({ tablo: 'katalog_ust_aile', secim: 'icerik', tekil: true })
  })

  it('okuma hatası yutulmaz: KatalogOkumaHatasi', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_ust_aile: { message: 'izin yok', code: '42501' } } })
    await expect(ustAileIcerikGetir(istemci, 'ua-dolu')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_ust_aile', kod: '42501' })
  })
})
