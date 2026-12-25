import { describe, expect, it } from 'vitest'
import type { UrunSatiri } from '@/lib/panel/urunler/tipler'
import { fiyatMetinleri, satirlariBirlestir } from './birlestir'
import type { FiyatListesi, ModelFiyati } from './tipler'

const model = (id: string, ek: Partial<UrunSatiri> = {}): UrunSatiri => ({
  id, sku: `SKU-${id}`, modelKodu: null, adTr: `Model ${id}`, adEn: null, aileId: null, aileAdTr: null, markaAd: null, durum: 'yayinda', teklifModu: true, kdvOrani: 20, gorselSayisi: 1, stokAdedi: null, fiyat: null, ...ek,
})
const liste = (id: string, kod: string): FiyatListesi => ({ id, kod, segment: null, paraBirimi: 'TRY', gecerliBas: null, gecerliBit: null, aktif: true, durum: 'yayinda', kaynak: null })
const fiyat = (id: string, modelId: string, listeId: string, para: string, ek: Partial<ModelFiyati> = {}): ModelFiyati => ({
  id, modelId, listeId, paraBirimi: para, net: 100, kdvOrani: 20, brut: 120, gecerliBas: '2026-01-01', gecerliBit: null, turetilmis: false, durum: 'yayinda', kaynak: null, ...ek,
})

describe('satirlariBirlestir', () => {
  it('model sırası korunur; fiyatsız model boş dizi alır; fiyat başka modele sızmaz', () => {
    const s = satirlariBirlestir([model('a'), model('b')], [fiyat('f1', 'b', 'l1', 'TRY')], [liste('l1', 'PERAKENDE')])
    expect(s.map((x) => [x.id, x.fiyatlar.length])).toEqual([['a', 0], ['b', 1]])
    expect(s[1]?.fiyatlar[0]).toMatchObject({ listeKodu: 'PERAKENDE', paraBirimi: 'TRY', net: 100, kdvOrani: 20, brut: 120 })
  })

  it('çoklu liste ve çoklu para birimi: hepsi taşınır, liste koduna göre sıralanır (kodsuz sona); toplanmaz, elenmez', () => {
    const s = satirlariBirlestir(
      [model('a')],
      [fiyat('f1', 'a', 'l2', 'USD'), fiyat('f2', 'a', 'l1', 'TRY'), fiyat('f3', 'a', 'yok', 'EUR'), fiyat('f4', 'a', 'l1', 'EUR', { gecerliBas: '2026-06-01' })],
      [liste('l1', 'A-LISTE'), liste('l2', 'B-LISTE')],
    )
    expect(s[0]?.fiyatlar.map((f) => [f.listeKodu, f.paraBirimi, f.gecerliBas])).toEqual([
      ['A-LISTE', 'EUR', '2026-06-01'],
      ['A-LISTE', 'TRY', '2026-01-01'],
      ['B-LISTE', 'USD', '2026-01-01'],
      [null, 'EUR', '2026-01-01'],
    ])
  })

  it('girdi dizilerini değiştirmez', () => {
    const f = [fiyat('f1', 'a', 'l2', 'USD'), fiyat('f2', 'a', 'l1', 'TRY')]
    const once = JSON.stringify(f)
    satirlariBirlestir([model('a')], f, [liste('l1', 'A'), liste('l2', 'B')])
    expect(JSON.stringify(f)).toBe(once)
  })
})

describe('fiyatMetinleri', () => {
  it('sembol kaydın para biriminden gelir (arayüz dilinden değil); net, KDV, brüt olduğu gibi', () => {
    const f = { listeKodu: null, paraBirimi: 'EUR', net: 1000, kdvOrani: 20, brut: 1200, gecerliBas: '2026-01-01', gecerliBit: null, turetilmis: false, durum: 'yayinda' }
    expect(fiyatMetinleri(f, 'tr')).toEqual({ net: '€1.000', kdv: '%20', brut: '€1.200' })
    expect(fiyatMetinleri(f, 'en')).toEqual({ net: '€1,000', kdv: '%20', brut: '€1,200' })
    expect(fiyatMetinleri({ ...f, paraBirimi: 'USD', brut: null }, 'tr')).toEqual({ net: '$1.000', kdv: '%20', brut: null })
    expect(fiyatMetinleri({ ...f, paraBirimi: 'TRY', net: 1234.5 }, 'tr').net).toBe('₺1.234,5')
  })
})
