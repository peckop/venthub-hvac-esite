import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * INV-YENI-SITE-ISKELET-1 (ALT-261): iskeletin taşıdığı üç sözleşme.
 * 1. Dil listesi tek kaynak; öneksiz ya da bilinmeyen dil geçmez.
 * 2. Panel kapısı OTURUMSUZ istekte kapalı: çağrı 404 (`notFound`) fırlatır. Parça G ile kapı oturuma bağlıdır;
 *    burada gerçek sunucu fabrikası ve gerçek supabase-js koşar, çerez deposu boştur (istek oturumsuz).
 *    Karar tablosu (rol, hata, sahte belirteç) `yetki/*.test.ts` dosyalarındadır.
 * 3. Rota tablosu çakışmasız; çakışma kapısı gerçek bir çakışmayı yakalar (sabotaj kolu).
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
// İstek bağlamı dışında `cookies()` atar; boş çerez deposu "oturum çerezi yok" demektir.
vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => [], set: () => undefined }),
  // ALT-292: panel kapısı geçici-yenileme işaretini okur; bu testte işaret yok (boş başlıklar).
  headers: async () => new Headers(),
}))

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_publishable_iskelet_testi')
})
afterEach(() => {
  vi.unstubAllEnvs()
})

describe('INV-YENI-SITE-ISKELET-1', () => {
  it('dil listesi tr ve en; başka değer dil sayılmaz', async () => {
    const { DILLER, VARSAYILAN_DIL, dilMi } = await import('./dil')
    expect([...DILLER]).toEqual(['tr', 'en'])
    expect(VARSAYILAN_DIL).toBe('tr')
    for (const d of ['tr', 'en']) expect(dilMi(d)).toBe(true)
    for (const d of ['', 'TR', 'de', 'tr-TR', 'panel']) expect(dilMi(d)).toBe(false)
  })

  it('panel kapısı oturumsuz istekte kapalı: çağrı 404', async () => {
    const { panelKapisi } = await import('./yetki')
    await expect(panelKapisi()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('panel DÜZENİ kapıyı çağırır: kabuk çizilmeden 404 (çağrı silinirse ya da beklenmezse kırmızı)', async () => {
    const { default: PanelDuzeni } = await import('../app/[lang]/(panel)/panel/layout')
    await expect(PanelDuzeni({ children: null, params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('rota tablosu çakışmasız; çakışma kapısı aynı adresi iki kayıtta yakalar', async () => {
    const { ROTA_TABLOSU, adresCakismalari } = await import('./rota/tablo')
    expect(adresCakismalari(ROTA_TABLOSU)).toEqual([])
    const cakisan = adresCakismalari([
      { tur: 'urun', kimlik: 'a', adres: { tr: '/tr/urunler/x', en: '/en/products/x' } },
      { tur: 'aile', kimlik: 'b', adres: { tr: '/tr/urunler/x', en: '/en/families/x' } },
    ])
    expect(cakisan).toEqual(['/tr/urunler/x'])
    // Aynı kaydın iki dilde aynı adresi taşıması çakışma değildir (ör. dilden bağımsız sabit sayfa).
    expect(adresCakismalari([{ tur: 'sabit', kimlik: 's', adres: { tr: '/s', en: '/s' } }])).toEqual([])
  })

  it('yönlendirme haritası dolu (üretilmiş, parça E); bilinmeyen yol null', async () => {
    // Haritanın kendi kapısı lib/yonlendirme/harita.test.ts (INV-ADRES-HARITA-1); burada yalnız iskelet bağı: boş harita
    // proxy'yi sessizce etkisiz bırakırdı.
    const { ESKI_ADRES_HARITASI, yonlendirmeHedefi } = await import('./yonlendirme')
    expect(ESKI_ADRES_HARITASI.size).toBeGreaterThan(0)
    expect(yonlendirmeHedefi('/tr/eski')).toBeNull()
    expect(yonlendirmeHedefi('/tr/eski', new Map([['/tr/eski', '/tr/yeni']]))).toBe('/tr/yeni')
  })
})
