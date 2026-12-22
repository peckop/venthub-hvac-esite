import { describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ONAYLI_KIRACI, argumanlar, manifestDenetle, manifestOzeti, planKur, raporDenetle, veriOku, yazimOnayi } from '../katalog-kisa-ad.mjs'

const onay = vi.hoisted(() => ({ izin: true, yazili: true }))
vi.mock('../_ops-onay.mjs', () => ({
  betikIsNo: () => '805',
  onayDurumu: () => ({ izin: onay.izin, sebep: onay.izin ? 'test' : 'test: onay yok', yol: onay.yazili ? 'yazili' : 'anahtar' }),
}))

const M = { seriler: { a: { tr: 'A tr', en: 'A en' }, b: { tr: 'B tr', en: 'B en' } } }

describe('katalog-kisa-ad paketi (KTL-194)', () => {
  it('boş alana yazar, dolu aynı olanı değişmez sayar, dolu farklıyı ezmez', () => {
    const p = planKur(
      [
        { kod: 'a', kisa_ad_tr: null, kisa_ad_en: '' },
        { kod: 'b', kisa_ad_tr: 'B tr', kisa_ad_en: 'başka' },
        { kod: 'c', kisa_ad_tr: null, kisa_ad_en: null },
      ],
      M,
    )
    expect(p.satirlar).toEqual([{ kod: 'a', kisa_ad_tr: 'A tr', kisa_ad_en: 'A en' }])
    expect(p.degismez).toEqual(['b.kisa_ad_tr'])
    expect(p.cakisma).toEqual([{ kod: 'b', kolon: 'kisa_ad_en', canli: 'başka', manifest: 'B en' }])
    expect(p.manifestDisi).toEqual(['c'])
  })

  it('manifestte olup canlıda olmayan seriyi listeler ve satır üretmez', () => {
    const p = planKur([{ kod: 'a', kisa_ad_tr: null, kisa_ad_en: null }], M)
    expect(p.canlidaYok).toEqual(['b'])
    expect(p.satirlar).toHaveLength(1)
  })

  it('yalnız kod ve iki kısa ad kolonu gönderilir', () => {
    const p = planKur([{ kod: 'a', kisa_ad_tr: null, kisa_ad_en: null }], M)
    expect(Object.keys(p.satirlar[0]).sort()).toEqual(['kisa_ad_en', 'kisa_ad_tr', 'kod'])
  })

  it('manifest denetimi boş, kırpılmamış ve uzun metni reddeder', () => {
    expect(manifestDenetle({ seriler: {} })).not.toEqual([])
    expect(manifestDenetle({ seriler: { x: { tr: ' x', en: 'x' } } })).not.toEqual([])
    expect(manifestDenetle({ seriler: { x: { tr: 'x', en: '' } } })).not.toEqual([])
    expect(manifestDenetle({ seriler: { x: { tr: 'y'.repeat(41), en: 'x' } } })).not.toEqual([])
    expect(manifestDenetle(M)).toEqual([])
  })

  it('gerçek manifest geçerli, 105 seri (42 kart-dili + 60 prototip sAd + Sanikit, CA WE D, In-Line Yuvarlak)', () => {
    const m = veriOku()
    expect(manifestDenetle(m)).toEqual([])
    expect(Object.keys(m.seriler)).toHaveLength(105)
    expect(m.seriler['vortice-vort-commercial-in-line-circular']).toEqual({ tr: 'VORT In-Line Yuvarlak', en: 'VORT In-Line Circular' })
  })

  it('kuru koşu raporu: ekleme, silme, hedef dışı kolon ve yanlış sayı reddedilir', () => {
    const temiz = { ok: true, ozet: { toplam: 2, hata: 0 }, satirlar: [{ sira: 1, fark: { kisa_ad_tr: 1 } }] }
    expect(raporDenetle(temiz, 2)).toEqual([])
    expect(raporDenetle(temiz, 3)).not.toEqual([])
    expect(raporDenetle({ ...temiz, ozet: { toplam: 2, ekle: 1 } }, 2)).not.toEqual([])
    expect(raporDenetle({ ...temiz, ozet: { toplam: 2, sil: 1 } }, 2)).not.toEqual([])
    expect(raporDenetle({ ...temiz, satirlar: [{ sira: 1, fark: { ad_tr: 1 } }] }, 2)).not.toEqual([])
    expect(raporDenetle({ ok: false, ozet: { toplam: 0 }, satirlar: [] }, 0)).not.toEqual([])
  })

  it('yazım onayı yokken --apply ve --rollback atılır, kuru koşu onay istemez', () => {
    onay.izin = false
    expect(() => yazimOnayi({ apply: false }, {})).not.toThrow()
    expect(() => yazimOnayi({ apply: true }, {})).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ rollback: 'x.json' }, {})).toThrow(/YAZIM ONAYI YOK/)
    onay.izin = true
  })

  describe('yazılı onay ONAYLI PAKETE bağlıdır (OPS-804, OPS-ONAY-NO 805)', () => {
    const BASLIK = /OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(readFileSync(join(__dirname, '..', 'katalog-kisa-ad.mjs'), 'utf8'))?.[1] ?? ''
    const kod = Object.keys(veriOku().seriler)[0]
    const m0 = veriOku().seriler[kod]
    const yedek = (govde: object) => {
      const yol = join(mkdtempSync(join(tmpdir(), 'kisa-ad-')), 'yedek.json')
      writeFileSync(yol, JSON.stringify(govde))
      return yol
    }
    it('başlıktaki özet gerçek manifestin özetidir (manifest değişirse yeni onay + başlık güncellemesi gerekir)', () => {
      expect(BASLIK).toBe(manifestOzeti())
    })
    it('başlık özeti diskteki dosyayla eşleşmezse --apply atılır', () => {
      const yol = join(mkdtempSync(join(tmpdir(), 'kisa-ad-')), 'seri-kisa-ad.json')
      writeFileSync(yol, JSON.stringify({ seriler: { x: { tr: 'X', en: 'X' } } }))
      expect(() => yazimOnayi({ beklenenOzet: manifestOzeti(yol), apply: true, kiraci: ONAYLI_KIRACI }, {}, yol)).toThrow('onaylı pakette değil')
    })
    it('onaylı manifestle --apply geçer; anahtar yolu pakete bağlanmaz', () => {
      expect(() => yazimOnayi({ beklenenOzet: manifestOzeti(), apply: true, kiraci: ONAYLI_KIRACI }, {})).not.toThrow()
      onay.yazili = false
      expect(() => yazimOnayi({ beklenenOzet: manifestOzeti(), apply: true }, {})).not.toThrow()
      onay.yazili = true
    })
    it('--beklenen-ozet: yanlış özet iki onay yolunda da yazım için atılır, doğru özet ve verilmemiş özet geçer', () => {
      const yanlis = 'a'.repeat(64)
      expect(() => yazimOnayi({ apply: true, kiraci: ONAYLI_KIRACI, beklenenOzet: yanlis }, {})).toThrow('--beklenen-ozet')
      expect(() => yazimOnayi({ rollback: yedek({}), kiraci: ONAYLI_KIRACI, beklenenOzet: yanlis }, {})).toThrow('--beklenen-ozet')
      onay.yazili = false
      expect(() => yazimOnayi({ apply: true, beklenenOzet: yanlis }, {})).toThrow('--beklenen-ozet')
      onay.yazili = true
      expect(() => yazimOnayi({ apply: true, kiraci: ONAYLI_KIRACI, beklenenOzet: manifestOzeti() }, {})).not.toThrow()
      expect(() => yazimOnayi({ beklenenOzet: manifestOzeti(), apply: true, kiraci: ONAYLI_KIRACI }, {})).not.toThrow()
      expect(() => yazimOnayi({ apply: false, beklenenOzet: yanlis }, {})).not.toThrow()
    })
    it('--beklenen-ozet ZORUNLU: verilmezse --apply ve --rollback iki onay yolunda da durur; kuru koşu özet istemez', () => {
      expect(() => yazimOnayi({ apply: true, kiraci: ONAYLI_KIRACI }, {})).toThrow('--beklenen-ozet')
      expect(() => yazimOnayi({ rollback: yedek({}), kiraci: ONAYLI_KIRACI }, {})).toThrow('--beklenen-ozet')
      onay.yazili = false
      expect(() => yazimOnayi({ apply: true }, {})).toThrow('--beklenen-ozet')
      onay.yazili = true
      expect(() => yazimOnayi({ apply: false }, {})).not.toThrow()
    })
    it('argüman ayrıştırma: --beklenen-ozet değer ister ve beklenenOzet olarak okunur', () => {
      expect(argumanlar(['--beklenen-ozet', 'ab']).beklenenOzet).toBe('ab')
      expect(() => argumanlar(['--beklenen-ozet'])).toThrow('değer ister')
    })
    it('yazılı onay yalnız onaylı kiracı için geçer: başka kiracı --apply ve --rollback için atılır, anahtar yolu etkilenmez', () => {
      const baska = '00000000-0000-0000-0000-000000000001'
      expect(() => yazimOnayi({ beklenenOzet: manifestOzeti(), apply: true, kiraci: baska }, {})).toThrow('onaylı kiracı')
      expect(() => yazimOnayi({ beklenenOzet: manifestOzeti(), apply: true }, {})).toThrow('onaylı kiracı')
      expect(() => yazimOnayi({ beklenenOzet: manifestOzeti(), rollback: yedek({}), kiraci: baska }, {})).toThrow('onaylı kiracı')
      onay.yazili = false
      expect(() => yazimOnayi({ beklenenOzet: manifestOzeti(), apply: true, kiraci: baska }, {})).not.toThrow()
      onay.yazili = true
    })
    it('geri alma: yedek başka manifestten, manifestte olmayan seri, farklı değer ya da dolu önceki değer içerirse atılır', () => {
      const satir = { kod, kisa_ad_tr: m0.tr, kisa_ad_en: m0.en }
      const bos = { kod, kisa_ad_tr: null, kisa_ad_en: null }
      const dene = (g: object) => () => yazimOnayi({ beklenenOzet: manifestOzeti(), rollback: yedek(g), kiraci: ONAYLI_KIRACI }, {})
      expect(dene({ manifestSha256: 'baska', yazilan: [satir], satirlar: [bos] })).toThrow('manifestin yazımından değil')
      expect(dene({ manifestSha256: BASLIK, yazilan: [{ ...satir, kod: 'yok-seri' }], satirlar: [] })).toThrow('manifestte yok')
      expect(dene({ manifestSha256: BASLIK, yazilan: [{ ...satir, kisa_ad_tr: 'Başka' }], satirlar: [bos] })).toThrow('eşleşmiyor')
      expect(dene({ manifestSha256: BASLIK, yazilan: [satir], satirlar: [{ ...bos, kisa_ad_tr: 'Eski' }] })).toThrow('boş değil')
      expect(dene({ manifestSha256: BASLIK, yazilan: [satir], satirlar: [bos] })).not.toThrow()
    })
  })
})
