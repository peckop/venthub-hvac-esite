import { describe, expect, it } from 'vitest'
import type { KimlikIstemcisi } from '@/lib/yetki/oturum'
import { yonetimPaneliGorunurMu } from './yonetim-paneli'

/**
 * Hesabım "Yönetim paneli" satırının kararı (STS-142): panelin kendi kapısı (`panelKarari`) gerçek çalışır, kimlik yardımcısı sahtedir.
 * Beklenen DAVRANIŞ elle yazılmıştır: yalnız rol `super_admin`/`admin` iken true; öteki her durum (rol, kimlik, hata, fırlatma) false.
 */
function istemci(secenek: {
  rol?: unknown
  kimlik?: string | null
  sub?: string
  kullaniciHatasi?: boolean
  talepHatasi?: boolean
  firlat?: 'getUser' | 'getClaims'
}): KimlikIstemcisi {
  const kimlik = secenek.kimlik === undefined ? 'u-1' : secenek.kimlik
  return {
    auth: {
      getUser: async () => {
        if (secenek.firlat === 'getUser') throw new Error('Failed to fetch')
        return { data: kimlik === null ? { user: null } : { user: { id: kimlik } }, error: secenek.kullaniciHatasi === true ? { message: 'jwt' } : null }
      },
      getClaims: async () => {
        if (secenek.firlat === 'getClaims') throw new Error('Failed to fetch')
        return {
          data: { claims: { sub: secenek.sub ?? kimlik, app_metadata: { user_role: secenek.rol } } },
          error: secenek.talepHatasi === true ? { message: 'claims' } : null,
        }
      },
    },
  }
}

describe('yonetimPaneliGorunurMu', () => {
  it.each(['super_admin', 'admin'])('%s: true (panelin kapısından geçen roller)', async (rol) => {
    expect(await yonetimPaneliGorunurMu(istemci({ rol }))).toBe(true)
  })

  it.each(['user', 'viewer', 'sales', 'warehouse', 'moderator', 'bilinmeyen', undefined, null, 5])('rol %s: false', async (rol) => {
    expect(await yonetimPaneliGorunurMu(istemci({ rol }))).toBe(false)
  })

  it('kimlik yok (oturum yok), kimlik hatası, talep hatası, sub uyuşmazlığı: false', async () => {
    expect(await yonetimPaneliGorunurMu(istemci({ rol: 'admin', kimlik: null }))).toBe(false)
    expect(await yonetimPaneliGorunurMu(istemci({ rol: 'admin', kullaniciHatasi: true }))).toBe(false)
    expect(await yonetimPaneliGorunurMu(istemci({ rol: 'admin', talepHatasi: true }))).toBe(false)
    expect(await yonetimPaneliGorunurMu(istemci({ rol: 'admin', sub: 'baska-kullanici' }))).toBe(false)
  })

  it('ağ hatası (fırlatma) false verir, hata yükselmez', async () => {
    expect(await yonetimPaneliGorunurMu(istemci({ rol: 'admin', firlat: 'getUser' }))).toBe(false)
    expect(await yonetimPaneliGorunurMu(istemci({ rol: 'admin', firlat: 'getClaims' }))).toBe(false)
  })
})
