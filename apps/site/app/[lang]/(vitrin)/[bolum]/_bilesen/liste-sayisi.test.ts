import { describe, expect, it } from 'vitest'
import { listeUrunSayisi } from './liste-sayisi'

describe('listeUrunSayisi (URN-272: kart ve başlık düğmesi aynı sayıyı gösterir)', () => {
  it('sağlayıcı yok ya da liste boş → 0', () => {
    expect(listeUrunSayisi(null)).toBe(0)
    expect(listeUrunSayisi({ urunler: [] })).toBe(0)
  })
  it('satır sayısı değil adet toplamı: tek satır 2 adet → 2, iki satır → 3', () => {
    expect(listeUrunSayisi({ urunler: [{ sku: 'A', ad: 'A', adet: 2 }] })).toBe(2)
    expect(listeUrunSayisi({ urunler: [{ sku: 'A', ad: 'A', adet: 1 }, { sku: 'B', ad: 'B', adet: 2 }] })).toBe(3)
  })
})
