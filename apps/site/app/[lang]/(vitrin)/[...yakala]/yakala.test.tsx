import { describe, expect, it, vi } from 'vitest'
import Yakala from './page'

/** TSR-157: yakalayıcı her zaman `notFound()` fırlatır (404 sınırı `(vitrin)/not-found.tsx`). */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

describe('yakalayıcı rota', () => {
  // ALT-461: `notFound()` DOĞRUDAN fırlar. Suspense içine alınırsa akış 404 kararından önce başlar, durum 200 (soft-404) olur (CI koşusu 51867357591).
  it('çok parçalı bilinmeyen adres 404 fırlatır', () => {
    expect(() => Yakala()).toThrow('NEXT_NOT_FOUND')
  })
})
