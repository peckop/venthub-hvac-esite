import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HAZIR_TAVAN_MS, hazirIsaretle, hazirMi, hazirlikiSifirla } from './hazirlik'

/**
 * Açılış hazırlık bayrağı (ALT-494). Sınanan sözler: ısıtma gerekmiyorsa hemen hazır; gerekiyorsa işaretlenene ya da
 * tavana dek hazır değil; tavan dolunca hazır sayılır; bir kez hazır olan bir daha geri dönmez.
 */
beforeEach(() => {
  hazirlikiSifirla()
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('hazirMi', () => {
  it('ısıtma koşmuyorsa (geliştirme, test, kapatma anahtarı) hemen hazırdır', () => {
    expect(hazirMi(false, 0)).toBe(true)
  })

  it('ısıtma koşuyor ve işaretlenmediyse, tavandan önce hazır değildir', () => {
    expect(hazirMi(true, 0)).toBe(false)
    expect(hazirMi(true, HAZIR_TAVAN_MS / 1000 - 0.001)).toBe(false)
  })

  it('tavan (40 sn) dolunca ısıtma bitmemiş olsa da hazır sayılır ve bayrak kalıcı kalkar', () => {
    expect(HAZIR_TAVAN_MS).toBe(40_000)
    expect(hazirMi(true, 40)).toBe(true)
    // tavandan sonra süre geriye gitse bile (sınav) hazır kalır: bayrak geri alınmaz
    expect(hazirMi(true, 0)).toBe(true)
  })

  it('işaretlenince tavandan önce hazır olur; sonrasında bayrağı indiren bir yol yoktur', () => {
    hazirIsaretle('isitma-bitti')
    expect(hazirMi(true, 1)).toBe(true)
    // webhook ısıtması ya da veritabanı hatası bu modüle dokunmaz; yeniden işaretleme de etkisizdir
    hazirIsaretle('isitma-bitti')
    expect(hazirMi(true, 2)).toBe(true)
  })

  it('ısıtma hiç başlamadıysa da işaretlenebilir', () => {
    hazirIsaretle('isitma-baslamadi')
    expect(hazirMi(true, 0)).toBe(true)
  })

  it('tavan günlüğü bir kez ve uyarı seviyesinde yazılır, tekrar çağrı yeniden yazmaz', () => {
    const yaz = vi.mocked(process.stderr.write)
    hazirMi(true, 41)
    hazirMi(true, 42)
    const satirlar = yaz.mock.calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>).filter((s) => s.olay === 'acilis-hazir')
    expect(satirlar).toHaveLength(1)
    expect(satirlar[0]).toMatchObject({ seviye: 'uyari', neden: 'tavan' })
  })
})
