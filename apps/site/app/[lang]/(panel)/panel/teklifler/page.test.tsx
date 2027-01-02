import { describe, expect, it, vi } from 'vitest'

import TekliflerSayfasi from './page'

/**
 * Kapı sınaması (INV-YENI-SITE-PANEL-KAPI-1): kapı reddederse hiçbir istemci kurulmaz ve hiçbir okuma yapılmaz. Ağ yok.
 * Güvenlik bulgusu 2: maliyet yetkisi `maliyetGorurMu(kimlik)` ile hesaplanıp `teklifleriOku`'nun ÜÇÜNCÜ argümanı olarak geçer; gerçek kimlik doğrulayıcı ve gerçek rol kuralı
 * sahte auth istemcisiyle çalışır, yalnız okuma katmanı gözlenir.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const okumaGozcusu = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/teklifler/okuma', () => ({ teklifleriOku: okumaGozcusu }))
vi.mock('./eylemler', () => ({
  teklifCsvIndir: vi.fn(),
  teklifSorumluAta: vi.fn(),
  teklifSorumluAdaylari: vi.fn(),
}))
// Gövde okuma sözünü bekler: sayfanın verdiği `okuma` çözülmeden `teklifleriOku` çağrılmaz.
vi.mock('./govde', () => ({ TekliflerGovdesi: async ({ okuma }: { okuma: Promise<unknown> }) => okuma }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
}))

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

/** Sahte auth istemcisi: kimlik `null` ise oturum yok; aksi hâlde `claims` imzalı belirteç taleplerini taklit eder. */
const authIstemcisi = (claims: Record<string, unknown> | null): { auth: { getUser: () => Promise<unknown>; getClaims: () => Promise<unknown> } } => ({
  auth: {
    getUser: async () => (claims === null ? { data: { user: null }, error: null } : { data: { user: { id: 'k1' } }, error: null }),
    getClaims: async () => (claims === null ? { data: null, error: null } : { data: { claims: { sub: 'k1', ...claims } }, error: null }),
  },
})

const sayfayiCalistir = async (claims: Record<string, unknown> | null): Promise<void> => {
  kapi.mockResolvedValueOnce(undefined)
  okumaGozcusu.mockReset()
  okumaGozcusu.mockResolvedValue({ durum: 'tamam', teklifler: [], kesildi: false, maliyetYetkisi: false })
  istemciFabrikasi.mockResolvedValueOnce(authIstemcisi(claims))
  await TekliflerSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
}

describe('Teklifler sayfası kapısı', () => {
  it('kapı reddederse (404) istemci kurulmaz', async () => {
    kapi.mockRejectedValueOnce(new Error('NEXT_NOT_FOUND'))
    await expect(TekliflerSayfasi({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    kapi.mockResolvedValueOnce(undefined)
    await expect(TekliflerSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })
})

describe('maliyet yetkisi okuma katmanına doğrulanmış belirteç rolünden geçer (üçüncü argüman)', () => {
  it.each(['admin', 'super_admin'])('rol %s => teklifleriOku(..., kiraci, true)', async (rol) => {
    await sayfayiCalistir({ app_metadata: { user_role: rol, tenant_id: KIRACI } })
    expect(okumaGozcusu).toHaveBeenCalledTimes(1)
    expect(okumaGozcusu.mock.calls[0]?.[1]).toBe(KIRACI)
    expect(okumaGozcusu.mock.calls[0]?.[2]).toBe(true)
  })

  it.each([
    ['sales', { user_role: 'sales', tenant_id: KIRACI }],
    ['user', { user_role: 'user', tenant_id: KIRACI }],
    ['viewer', { user_role: 'viewer', tenant_id: KIRACI }],
    ['rolsüz', { tenant_id: KIRACI }],
  ])('%s => üçüncü argüman false', async (_ad, appMetadata) => {
    await sayfayiCalistir({ app_metadata: appMetadata })
    expect(okumaGozcusu).toHaveBeenCalledTimes(1)
    expect(okumaGozcusu.mock.calls[0]?.[2]).toBe(false)
  })

  it('rol yalnız user_metadata içinde ise (kural 12) false', async () => {
    await sayfayiCalistir({ app_metadata: { tenant_id: KIRACI }, user_metadata: { user_role: 'admin' } })
    expect(okumaGozcusu.mock.calls[0]?.[2]).toBe(false)
  })

  it('oturum yok (kimlik null) => kiracı null ve false', async () => {
    await sayfayiCalistir(null)
    expect(okumaGozcusu).toHaveBeenCalledTimes(1)
    expect(okumaGozcusu.mock.calls[0]?.[1]).toBeNull()
    expect(okumaGozcusu.mock.calls[0]?.[2]).toBe(false)
  })
})
