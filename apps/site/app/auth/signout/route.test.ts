import { beforeEach, describe, expect, it, vi } from 'vitest'

const signOut = vi.fn(async (_secenek: { scope: string }) => ({ error: null as unknown }))
const cerezListesi = vi.hoisted(() => ({ liste: [] as { name: string; value: string }[] }))

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => cerezListesi.liste }) }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: async () => ({ auth: { signOut } }) }))

import { POST } from './route'

const KOK = 'https://yeni.venthub.com.tr'
const istek = (adres = `${KOK}/auth/signout`, basliklar: Record<string, string> = { origin: KOK, 'sec-fetch-site': 'same-origin' }) =>
  new Request(adres, { method: 'POST', headers: basliklar })

beforeEach(() => {
  signOut.mockClear()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', KOK)
  cerezListesi.liste = [
    { name: 'sb-abc-auth-token.0', value: 'a' },
    { name: 'sb-abc-auth-token.1', value: 'b' },
    { name: 'sb-abc-auth-token-code-verifier', value: 'x' },
    { name: 'baska', value: 'c' },
  ]
})

describe('POST /auth/signout', () => {
  it('aynı kaynaktan: 303, no-store, oturum çerezleri (yalnız onlar) silinir', async () => {
    const yanit = await POST(istek())
    expect(yanit.status).toBe(303)
    expect(yanit.headers.get('location')).toBe(`${KOK}/tr`)
    expect(yanit.headers.get('cache-control')).toBe('private, no-store')
    expect(yanit.headers.get('referrer-policy')).toBe('no-referrer')
    const silinen = yanit.headers.getSetCookie().map((c) => c.split('=')[0])
    expect(silinen).toEqual(['sb-abc-auth-token.0', 'sb-abc-auth-token.1'])
    for (const c of yanit.headers.getSetCookie()) expect(c.toLowerCase()).toMatch(/max-age=0/)
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('Origin yok ya da yabancı: 403, çerez yazılmaz, sunucu iptali çağrılmaz', async () => {
    const yabancilar: Record<string, string>[] = [{}, { origin: 'null' }, { origin: 'https://kotu.example' }]
    for (const basliklar of yabancilar) {
      const yanit = await POST(istek(undefined, basliklar))
      expect(yanit.status).toBe(403)
      expect(yanit.headers.getSetCookie()).toEqual([])
      expect(yanit.headers.get('cache-control')).toBe('private, no-store')
    }
    expect(signOut).not.toHaveBeenCalled()
  })

  it('kapsam=global ve dil=en yönlendirmeyi ve kapsamı belirler; dönüş adresi kullanıcıdan alınmaz', async () => {
    const yanit = await POST(istek(`${KOK}/auth/signout?kapsam=global&dil=en&next=https://kotu.example`))
    expect(yanit.headers.get('location')).toBe(`${KOK}/en`)
    expect(signOut).toHaveBeenCalledWith({ scope: 'global' })
  })

  it('global iptal başarısızsa: çerez silinmez, ?cikis=hata ile döner (yanlış güvence yok)', async () => {
    signOut.mockResolvedValueOnce({ error: new Error('429') })
    const yanit = await POST(istek(`${KOK}/auth/signout?kapsam=global`))
    expect(yanit.status).toBe(303)
    expect(yanit.headers.get('location')).toBe(`${KOK}/tr?cikis=hata`)
    expect(yanit.headers.getSetCookie()).toEqual([])
  })

  it('local iptal hata verse bile çerezler silinir', async () => {
    signOut.mockResolvedValueOnce({ error: new Error('429') })
    const yanit = await POST(istek())
    expect(yanit.status).toBe(303)
    expect(yanit.headers.getSetCookie()).toHaveLength(2)
  })
})
