import { describe, expect, it } from 'vitest'
import { YAZILAR } from '../../../src/data/bilgiMerkezi/yazilar'
import { argumanlar, kunyeCoz, taslaklar, yaziSatirlari } from '../yazi-yaz.mjs'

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
      expect(s.kart_ozeti_tr).toBe(tr.kartOzetiYeniSite)
      expect(s.tarih_gizli).toBe(YAZILAR[i].tarihGizli === true)
      expect(s.okuma_dk).toBe(5)
    }
  })

  it('yeni site kart özeti boş olan yazı sessiz geçilmez (BLG-101)', () => {
    const ilk = YAZILAR[0]
    const bos = [{ ...ilk, diller: { ...ilk.diller, tr: { ...ilk.diller.tr!, kartOzetiYeniSite: ' ' } } }, ...YAZILAR.slice(1)]
    expect(() => yaziSatirlari(bos, kunye)).toThrow(/kartOzetiYeniSite/)
  })

  it('künyede olmayan ya da okuma süresi okunamayan yazı sessiz geçilmez', () => {
    expect(() => yaziSatirlari(YAZILAR, kunye.slice(1))).toThrow(/künyesinde yok/)
    expect(() => yaziSatirlari(YAZILAR, kunye.map((k) => ({ ...k, okuma: { tr: '' } })))).toThrow(/okuma süresi/)
  })

  it('seri kodu boş kalan yazının kartı diğer yazılardaki eşinden bağlanır; eşi yoksa durur', () => {
    const eksik = kunye.map((k, i) => ({ ...k, urunler: ['kart-a', 'kart-b'], aileler: i === 0 ? [] : ['a', 'b'] }))
    const { baglar } = yaziSatirlari(YAZILAR, eksik)
    expect(baglar.filter((b) => b.yazi === YAZILAR[0].kimlik).map((b) => b.aile)).toEqual(['a', 'b'])
    expect(() => yaziSatirlari(YAZILAR, eksik.map((k, i) => (i === 0 ? { ...k, urunler: ['kart-z'] } : k)))).toThrow(/seri kodu yok/)
  })

  it('yayına yalnız taslak satır alınır; arşivlenen geri dönmez', () => {
    const mevcut = [{ kod: 'a', durum: 'taslak' }, { kod: 'b', durum: 'arsiv' }, { kod: 'c', durum: 'yayinda' }]
    expect(taslaklar(mevcut, [{ kod: 'a' }, { kod: 'b' }, { kod: 'c' }], (s: { kod: string }) => s.kod)).toEqual([{ kod: 'a' }])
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
