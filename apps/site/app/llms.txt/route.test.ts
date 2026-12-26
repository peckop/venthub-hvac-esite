// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const llms = vi.hoisted(() => ({ yukle: vi.fn<() => Promise<string>>() }))
vi.mock('@/lib/harita/onbellek', () => ({ llmsMetniYukle: llms.yukle }))
vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: vi.fn() }))

import { GET, dynamic } from './route'

beforeEach(() => {
  llms.yukle.mockReset()
  vi.unstubAllEnvs()
})

describe('GET /llms.txt', () => {
  it('derlemede üretilmez: force-dynamic', () => {
    expect(dynamic).toBe('force-dynamic')
  })

  it('önizlemede (VENTHUB_YAYIN canli değil) 404 verir ve katalogu hiç okumaz', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    const yanit = await GET()
    expect(yanit.status).toBe(404)
    expect(llms.yukle).not.toHaveBeenCalled()
  })

  it('canlıda 200 ve düz metin verir', async () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    llms.yukle.mockResolvedValue('# VentHub HVAC')
    const yanit = await GET()
    expect(yanit.status).toBe(200)
    expect(yanit.headers.get('Content-Type')).toContain('text/plain')
    expect(await yanit.text()).toBe('# VentHub HVAC')
  })

  it('canlıda okuma düşerse 503 + Retry-After verir; boş 200 değil, hata gövdede sızmaz', async () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    llms.yukle.mockRejectedValue(new Error('içeriden gizli ayrıntı'))
    const yanit = await GET()
    expect(yanit.status).toBe(503)
    expect(yanit.headers.get('Retry-After')).toBe('300')
    expect(await yanit.text()).not.toContain('gizli')
  })
})
