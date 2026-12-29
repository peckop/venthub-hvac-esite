import { describe, expect, it } from 'vitest'

import { teklifSorgusu } from './sorgu'

describe('teklifSorgusu', () => {
  it('varsayılan: tümü, tarih sınırı yok, kaynak sınırı yok, liste, boş lk sorgusu', () => {
    expect(teklifSorgusu(undefined)).toEqual({ hizli: '', tarih: '', site: false, gor: 'liste', sorgu: '' })
  })

  it('geçerli değerler okunur; çift parametrede ilk değer geçer', () => {
    expect(teklifSorgusu({ hz: 'cevapsiz', tarih: '30', kaynak: 'site', g: 'pano' })).toMatchObject({ hizli: 'cevapsiz', tarih: '30', site: true, gor: 'pano' })
    expect(teklifSorgusu({ hz: ['dolacak', 'acik'], tarih: ['7', '30'] })).toMatchObject({ hizli: 'dolacak', tarih: '7' })
    expect(teklifSorgusu({ hz: '*' }).hizli).toBe('')
    expect(teklifSorgusu({ hz: ['*', 'acik'] }).hizli).toBe('')
    expect(teklifSorgusu({ hz: 'musterisiz' }).hizli).toBe('musterisiz')
  })

  it('tanınmayan değer varsayılana düşer ("*" tümü sayılmaz, hızlı görünüm de açılmaz)', () => {
    expect(teklifSorgusu({ hz: '*', tarih: '90', kaynak: 'pdp', g: 'tablo' })).toEqual({ hizli: '', tarih: '', site: false, gor: 'liste', sorgu: '' })
  })

  it('yalnız lk- önekli parametreler liste kalıbına taşınır', () => {
    expect(teklifSorgusu({ hz: 'acik', 'lk-q': 'fan', baska: 'x' }).sorgu).toBe('lk-q=fan')
  })
})
