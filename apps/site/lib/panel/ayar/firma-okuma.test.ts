import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { FIRMA_VARSAYILAN, firmaAyariniCoz, firmaAyariniOku, kunyeEksikleri } from './firma-okuma'

const KIRACI = '11111111-1111-4111-8111-111111111111'

/** Zincirli sorgu kurucusunu (`from().select().eq().in()`) sahteler; son halka çözülür. */
function sahteIstemci(sonuc: () => Promise<{ data: unknown; error: { code?: string } | null }>) {
  const inFn = vi.fn(sonuc)
  const eqFn = vi.fn(() => ({ in: inFn }))
  const selectFn = vi.fn(() => ({ eq: eqFn }))
  const fromFn = vi.fn(() => ({ select: selectFn }))
  return { istemci: { from: fromFn } as unknown as SupabaseClient<Database>, fromFn, selectFn, eqFn, inFn }
}

const tamSatirlar = [
  {
    alan: 'firma',
    deger: {
      firma_adi: 'Örnek Havalandırma',
      telefon: '+90 212 000 00 00',
      adres: 'Organize Sanayi, İstanbul',
      firma_turu: 'sahis',
      ticaret_unvani: 'Örnek Ltd.',
      tckn: '12345678901',
      vergi_dairesi: 'Kadıköy',
      e_belge_mukellefiyet: 'efatura',
      gb_etiketi: 'urn:mail:defaultgb@firma.com.tr',
      belge_banka_hesaplari: ['b1', 'b2'],
      mali_yil_basi: 4,
    },
  },
  { alan: 'genel', deger: { para_birimi: 'EUR', varsayilan_dil: 'tr' } },
  { alan: 'gorunum', deger: { logo_yolu: 'logo/ornek.svg', tema: 'acik' } },
]

describe('firmaAyariniCoz: varsayılanlar (MM-1) ve eşleme', () => {
  it('satır yoksa her değer varsayılan, kayıt yok sayılır', () => {
    const { ayar, kayitVar } = firmaAyariniCoz([])
    expect(kayitVar).toBe(false)
    expect(ayar).toEqual(FIRMA_VARSAYILAN)
    expect(ayar.firmaTuru).toBe('sirket')
    expect(ayar.paraBirimi).toBe('TRY')
    expect(ayar.maliYilBasi).toBe(1)
    expect(ayar.eBelgeMukellefiyet).toBeNull()
    expect(ayar.belgeBankaHesaplari).toEqual([])
    expect(ayar.logoYolu).toBeNull()
  })

  it('kayıtlı değerler okunur; para birimi genel, logo gorunum alanından gelir', () => {
    const { ayar, kayitVar } = firmaAyariniCoz(tamSatirlar)
    expect(kayitVar).toBe(true)
    expect(ayar.firmaAdi).toBe('Örnek Havalandırma')
    expect(ayar.firmaTuru).toBe('sahis')
    expect(ayar.tckn).toBe('12345678901')
    expect(ayar.eBelgeMukellefiyet).toBe('efatura')
    expect(ayar.paraBirimi).toBe('EUR')
    expect(ayar.logoYolu).toBe('logo/ornek.svg')
    expect(ayar.belgeBankaHesaplari).toEqual(['b1', 'b2'])
    expect(ayar.maliYilBasi).toBe(4)
  })

  it('anahtar yoksa yalnız o anahtar varsayılan, kalanı kayıtlıdır', () => {
    const { ayar } = firmaAyariniCoz([{ alan: 'firma', deger: { firma_adi: 'Tek Alan' } }])
    expect(ayar.firmaAdi).toBe('Tek Alan')
    expect(ayar.telefon).toBe('')
    expect(ayar.paraBirimi).toBe('TRY')
  })

  it('bilinmeyen anahtar ve bilinmeyen alan atılır', () => {
    const { ayar, kayitVar } = firmaAyariniCoz([
      { alan: 'firma', deger: { firma_adi: 'X', uydurma_anahtar: 'y' } },
      { alan: 'baska_alan', deger: { firma_adi: 'Z' } },
    ])
    expect(ayar.firmaAdi).toBe('X')
    expect(JSON.stringify(ayar)).not.toContain('uydurma')
    expect(JSON.stringify(ayar)).not.toContain('Z')
    expect(kayitVar).toBe(true)
  })

  it('tip uyuşmazlığı varsayılana düşer', () => {
    const { ayar } = firmaAyariniCoz([
      {
        alan: 'firma',
        deger: {
          firma_adi: 42,
          firma_turu: 'ortaklik',
          e_belge_mukellefiyet: 'xml',
          belge_banka_hesaplari: ['a', 5],
          mali_yil_basi: 13,
        },
      },
      { alan: 'genel', deger: { para_birimi: 'GBP' } },
      { alan: 'gorunum', deger: { logo_yolu: '   ' } },
    ])
    expect(ayar.firmaAdi).toBe('')
    expect(ayar.firmaTuru).toBe('sirket')
    expect(ayar.eBelgeMukellefiyet).toBeNull()
    expect(ayar.belgeBankaHesaplari).toEqual([])
    expect(ayar.maliYilBasi).toBe(1)
    expect(ayar.paraBirimi).toBe('TRY')
    expect(ayar.logoYolu).toBeNull()
  })

  it('mali yıl başı tam sayı olmalı (4.5 ve metin varsayılana düşer)', () => {
    expect(firmaAyariniCoz([{ alan: 'firma', deger: { mali_yil_basi: 4.5 } }]).ayar.maliYilBasi).toBe(1)
    expect(firmaAyariniCoz([{ alan: 'firma', deger: { mali_yil_basi: '4' } }]).ayar.maliYilBasi).toBe(1)
    expect(firmaAyariniCoz([{ alan: 'firma', deger: { mali_yil_basi: 12 } }]).ayar.maliYilBasi).toBe(12)
  })

  it('bozuk satır şekilleri yok sayılır (null, dizi, değeri nesne olmayan)', () => {
    const { ayar, kayitVar } = firmaAyariniCoz([null, 7, { alan: 'firma', deger: 'metin' }, { alan: 'firma', deger: [1] }, { alan: 5, deger: {} }])
    expect(kayitVar).toBe(false)
    expect(ayar).toEqual(FIRMA_VARSAYILAN)
  })
})

describe('kunyeEksikleri (MM-4)', () => {
  const dolu = { ...FIRMA_VARSAYILAN, ticaretUnvani: 'U', adres: 'A', vkn: '1234567890', vergiDairesi: 'V', mersisNo: '0123456789012345' }

  it('boş firmada beş eksik de yazılır, sırası ekrandaki sıradır', () => {
    expect(kunyeEksikleri(FIRMA_VARSAYILAN)).toEqual(['unvan', 'adres', 'vergiNo', 'vergiDairesi', 'mersis'])
  })

  it('künye tamsa eksik yok', () => {
    expect(kunyeEksikleri(dolu)).toEqual([])
  })

  it('MERSİS boşken sicil no doluysa MERSİS eksik sayılmaz', () => {
    expect(kunyeEksikleri({ ...dolu, mersisNo: '', ticaretSicilNo: '123456' })).toEqual([])
  })

  it('MERSİS ve sicil no ikisi de boşsa MERSİS eksiktir', () => {
    expect(kunyeEksikleri({ ...dolu, mersisNo: '', ticaretSicilNo: '' })).toEqual(['mersis'])
  })

  it('tüzelde VKN, şahısta T.C. kimlik no aranır (öbürü dolu olsa da)', () => {
    expect(kunyeEksikleri({ ...dolu, vkn: '', tckn: '12345678901' })).toEqual(['vergiNo'])
    expect(kunyeEksikleri({ ...dolu, firmaTuru: 'sahis', vkn: '1234567890', tckn: '' })).toEqual(['vergiNo'])
    expect(kunyeEksikleri({ ...dolu, firmaTuru: 'sahis', vkn: '', tckn: '12345678901' })).toEqual([])
  })

  it('boşluktan ibaret değer boş sayılır', () => {
    expect(kunyeEksikleri({ ...dolu, ticaretUnvani: '   ', adres: '\n' })).toEqual(['unvan', 'adres'])
  })
})

describe('firmaAyariniOku: hata sınıfları', () => {
  it('kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const { istemci, fromFn } = sahteIstemci(async () => ({ data: [], error: null }))
    expect(await firmaAyariniOku(istemci, null)).toEqual({ durum: 'yetkisiz' })
    expect(fromFn).not.toHaveBeenCalled()
  })

  it('kiracı belirteçten, yalnız üç alan sorulur', async () => {
    const { istemci, fromFn, eqFn, inFn } = sahteIstemci(async () => ({ data: tamSatirlar, error: null }))
    const sonuc = await firmaAyariniOku(istemci, KIRACI)
    expect(fromFn).toHaveBeenCalledWith('firma_ayar')
    expect(eqFn).toHaveBeenCalledWith('tenant_id', KIRACI)
    expect(inFn).toHaveBeenCalledWith('alan', ['firma', 'genel', 'gorunum'])
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum === 'tamam') {
      expect(sonuc.kayitVar).toBe(true)
      expect(sonuc.ayar.firmaAdi).toBe('Örnek Havalandırma')
    }
  })

  it('boş küme hata değildir: varsayılanlarla tamam, kayıt yok', async () => {
    const { istemci } = sahteIstemci(async () => ({ data: [], error: null }))
    const sonuc = await firmaAyariniOku(istemci, KIRACI)
    expect(sonuc).toEqual({ durum: 'tamam', ayar: FIRMA_VARSAYILAN, kayitVar: false, damga: null })
  })

  it('42501 yetkisiz', async () => {
    const { istemci } = sahteIstemci(async () => ({ data: null, error: { code: '42501' } }))
    expect(await firmaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'yetkisiz' })
  })

  it('başka hata kodu okunamadı (kayıt yok demek değil)', async () => {
    const { istemci } = sahteIstemci(async () => ({ data: null, error: { code: '57014' } }))
    expect(await firmaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('ağ kopması (fırlatma) okunamadı', async () => {
    const { istemci } = sahteIstemci(async () => {
      throw new Error('fetch failed')
    })
    expect(await firmaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('dizi olmayan veri okunamadı', async () => {
    const { istemci } = sahteIstemci(async () => ({ data: { x: 1 }, error: null }))
    expect(await firmaAyariniOku(istemci, KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})
