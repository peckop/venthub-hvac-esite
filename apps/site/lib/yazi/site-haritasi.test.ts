// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KatalogYaziOzeti } from '../services/katalog/tipler'
import { SITE_KOKU } from './jsonld'
import { yaziHaritaGirdileri } from './site-haritasi'

const yazi = (kod: string, guncelleme: string | null): Pick<KatalogYaziOzeti, 'kod' | 'slug_tr' | 'guncelleme_tarihi'> => ({ kod, slug_tr: `${kod}-slug`, guncelleme_tarihi: guncelleme })

describe('yaziHaritaGirdileri', () => {
  it('liste kökü ve her yayındaki yazı: mutlak adres, lastmod = güncelleme tarihi (en yeni yazı kökün lastmod\'u)', () => {
    const girdiler = yaziHaritaGirdileri([yazi('a', '2026-11-01'), yazi('b', '2026-12-10'), yazi('c', null)])
    expect(girdiler).toEqual([
      { url: `${SITE_KOKU}/tr/bilgi-merkezi`, lastModified: '2026-12-10' },
      { url: `${SITE_KOKU}/tr/bilgi-merkezi/a-slug`, lastModified: '2026-11-01' },
      { url: `${SITE_KOKU}/tr/bilgi-merkezi/b-slug`, lastModified: '2026-12-10' },
      { url: `${SITE_KOKU}/tr/bilgi-merkezi/c-slug` },
    ])
  })

  it('yazı yoksa yalnız liste kökü (lastmod yok)', () => {
    expect(yaziHaritaGirdileri([])).toEqual([{ url: `${SITE_KOKU}/tr/bilgi-merkezi` }])
  })

  it('EN adresi yok: hiçbir girdi /en/ taşımaz, alternates yok', () => {
    const metin = JSON.stringify(yaziHaritaGirdileri([yazi('a', '2026-11-01')]))
    expect(metin).not.toContain('/en/')
    expect(metin).not.toContain('alternates')
  })
})
