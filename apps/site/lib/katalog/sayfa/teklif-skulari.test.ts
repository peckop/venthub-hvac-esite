import { describe, expect, it, vi } from 'vitest'
import { teklifSkulariYukle } from './teklif-skulari'

/**
 * STS-103: sepetin teklif SKU kümesi okuması. Önbellek ve servis sahtedir; sınanan şey etiketin `liste(urun)` olması (webhook `teklif_modu` değişimini bu etiketle çeker),
 * dil bağımsız okuma (iki dil) ve hatada `null` (satışı açmayan yön) davranışıdır.
 */
const durum = vi.hoisted(() => ({ hata: false, girdi: null as null | { ad: string; diller: readonly string[]; etiketler: (k: string, d: 'tr' | 'en') => string[] } }))

vi.mock('@/lib/supabase/okuma', () => ({ supabaseOkumaIstemcisi: () => ({}) }))
vi.mock('@/lib/services/katalog', () => ({ teklifModundakiSkular: async () => ['VRT-1', 'VRT-2'] }))
vi.mock('@/lib/services/katalog/onbellek', () => ({
  katalogOnbellegi: async (g: NonNullable<typeof durum.girdi> & { oku: () => Promise<unknown> }) => {
    durum.girdi = g
    if (durum.hata) throw new Error('okuma hatası')
    return g.oku()
  },
}))

describe('teklifSkulariYukle', () => {
  it('servisin SKU listesini döner; okuma iki dili kapsar ve liste(urun) etiketini taşır', async () => {
    expect(await teklifSkulariYukle()).toEqual(['VRT-1', 'VRT-2'])
    expect(durum.girdi?.ad).toBe('teklif-skulari')
    expect(durum.girdi?.diller).toEqual(['tr', 'en'])
    expect(durum.girdi?.etiketler('00000000-0000-4000-8000-000000000001', 'tr')[0]).toContain(':liste:urun')
  })

  it('okuma hatasında null döner (fırlatmaz)', async () => {
    durum.hata = true
    expect(await teklifSkulariYukle()).toBeNull()
  })
})
