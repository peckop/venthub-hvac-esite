import { describe, expect, it } from 'vitest'

import { aramaMetni as ekranAramaMetni } from '@/components/panel/teklifler/tablo'
import { varsayilanEslesme } from '@/lib/panel/liste/motor'

import { durumAnahtari } from './durum'
import { hizliUyar } from './gorunum'
import { teklifMetniDilden } from './metin'
import { OLCUM_SIMDI, olcumOkumasi } from './olcum-ornek'
import { ARAMA_SINIRI, BOS_SUZGEC, aramaMetni, suzgecCoz, suzgecIzi, suzgecUygula } from './suzgec'

const okuma = olcumOkumasi(false)
if (okuma.durum !== 'tamam') throw new Error('örnek okuma beklenen biçimde değil')
const TEKLIFLER = okuma.teklifler
const M = teklifMetniDilden('tr')
const durumAdi = (d: Parameters<typeof durumAnahtari>[0]): string => M[durumAnahtari(d)] ?? d
const BUGUN = '2026-12-26'

describe('suzgecCoz: doğrulama kapalı kümelere karşıdır', () => {
  it('geçerli değerler aynen çözülür; arama metni kırpılır', () => {
    expect(suzgecCoz({ hizli: 'dolacak', tarih: '7', site: true, durum: 'kabul', q: '  Örnek  ' })).toEqual({ hizli: 'dolacak', tarih: '7', site: true, durum: 'kabul', q: 'Örnek' })
    expect(suzgecCoz(undefined)).toEqual(BOS_SUZGEC)
    expect(suzgecCoz(null)).toEqual(BOS_SUZGEC)
    expect(suzgecCoz({})).toEqual(BOS_SUZGEC)
  })

  it('arama sınırı tam sınırda geçer, bir fazlasında reddedilir', () => {
    expect(suzgecCoz({ q: 'a'.repeat(ARAMA_SINIRI) })).not.toBeNull()
    expect(suzgecCoz({ q: 'a'.repeat(ARAMA_SINIRI + 1) })).toBeNull()
  })

  it('düz olmayan nesneler (Map, Set, Date, sınıf örneği) boş süzgeç sayılmaz, reddedilir; prototipsiz düz nesne kabul edilir', () => {
    for (const x of [new Map(), new Set(), new Date(), new (class Z {})()]) expect(suzgecCoz(x)).toBeNull()
    expect(suzgecCoz(Object.assign(Object.create(null) as object, { site: true }))).toEqual({ ...BOS_SUZGEC, site: true })
  })

  it("'__proto__' anahtarı bilinmeyen anahtar sayılır: zehirli nesne reddedilir", () => {
    expect(suzgecCoz(JSON.parse('{"__proto__": {"hizli": "acik"}, "q": ""}'))).toBeNull()
  })
})

describe('süzgeç koşulları ekranınkilerle aynıdır', () => {
  it('arama metni ekrandaki arama kutusunun metniyle birebir aynıdır (ekran = dosya)', () => {
    for (const t of TEKLIFLER) expect(aramaMetni(t, durumAdi)).toBe(ekranAramaMetni(t, (a) => M[a] ?? ''))
  })

  it('hızlı görünüm: dosya kümesi = ekran kümesi (her görünüm için)', () => {
    for (const hizli of ['acik', 'suresi', 'siparise', 'dolacak', 'cevapsiz', 'kazanilan', 'kaybedilen', 'musterisiz'] as const) {
      const dosya = suzgecUygula(TEKLIFLER, { ...BOS_SUZGEC, hizli }, BUGUN, durumAdi)
      expect(dosya.map((t) => t.id), hizli).toEqual(TEKLIFLER.filter((t) => hizliUyar(hizli, t, BUGUN)).map((t) => t.id))
    }
  })

  it('arama ekrandaki eşleşmeyle aynıdır; sıra korunur; durum süzgeci tam eşleşmedir', () => {
    const dosya = suzgecUygula(TEKLIFLER, { ...BOS_SUZGEC, q: 'TK20260003' }, BUGUN, durumAdi)
    expect(dosya.map((t) => t.no)).toEqual(TEKLIFLER.filter((t) => varsayilanEslesme(ekranAramaMetni(t, (a) => M[a] ?? ''), 'TK20260003')).map((t) => t.no))
    expect(dosya).toHaveLength(1)
    const taslaklar = suzgecUygula(TEKLIFLER, { ...BOS_SUZGEC, durum: 'taslak' }, BUGUN, durumAdi)
    expect(taslaklar.length).toBe(TEKLIFLER.filter((t) => t.durum === 'taslak').length)
    expect(taslaklar.every((t) => t.durum === 'taslak')).toBe(true)
  })

  it('OLCUM_SIMDI ile örnek bugün tutarlıdır (tarih süzgeci ölçüm verisi üzerinde sınanabilir)', () => {
    expect(OLCUM_SIMDI.toISOString().slice(0, 10)).toBe(BUGUN)
    // Örnek kümenin hepsi ölçüm günü oluşturulmuştur: 7 günlük süzgeç hepsini tutar; 10 gün önceki bir kayıt (elle eklenen) dışarıda kalır.
    const eski = { ...(TEKLIFLER[0] as (typeof TEKLIFLER)[number]), id: 'eski', olusturma: '2026-12-16T10:00:00Z' }
    expect(suzgecUygula(TEKLIFLER, { ...BOS_SUZGEC, tarih: '7' }, BUGUN, durumAdi)).toHaveLength(TEKLIFLER.length)
    expect(suzgecUygula([eski, ...TEKLIFLER], { ...BOS_SUZGEC, tarih: '7' }, BUGUN, durumAdi)).toHaveLength(TEKLIFLER.length)
  })
})

describe('suzgecIzi: izde yalnız kapalı kümeden kodlar vardır', () => {
  it('süzgeç yoksa null', () => {
    expect(suzgecIzi(BOS_SUZGEC)).toBeNull()
  })

  it('arama metni izde YOKTUR; yalnız arama: true', () => {
    const iz = suzgecIzi({ ...BOS_SUZGEC, q: 'Gizli Müşteri', durum: 'kabul', site: true })
    expect(iz).toEqual({ durum: 'kabul', kaynak: 'site', arama: true })
    expect(JSON.stringify(iz)).not.toContain('Gizli')
  })
})
