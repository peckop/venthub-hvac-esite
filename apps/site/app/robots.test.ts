// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import robots from './robots'

afterEach(() => vi.unstubAllEnvs())

function kurallar(): { allow?: string | string[]; disallow?: string | string[] } {
  const r = robots().rules
  return Array.isArray(r) ? (r[0] ?? {}) : r
}

describe('robots.txt', () => {
  it('önizlemede tarama açık: Disallow YOK, harita satırı YOK', () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    const r = robots()
    expect(kurallar().disallow).toBeUndefined()
    expect(kurallar().allow).toBe('/')
    expect(r.sitemap).toBeUndefined()
  })

  it('canlıda yalnız /api/ ve panel kapalıdır; hesap, auth, teklif, arama Disallow EDİLMEZ (noindex başlığı okunabilsin)', () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', 'https://venthub.com.tr')
    expect(kurallar().disallow).toEqual(['/api/', '/tr/panel', '/en/panel'])
    expect(robots().sitemap).toBe('https://venthub.com.tr/sitemap.xml')
  })
})
