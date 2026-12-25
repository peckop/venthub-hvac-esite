import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { avatarHarfi, panelKullanicisi } from './kullanici'

type Istemci = Parameters<typeof panelKullanicisi>[0]

function istemci(user: { id: string; email?: string } | null, hata: { name: string } | null = null): Istemci {
  return { auth: { getUser: async () => ({ data: { user }, error: hata }) } } as unknown as SupabaseClient as Istemci
}

describe('panel kullanıcısı (avatar ve hesap menüsü)', () => {
  it('e-postanın baş iki harfi büyük harfle; harf yoksa nokta', () => {
    expect(avatarHarfi('ornek.kisi@venthub.test')).toBe('OR')
    expect(avatarHarfi('ışık@venthub.test')).toBe('IŞ')
    expect(avatarHarfi('.-@venthub.test')).toBe('•')
  })

  it('oturum varsa harf ve ad döner; yoksa ya da ağ hatasında undefined', async () => {
    expect(await panelKullanicisi(istemci({ id: 'u1', email: 'ornek.kisi@venthub.test' }))).toEqual({ harf: 'OR', ad: 'ornek.kisi@venthub.test' })
    expect(await panelKullanicisi(istemci(null))).toBeUndefined()
    expect(await panelKullanicisi(istemci({ id: 'u1' }))).toBeUndefined()
    expect(await panelKullanicisi(istemci(null, { name: 'AuthRetryableFetchError' }))).toBeUndefined()
  })
})
