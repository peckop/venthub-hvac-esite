import { describe, expect, it } from 'vitest'

import { gecisSecenekleri } from './gecis'

describe('gecisSecenekleri', () => {
  const harita = { pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'cancelled'], cancelled: [] } as const
  const hicKapali = new Set<string>()

  it('haritadaki sonraki durumları haritanın sırasıyla döner, hepsi açık', () => {
    expect(gecisSecenekleri('pending', harita, hicKapali)).toEqual([
      { hedef: 'confirmed', acik: true },
      { hedef: 'cancelled', acik: true },
    ])
  })

  it('kapalı kümesindekiler acik:false olur, diğerleri açık kalır', () => {
    expect(gecisSecenekleri('confirmed', harita, new Set(['shipped']))).toEqual([
      { hedef: 'shipped', acik: false },
      { hedef: 'cancelled', acik: true },
    ])
  })

  it('son durum (boş liste) ve haritada olmayan durum boş döner', () => {
    expect(gecisSecenekleri('cancelled', harita, hicKapali)).toEqual([])
    expect(gecisSecenekleri('bilinmeyen', harita, hicKapali)).toEqual([])
  })

  it('prototip anahtarları (toString, constructor) durum sayılmaz', () => {
    expect(gecisSecenekleri('toString', harita, hicKapali)).toEqual([])
    expect(gecisSecenekleri('constructor', harita, hicKapali)).toEqual([])
    expect(gecisSecenekleri('__proto__', harita, hicKapali)).toEqual([])
  })
})
