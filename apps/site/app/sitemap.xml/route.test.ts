// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const harita = vi.hoisted(() => ({ yukle: vi.fn<() => Promise<string>>() }))
vi.mock('@/lib/harita/onbellek', () => ({ haritaXmlYukle: harita.yukle }))

import { GET, dynamic } from './route'

beforeEach(() => {
  harita.yukle.mockReset()
  vi.unstubAllEnvs()
})

describe('GET /sitemap.xml', () => {
  it('derlemede üretilmez: force-dynamic', () => {
    expect(dynamic).toBe('force-dynamic')
  })

  it('önizlemede (VENTHUB_YAYIN canli değil) 404 verir ve katalogu hiç okumaz', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    const yanit = await GET()
    expect(yanit.status).toBe(404)
    expect(harita.yukle).not.toHaveBeenCalled()
  })

  it('canlıda 200 ve XML verir', async () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    harita.yukle.mockResolvedValue('<urlset/>')
    const yanit = await GET()
    expect(yanit.status).toBe(200)
    expect(yanit.headers.get('Content-Type')).toContain('application/xml')
    expect(await yanit.text()).toBe('<urlset/>')
  })

  it('canlıda okuma düşerse 503 + Retry-After verir; boş 200 değil, hata gövdede sızmaz', async () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    harita.yukle.mockRejectedValue(new Error('içeriden gizli ayrıntı'))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const yanit = await GET()
    spy.mockRestore()
    expect(yanit.status).toBe(503)
    expect(yanit.headers.get('Retry-After')).toBe('300')
    expect(await yanit.text()).not.toContain('gizli')
  })
})
