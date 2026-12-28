import { describe, expect, it } from 'vitest'

import { MALIYET_ROLLERI, maliyetGorurMu } from './yetki'

const kimlik = (rol: unknown): { app_metadata: unknown } => ({ app_metadata: { user_role: rol } })

describe('maliyetGorurMu (kâr/maliyet değeri yetkisi, fail-closed)', () => {
  it('yalnız super_admin ve admin görür', () => {
    expect([...MALIYET_ROLLERI]).toEqual(['super_admin', 'admin'])
    expect(maliyetGorurMu(kimlik('super_admin'))).toBe(true)
    expect(maliyetGorurMu(kimlik('admin'))).toBe(true)
  })

  it('diğer roller, bilinmeyen rol, rolsüz ve oturumsuz kimlik göremez', () => {
    for (const rol of ['sales', 'viewer', 'user', 'moderator', 'warehouse', 'bilinmeyen', '', 7, null]) expect(maliyetGorurMu(kimlik(rol))).toBe(false)
    expect(maliyetGorurMu({ app_metadata: {} })).toBe(false)
    expect(maliyetGorurMu({})).toBe(false)
    expect(maliyetGorurMu(null)).toBe(false)
    expect(maliyetGorurMu(undefined)).toBe(false)
  })

  it('rol kullanıcı üstverisinden okunmaz (kural 12: yalnız app_metadata)', () => {
    expect(maliyetGorurMu({ app_metadata: {}, user_metadata: { user_role: 'admin' } } as { app_metadata: unknown })).toBe(false)
  })
})
