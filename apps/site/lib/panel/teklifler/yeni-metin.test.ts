import { describe, expect, it } from 'vitest'

import { YENI_SOZLUK_ANAHTARLARI, YENI_YEREL_METINLER, yeniTeklifMetniDilden } from './yeni-metin'

describe('yeni teklif sözlüğü', () => {
  it('iki dilde aynı yerel anahtarlar, hiçbiri boş değil', () => {
    expect(Object.keys(YENI_YEREL_METINLER.en).sort()).toEqual(Object.keys(YENI_YEREL_METINLER.tr).sort())
    for (const d of ['tr', 'en'] as const) for (const [a, v] of Object.entries(YENI_YEREL_METINLER[d])) expect(v, `${d}:${a}`).not.toBe('')
  })
  it('üretilmiş sözlükteki prototip anahtarları iki dilde var', () => {
    for (const d of ['tr', 'en'] as const) {
      const m = yeniTeklifMetniDilden(d)
      for (const a of YENI_SOZLUK_ANAHTARLARI) expect(m[a], `${d}:${a}`).toBeTruthy()
    }
  })
  it('STS-177 kayıt sonrası anahtarları iki dilde var; bayat kayıt uyarısı ve başlık yer tutucusu', () => {
    const anahtarlar = ['yen.guncellendi', 'yen.durum-kaydedildi', 'yen.durum-degisti', 'yen.baslik-taslak', 'yen.baslik-taslak-adsiz', 'yen.hata-surum-eski', 'yen.hata-kilitli', 'yen.hata-bulunamadi', 'yen.hata-kayitli-degismez', 'yen.surum-okunamadi', 'yen.guncelle-hata-ag', 'yen.guncelle-hata-yetkisiz', 'yen.hata-surum-eski-ag-sonrasi', 'yen.ac-bulunamadi', 'yen.ac-taslak-degil', 'yen.ac-okunamadi', 'yen.ac-yetkisiz']
    for (const d of ['tr', 'en'] as const) for (const a of anahtarlar) expect((YENI_YEREL_METINLER[d] as Record<string, string>)[a], `${d}:${a}`).toBeTruthy()
    expect(YENI_YEREL_METINLER.tr['yen.hata-surum-eski']).toBe('Bu kayıt siz açtıktan sonra başka biri tarafından değiştirildi; sizinki yazılmadı. Sayfayı yenileyip teklifi yeniden açın.')
    expect(YENI_YEREL_METINLER.tr['yen.baslik-taslak']).toContain('{cari}')
    expect(YENI_YEREL_METINLER.en['yen.baslik-taslak']).toContain('{cari}')
  })
  it('yer tutucular iki dilde aynıdır', () => {
    const yer = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort().join()
    for (const [a, v] of Object.entries(YENI_YEREL_METINLER.tr)) expect(yer((YENI_YEREL_METINLER.en as Record<string, string>)[a] ?? ''), a).toBe(yer(v))
  })
})
