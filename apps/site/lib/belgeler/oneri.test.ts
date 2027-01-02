import { describe, expect, it } from 'vitest'
import { belgeOnerileri } from './oneri'

const AYAR = { pdfKok: null, kapakKok: 'https://medya.example.test' }
const HAM = [
  { aile: 'air-door', ad: 'Air Door', marka: 'Vortice', kapak: 'katalog/air-door/z3.jpg', pdf: null, mb: 8.3 },
  { aile: 'ariett', ad: 'Ariett', marka: 'Vortice', kapak: null, pdf: null, mb: null },
  { aile: 'seat', ad: 'Seat Jet', marka: 'Seat', kapak: null, pdf: null, mb: null },
  { aile: 'x1', ad: 'Hat A', marka: 'Vortice', kapak: null, pdf: null, mb: null },
  { aile: 'x2', ad: 'Hat B', marka: 'Vortice', kapak: null, pdf: null, mb: null },
  { aile: 'x3', ad: 'Hat C', marka: 'Vortice', kapak: null, pdf: null, mb: null },
]

describe('belgeOnerileri (AR-39)', () => {
  it('katalog adı + marka içinde tüm sözcükler geçiyorsa katalog önerilir; adres belgeler?q=<ad>, kapak medya kökünden', () => {
    const [b] = belgeOnerileri('air door', 'tr', AYAR, HAM)
    expect(b).toEqual({ ad: 'Air Door', marka: 'Vortice', kapak: 'https://medya.example.test/katalog/air-door/z3.jpg', adres: '/tr/belgeler?q=Air%20Door' })
    expect(belgeOnerileri('air door', 'en', AYAR, HAM)[0]?.adres).toBe('/en/documents?q=Air%20Door')
  })

  it('aksan ve büyük harf ayrımı yok; marka adı da eşler', () => {
    expect(belgeOnerileri('SEAT jet', 'tr', AYAR, HAM).map((b) => b.ad)).toEqual(['Seat Jet'])
  })

  it('"<ad> katalog" sorgusu da eşler: satırda görünen "katalog" sözcüğü aramaya katılır (D2: "lineo katalog")', () => {
    expect(belgeOnerileri('seat jet katalog', 'tr', AYAR, HAM).map((b) => b.ad)).toEqual(['Seat Jet'])
    expect(belgeOnerileri('seat jet catalog', 'en', AYAR, HAM).map((b) => b.ad)).toEqual(['Seat Jet'])
  })

  it('en çok 3 satır; eşleşme yoksa ya da sorgu boşsa liste boş (grup çizilmez)', () => {
    expect(belgeOnerileri('vortice', 'tr', AYAR, HAM)).toHaveLength(3)
    expect(belgeOnerileri('kanal fanı', 'tr', AYAR, HAM)).toEqual([])
    expect(belgeOnerileri('  ', 'tr', AYAR, HAM)).toEqual([])
  })
})
