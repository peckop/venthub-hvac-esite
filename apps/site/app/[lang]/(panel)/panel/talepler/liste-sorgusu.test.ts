import { describe, expect, it } from 'vitest'
import { listeSorgusu } from './liste-sorgusu'

describe('listeSorgusu (LK-5)', () => {
  it('yalnız lk- parametreleri geçer, dizi değerde ilki alınır, boş girdi boş sorgu', () => {
    expect(listeSorgusu({ 'lk-q': 'fan', 'lk-s-durum': ['alindi', 'x'], baska: '1', 'lk-bos': undefined })).toBe('lk-q=fan&lk-s-durum=alindi')
    expect(listeSorgusu(undefined)).toBe('')
    expect(listeSorgusu({})).toBe('')
  })
})
