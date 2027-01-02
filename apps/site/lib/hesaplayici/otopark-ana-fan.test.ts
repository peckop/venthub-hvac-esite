// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KatalogAile, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { ANA_FAN_SERISI, anaFanListesi, type AnaFanOkuyuculari } from './otopark-ana-fan'

/** TSR-332, HS3-192…HS3-196: ana egzoz listesi katalogdan; okuma düşerse ya da seri boşsa liste boş, istisna yok. */
const model = (sku: string, teknik: Record<string, number>) => ({ sku, teknik }) as KatalogModelOzet
const MODELLER = [
  model('X-1250', { max_delivery_m3h: 141010, max_static_pressure_pa: 1282 }),
  model('X-1250-SC', { max_delivery_m3h: 141010, max_static_pressure_pa: 1282 }),
  model('X-1250-D', { max_delivery_m3h: 141010, max_static_pressure_pa: 1282 }),
  model('X-560-D', { nominal_delivery_m3h: 24800, low_speed_delivery_m3h: 12000 }),
  model('X-BOS', {}),
]
const okuyucu = (o: Partial<AnaFanOkuyuculari> = {}): AnaFanOkuyuculari => ({
  yayindakiSeriler: async () => [{ id: 'a2', kod: 'baska' } as KatalogAile, { id: 'a1', kod: ANA_FAN_SERISI } as KatalogAile],
  seriModelleri: async (ids) => new Map(ids.map((id) => [id, { modeller: MODELLER }])),
  kartlar: async (_d, skular) => Object.fromEntries(skular.map((s) => [s, { ad: 'Ad ' + s, href: '/tr/urunler/' + s, gorsel: 'https://medya.test/' + s }])),
  ...o,
})

describe('anaFanListesi', () => {
  it('debi ve basınç teknik alandan, sürüm SKU ekinden; debisi olmayan model elenir', async () => {
    const L = await anaFanListesi('tr', okuyucu())
    expect(L.map((m) => [m.sku, m.debi, m.basinc, m.ikiDevir, m.kisa, m.dusukDebi])).toEqual([
      ['X-1250', 141010, 1282, false, false, null], ['X-1250-SC', 141010, 1282, false, true, null], ['X-1250-D', 141010, 1282, true, false, null], ['X-560-D', 24800, null, true, false, 12000],
    ])
    expect(L[0]).toMatchObject({ ad: 'Ad X-1250', href: '/tr/urunler/X-1250', foto: 'https://medya.test/X-1250' })
  })
  it('kart bilgisi yalnız seçilebilecek modeller için okunur (düşük devir debisi olmayan iki devirli okunmaz)', async () => {
    const kartlar = vi.fn(okuyucu().kartlar)
    await anaFanListesi('en', okuyucu({ kartlar }))
    expect(kartlar.mock.calls).toEqual([['en', ['X-1250', 'X-1250-SC', 'X-560-D']]])
  })
  const DUSENLER: ReadonlyArray<readonly [string, Partial<AnaFanOkuyuculari>]> = [
    ['seri okuması düştü', { yayindakiSeriler: () => Promise.reject(new Error('ag yok')) }],
    ['model okuması düştü', { seriModelleri: () => Promise.reject(new Error('yetki yok')) }],
    ['kart okuması düştü', { kartlar: () => Promise.reject(new Error('zaman asimi')) }],
    ['seri yayında değil', { yayindakiSeriler: async () => [] }],
    ['seri boş', { seriModelleri: async () => new Map() }],
  ]
  it.each(DUSENLER)('%s: boş liste, istisna yok', async (_ad, o) => {
    await expect(anaFanListesi('tr', okuyucu(o))).resolves.toEqual([])
  })
})
