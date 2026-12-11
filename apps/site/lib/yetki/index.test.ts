import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `panelKapisi` kompozisyonu (ALT-261 Dalga 0 parça G): sunucu istemcisi sahte, `notFound` Next'inki gibi fırlatır.
 * Karar tablosu `roller.test.ts` ve `oturum.test.ts`'dedir; burada yalnız bağlantı sınanır:
 * kapı kararı uygular, istemci hatasını 404'e çevirmez, yapılandırma hatasında kapı yine geçmez.
 */
const KIMLIK = '11111111-1111-4111-8111-111111111111'

const { istemciFabrikasi } = vi.hoisted(() => ({ istemciFabrikasi: vi.fn() }))

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))

function istemci(rol: unknown, oturum = true) {
  return {
    auth: {
      getUser: async () => ({ data: { user: oturum ? { id: KIMLIK } : null }, error: oturum ? null : { name: 'AuthSessionMissingError' } }),
      getClaims: async () => ({ data: { claims: { sub: KIMLIK, app_metadata: { user_role: rol } } }, error: null }),
    },
  }
}

describe('panelKapisi', () => {
  beforeEach(() => {
    istemciFabrikasi.mockReset()
  })

  it('oturum yok → 404', async () => {
    istemciFabrikasi.mockResolvedValue(istemci('admin', false))
    const { panelKapisi } = await import('./index')
    await expect(panelKapisi()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('rol yetkisiz (user) → 404', async () => {
    istemciFabrikasi.mockResolvedValue(istemci('user'))
    const { panelKapisi } = await import('./index')
    await expect(panelKapisi()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('admin ve super_admin → geçer (dönüş undefined)', async () => {
    const { panelKapisi } = await import('./index')
    for (const rol of ['admin', 'super_admin']) {
      istemciFabrikasi.mockResolvedValue(istemci(rol))
      await expect(panelKapisi()).resolves.toBeUndefined()
    }
  })

  it('istemci kurulamazsa (ortam eksik) kapı geçmez ve hata açık yükselir (404 maskesi yok)', async () => {
    istemciFabrikasi.mockRejectedValue(new Error('Supabase ortam değişkeni eksik: NEXT_PUBLIC_SUPABASE_URL'))
    const { panelKapisi } = await import('./index')
    await expect(panelKapisi()).rejects.toThrow('NEXT_PUBLIC_SUPABASE_URL')
  })
})
