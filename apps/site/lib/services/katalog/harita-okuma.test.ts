// @vitest-environment node
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import { KatalogOkumaHatasi } from './hata'
import { yayindakiModelAdresleri } from './model'
import { sahteVeritabani, type SatirVerisi } from './test-destek'
import { ustAileListesi } from './ust-aile'

/**
 * kart 1f9c27d4: site haritasının toplu okumaları. Ölçülen: model başına sorgu yok (sayfa sayısı satır sayısıyla orantılı), PostgREST satır sınırı
 * (`db-max-rows`) ne olursa olsun eksik satır yok, taslak girmez, yalnız adres kolonları döner, bir sayfa düşerse okuma düşer (yarım liste yok).
 */

function model(i: number, ozellik: SatirVerisi = {}): SatirVerisi {
  const no = String(i).padStart(5, '0')
  return {
    id: `m-${no}`,
    tenant_id: 'kiraci-1',
    aile_id: 'a-1',
    sku: `VRT-${no}`,
    slug_tr: `ad-${no}`,
    slug_en: `name-${no}`,
    ad_tr: 'Ad',
    teknik: {},
    durum: 'yayinda',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const YAYINDAKI = Array.from({ length: 2300 }, (_, i) => model(i))
const TASLAKLAR = [model(9001, { durum: 'taslak' }), model(9002, { durum: 'arsiv' })]

describe('yayindakiModelAdresleri', () => {
  it('2300 yayındaki modelin hepsini döndürür (sunucu 1000 satırda keser; sayfa 500), taslak ve arşiv girmez', async () => {
    const { istemci, istekler } = sahteVeritabani({ tablolar: { katalog_model: [...TASLAKLAR, ...YAYINDAKI] } })
    const liste = await yayindakiModelAdresleri(istemci)
    expect(liste).toHaveLength(2300)
    expect(new Set(liste.map((m) => m.id)).size).toBe(2300)
    expect(liste.map((m) => m.sku)).toEqual(YAYINDAKI.map((m) => m.sku))
    // Dört tam sayfa + 300'lük son sayfa + boş kapanış sayfası: istek sayısı model sayısıyla değil sayfa sayısıyla artar.
    expect(istekler).toEqual(Array(6).fill('katalog_model'))
  })

  it('yalnız adres kolonlarını taşır (teknik, ad, tenant, updated_at sızmaz)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model: [model(1)] } })
    const [ilk] = await yayindakiModelAdresleri(istemci)
    expect(Object.keys(ilk ?? {}).sort()).toEqual(['id', 'sku', 'slug_en', 'slug_tr'])
  })

  it('boş katalog hata değildir: boş liste (boşluğu haritaya çevirmeyi üst katman reddeder)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model: [] } })
    expect(await yayindakiModelAdresleri(istemci)).toEqual([])
  })

  it('SUNUCU SATIR SINIRI 300 de olsa tek satır atlanmaz (bas += gelen satır sayısı, boş sayfaya kadar)', async () => {
    const tum = YAYINDAKI.map((m) => ({ id: m.id, sku: m.sku, slug_tr: m.slug_tr, slug_en: m.slug_en }))
    const kesen = {
      from: () => {
        const zincir = {
          select: () => zincir,
          eq: () => zincir,
          order: () => zincir,
          range: (bas: number, son: number) => Promise.resolve({ data: tum.slice(bas, bas + Math.min(son - bas + 1, 300)), error: null }),
        }
        return zincir
      },
    } as unknown as SupabaseClient<Database>
    const liste = await yayindakiModelAdresleri(kesen)
    expect(liste).toHaveLength(2300)
    expect(liste.map((m) => m.sku)).toEqual(tum.map((m) => m.sku))
  })

  it('ortadaki sayfa düşerse bütün okuma düşer (yarım liste dönmez)', async () => {
    const iyi = sahteVeritabani({ tablolar: { katalog_model: YAYINDAKI } }).istemci
    const kotu = sahteVeritabani({ tablolar: { katalog_model: YAYINDAKI }, hatalar: { katalog_model: { message: 'permission denied', code: '42501' } } }).istemci
    let n = 0
    const karisik = { from: (tablo: 'katalog_model') => ((n += 1) < 3 ? iyi.from(tablo) : kotu.from(tablo)) } as unknown as SupabaseClient<Database>
    await expect(yayindakiModelAdresleri(karisik)).rejects.toBeInstanceOf(KatalogOkumaHatasi)
  })
})

describe('ustAileListesi', () => {
  const ust = (kod: string, durum: string): SatirVerisi => ({ id: `u-${kod}`, kod, marka_id: 'm-1', ad: kod, slug_tr: `${kod}-tr`, slug_en: `${kod}-en`, durum })

  it('yayındaki üst aileleri kod sırasıyla verir; taslak girmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_ust_aile: [ust('punto', 'yayinda'), ust('lineo', 'yayinda'), ust('gizli', 'taslak')] } })
    const liste = await ustAileListesi(istemci)
    expect(liste.map((u) => u.kod)).toEqual(['lineo', 'punto'])
  })

  it('okuma hatası KatalogOkumaHatasi ile yükselir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_ust_aile: { message: 'boom', code: 'XX000' } } })
    await expect(ustAileListesi(istemci)).rejects.toBeInstanceOf(KatalogOkumaHatasi)
  })
})
