import { describe, expect, it, vi } from 'vitest'

import { agacCoz, type KategoriAgaci } from '@/lib/panel/urunler/agac'

import { aracSuzgeci, suzgecBloklari } from './suzgec-bloklari'

const G1 = '11111111-1111-4111-8111-111111111111'
const G2 = '22222222-2222-4222-8222-222222222222'
const T1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const T2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
const M1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'

const SOZLUK: Record<string, string> = {
  'pu.henuz-acik-degil': 'Henüz açık değil', 'pu.grup': 'Grup', 'pu.tur': 'Tür', 'pu.marka': 'Marka', 'pu.f-stok': 'Stok',
  'pu.tum-gruplar': 'Tüm gruplar', 'pu.tum-turler': 'Tüm türler', 'pu.tum-markalar': 'Tüm markalar', 'pu.f-stok-hep': 'Hepsi', 'pu.f-stok-var': 'Stokta var', 'pu.f-stok-yok': 'Stokta yok',
}
const M = (k: string): string => SOZLUK[k] ?? ''

const dugum = (id: string, ad: string, n: number, ek: Record<string, unknown> = {}) => ({ id, kod: ad, ad_tr: ad, ad_en: null, sira: 1, model_sayisi: n, markalar: [{ id: M1, ad: 'Vortice', model_sayisi: n }], ...ek })
const agac = (() => {
  const a: KategoriAgaci | null = agacCoz({
    gruplar: [dugum(G1, 'Havalandırma', 5, { turler: [dugum(T1, 'Fan', 5)] }), dugum(G2, 'Hidrolik', 2, { turler: [dugum(T2, 'Pompa', 2)] })],
  })
  if (a === null) throw new Error('fikstür')
  return a
})()

describe('suzgecBloklari', () => {
  it('ağaç yok (null): dört blok da başlık + devre dışı "Henüz açık değil" (bugünkü ekran)', () => {
    const b = suzgecBloklari({ agac: null, suzgec: {}, dil: 'tr', M, onSec: vi.fn() })
    expect(b.map((x) => x.baslik)).toEqual(['Grup', 'Tür', 'Marka', 'Stok'])
    for (const blok of b) expect(blok.ogeler).toEqual([{ ad: 'Henüz açık değil', disabled: true }])
  })

  it('ağaç var: seçenekler model sayılı, "Hepsi" seçili; Stok Hepsi/Var/Yok (sayısız)', () => {
    const b = suzgecBloklari({ agac, suzgec: {}, dil: 'tr', M, onSec: vi.fn() })
    expect(b.map((x) => x.baslik)).toEqual(['Grup', 'Tür', 'Marka', 'Stok'])
    expect(b[0]?.ogeler?.map((o) => [o.ad, o.n, o.secili])).toEqual([['Tüm gruplar', undefined, true], ['Havalandırma', 5, false], ['Hidrolik', 2, false]])
    expect(b[1]?.ogeler?.map((o) => o.ad)).toEqual(['Tüm türler', 'Fan', 'Pompa'])
    expect(b[3]?.ogeler?.map((o) => [o.ad, o.n, o.secili])).toEqual([['Hepsi', undefined, true], ['Stokta var', undefined, false], ['Stokta yok', undefined, false]])
  })

  it('seçili grup: tür listesi daralır, seçili öğe işaretlenir; tıklama onSec ile bildirilir, seçiliye tıklamak temizler', () => {
    const onSec = vi.fn()
    const b = suzgecBloklari({ agac, suzgec: { grup: G1 }, dil: 'tr', M, onSec })
    expect(b[1]?.ogeler?.map((o) => o.ad)).toEqual(['Tüm türler', 'Fan'])
    expect(b[0]?.ogeler?.find((o) => o.secili && o.ad === 'Havalandırma')).toBeDefined()
    b[0]?.ogeler?.[2]?.onClick?.()
    expect(onSec).toHaveBeenLastCalledWith('grup', G2)
    b[0]?.ogeler?.[1]?.onClick?.()
    expect(onSec).toHaveBeenLastCalledWith('grup', null)
    b[0]?.ogeler?.[0]?.onClick?.()
    expect(onSec).toHaveBeenLastCalledWith('grup', null)
  })

  it('başka gruba ait seçili tür ekranda seçili görünmez (daralma temizler)', () => {
    const b = suzgecBloklari({ agac, suzgec: { grup: G2, tur: T1 }, dil: 'tr', M, onSec: vi.fn() })
    expect(b[1]?.ogeler?.some((o) => o.secili && o.ad !== 'Tüm türler')).toBe(false)
    expect(b[1]?.ogeler?.[0]?.secili).toBe(true)
  })

  it('stok: var|yok seçimi işaretlenir, bozuk değer "Hepsi" sayılır', () => {
    expect(suzgecBloklari({ agac, suzgec: { stok: 'yok' }, dil: 'tr', M, onSec: vi.fn() })[3]?.ogeler?.find((o) => o.secili)?.ad).toBe('Stokta yok')
    expect(suzgecBloklari({ agac, suzgec: { stok: 'x' }, dil: 'tr', M, onSec: vi.fn() })[3]?.ogeler?.find((o) => o.secili)?.ad).toBe('Hepsi')
  })
})

describe('aracSuzgeci (blok → araç çubuğu süzgeci)', () => {
  it('verisiz blok: tek "Henüz açık değil" seçeneği, seçili işaretsiz (boş sayılır), seçmek hiçbir şey çağırmaz', () => {
    const [grup] = suzgecBloklari({ agac: null, suzgec: {}, dil: 'tr', M, onSec: vi.fn() })
    if (grup === undefined) throw new Error('fikstür')
    const s = aracSuzgeci(grup)
    expect(s.baslik).toBe('Grup')
    expect(s.secenekler).toEqual([{ deger: '0', ad: 'Henüz açık değil' }])
    expect(s.secili).toBe('0')
    expect(() => s.onSec?.('0')).not.toThrow()
  })

  it('ağaçlı blok: model sayısı adın yanında, seçili öğenin sırası seçili değer; seçim blok öğesinin eylemine gider, "Hepsi" (0) temizler', () => {
    const onSec = vi.fn()
    const [grup] = suzgecBloklari({ agac, suzgec: { grup: G2 }, dil: 'tr', M, onSec })
    if (grup === undefined) throw new Error('fikstür')
    const s = aracSuzgeci(grup)
    expect(s.secenekler.map((o) => o.ad)).toEqual(['Tüm gruplar', 'Havalandırma (5)', 'Hidrolik (2)'])
    expect(s.secili).toBe('2')
    s.onSec?.('1')
    expect(onSec).toHaveBeenLastCalledWith('grup', G1)
    s.onSec?.('0')
    expect(onSec).toHaveBeenLastCalledWith('grup', null)
    s.onSec?.('9')
    expect(onSec).toHaveBeenCalledTimes(2)
  })

  it('hiçbir öğe seçili değilse ilk öğe seçili sayılır', () => {
    expect(aracSuzgeci({ baslik: 'X', ogeler: [{ ad: 'a' }, { ad: 'b' }] }).secili).toBe('0')
    expect(aracSuzgeci({ baslik: 'Boş' })).toEqual({ baslik: 'Boş', secenekler: [], secili: '0', onSec: expect.any(Function) })
  })
})
