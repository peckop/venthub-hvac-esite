import { describe, expect, it } from 'vitest'
import { YAZILAR } from '../../../src/data/bilgiMerkezi/yazilar'
import { argumanlar, kunyeCoz, yaziSatirlari } from '../yazi-yaz.mjs'

const kunye = YAZILAR.map((y) => ({ id: y.kimlik, okuma: { tr: '5 dakika okuma' }, aileler: ['a', 'b'] }))

describe('yazi-yaz (KTL-161)', () => {
  it('depodaki her yazı bir satır olur; gövde Markdown metni aynen tek blok, başlık H1', () => {
    const { satirlar, baglar } = yaziSatirlari(YAZILAR, kunye)
    expect(satirlar).toHaveLength(YAZILAR.length)
    expect(baglar).toHaveLength(YAZILAR.length * 2)
    for (const [i, s] of satirlar.entries()) {
      const tr = YAZILAR[i].diller.tr!
      expect(s.govde).toEqual([{ t: 'md', x: tr.govde }])
      expect(tr.govde).toContain(`# ${s.baslik_tr}`)
      expect(s.kart_ozeti_tr).toBe(tr.kartOzeti)
      expect(s.tarih_gizli).toBe(YAZILAR[i].tarihGizli === true)
      expect(s.okuma_dk).toBe(5)
    }
  })

  it('künyede olmayan ya da okuma süresi okunamayan yazı sessiz geçilmez', () => {
    expect(() => yaziSatirlari(YAZILAR, kunye.slice(1))).toThrow(/künyesinde yok/)
    expect(() => yaziSatirlari(YAZILAR, kunye.map((k) => ({ ...k, okuma: { tr: '' } })))).toThrow(/okuma süresi/)
  })

  it('değişmiş künye dosyası reddedilir', () => {
    expect(() => kunyeCoz(Buffer.from('{"rehber":[]}'))).toThrow(/özeti uyuşmuyor/)
  })

  it('yayına alma yazımsız, yerel koşu yazımla birleşmez; bilinmeyen bayrak durur', () => {
    expect(() => argumanlar(['--kiraci', 'k', '--yayinla'])).toThrow(/yalnız --yaz/)
    expect(() => argumanlar(['--kiraci', 'k', '--yerel', '--yaz'])).toThrow(/--yerel/)
    expect(() => argumanlar(['--kiraci', 'k', '--yazz'])).toThrow(/bilinmeyen/)
    expect(argumanlar(['--kiraci', 'k'])).toMatchObject({ yaz: false, kiraci: 'k' })
  })
})
