import { afterEach, describe, expect, it, vi } from 'vitest'

/** Sunucu fabrikası: isteğe bağlı ek başlıklar `global.headers` olarak istemciye iletilir; verilmezse başlık eklenmez. Ağ yok: `createServerClient` sahte. */
const { olustur } = vi.hoisted(() => ({ olustur: vi.fn(() => ({})) }))
vi.mock('@supabase/ssr', () => ({ createServerClient: olustur }))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }))

describe('supabaseSunucuIstemcisi: ek istek başlıkları', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    olustur.mockClear()
  })

  it('başlık verilirse global.headers olur; verilmezse global.headers yoktur', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_publishable_test')
    const { supabaseSunucuIstemcisi } = await import('./sunucu')
    await supabaseSunucuIstemcisi({ 'x-degisiklik-yontemi': 'csv' })
    await supabaseSunucuIstemcisi()
    const secenekler = olustur.mock.calls.map((c) => (c as unknown[])[2] as { global: { headers?: Record<string, string> } })
    expect(secenekler[0]?.global.headers).toEqual({ 'x-degisiklik-yontemi': 'csv' })
    expect(secenekler[1]?.global.headers).toBeUndefined()
  })
})
