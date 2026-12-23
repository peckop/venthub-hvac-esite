import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ESKI, HEATMASTER, YENI, argumanlar, geriAlmaKilidi, hedefSatirlar, hedefTeknik, kilit, ozet, paket, paketDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-heatmaster-tasima.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const p = paket()
const govde = { weight_kg: 36, ip_rating: 'IP55' }
/** Canlıyı kurar: her Heatmaster modelinde ESKİ anahtar pakettaki sayıda, YENİ boş. */
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...[...p].map(([sku, d], i) => degis(sku, { id: `id${i}`, sku, durum: 'yayinda', ad_tr: `ad ${sku}`, teknik: { ...govde, [ESKI]: d } })),
  { id: 'baska', sku: 'VRT-00000', durum: 'yayinda', ad_tr: 'B', teknik: { [ESKI]: 50 } },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops832d', kiraci, satirlar: [...p].map(([sku, d]) => ({ sku, teknik: { ...govde, [ESKI]: d } })) })
const ilk = [...p.keys()][0]

describe('katalog-heatmaster-tasima (OPS-832, Heatmaster F400 sıcaklık anahtarı taşıma)', () => {
  it('paket 42 Heatmaster modeli, 21 × 120 ve 21 × 80; özet ve onay numarası başlıktaki ile aynı', () => {
    const veri = veriOku()
    expect(paketDenetle(veri)).toEqual([])
    expect(p.size).toBe(42)
    expect([...p.keys()].sort()).toEqual([...HEATMASTER].sort())
    expect([...p.values()].filter((d) => d === 120)).toHaveLength(21)
    expect([...p.values()].filter((d) => d === 80)).toHaveLength(21)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-heatmaster-tasima.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('832')
  })

  it('paket denetimi: model kümesi ve sıcaklık değerleri', () => {
    const veri = veriOku()
    expect(paketDenetle({ ...veri, satirlar: { ...veri.satirlar, [ilk]: 100 } }).join()).toMatch(/80 ya da 120/)
    const eksik = { ...veri.satirlar }
    delete eksik[ilk]
    expect(paketDenetle({ ...veri, satirlar: eksik, model: 41 }).join()).toMatch(/42 modeliyle aynı değil/)
    expect(paketDenetle({ ...veri, is: 'ops832' }).join()).toMatch(/ops832d beklenir/)
  })

  it('hedef teknik: eski anahtar kalkar, yeni anahtar aynı sayıyla gelir, gövde birebir', () => {
    const d = p.get(ilk)!
    const h = hedefTeknik({ ...govde, [ESKI]: d }, d)
    expect(h).toEqual({ ...govde, [YENI]: d })
    expect(h).not.toHaveProperty(ESKI)
  })

  describe('önceki değer kilidi', () => {
    it('önce durumda ve kısmen yazılmış (hedef) durumda temiz', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(k)!) } : s)))).toEqual([])
    })
    it('model yok, taslak, sayı farklı ya da iki anahtar birden doluysa durur', () => {
      const d = p.get(ilk)!
      expect(kilit(canliKur().filter((s) => s.sku !== ilk)).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, durum: 'taslak' } : s))).join()).toMatch(/yayında olmalı/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, [ESKI]: d === 80 ? 120 : 80 } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, [ESKI]: d, [YENI]: d } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
    })
  })

  it('hedef satırlar yalnız sku ve teknik taşır; yalnız farklı olanlar yazılır; geri almada yedek gelir', () => {
    const canli = canliKur()
    const h = hedefSatirlar(canli)
    expect(h).toHaveLength(42)
    expect(h.every((x) => Object.keys(x).sort().join() === 'sku,teknik')).toBe(true)
    expect(yazilacaklar(h, canli)).toHaveLength(42)
    expect(yazilacaklar(h, canliKur((k, s) => (k === h[0].sku ? { ...s, teknik: h[0].teknik } : s)))).toHaveLength(41)
    expect(hedefSatirlar(canli, yedekKur() as never)[0].teknik).toEqual({ ...govde, [ESKI]: p.get(ilk) })
  })

  describe('geri alma', () => {
    it('canlı yedek ya da yedek+hedefse temiz; başka değerse hiçbiri yazılmaz', () => {
      expect(geriAlmaKilidi(canliKur(), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((_k, s) => ({ ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(s.sku as string)!) })), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, [YENI]: 999 } } : s)), yedekKur()).join()).toMatch(/geri alma yazılmaz/)
    })
    it('yedek bu işin yedeği olmalı; eski anahtar yedekte dolu, yeni boş', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toMatch(/aynı değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, ad_tr: 'x' } : s)) }, KIRACI).join()).toMatch(/dışında kolon/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { sku: s.sku, teknik: { [YENI]: 1 } } : s)) }, KIRACI).join()).toMatch(/önceki durumda değil/)
    })
  })

  describe('yazım onayı ve argümanlar', () => {
    it('kuru koşu onay istemez; yazım özetsiz ya da yanlış özetle durur', () => {
      expect(() => yazimOnayi({ yaz: false })).not.toThrow()
      expect(() => yazimOnayi({ yaz: true })).toThrow(/YAZIM ONAYI YOK/)
      expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'yanlis' })).toThrow(/eşleşmiyor/)
    })
    it('bilinmeyen ve değersiz bayrakta durur', () => {
      expect(argumanlar(['--kiraci', 'k', '--yaz'])).toEqual({ yaz: true, kiraci: 'k' })
      expect(() => argumanlar(['--geri-al=x'])).toThrow(/bilinmeyen argüman/)
      expect(() => argumanlar(['--cikti'])).toThrow(/değer ister/)
    })
  })

  describe('son denetim', () => {
    const once = canliKur()
    const hedef = new Map(hedefSatirlar(once).map((x) => [x.sku as string, x.teknik]))
    const uygula = (s: Satir): Satir => (hedef.has(s.sku as string) ? { ...s, teknik: hedef.get(s.sku as string), updated_at: 't' } : s)
    it('yalnız paket satırlarının teknik değeri değiştiyse temiz', () => {
      expect(sonDenetim(once, once.map(uygula), hedef)).toEqual([])
    })
    it('paket dışı satır, başka kolon ya da kayıp satır uyarır', () => {
      const dogru = once.map(uygula)
      expect(sonDenetim(once, dogru.map((s) => (s.id === 'baska' ? { ...s, teknik: { [ESKI]: 1 } } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(teknik\)/)
      expect(sonDenetim(once, dogru.map((s, i) => (i === 0 ? { ...s, ad_tr: 'z' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(ad_tr\)/)
      expect(sonDenetim(once, dogru.slice(1), hedef).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, hedef).join()).toMatch(/teknik beklenen nesnede değil/)
    })
  })
})
