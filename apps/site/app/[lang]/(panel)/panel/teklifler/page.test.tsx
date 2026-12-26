import { describe, expect, it, vi } from 'vitest'

import TekliflerSayfasi from './page'

/** Kapı sınaması (INV-YENI-SITE-PANEL-KAPI-1): kapı reddederse hiçbir istemci kurulmaz ve hiçbir okuma yapılmaz. Ağ yok. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('./eylemler', () => ({ teklifCsvIndir: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
}))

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
