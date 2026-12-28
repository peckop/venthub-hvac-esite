import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `panelKapisi` kompozisyonu (ALT-261 Dalga 0 parça G): sunucu istemcisi sahte, `notFound` Next'inki gibi fırlatır.
 * Karar tablosu `roller.test.ts` ve `oturum.test.ts`'dedir; burada yalnız bağlantı sınanır:
 * kapı kararı uygular, istemci hatasını 404'e çevirmez, yapılandırma hatasında kapı yine geçmez.
 */
const KIMLIK = '11111111-1111-4111-8111-111111111111'

const { istemciFabrikasi, gelenBasliklar } = vi.hoisted(() => ({ istemciFabrikasi: vi.fn(), gelenBasliklar: { deger: new Headers() } }))

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))
vi.mock('next/headers', () => ({ headers: async () => gelenBasliklar.deger }))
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
    gelenBasliklar.deger = new Headers()
  })

  // ALT-292: proxy yenilemesi geçici başarısız olup çerezi düşürdüyse (işaret başlığı) 404 yerine aynı adrese BİR KEZ yeniden yönlenir; ikinci turda 404.
  it('geçici yenileme işareti + oturum yok → aynı adrese ?yd=1 ile bir kez yeniden yönlenir', async () => {
    istemciFabrikasi.mockResolvedValue(istemci('admin', false))
    gelenBasliklar.deger = new Headers({ 'x-oturum-yenileme-gecici': '/tr/panel/talepler?s=2' })
    const { panelKapisi } = await import('./index')
    await expect(panelKapisi()).rejects.toThrow('NEXT_REDIRECT:/tr/panel/talepler?s=2&yd=1')
  })

  it('geçici yenileme işareti + ikinci tur (yd var) → döngü yok, 404', async () => {
    istemciFabrikasi.mockResolvedValue(istemci('admin', false))
    gelenBasliklar.deger = new Headers({ 'x-oturum-yenileme-gecici': '/tr/panel?yd=1' })
    const { panelKapisi } = await import('./index')
    await expect(panelKapisi()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('işaret varken yetkili rol kapıdan geçer (yönlendirme yok); yetkisiz rol yalnız bir kez yeniden yönlenir, kapı açılmaz', async () => {
    gelenBasliklar.deger = new Headers({ 'x-oturum-yenileme-gecici': '/tr/panel' })
    const { panelKapisi } = await import('./index')
    istemciFabrikasi.mockResolvedValue(istemci('admin'))
    await expect(panelKapisi()).resolves.toBeUndefined()
    istemciFabrikasi.mockResolvedValue(istemci('user'))
    await expect(panelKapisi()).rejects.toThrow('NEXT_REDIRECT:/tr/panel?yd=1')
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
