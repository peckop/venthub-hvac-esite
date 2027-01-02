import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { katalogHazirMi } from './hazirlik'

/**
 * URN-189 D0: önceden üretim kapısı. Sayfa gövdesi veritabanından okur; derleme ortamında Supabase ortamı ya da katalog
 * tabloları yoksa 2956 sayfanın her biri hata verir ve derleme düşer (CI hızlı işi ve tarayıcı işi Supabase DEĞİŞKENİ OLMADAN
 * derler: .github/workflows/yeni-site.yml; imaj işi PR'da gerçek değişkenle derler). Kapı bu durumda önceden üretimi kapatır
 * (boş liste) ve nedenini derleme çıktısına yazar; sayfa hata vermez, derleme geçer.
 */
let uyari: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  uyari = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined)
})
afterEach(() => {
  uyari.mockRestore()
})

describe('katalogHazirMi', () => {
  it('ortam hazır ve sondaj geçerse hazır: uyarı yok', async () => {
    const sondaj = vi.fn(async () => [])
    expect(await katalogHazirMi({ ortamHazirMi: () => true, sondaj })).toBe(true)
    expect(sondaj).toHaveBeenCalledTimes(1)
    expect(uyari).not.toHaveBeenCalled()
  })

  it('ortam eksikse hazır değil, sondaj atılmaz (DB\'ye gidilmez) ve neden uyarı olarak yazılır', async () => {
    const sondaj = vi.fn(async () => [])
    expect(await katalogHazirMi({ ortamHazirMi: () => false, sondaj })).toBe(false)
    expect(sondaj).not.toHaveBeenCalled()
    expect(uyari).toHaveBeenCalledTimes(1)
    expect(String(uyari.mock.calls[0]?.[0])).toMatch(/ortam/i)
  })

  it('sondaj hata verirse hazır değil; hata iletisi uyarıya girer (yutulan hata görünür kalır)', async () => {
    const sondaj = vi.fn(async () => {
      throw new Error('katalog_kategori okunamadı (42501)')
    })
    expect(await katalogHazirMi({ ortamHazirMi: () => true, sondaj })).toBe(false)
    expect(uyari).toHaveBeenCalledTimes(1)
    expect(String(uyari.mock.calls[0]?.[0])).toContain('katalog_kategori okunamadı (42501)')
  })

  it('Error olmayan atış da hazır değil sayılır ve uyarı yazılır', async () => {
    const sondaj = vi.fn(async () => {
      throw 'düz metin'
    })
    expect(await katalogHazirMi({ ortamHazirMi: () => true, sondaj })).toBe(false)
    expect(uyari).toHaveBeenCalledTimes(1)
  })
})
