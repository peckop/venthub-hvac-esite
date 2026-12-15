// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markaGetir, markaListesi } from './marka'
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
