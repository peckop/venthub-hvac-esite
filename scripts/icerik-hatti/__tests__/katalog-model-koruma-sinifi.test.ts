import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, geriAlmaKilidi, hedefSatirlar, hedefTeknik, kilit, ozet, paket, paketDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-model-koruma-sinifi.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const p = paket()
const ikiHizli = { max_delivery_m3h: 120, ip_rating: 'IP44' }
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...[...p].map(([sku, sinif], i) => degis(sku, { id: `id${i}`, sku, durum: 'yayinda', ad_tr: `ad ${sku}`, teknik: { ...ikiHizli, insulation_class: sinif } })),
  { id: 'f', sku: 'VRT-1', durum: 'yayinda', ad_tr: 'F', teknik: { insulation_class: 'Class F' } },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops826', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, teknik: { ...ikiHizli, insulation_class: p.get(sku) } })) })

describe('katalog-model-koruma-sinifi (OPS-826)', () => {
  it('paket 82 model (66 Class II + 16 Class I); özet ve onay numarası başlıktaki ile aynı', () => {
    const veri = veriOku()
    expect(veri.II).toHaveLength(66)
    expect(veri.I).toHaveLength(16)
    expect(p.size).toBe(82)
    expect(paketDenetle(veri)).toEqual([])
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-model-koruma-sinifi.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('826')
  })

  it('paket denetimi: sayı, tekrar ve biçim hatalarını yakalar', () => {
    const veri = veriOku()
    expect(paketDenetle({ II: veri.II.slice(1), I: veri.I }).join()).toMatch(/Class II listesi 65/)
    expect(paketDenetle({ II: veri.II, I: [...veri.I.slice(1), veri.II[0]] }).join()).toMatch(/tekrarlı/)
    expect(paketDenetle({ II: [...veri.II.slice(1), 'VRT-1'], I: veri.I }).join()).toMatch(/SKU biçimi/)
  })

  it('hedef teknik: insulation_class kalkar, electrical_protection_class gelir, geri kalan birebir', () => {
    const t = hedefTeknik({ ...ikiHizli, insulation_class: 'Class II' }, 'Class II')
    expect(t).toEqual({ ...ikiHizli, electrical_protection_class: 'Class II' })
    expect('insulation_class' in t).toBe(false)
  })

  describe('önceki değer kilidi', () => {
    it('canlı beklenen önceki durumdaysa temiz; kısmen yazılmış (hedefte) de kabul', () => {
      expect(kilit(canliKur())).toEqual([])
      const sku = [...p.keys()][0]
      expect(kilit(canliKur((k, s) => (k === sku ? { ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(sku)!) } : s)))).toEqual([])
    })
    it('model yok, taslak, sınıf değişmiş ya da iki alan birden doluysa durur', () => {
      const sku = [...p.keys()][0]
      expect(kilit(canliKur().filter((s) => s.sku !== sku)).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canliKur((k, s) => (k === sku ? { ...s, durum: 'taslak' } : s))).join()).toMatch(/yayında olmalı/)
      expect(kilit(canliKur((k, s) => (k === sku ? { ...s, teknik: { insulation_class: 'Class F' } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
      expect(kilit(canliKur((k, s) => (k === sku ? { ...s, teknik: { insulation_class: p.get(sku), electrical_protection_class: 'Class I' } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
      expect(kilit(canliKur((k, s) => (k === sku ? { ...s, teknik: null } : s))).join()).toMatch(/değişmiş, yazılmaz/)
    })
  })

  it('hedef satırlar yalnız sku ve teknik taşır; yalnız farklı olanlar yazılır; geri almada yedekteki nesne gelir', () => {
    const canli = canliKur()
    const h = hedefSatirlar(canli)
    expect(h).toHaveLength(82)
    expect(h.every((x) => Object.keys(x).sort().join() === 'sku,teknik')).toBe(true)
    expect(h.filter((x) => (x.teknik as Satir).electrical_protection_class === 'Class II')).toHaveLength(66)
    expect(h.filter((x) => (x.teknik as Satir).electrical_protection_class === 'Class I')).toHaveLength(16)
    expect(h.some((x) => 'insulation_class' in (x.teknik as Satir))).toBe(false)
    expect(h.every((x) => (x.teknik as Satir).ip_rating === 'IP44')).toBe(true)
    expect(yazilacaklar(h, canli)).toHaveLength(82)
    const sku = h[0].sku
    expect(yazilacaklar(h, canliKur((k, s) => (k === sku ? { ...s, teknik: h[0].teknik } : s)))).toHaveLength(81)
    const geri = hedefSatirlar(canli, yedekKur() as never)
    expect(geri[0].teknik).toEqual({ ...ikiHizli, insulation_class: p.get(geri[0].sku as string) })
  })

  describe('geri alma', () => {
    it('canlı yedek ya da paket hedefiyse temiz; başka değerse hiçbiri yazılmaz', () => {
      expect(geriAlmaKilidi(canliKur(), yedekKur())).toEqual([])
      const hedef = canliKur((_k, s) => ({ ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(s.sku as string)!) }))
      expect(geriAlmaKilidi(hedef, yedekKur())).toEqual([])
      const sku = [...p.keys()][3]
      expect(geriAlmaKilidi(canliKur((k, s) => (k === sku ? { ...s, teknik: { ...(s.teknik as Satir), ip_rating: 'IP99' } } : s)), yedekKur()).join()).toMatch(/geri alma yazılmaz/)
    })
    it('yedek bu işin yedeği olmalı; tam önceki teknik nesnesi taşır', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toMatch(/aynı değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, ad_tr: 'x' } : s)) }, KIRACI).join()).toMatch(/dışında kolon/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { sku: s.sku, teknik: { insulation_class: 'Class F' } } : s)) }, KIRACI).join()).toMatch(/önceki durumda değil/)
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
    it('yalnız teknik değiştiyse temiz', () => {
      expect(sonDenetim(once, once.map(uygula), hedef)).toEqual([])
    })
    it('paket dışı satır, başka kolon, kayıp satır ya da beklenmeyen teknik uyarır', () => {
      const dogru = once.map(uygula)
      expect(sonDenetim(once, dogru.map((s) => (s.sku === 'VRT-1' ? { ...s, teknik: { insulation_class: 'Class II' } } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(teknik\)/)
      expect(sonDenetim(once, dogru.map((s, i) => (i === 0 ? { ...s, ad_tr: 'z' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(ad_tr\)/)
      expect(sonDenetim(once, dogru.slice(1), hedef).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, hedef).join()).toMatch(/teknik beklenen nesnede değil/)
      expect(sonDenetim(once, dogru.map((s, i) => (i === 0 ? { ...s, teknik: { ...(s.teknik as Satir), ip_rating: 'IP99' } } : s)), hedef).join()).toMatch(/teknik beklenen nesnede değil/)
    })
  })
})
