// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markaGetir, markaListesi, markaSerileri } from './marka'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

function satir(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'id',
    tenant_id: 'kiraci-1',
    kod: 'kod',
    slug: 'slug',
    ad: 'Ad',
    grup: null,
    merkez: null,
    mensei_tr: null,
    mensei_en: null,
    kurulus_yili: null,
    yetkili_distributor: false,
    web_url: null,
    logo_yol: null,
    foto_yollari: [],
    sira: 0,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const VORTICE = satir({ id: 'm-vortice', kod: 'vortice', slug: 'vortice', ad: 'Vortice', sira: 2, kurulus_yili: 1954, mensei_tr: 'İtalya', mensei_en: 'Italy' })
const AVENS = satir({ id: 'm-avens', kod: 'avens', slug: 'avens', ad: 'Avens', sira: 1 })
const SIRASIZ_B = satir({ id: 'm-b', kod: 'b-marka', slug: 'b-marka', ad: 'B Marka', sira: 5 })
const SIRASIZ_A = satir({ id: 'm-a', kod: 'a-marka', slug: 'a-marka', ad: 'A Marka', sira: 5 })
const TASLAK = satir({ id: 'm-taslak', kod: 'gizli', slug: 'gizli', ad: 'Gizli', durum: 'taslak' })

afterEach(() => {
  vi.useRealTimers()
})

describe('markaListesi', () => {
  it('yalnız yayındaki markaları sıra, sonra kod ile dizer', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_marka: [SIRASIZ_B, VORTICE, TASLAK, SIRASIZ_A, AVENS] } })
    const liste = await markaListesi(istemci)
    expect(liste.map((m) => m.kod)).toEqual(['avens', 'vortice', 'a-marka', 'b-marka'])
  })

  it('iç kolonlar sızmaz; marka bilgisi eksiksiz gelir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_marka: [VORTICE] } })
    const [marka] = await markaListesi(istemci)
    expect(marka).toMatchObject({ id: 'm-vortice', slug: 'vortice', ad: 'Vortice', kurulus_yili: 1954, mensei_tr: 'İtalya', yetkili_distributor: false })
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
      expect(marka, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('boş katalog boş listedir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {} })
    expect(await markaListesi(istemci)).toEqual([])
  })

  // URN-199: 57014 artık geçicidir ve iki kez yeniden denenir; hata HÂLÂ yutulmaz, denemeler tükenince tipli hata olarak yükselir.
  it('veritabanı hatası yutulmaz: kalıcı 57014, iki yeniden denemeden sonra KatalogOkumaHatasi olarak yükselir (üç istek)', async () => {
    vi.useFakeTimers()
    const { istemci, istekler } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_marka: { message: 'zaman aşımı', code: '57014' } } })
    const hata = markaListesi(istemci).then(() => null, (h: unknown) => h)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(await hata).toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod: '57014' })
    expect(istekler).toHaveLength(3)
  })

  it('veritabanı hatası yutulmaz: kalıcı hata (42501) ilk denemede yükselir, yeniden deneme yok', async () => {
    const { istemci, istekler } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_marka: { message: 'izin yok', code: '42501' } } })
    await expect(markaListesi(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod: '42501' })
    expect(istekler).toHaveLength(1)
  })
})

describe('markaGetir', () => {
  const tablolar = { katalog_marka: [VORTICE, AVENS, TASLAK] }

  it('slug ile markayı bulur', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await markaGetir(istemci, 'vortice')).toMatchObject({ id: 'm-vortice', ad: 'Vortice' })
  })

  it('bilinmeyen slug ve taslak marka null verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await markaGetir(istemci, 'yok')).toBeNull()
    expect(await markaGetir(istemci, 'gizli')).toBeNull()
  })

  it('boş slug sorgu atmadan null verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await markaGetir(istemci, '')).toBeNull()
    expect(cagrilar).toEqual([])
  })

  it('veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_marka: { message: 'izin yok', code: '42501' } } })
    await expect(markaGetir(istemci, 'vortice')).rejects.toMatchObject({ tablo: 'katalog_marka', kod: '42501' })
  })
})

// URN-202: marka listesinin "ürünü olan marka" kuralı ve marka sayfasının serileri tek okumadan gelir.
describe('markaSerileri', () => {
  const aile = (ozellik: SatirVerisi): SatirVerisi => ({
    id: 'a', tenant_id: 'kiraci-1', marka_id: 'm-vortice', kategori_id: 'k-kanal', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'slug-tr', slug_en: 'slug-en', aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0,
    durum: 'yayinda', kaynak: 'ic-kaynak', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...ozellik,
  })
  const model = (ozellik: SatirVerisi): SatirVerisi => ({ id: 'm', tenant_id: 'kiraci-1', aile_id: 'a-a', sku: 'SKU', durum: 'yayinda', kaynak: 'ic-kaynak', ...ozellik })
  const A = aile({ id: 'a-a', kod: 'a', sira: 2 })
  const B = aile({ id: 'a-b', kod: 'b', sira: 1, marka_id: 'm-seat' })
  const BOS = aile({ id: 'a-bos', kod: 'bos' })
  const TASLAK = aile({ id: 'a-taslak', kod: 'taslak', durum: 'taslak' })
  const MODELLER = [
    model({ id: 'm1', aile_id: 'a-a' }),
    model({ id: 'm2', aile_id: 'a-a' }),
    model({ id: 'm3', aile_id: 'a-a', durum: 'taslak' }),
    model({ id: 'm4', aile_id: 'a-b' }),
    model({ id: 'm5', aile_id: 'a-bos', durum: 'arsiv' }),
    model({ id: 'm6', aile_id: 'a-taslak' }),
  ]
  const tablolar = { katalog_aile: [A, B, BOS, TASLAK], katalog_model: MODELLER }

  it('yayındaki serileri marka kimliği ve yayındaki model sayısıyla verir; sıra: sira, kod, id', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const seriler = await markaSerileri(istemci)
    expect(seriler.map((s) => [s.id, s.marka_id, s.model_sayisi])).toEqual([
      ['a-b', 'm-seat', 1],
      ['a-a', 'm-vortice', 2],
    ])
  })

  it('yayında modeli olmayan seri (modelleri taslak ya da arşiv), taslak seri ve kendi modeli olan taslak seri girmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const kimlikler = (await markaSerileri(istemci)).map((s) => s.id)
    expect(kimlikler).not.toContain('a-bos')
    expect(kimlikler).not.toContain('a-taslak')
  })

  it('gömülü model kimlikleri ve iç kolonlar sızmaz: seri kolonları ve model_sayisi kalır', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    for (const seri of await markaSerileri(istemci)) {
      for (const yasak of ['katalog_model', 'tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) expect(seri, `${yasak} sızdı`).not.toHaveProperty(yasak)
      expect(seri).toHaveProperty('model_sayisi')
      expect(seri).toHaveProperty('marka_id')
    }
  })

  it('tek sorgu atar: katalog_aile, gömülü model, iki durum süzgeci, kararlı sıra (sira, kod, id) ve aralık; fiyat ve stok tablosu yok', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await markaSerileri(istemci)
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toMatchObject({ tablo: 'katalog_aile', tekil: false, gomulu: ['katalog_model'] })
    expect(cagrilar[0]?.secim).toContain('katalog_model(id)')
    expect(cagrilar[0]?.secim).not.toContain('(count)')
    expect(cagrilar[0]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
      { tur: 'eq', kolon: 'katalog_model.durum', deger: 'yayinda' },
    ])
    expect(cagrilar[0]?.siralar).toEqual([
      { kolon: 'sira', artan: true },
      { kolon: 'kod', artan: true },
      { kolon: 'id', artan: true },
    ])
    expect(cagrilar[0]?.aralik).toEqual({ bas: 0, son: 499 })
  })

  it('1000 satır sınırı: 1306 seri sayfa sayfa okunur ve hiçbiri düşmez', async () => {
    const seriler = Array.from({ length: 1306 }, (_, i) => aile({ id: `a-${String(i).padStart(4, '0')}`, kod: `s${i}` }))
    const modeller = seriler.map((s, i) => model({ id: `m-${i}`, aile_id: s['id'] }))
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_aile: seriler, katalog_model: modeller } })
    expect(await markaSerileri(istemci)).toHaveLength(1306)
    expect(cagrilar.map((c) => c.aralik)).toEqual([{ bas: 0, son: 499 }, { bas: 500, son: 999 }, { bas: 1000, son: 1499 }])
  })

  it('aynı seri iki kez gelse bile bir kez sayılır; veri boşken boş liste (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: [A, A], katalog_model: MODELLER } })
    expect(await markaSerileri(istemci)).toHaveLength(1)
    expect(await markaSerileri(sahteVeritabani({ tablolar: {} }).istemci)).toEqual([])
  })

  it('veritabanı hatası yutulmaz: boş listeye çevrilmez, KatalogOkumaHatasi olarak yükselir', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile: { message: 'izin yok', code: '42501' } } })
    await expect(markaSerileri(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_aile', kod: '42501' })
  })
})
