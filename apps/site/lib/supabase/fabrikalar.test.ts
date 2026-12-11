import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Fabrikalar (ALT-261 Dalga 0 parça G): ortam eksikse açık hata, varsa halka açık anahtarla istemci,
 * her çağrıda yeni istemci (modül düzeyinde tekil yok). Çerez deposu sahte; ağa çıkılmaz.
 */
const { cerezDeposu } = vi.hoisted(() => ({
  cerezDeposu: { getAll: vi.fn(() => [{ name: 'a', value: '1' }]), set: vi.fn() },
}))
vi.mock('next/headers', () => ({ cookies: async () => cerezDeposu }))

const URL_ADRESI = 'http://127.0.0.1:54321'
const ANAHTAR = 'sb_publishable_test'

describe('Supabase fabrikaları', () => {
  beforeEach(() => {
    cerezDeposu.getAll.mockClear()
    cerezDeposu.set.mockReset()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('sunucu fabrikası: ortam eksikse açık hata (çerez deposuna hiç dokunmadan)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANAHTAR)
    const { supabaseSunucuIstemcisi } = await import('./sunucu')
    await expect(supabaseSunucuIstemcisi()).rejects.toThrow('NEXT_PUBLIC_SUPABASE_URL')
    expect(cerezDeposu.getAll).not.toHaveBeenCalled()
  })

  it('sunucu fabrikası: her çağrı yeni istemci verir; istemci auth yüzeyi taşır', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANAHTAR)
    const { supabaseSunucuIstemcisi } = await import('./sunucu')
    const bir = await supabaseSunucuIstemcisi()
    const iki = await supabaseSunucuIstemcisi()
    expect(bir).not.toBe(iki)
    expect(typeof bir.auth.getUser).toBe('function')
    expect(typeof bir.auth.getClaims).toBe('function')
  })

  it('sunucu fabrikası: oturumsuz istemcide getUser ağa çıkmadan oturum yok der', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANAHTAR)
    cerezDeposu.getAll.mockReturnValue([])
    const { supabaseSunucuIstemcisi } = await import('./sunucu')
    const istemci = await supabaseSunucuIstemcisi()
    const { data, error } = await istemci.auth.getUser()
    expect(data.user).toBeNull()
    expect(error).not.toBeNull()
  })

  it('tarayıcı fabrikası: ortam eksikse açık hata; varsa istemci', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '')
    const { supabaseTarayiciIstemcisi } = await import('./tarayici')
    expect(() => supabaseTarayiciIstemcisi()).toThrow('NEXT_PUBLIC_SUPABASE_ANON_KEY')

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANAHTAR)
    expect(typeof supabaseTarayiciIstemcisi().auth.getUser).toBe('function')
  })

  it('sunucu ve tarayıcı fabrikaları service_role anahtarını kabul etmez', async () => {
    const b64 = (n: object) => Buffer.from(JSON.stringify(n)).toString('base64url')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', `${b64({ alg: 'HS256' })}.${b64({ role: 'service_role' })}.imza`)
    const { supabaseSunucuIstemcisi } = await import('./sunucu')
    const { supabaseTarayiciIstemcisi } = await import('./tarayici')
    await expect(supabaseSunucuIstemcisi()).rejects.toThrow(/gizli/)
    expect(() => supabaseTarayiciIstemcisi()).toThrow(/gizli/)
  })
})
