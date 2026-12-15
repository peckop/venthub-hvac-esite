// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { aileGetir, kategoriSerileri } from './aile'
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
