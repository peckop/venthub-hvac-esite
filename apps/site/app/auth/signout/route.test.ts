import { beforeEach, describe, expect, it, vi } from 'vitest'

const signOut = vi.fn<(jwt: string, kapsam: string) => Promise<{ error: unknown }>>(async () => ({ error: null }))
const cerezListesi = vi.hoisted(() => ({ liste: [] as { name: string; value: string }[] }))

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => cerezListesi.liste }) }))
const yenile = vi.hoisted(() => vi.fn<(r: string) => Promise<string | null>>(async () => null))
vi.mock('@/lib/supabase/cikis-istemcisi', () => ({ supabaseCikisIstemcisi: () => ({ auth: { admin: { signOut } } }), cikisIcinYenile: yenile }))
const gunlukCagrilari = vi.hoisted(() => ({ liste: [] as unknown[][] }))
vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: (...a: unknown[]) => void gunlukCagrilari.liste.push(a) }))

import { POST } from './route'
import { HESAP_CEREZ_SECENEKLERI } from '@/lib/yetki/hesap-cerezi'

const oturumDegeri = JSON.stringify({ access_token: 'jwt-1', refresh_token: 'r-1' })
const KOK = 'https://yeni.venthub.com.tr'
const istek = (adres = `${KOK}/auth/signout`, basliklar: Record<string, string> = { origin: KOK, 'sec-fetch-site': 'same-origin' }) =>
  new Request(adres, { method: 'POST', headers: basliklar })

beforeEach(() => {
  signOut.mockReset()
  signOut.mockResolvedValue({ error: null })
  yenile.mockReset()
  yenile.mockResolvedValue(null)
  gunlukCagrilari.liste = []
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
  it('aynı kaynaktan: 303, no-store, oturum çerezleri ve hesap ipucu çerezi (yalnız onlar) silinir', async () => {
    const yanit = await POST(istek())
    expect(yanit.status).toBe(303)
    expect(yanit.headers.get('location')).toBe('/tr')
    expect(yanit.headers.get('cache-control')).toBe('private, no-store')
    expect(yanit.headers.get('referrer-policy')).toBe('no-referrer')
    const silinen = yanit.headers.getSetCookie().map((c) => c.split('=')[0])
    expect(silinen).toEqual(['sb-abc-auth-token.0', 'sb-abc-auth-token.1', 'vh-hesap'])
    for (const c of yanit.headers.getSetCookie()) expect(c.toLowerCase()).toMatch(/max-age=0/)
    expect(signOut).toHaveBeenCalledWith('jwt-1', 'local')
  })

  it('çıkışta `vh-hesap` ipucu çerezi yazıldığı özelliklerle silinir (HttpOnly, Secure, Lax, yol /); iptal edilemeyen global çıkışta silinmez', async () => {
    const yanit = await POST(istek())
    const hesap = yanit.headers.getSetCookie().find((c) => c.startsWith('vh-hesap='))?.toLowerCase() ?? ''
    expect(hesap).toMatch(/max-age=0/)
    for (const ozellik of ['httponly', 'secure', 'samesite=lax', 'path=/']) expect(hesap).toContain(ozellik)
    expect(HESAP_CEREZ_SECENEKLERI).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' })
    signOut.mockResolvedValue({ error: { status: 401 } })
    const kuresel = await POST(istek(`${KOK}/auth/signout?kapsam=global`))
    expect(kuresel.headers.getSetCookie().some((c) => c.startsWith('vh-hesap='))).toBe(false)
  })

  it('`donus=giris` (hesap seçimi "E-postayı değiştir"): aynı kaynaktan POST oturumu ve `vh-hesap` çerezini siler, giriş sayfasına döner (iki dil); başka değer yok sayılır', async () => {
    const tr = await POST(istek(`${KOK}/auth/signout?dil=tr&donus=giris`))
    expect(tr.status).toBe(303)
    expect(tr.headers.get('location')).toBe('/tr/auth/login')
    expect(tr.headers.getSetCookie().map((c) => c.split('=')[0])).toEqual(['sb-abc-auth-token.0', 'sb-abc-auth-token.1', 'vh-hesap'])
    expect(signOut).toHaveBeenCalledWith('jwt-1', 'local')
    expect((await POST(istek(`${KOK}/auth/signout?dil=en&donus=giris`))).headers.get('location')).toBe('/en/auth/login')
    for (const donus of ['https://kotu.example', '/tr/hesap', 'GIRIS', '']) {
      expect((await POST(istek(`${KOK}/auth/signout?donus=${encodeURIComponent(donus)}`))).headers.get('location')).toBe('/tr')
    }
  })

  it('`donus=giris` aynı-kaynak kapısını DEĞİŞTİRMEZ: yabancı Origin 403, çerez yazılmaz, iptal çağrılmaz', async () => {
    const yanit = await POST(istek(`${KOK}/auth/signout?dil=tr&donus=giris`, { origin: 'https://kotu.example' }))
    expect(yanit.status).toBe(403)
    expect(yanit.headers.getSetCookie()).toEqual([])
    expect(signOut).not.toHaveBeenCalled()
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
    expect(yanit.headers.get('location')).toBe('/tr/hesap?cikis=hata')
    expect(yanit.headers.getSetCookie()).toEqual([])
  })

  it('global + oturum sunucuda yok: ölü çerezler silinir, ?cikis=giris ile döner', async () => {
    signOut.mockResolvedValueOnce({ error: { code: 'session_not_found' } })
    const yanit = await POST(istek(`${KOK}/auth/signout?kapsam=global`))
    expect(yanit.headers.get('location')).toBe('/tr/hesap?cikis=giris')
    expect(yanit.headers.getSetCookie()).toHaveLength(3)
  })

  it('local iptal hata verse bile çerezler silinir', async () => {
    signOut.mockResolvedValueOnce({ error: new Error('429') })
    const yanit = await POST(istek())
    expect(yanit.status).toBe(303)
    expect(yanit.headers.getSetCookie()).toHaveLength(3)
  })

  it('uç sınırı aşılınca YALNIZ sunucu iptali atlanır; yerel çerez silme sürer (local); global iptal edilemedi döner', async () => {
    const ip = { origin: KOK, 'sec-fetch-site': 'same-origin', 'x-real-ip': '203.0.113.77' }
    for (let i = 0; i < 20; i++) await POST(istek(undefined, ip))
    signOut.mockClear()
    const yerel = await POST(istek(undefined, ip))
    expect(signOut).not.toHaveBeenCalled()
    expect(yerel.status).toBe(303)
    expect(yerel.headers.getSetCookie()).toHaveLength(3)
    const kuresel = await POST(istek(`${KOK}/auth/signout?kapsam=global`, ip))
    expect(kuresel.headers.get('location')).toBe('/tr/hesap?cikis=hata')
    expect(kuresel.headers.getSetCookie()).toEqual([])
  })

  it('uç sınırı aşılınca atlama SESSİZ DEĞİL: günlüğe cikis-sinir-asildi yazılır (local ve global)', async () => {
    const ip = { origin: KOK, 'sec-fetch-site': 'same-origin', 'x-real-ip': '203.0.113.78' }
    for (let i = 0; i < 20; i++) await POST(istek(undefined, ip))
    gunlukCagrilari.liste = []
    await POST(istek(undefined, ip))
    await POST(istek(`${KOK}/auth/signout?kapsam=global`, ip))
    const olaylar = gunlukCagrilari.liste.filter((c) => c[1] === 'cikis-sinir-asildi')
    expect(olaylar).toHaveLength(2)
    expect(olaylar.map((c) => (c[2] as { kapsam: string }).kapsam)).toEqual(['local', 'global'])
  })

  it('süresi dolmuş erişim belirteci: yenileme belirteciyle TEK yenileme, yeni belirteçle TEK yeniden deneme (local)', async () => {
    signOut.mockResolvedValueOnce({ error: { status: 401, code: 'bad_jwt' } })
    yenile.mockResolvedValueOnce('jwt-2')
    const yanit = await POST(istek())
    expect(yenile).toHaveBeenCalledTimes(1)
    expect(yenile).toHaveBeenCalledWith('r-1')
    expect(signOut.mock.calls).toEqual([['jwt-1', 'local'], ['jwt-2', 'local']])
    expect(yanit.headers.get('location')).toBe('/tr')
    expect(yanit.headers.getSetCookie()).toHaveLength(3)
    expect(gunlukCagrilari.liste.filter((c) => c[1] === 'cikis-sunucu-iptali-yok')).toHaveLength(0)
  })

  it('süresi dolmuş belirteç + yenileme başarısız: çıkış yine tamamlanır, iptal-yok günlüğe yazılır; global ise ?cikis=hata ve çerez kalır', async () => {
    signOut.mockResolvedValue({ error: { status: 401 } })
    const yerel = await POST(istek())
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(yerel.headers.getSetCookie()).toHaveLength(3)
    expect(gunlukCagrilari.liste.filter((c) => c[1] === 'cikis-sunucu-iptali-yok')).toHaveLength(1)
    const kuresel = await POST(istek(`${KOK}/auth/signout?kapsam=global`))
    expect(kuresel.headers.get('location')).toBe('/tr/hesap?cikis=hata')
    expect(kuresel.headers.getSetCookie()).toEqual([])
  })

  it('yenileme proxy ile AYNI kotadan tüketir: IP kotası dolunca yenileme ÇAĞRILMAZ (çıkış yine tamamlanır)', async () => {
    const ip = { origin: KOK, 'sec-fetch-site': 'same-origin', 'x-real-ip': '203.0.113.90' }
    signOut.mockResolvedValue({ error: { status: 401 } })
    yenile.mockResolvedValue(null)
    for (let i = 0; i < 12; i++) {
      const yanit = await POST(istek(undefined, ip))
      expect(yanit.status).toBe(303)
    }
    // Çıkış sınırı (20) dolmadı; yenileme kotası (IP başına 10) doldu.
    expect(yenile.mock.calls.length).toBe(10)
  })

  it('hata dönüşü dile göre hesap sayfasına gider (en: /en/account)', async () => {
    signOut.mockResolvedValueOnce({ error: new Error('429') })
    const yanit = await POST(istek(`${KOK}/auth/signout?kapsam=global&dil=en`))
    expect(yanit.headers.get('location')).toBe('/en/account?cikis=hata')
  })
})
