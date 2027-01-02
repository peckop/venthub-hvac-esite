import { describe, expect, it } from 'vitest'

import { rpcHatasiniEsle } from './hata-esle'

describe('rpcHatasiniEsle: kod tablosu', () => {
  const tablo: ReadonlyArray<readonly [string | null | undefined, unknown]> = [
    ['P0409', { kod: 'eski' }],
    ['VH409', { kod: 'eski' }],
    ['P0002', { kod: 'yok' }],
    ['42501', { kod: 'yetkisiz' }],
    ['P0422', { kod: 'gecis' }],
    ['22004', { kod: 'dogrulama', alanlar: {} }],
    ['23514', { kod: 'dogrulama', alanlar: {} }],
    ['22023', { kod: 'kayit-yapilamadi' }],
    ['57014', { kod: 'ag' }],
    ['55P03', { kod: 'ag' }],
    ['54000', { kod: 'ag' }],
    ['', { kod: 'ag' }],
    [null, { kod: 'ag' }],
    [undefined, { kod: 'ag' }],
    ['XX999', { kod: 'kayit-yapilamadi' }],
    ['23505', { kod: 'kayit-yapilamadi' }],
  ]
  it.each(tablo)('%s', (code, beklenen) => {
    expect(rpcHatasiniEsle({ code, message: 'ham ileti' })).toEqual(beklenen)
  })

  it('hata nesnesi yoksa (null) ya da kodsuzsa ağ hatası sayılır', () => {
    expect(rpcHatasiniEsle(null)).toEqual({ kod: 'ag' })
    expect(rpcHatasiniEsle({})).toEqual({ kod: 'ag' })
  })

  it('SIZINTI KURALI: RPC mesajı, SQLSTATE ve kiracı kimliği sonuca girmez', () => {
    const ileti = 'tenant 11111111-2222 duplicate key violates constraint x (SQLSTATE 23505)'
    for (const code of ['P0409', 'P0002', '42501', 'P0422', '22023', '23514', 'XX999', '']) {
      const metin = JSON.stringify(rpcHatasiniEsle({ code, message: ileti }))
      expect(metin).not.toContain('11111111')
      expect(metin).not.toContain('duplicate')
      expect(metin).not.toContain('SQLSTATE')
      expect(metin).not.toContain('constraint')
      if (code !== '') expect(metin).not.toContain(code)
    }
  })
})
