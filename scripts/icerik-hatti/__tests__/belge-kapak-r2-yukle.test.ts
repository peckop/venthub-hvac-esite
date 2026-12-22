import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { planKur } from '../belge-kapak-r2-yukle.mjs'

describe('belge-kapak-r2-yukle (KTL-170)', () => {
  const oku = () => Buffer.from('kapak')
  it('her kapak için md5, boyut ve içerik türü çıkarır', () => {
    const p = planKur([{ kapak: 'katalog/air-door/z3.jpg' }], 'X:/ornek', oku)
    expect(p).toEqual([{ anahtar: 'katalog/air-door/z3.jpg', yerel: join('X:/ornek', 'katalog/air-door/z3.jpg'), md5: createHash('md5').update('kapak').digest('hex'), boyut: 5, tur: 'image/jpeg' }])
  })
  it('çakışan ya da biçimsiz anahtarda durur', () => {
    expect(() => planKur([{ kapak: 'katalog/a/z1.jpg' }, { kapak: 'katalog/a/z1.jpg' }], 'X', oku)).toThrow(/çakışan/)
    expect(() => planKur([{ kapak: '../a.jpg' }], 'X', oku)).toThrow(/biçimsiz/)
  })
})
