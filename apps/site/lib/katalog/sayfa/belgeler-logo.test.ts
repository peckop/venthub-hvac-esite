import { describe, expect, it, vi } from 'vitest'
import type { KatalogMarka } from '@/lib/services/katalog/tipler'
import { belgeMarkaLogolari } from './belgeler-logo'

const marka = (ad: string, logo_yol: string | null): KatalogMarka => ({ id: ad, ad, logo_yol }) as KatalogMarka

describe('belgeMarkaLogolari (URN-276)', () => {
  it('ad kırpılır, yalnız https logo girer; adı ya da logosu boş marka girmez', async () => {
    const harita = await belgeMarkaLogolari(async () => [
      marka(' Vortice ', ' https://medya.example/vortice.png '),
      marka('SEAT', 'https://medya.example/seat.svg'),
      marka('Nicotra Gebhardt', 'http://medya.example/nicotra.png'),
      marka('Danfoss', null),
      marka('  ', 'https://medya.example/bos.png'),
    ])
    expect(harita).toEqual({ Vortice: 'https://medya.example/vortice.png', SEAT: 'https://medya.example/seat.svg' })
  })
  it('marka yok: boş harita (süzgeç logosuz çizilir)', async () => {
    expect(await belgeMarkaLogolari(async () => [])).toEqual({})
  })
  it('okuma hatası yutulmaz (logosuz sayfa önbelleğe girmesin)', async () => {
    await expect(belgeMarkaLogolari(vi.fn(async () => { throw new Error('okunamadı') }))).rejects.toThrow('okunamadı')
  })
})
