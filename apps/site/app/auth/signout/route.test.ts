import { beforeEach, describe, expect, it, vi } from 'vitest'

const signOut = vi.fn<(jwt: string, kapsam: string) => Promise<{ error: unknown }>>(async () => ({ error: null }))
const cerezListesi = vi.hoisted(() => ({ liste: [] as { name: string; value: string }[] }))

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => cerezListesi.liste }) }))
vi.mock('@/lib/supabase/cikis-istemcisi', () => ({ supabaseCikisIstemcisi: () => ({ auth: { admin: { signOut } } }) }))

import { POST } from './route'

const oturumDegeri = JSON.stringify({ access_token: 'jwt-1', refresh_token: 'r-1' })
const KOK = 'https://yeni.venthub.com.tr'
const istek = (adres = `${KOK}/auth/signout`, basliklar: Record<string, string> = { origin: KOK, 'sec-fetch-site': 'same-origin' }) =>
  new Request(adres, { method: 'POST', headers: basliklar })

beforeEach(() => {
  signOut.mockClear()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', KOK)
  cerezListesi.liste = [
    { name: 'sb-abc-auth-token.0', value: oturumDegeri.slice(0, 20) },
    { name: 'sb-abc-auth-token.1', value: oturumDegeri.slice(20) },
    { name: 'sb-abc-auth-token-code-verifier', value: 'x' },
    { name: 'baska', value: 'c' },
  ]
})

describe('POST /auth/signout', () => {
  it('aynı kaynaktan: 303, no-store, oturum çerezleri (yalnız onlar) silinir', async () => {
    const yanit = await POST(istek())
    expect(yanit.status).toBe(303)
    expect(yanit.headers.get('location')).toBe('/tr')
    expect(yanit.headers.get('cache-control')).toBe('private, no-store')
    expect(yanit.headers.get('referrer-policy')).toBe('no-referrer')
    const silinen = yanit.headers.getSetCookie().map((c) => c.split('=')[0])
    expect(silinen).toEqual(['sb-abc-auth-token.0', 'sb-abc-auth-token.1'])
    for (const c of yanit.headers.getSetCookie()) expect(c.toLowerCase()).toMatch(/max-age=0/)
    expect(signOut).toHaveBeenCalledWith('jwt-1', 'local')
  })

  it('üretimde istek adresi iç dinleme adresidir: Location GÖRELİ kalır (ölü adrese gitmez)', async () => {
    const yanit = await POST(istek('https://0.0.0.0:3000/auth/signout', { origin: KOK, 'sec-fetch-site': 'same-origin' }))
    expect(yanit.status).toBe(303)
    expect(yanit.headers.get('location')).toBe('/tr')
    expect(yanit.headers.get('location')).not.toContain('0.0.0.0')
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
    expect(yanit.headers.get('location')).toBe('/en')
    expect(signOut).toHaveBeenCalledWith('jwt-1', 'global')
  })

  it('global iptal başarısızsa: çerez silinmez, ?cikis=hata ile döner (yanlış güvence yok)', async () => {
    signOut.mockResolvedValueOnce({ error: new Error('429') })
    const yanit = await POST(istek(`${KOK}/auth/signout?kapsam=global`))
    expect(yanit.status).toBe(303)
    expect(yanit.headers.get('location')).toBe('/tr?cikis=hata')
    expect(yanit.headers.getSetCookie()).toEqual([])
  })

  it('global + oturum sunucuda yok: ölü çerezler silinir, ?cikis=giris ile döner', async () => {
    signOut.mockResolvedValueOnce({ error: { code: 'session_not_found' } })
    const yanit = await POST(istek(`${KOK}/auth/signout?kapsam=global`))
    expect(yanit.headers.get('location')).toBe('/tr?cikis=giris')
    expect(yanit.headers.getSetCookie()).toHaveLength(2)
  })

  it('local iptal hata verse bile çerezler silinir', async () => {
    signOut.mockResolvedValueOnce({ error: new Error('429') })
    const yanit = await POST(istek())
    expect(yanit.status).toBe(303)
    expect(yanit.headers.getSetCookie()).toHaveLength(2)
  })

  it('uç sınırı aşılınca YALNIZ sunucu iptali atlanır; yerel çerez silme sürer (local); global iptal edilemedi döner', async () => {
    const ip = { origin: KOK, 'sec-fetch-site': 'same-origin', 'x-real-ip': '203.0.113.77' }
    for (let i = 0; i < 20; i++) await POST(istek(undefined, ip))
    signOut.mockClear()
    const yerel = await POST(istek(undefined, ip))
    expect(signOut).not.toHaveBeenCalled()
    expect(yerel.status).toBe(303)
    expect(yerel.headers.getSetCookie()).toHaveLength(2)
    const kuresel = await POST(istek(`${KOK}/auth/signout?kapsam=global`, ip))
    expect(kuresel.headers.get('location')).toBe('/tr?cikis=hata')
    expect(kuresel.headers.getSetCookie()).toEqual([])
  })
})
