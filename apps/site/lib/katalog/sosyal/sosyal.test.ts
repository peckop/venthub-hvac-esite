import { describe, expect, it, vi } from 'vitest'
import { sosyalBaglantilari } from './ayikla'

// `index.ts` sunucu yükleyicilerini içe alır; sınavda yalnız saf işlev `sosyalOku` gerekir.
vi.mock('@/lib/services/katalog/yukleyici', () => ({ vitrinAyariYukle: vi.fn() }))
vi.mock('@/lib/katalog/sayfa/yukleyiciler', () => ({ okumaOrtamiHazirMi: () => true }))
vi.mock('@/lib/supabase/derleme-asamasi', () => ({ derlemedeSahteAdresMi: () => false, sahteOrtamBayragiVarMi: () => false }))

describe('sosyalBaglantilari (URN-200)', () => {
  it('geçerli https bağlantıyı kısa anahtarla verir', () => {
    expect(sosyalBaglantilari([{ ad: 'LinkedIn', url: 'https://www.linkedin.com/company/ornek' }])).toEqual([{ k: 'linkedin', ad: 'LinkedIn', href: 'https://www.linkedin.com/company/ornek' }])
  })

  it('kayıt yokken boş döner: dizi değil, boş dizi, null', () => {
    expect(sosyalBaglantilari(null)).toEqual([])
    expect(sosyalBaglantilari(undefined)).toEqual([])
    expect(sosyalBaglantilari({})).toEqual([])
    expect(sosyalBaglantilari([])).toEqual([])
  })

  it('https dışı, kullanıcı bilgili, tehlikeli ya da bozuk öğeler atlanır', () => {
    const ham = [
      { ad: 'A', url: 'http://ornek.com/a' },
      { ad: 'B', url: 'https://kullanici:parola@ornek.com/b' },
      { ad: 'C', url: 'javascript:alert(1)' },
      { ad: 'D', url: '//ornek.com/d' },
      { ad: 'E', url: 'mailto:a@ornek.com' },
      { ad: '', url: 'https://ornek.com/e' },
      { ad: 'F' },
      { url: 'https://ornek.com/g' },
      'https://ornek.com/h',
      null,
      { ad: 'Geçerli', url: 'https://ornek.com/ok' },
    ]
    expect(sosyalBaglantilari(ham).map((x) => x.href)).toEqual(['https://ornek.com/ok'])
  })

  it('en çok on iki öğe alınır', () => {
    const ham = Array.from({ length: 15 }, (_, i) => ({ ad: `Hesap ${i}`, url: `https://ornek.com/${i}` }))
    expect(sosyalBaglantilari(ham)).toHaveLength(12)
  })
})

describe('sosyalOku (URN-200)', () => {
  it('ortam kurulu değilken okumaz ve boş döner', async () => {
    const { sosyalOku } = await import('./index')
    const ayarOku = vi.fn()
    expect(await sosyalOku({ ortamHazirMi: () => false, ayarOku })).toEqual([])
    expect(ayarOku).not.toHaveBeenCalled()
  })

  it('canlıda sosyal hesap kaydı yokken (varsayılan boş dizi ya da ayar satırı yok) hiçbir bağlantı çıkmaz', async () => {
    const { sosyalOku } = await import('./index')
    expect(await sosyalOku({ ortamHazirMi: () => true, ayarOku: async () => ({ sosyal: [] }) })).toEqual([])
    expect(await sosyalOku({ ortamHazirMi: () => true, ayarOku: async () => null })).toEqual([])
  })

  it('kayıt varsa bağlantıları verir; okuma düşerse fırlatır', async () => {
    const { sosyalOku } = await import('./index')
    expect(await sosyalOku({ ortamHazirMi: () => true, ayarOku: async () => ({ sosyal: [{ ad: 'Instagram', url: 'https://instagram.com/ornek' }] }) })).toHaveLength(1)
    await expect(sosyalOku({ ortamHazirMi: () => true, ayarOku: async () => Promise.reject(new Error('düştü')) })).rejects.toThrow('düştü')
  })
})
