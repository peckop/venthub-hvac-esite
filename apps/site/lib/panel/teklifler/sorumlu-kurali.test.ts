import { describe, expect, it } from 'vitest'

import { sorumluSecenekleri, sorumluyuZorla, yoneticiMi } from './sorumlu-kurali'

const BEN = '11111111-1111-4111-8111-111111111111'
const BASKA = '22222222-2222-4222-8222-222222222222'
const ADAYLAR = [{ id: BEN, ad: 'Ben Kişi' }, { id: BASKA, ad: 'Başka Kişi' }]

describe('yoneticiMi', () => {
  it('yalnız super_admin ve admin; diğer roller ve rolsüz değil', () => {
    expect(yoneticiMi('super_admin')).toBe(true)
    expect(yoneticiMi('admin')).toBe(true)
    for (const r of ['sales', 'moderator', 'warehouse', 'viewer', 'user', null] as const) expect(yoneticiMi(r), String(r)).toBe(false)
  })
})

describe('sorumluSecenekleri', () => {
  it('yönetici tüm adayları görür', () => {
    expect(sorumluSecenekleri(ADAYLAR, true, BEN, 'x')).toEqual(ADAYLAR)
  })
  it('yönetici olmayan yalnız kendini görür; aday listesinde yoksa verilen adla', () => {
    expect(sorumluSecenekleri(ADAYLAR, false, BEN, 'x')).toEqual([{ id: BEN, ad: 'Ben Kişi' }])
    expect(sorumluSecenekleri([], false, BEN, 'Kendim')).toEqual([{ id: BEN, ad: 'Kendim' }])
  })
  it('kimliksiz yönetici olmayan çağıranda seçenek yok', () => {
    expect(sorumluSecenekleri(ADAYLAR, false, null, 'x')).toEqual([])
  })
})

describe('sorumluyuZorla (sunucu kuralı)', () => {
  it('satışçı başkasını yollasa da kendi kimliği yazılır; sorumlu hiç yollanmasa da eklenir', () => {
    expect(sorumluyuZorla({ cari_id: 'c', sorumlu_id: BASKA }, { oturumRolu: 'sales', benimId: BEN })).toEqual({ cari_id: 'c', sorumlu_id: BEN })
    expect(sorumluyuZorla({ cari_id: 'c' }, { oturumRolu: 'sales', benimId: BEN })).toEqual({ cari_id: 'c', sorumlu_id: BEN })
  })
  it('yönetici seçtiği sorumluyu korur', () => {
    const g = { cari_id: 'c', sorumlu_id: BASKA }
    expect(sorumluyuZorla(g, { oturumRolu: 'admin', benimId: BEN })).toBe(g)
    expect(sorumluyuZorla(g, { oturumRolu: 'super_admin', benimId: BEN })).toBe(g)
  })
  it('girdiyi değiştirmez (yeni nesne); nesne olmayan girdi ve kimliksiz çağıran aynen geçer', () => {
    const g = { sorumlu_id: BASKA }
    sorumluyuZorla(g, { oturumRolu: 'sales', benimId: BEN })
    expect(g).toEqual({ sorumlu_id: BASKA })
    expect(sorumluyuZorla(null, { oturumRolu: 'sales', benimId: BEN })).toBeNull()
    expect(sorumluyuZorla('x', { oturumRolu: 'sales', benimId: BEN })).toBe('x')
    const dizi = [1]
    expect(sorumluyuZorla(dizi, { oturumRolu: 'sales', benimId: BEN })).toBe(dizi)
    expect(sorumluyuZorla(g, { oturumRolu: 'sales', benimId: null })).toBe(g)
  })
})
