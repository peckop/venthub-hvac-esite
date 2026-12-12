import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * Çerezsiz okuma fabrikası (ALT-280). Sözleşme: `cookies()` hiç çağrılmaz (statik/ISR vitrin dinamikleşmez),
 * oturum saklanmaz, ortam eksikse ya da anahtar gizliyse açık hata, her çağrı yeni istemci. Ağa çıkılmaz.
 */
const { cerezler } = vi.hoisted(() => ({ cerezler: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: cerezler, headers: cerezler }))

const URL_ADRESI = 'http://127.0.0.1:54321'
const ANAHTAR = 'sb_publishable_test'

describe('supabaseOkumaIstemcisi', () => {
  afterEach(() => {
    cerezler.mockReset()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('⭐next/headers\'a dokunmaz: cookies() ve headers() çağrılmaz', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANAHTAR)
    const { supabaseOkumaIstemcisi } = await import('./okuma')
    const istemci = supabaseOkumaIstemcisi()
    await istemci.auth.getSession()
    expect(cerezler).not.toHaveBeenCalled()
  })

  it('⭐kaynakta next/headers içe aktarımı yok (dolaylı çağrı da olmasın)', () => {
    const kaynak = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'okuma.ts'), 'utf8')
    expect(kaynak).not.toMatch(/from\s+['"]next\/headers['"]/)
    expect(kaynak).not.toMatch(/from\s+['"]@supabase\/ssr['"]/)
  })

  it('oturum yok: getSession ağa çıkmadan boş oturum döner', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANAHTAR)
    const { supabaseOkumaIstemcisi } = await import('./okuma')
    const { data, error } = await supabaseOkumaIstemcisi().auth.getSession()
    expect(error).toBeNull()
    expect(data.session).toBeNull()
  })

  it('her çağrı yeni istemci verir (modül düzeyinde tekil yok, kural 2)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANAHTAR)
    const { supabaseOkumaIstemcisi } = await import('./okuma')
    expect(supabaseOkumaIstemcisi()).not.toBe(supabaseOkumaIstemcisi())
  })

  it('ortam eksikse açık hata', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '')
    const { supabaseOkumaIstemcisi } = await import('./okuma')
    expect(() => supabaseOkumaIstemcisi()).toThrow('NEXT_PUBLIC_SUPABASE_ANON_KEY')
  })

  it('service_role anahtarını kabul etmez', async () => {
    const b64 = (n: object) => Buffer.from(JSON.stringify(n)).toString('base64url')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', `${b64({ alg: 'HS256' })}.${b64({ role: 'service_role' })}.imza`)
    const { supabaseOkumaIstemcisi } = await import('./okuma')
    expect(() => supabaseOkumaIstemcisi()).toThrow(/gizli/)
  })
})
