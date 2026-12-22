import { describe, expect, it } from 'vitest'
import { sayfasizBolumler } from './sayfasiz'
import type { RotaKaydi } from './tipler'

function sabit(kimlik: string, tr: string): RotaKaydi {
  return { tur: 'sabit', kimlik, adres: { tr, en: tr.replace('/tr/', '/en/') } }
}

describe('sayfasizBolumler (TSR-157)', () => {
  const tablo: RotaKaydi[] = [
    sabit('sepet', '/tr/sepet'),
    sabit('hesapla', '/tr/hesapla'),
    sabit('arama', '/tr/arama'),
    sabit('yasal-kvkk', '/tr/yasal/kvkk'),
    sabit('teklif-onay', '/tr/teklif/{no}'),
    { tur: 'kok', kimlik: 'urunler', adres: { tr: '/tr/urunler', en: '/en/products' } },
  ]

  it('yalnız sayfası olmayan tek parçalı sabit adresleri verir; çok parçalı, yer tutuculu ve sabit olmayan kayıt girmez', () => {
    expect(sayfasizBolumler(new Set(['arama']), tablo)).toEqual(['sepet', 'hesapla'])
  })

  it('tabloya yeni sayfa eklenince (sayfali kümesine girince) liste daralır', () => {
    expect(sayfasizBolumler(new Set(['arama', 'sepet']), tablo)).toEqual(['hesapla'])
  })

  it('gerçek tablodan türetilir: belgeler sayfalıysa listede yoktur, sepet vardır', () => {
    const liste = sayfasizBolumler(new Set(['belgeler', 'hakkimizda', 'destek', 'iletisim', 'site-haritasi', 'arama', 'hesap']))
    expect(liste).toContain('sepet')
    expect(liste).not.toContain('belgeler')
    expect(liste).not.toContain('arama')
  })
})
