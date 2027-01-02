import { describe, expect, it, vi } from 'vitest'

import { MAGAZA_BOS, magazaAyariniCoz, magazaAyariniOku, satisAcikMiOku } from './magaza-okuma'

const KIRACI = '11111111-1111-4111-8111-111111111111'
/** Açıkça sahte biçimli IBAN (gerçek hesap değil). */
const SAHTE_IBAN = 'TR00 0000 0000 0000 0000 0000 00'

/** `from().select().eq().in()` zincirini sahteler; son halka çözülür. */
function sahteIstemci(sonuc: () => Promise<{ data: unknown; error: { code?: string } | null }>) {
  const inFn = vi.fn(sonuc)
  const eqFn = vi.fn(() => ({ in: inFn }))
  const selectFn = vi.fn(() => ({ eq: eqFn }))
  const fromFn = vi.fn(() => ({ select: selectFn }))
  return { istemci: { from: fromFn } as never, fromFn, selectFn, eqFn, inFn }
}

const doluKayit = {
  satis_kipi: 'ikisi',
  fiyat_gosterimi: 'kdv_haric',
  stok_bilgisi: 'sor',
  montaj: 'var',
  kart_acik: true,
  taksit_azami: 6,
  havale_acik: false,
  iban: SAHTE_IBAN,
  alici_adi: 'Örnek Alıcı',
  kargo_modeli: 'agirlik',
  kargo_ucreti: 90,
  ucretsiz_kargo_siniri: 5000.5,
  kargo_kg_basi: 12,
  kargo_taban: 40,
  teslim_suresi_yazisi: '2-4 iş günü',
  kargo_agirlik_siniri: 30,
  teslimat_kargo: true,
  teslimat_magaza: false,
  teslimat_nakliye: true,
  kisa_tanitim: 'Kısa tanıtım yazısı',
  site_basligi: 'Site başlığı',
  arama_aciklamasi: 'Arama açıklaması',
  seri_marka_zorunlu: false,
}

describe('magazaAyariniCoz: kayıt yok ve eşleme', () => {
  it('satır yoksa her alan null ("Tanımlı değil"), varsayılan UYGULANMAZ', () => {
    const { ayar, kayitVar } = magazaAyariniCoz([])
    expect(kayitVar).toBe(false)
    expect(ayar).toEqual(MAGAZA_BOS)
    expect(Object.values(ayar).every((d) => d === null)).toBe(true)
  })

  it('boş kayıt nesnesi: kayıt var ama her alan null', () => {
    const { ayar, kayitVar } = magazaAyariniCoz([{ alan: 'magaza', deger: {} }])
    expect(kayitVar).toBe(true)
    expect(ayar).toEqual(MAGAZA_BOS)
  })

  it('dolu kayıt her alanı doğru eşler', () => {
    const { ayar } = magazaAyariniCoz([{ alan: 'magaza', deger: doluKayit }])
    expect(ayar).toEqual({
      satisIstegi: 'ikisi',
      fiyatGosterimi: 'kdv_haric',
      stokBilgisi: 'sor',
      montaj: 'var',
      kartAcik: true,
      taksitAzami: 6,
      havaleAcik: false,
      iban: SAHTE_IBAN,
      aliciAdi: 'Örnek Alıcı',
      kargoModeli: 'agirlik',
      kargoUcreti: 90,
      ucretsizKargoSiniri: 5000.5,
      kargoKgBasi: 12,
      kargoTaban: 40,
      teslimSuresiYazisi: '2-4 iş günü',
      kargoAgirlikSiniri: 30,
      teslimatKargo: true,
      teslimatMagaza: false,
      teslimatNakliye: true,
      kisaTanitim: 'Kısa tanıtım yazısı',
      siteBasligi: 'Site başlığı',
      aramaAciklamasi: 'Arama açıklaması',
      seriMarkaZorunlu: false,
    })
  })

  it('false değer "kayıt var" demektir (null değil): kapalı anahtar Tanımlı değil görünmez', () => {
    const { ayar } = magazaAyariniCoz([{ alan: 'magaza', deger: { kart_acik: false } }])
    expect(ayar.kartAcik).toBe(false)
    expect(ayar.havaleAcik).toBeNull()
  })

  it("tipi ya da sınırı tutmayan değer null'a düşer, komşu alan korunur", () => {
    const { ayar } = magazaAyariniCoz([
      {
        alan: 'magaza',
        deger: {
          satis_kipi: 'hepsi',
          fiyat_gosterimi: 3,
          kart_acik: 'evet',
          taksit_azami: 2,
          iban: 'TR12',
          alici_adi: '',
          kargo_ucreti: -1,
          kargo_agirlik_siniri: 10_001,
          kargo_kg_basi: Number.NaN,
          kisa_tanitim: 'x'.repeat(501),
          site_basligi: 'x'.repeat(121),
          arama_aciklamasi: 'x'.repeat(301),
          montaj: 'yok',
        },
      },
    ])
    expect(ayar.satisIstegi).toBeNull()
    expect(ayar.fiyatGosterimi).toBeNull()
    expect(ayar.kartAcik).toBeNull()
    expect(ayar.taksitAzami).toBeNull()
    expect(ayar.iban).toBeNull()
    expect(ayar.aliciAdi).toBeNull()
    expect(ayar.kargoUcreti).toBeNull()
    expect(ayar.kargoAgirlikSiniri).toBeNull()
    expect(ayar.kargoKgBasi).toBeNull()
    expect(ayar.kisaTanitim).toBeNull()
    expect(ayar.siteBasligi).toBeNull()
    expect(ayar.aramaAciklamasi).toBeNull()
    expect(ayar.montaj).toBe('yok')
  })

  it('sınır değerleri geçerlidir (metin tam sınırda, sayı 0 ve üst sınır)', () => {
    const { ayar } = magazaAyariniCoz([
      { alan: 'magaza', deger: { site_basligi: 'x'.repeat(120), kargo_ucreti: 0, kargo_agirlik_siniri: 10_000, taksit_azami: 12 } },
    ])
    expect(ayar.siteBasligi).toHaveLength(120)
    expect(ayar.kargoUcreti).toBe(0)
    expect(ayar.kargoAgirlikSiniri).toBe(10_000)
    expect(ayar.taksitAzami).toBe(12)
  })

  it('bilinmeyen anahtar atılır; diğer alanların satırları (genel, gorunum) ve bozuk satırlar yok sayılır', () => {
    const { ayar, kayitVar } = magazaAyariniCoz([
      null,
      'x',
      { alan: 'genel', deger: { para_birimi: 'USD', kart_acik: true } },
      { alan: 'magaza', deger: 'metin' },
      { alan: 'magaza', deger: [] },
      { alan: 'magaza', deger: { bilinmeyen: 'x', kart_acik: true } },
    ])
    expect(kayitVar).toBe(true)
    expect(ayar.kartAcik).toBe(true)
    expect(Object.keys(ayar)).not.toContain('bilinmeyen')
    expect(Object.keys(ayar)).toEqual(Object.keys(MAGAZA_BOS))
  })

  it('yalnız bozuk satırlar varsa kayıt yok sayılır', () => {
    expect(magazaAyariniCoz([{ alan: 'magaza', deger: null }, { alan: 'genel', deger: { kart_acik: true } }]).kayitVar).toBe(false)
  })

  it('yinelenen magaza satırında ilki geçerlidir', () => {
    const { ayar } = magazaAyariniCoz([
      { alan: 'magaza', deger: { montaj: 'var' } },
      { alan: 'magaza', deger: { montaj: 'yok' } },
    ])
    expect(ayar.montaj).toBe('var')
  })
})

describe('magazaAyariniOku: durumlar', () => {
  it('kiracı yoksa sorgu atılmaz ve yetkisiz', async () => {
    const { istemci, fromFn } = sahteIstemci(async () => ({ data: [], error: null }))
    await expect(magazaAyariniOku(istemci, null)).resolves.toEqual({ durum: 'yetkisiz' })
    expect(fromFn).not.toHaveBeenCalled()
  })

  it('doğru tablo, kiracı süzgeci ve yalnız magaza alanı istenir; veri çözülür', async () => {
    const { istemci, fromFn, selectFn, eqFn, inFn } = sahteIstemci(async () => ({ data: [{ alan: 'magaza', deger: { montaj: 'var' } }], error: null }))
    const sonuc = await magazaAyariniOku(istemci, KIRACI)
    expect(fromFn).toHaveBeenCalledWith('firma_ayar')
    expect(selectFn).toHaveBeenCalledWith('alan, deger, updated_at')
    expect(eqFn).toHaveBeenCalledWith('tenant_id', KIRACI)
    expect(inFn).toHaveBeenCalledWith('alan', ['magaza'])
    expect(sonuc).toMatchObject({ durum: 'tamam', kayitVar: true })
    expect(sonuc.durum === 'tamam' ? sonuc.ayar.montaj : null).toBe('var')
  })

  it('boş küme hata değildir: tamam, kayıt yok', async () => {
    const { istemci } = sahteIstemci(async () => ({ data: [], error: null }))
    expect(await magazaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'tamam', ayar: MAGAZA_BOS, kayitVar: false, damga: null })
  })

  it('42501 yetkisiz', async () => {
    const { istemci } = sahteIstemci(async () => ({ data: null, error: { code: '42501' } }))
    expect(await magazaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'yetkisiz' })
  })

  it('başka hata olculemedi (kayıt yok DEĞİL)', async () => {
    const { istemci } = sahteIstemci(async () => ({ data: null, error: { code: '57014' } }))
    expect(await magazaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('dizi olmayan cevap olculemedi', async () => {
    const { istemci } = sahteIstemci(async () => ({ data: null, error: null }))
    expect(await magazaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it("fırlatma (ağ kopması) olculemedi ve hata mesajı log'a yazılmaz", async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { istemci } = sahteIstemci(async () => {
      throw new Error('fetch failed: ayrıntı')
    })
    expect(await magazaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(log).not.toHaveBeenCalled()
    log.mockRestore()
  })
})

describe("satisAcikMiOku (MM-9): yalnız satis_kipi_oku RPC'si", () => {
  function rpcIstemci(yanit: { data: unknown; error: { code?: string } | null } | Error) {
    const abortSignal = vi.fn(async () => {
      if (yanit instanceof Error) throw yanit
      return yanit
    })
    const rpc = vi.fn(() => ({ abortSignal }))
    return { istemci: { rpc } as never, rpc }
  }

  it('acik=true ise açık, acik=false ise kapalı; RPC adı satis_kipi_oku', async () => {
    const a = rpcIstemci({ data: { acik: true, damga: null }, error: null })
    expect(await satisAcikMiOku(a.istemci)).toEqual({ durum: 'tamam', acik: true })
    expect(a.rpc).toHaveBeenCalledWith('satis_kipi_oku')
    const b = rpcIstemci({ data: { acik: false, damga: 'd' }, error: null })
    expect(await satisAcikMiOku(b.istemci)).toEqual({ durum: 'tamam', acik: false })
  })

  it('RPC hatası, bozuk cevap ve fırlatma olculemedi (açık denmez)', async () => {
    expect(await satisAcikMiOku(rpcIstemci({ data: null, error: { code: '42501' } }).istemci)).toEqual({ durum: 'olculemedi' })
    expect(await satisAcikMiOku(rpcIstemci({ data: { acik: 'true' }, error: null }).istemci)).toEqual({ durum: 'olculemedi' })
    expect(await satisAcikMiOku(rpcIstemci({ data: [], error: null }).istemci)).toEqual({ durum: 'olculemedi' })
    expect(await satisAcikMiOku(rpcIstemci(new Error('fetch failed')).istemci)).toEqual({ durum: 'olculemedi' })
  })
})
