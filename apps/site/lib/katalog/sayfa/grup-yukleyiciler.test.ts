// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { KatalogAile, KatalogUygulamaBolumu } from '@/lib/services/katalog/tipler'
import type { KategoriDugumu } from '@/lib/services/katalog'

const sahte = vi.hoisted(() => ({
  aileUygulamaEtiketleriYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
  uygulamaBolumleriYukle: vi.fn(),
  bolumKalemleriYukle: vi.fn(),
  markaSerileriYukle: vi.fn(),
  kategoriAgaciYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)

import { GRUP_YUKLEYICILERI } from './grup-yukleyiciler'

/**
 * GR-41: bulucunun "Ev ve daire" / "Ofis ve mağaza" işleri prototipte alan + BÖLÜM kümesidir (`{ alan, bolum }`, katalog.js V2.isler); aile↔alan
 * bağı tek başına bütün alanı (canlıda 12 aile / 103 model) verirdi, prototip mutfak-kanal bölümünü (2 aile / 30 model) verir.
 */
const aile = (kod: string, kategori = 'k-kanal'): KatalogAile => ({ id: `a-${kod}`, kod, kategori_id: kategori, sira: 0 }) as KatalogAile
const bolum = (id: string, alan: string, kod: string): KatalogUygulamaBolumu =>
  ({ id, alan_id: `u-${alan}`, kod, sira: 0, kural_etiket: alan, kural_tur: ['duct-fans'] }) as KatalogUygulamaBolumu

const kategori = (id: string, kod: string): KategoriDugumu =>
  ({ id, ust_id: null, kademe: 1, kod, baslik: false, slug_tr: null, slug_en: null, ad_tr: kod, ad_en: kod, kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0, cocuklar: [] }) as KategoriDugumu

describe('GRUP_YUKLEYICILERI.aileAlanKodlari (GR-41)', () => {
  beforeEach(() => {
    sahte.uygulamaAlanlariYukle.mockResolvedValue([{ id: 'u-konut-havalandirmasi', kod: 'konut-havalandirmasi' }, { id: 'u-ticari-alan-ofis', kod: 'ticari-alan-ofis' }])
    // Üç seri de konut alanına bağlı; kanal fanları mutfak-kanal bölümüne girer, tuvalet fanı (başka tür) yalnız alan bağını taşır.
    sahte.aileUygulamaEtiketleriYukle.mockResolvedValue([
      { id: 'e1', aile_id: 'a-tuvalet', alan_id: 'u-konut-havalandirmasi' },
      { id: 'e3', aile_id: 'a-lineo', alan_id: 'u-ticari-alan-ofis' },
      { id: 'e4', aile_id: 'a-yok', alan_id: 'u-gizli' },
      { id: 'e5', aile_id: 'a-lineo', alan_id: 'u-konut-havalandirmasi' },
    ])
    sahte.uygulamaBolumleriYukle.mockResolvedValue([bolum('b-mutfak', 'konut-havalandirmasi', 'mutfak-kanal'), bolum('b-ofis', 'ticari-alan-ofis', 'kanal')])
    sahte.bolumKalemleriYukle.mockResolvedValue([])
    sahte.markaSerileriYukle.mockResolvedValue([aile('tuvalet', 'k-wc'), aile('lineo'), aile('yok')])
    sahte.kategoriAgaciYukle.mockResolvedValue([kategori('k-kanal', 'duct-fans')])
  })

  it('alan kodu anahtarlarına "<alan>/<bölüm>" anahtarları eklenir; bölüm kümesi bölüm kuralından gelir', async () => {
    const harita = await GRUP_YUKLEYICILERI.aileAlanKodlari?.()
    expect([...(harita?.get('a-tuvalet') ?? [])].sort()).toEqual(['konut-havalandirmasi'])
    expect([...(harita?.get('a-lineo') ?? [])].sort()).toEqual(['konut-havalandirmasi', 'konut-havalandirmasi/mutfak-kanal', 'ticari-alan-ofis', 'ticari-alan-ofis/kanal'])
  })

  it('yayında olmayan alan bağ sayılmaz', async () => {
    const harita = await GRUP_YUKLEYICILERI.aileAlanKodlari?.()
    expect(harita?.has('a-yok')).toBe(false)
  })
})
