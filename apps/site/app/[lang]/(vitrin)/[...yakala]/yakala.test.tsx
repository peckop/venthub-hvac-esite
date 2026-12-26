import { describe, expect, it, vi } from 'vitest'
import Yakala from './page'

/** TSR-157: yakalayıcı her zaman `notFound()` fırlatır (404 sınırı `(vitrin)/not-found.tsx`). */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

describe('yakalayıcı rota', () => {
  it('çok parçalı bilinmeyen adres 404 fırlatır', () => {
    expect(() => Yakala()).toThrow('NEXT_NOT_FOUND')
  })
})
