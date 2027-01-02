import { afterEach, describe, expect, it, vi } from 'vitest'

import { VARSAYILAN_SITE_KOKU, siteKoku, siteKokunuCoz } from './site-koku'

vi.mock('next/font/google', () => {
  const yazi = () => ({ variable: 'yazi-sinifi' })
  return { Archivo: yazi, Onest: yazi, Roboto_Condensed: yazi, Schibsted_Grotesk: yazi }
})

afterEach(() => vi.unstubAllEnvs())

describe('siteKokunuCoz (ALT-372)', () => {
  it('https kökünü olduğu gibi, sondaki eğik çizgiyi atarak verir', () => {
    expect(siteKokunuCoz('https://venthub.com.tr')).toBe('https://venthub.com.tr')
    expect(siteKokunuCoz('https://yeni.venthub.com.tr/')).toBe('https://yeni.venthub.com.tr')
    expect(siteKokunuCoz('  https://venthub.com.tr  ')).toBe('https://venthub.com.tr')
  })

  it.each([
    ['boş', ''],
    ['yok', undefined],
    ['http', 'http://venthub.com.tr'],
    ['yol içeren', 'https://venthub.com.tr/tr'],
    ['sorgu içeren', 'https://venthub.com.tr/?a=1'],
    ['parça içeren', 'https://venthub.com.tr/#x'],
    ['kullanıcı bilgili', 'https://kullanici@venthub.com.tr'],
    ['adres değil', 'venthub.com.tr'],
  ])('%s değer geçersizdir', (_ad, ham) => {
    expect(siteKokunuCoz(ham)).toBeNull()
  })
})

describe('siteKoku', () => {
  it('geçersiz ya da eksik değerde önizleme adresine düşer (canlı siteye canonical vermez)', () => {
    expect(siteKoku(undefined)).toBe(VARSAYILAN_SITE_KOKU)
    expect(siteKoku('rastgele')).toBe(VARSAYILAN_SITE_KOKU)
    expect(VARSAYILAN_SITE_KOKU).toBe('https://yeni.venthub.com.tr')
  })

  it('ortam değerini okur', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', 'https://venthub.com.tr')
    expect(siteKoku()).toBe('https://venthub.com.tr')
  })
})

describe('kök düzen metadataBase (iki ortam)', () => {
  async function metadata(lang: 'tr' | 'en') {
    vi.resetModules()
    const { generateMetadata } = await import('@/app/[lang]/layout')
    const sonuc = await generateMetadata({ params: Promise.resolve({ lang }) })
    return { metadataBase: new URL(String(sonuc.metadataBase)) }
  }

  it('önizlemede göreli canonical ve hreflang yeni.venthub.com.tr altında tam adrese çözülür', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', 'https://yeni.venthub.com.tr')
    const tabanli = (await metadata('tr')).metadataBase
    expect(tabanli.href).toBe('https://yeni.venthub.com.tr/')
    expect(new URL('/tr/destek', tabanli).href).toBe('https://yeni.venthub.com.tr/tr/destek')
    expect(new URL('/en/support', tabanli).href).toBe('https://yeni.venthub.com.tr/en/support')
  })

  it('alan adı geçişinden sonra tek ortam değeri değişince adresler venthub.com.tr olur, kod aynı kalır', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', 'https://venthub.com.tr')
    const tabanli = (await metadata('en')).metadataBase
    expect(new URL('/tr/destek', tabanli).href).toBe('https://venthub.com.tr/tr/destek')
  })

  it('değer yokken önizleme adresi kullanılır', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', '')
    expect((await metadata('tr')).metadataBase.origin).toBe('https://yeni.venthub.com.tr')
  })
})
