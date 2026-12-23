import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAKET, argumanlar, geriAlmaKilidi, hedefSatirlar, kilit, ozet, paketDenetle, sonDenetim, trliMi, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-model-ad-en.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...PAKET.map((p, i) => degis(p.sku, { id: `id${i}`, sku: p.sku, durum: 'yayinda', ad_tr: 'x', ad_en: p.once })),
  { id: 'baska', sku: 'VRT-1', durum: 'yayinda', ad_tr: 'y', ad_en: 'Vortice Y temel' },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops824', kiraci, satirlar: PAKET.map((p) => ({ sku: p.sku, ad_en: p.once })) })

describe('katalog-model-ad-en (OPS-824)', () => {
  it('paket 43 model (23 temel + 20 kısa gövde); özet ve onay numarası başlıktaki ile aynı; hedef Türkçe sözcük taşımaz', () => {
    expect(PAKET).toHaveLength(43)
    expect(paketDenetle()).toEqual([])
    expect(PAKET.filter((p) => p.yeni.endsWith(' basic'))).toHaveLength(23)
    expect(PAKET.filter((p) => p.yeni.endsWith('(short casing)'))).toHaveLength(20)
    expect(PAKET.every((p) => trliMi(p.once) && !trliMi(p.yeni))).toBe(true)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-model-ad-en.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('824')
  })

  it('örnek hedefler: temel → basic, (kısa gövde) → (short casing), Dahlander korunur', () => {
    const e = (sku: string) => PAKET.find((p) => p.sku === sku)!
    expect(e('VRT-11100').yeni).toBe('Vortice PUNTO GHOST MG 100/4” LL basic')
    expect(e('VRT-11995').yeni).toBe('Vortice VORT PRESS 110 LL I basic')
    expect(e('VRT-EDF-450-SC').yeni).toBe('Vortice MPC ED F400 450 (short casing)')
    expect(e('VRT-EDF-1250-SC-D').yeni).toBe('Vortice MPC ED F400 1250 (Dahlander) (short casing)')
  })

  describe('önceki değer kilidi', () => {
    it('canlı beklenen önceki değerdeyse temiz; kısmen yazılmış (hedefte) de kabul', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur((k, s) => (k === 'VRT-11100' ? { ...s, ad_en: PAKET[0].yeni } : s)))).toEqual([])
    })
    it('model yok, taslak ya da ad_en başka bir değerse durur', () => {
      expect(kilit(canliKur().filter((s) => s.sku !== 'VRT-11100')).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canliKur((k, s) => (k === 'VRT-11100' ? { ...s, durum: 'taslak' } : s))).join()).toMatch(/yayında olmalı/)
      expect(kilit(canliKur((k, s) => (k === 'VRT-11100' ? { ...s, ad_en: 'Başka metin' } : s))).join()).toMatch(/değişmiş, yazılmaz/)
    })
  })

  it('hedef satırlar yalnız sku ve ad_en taşır; yalnız farklı olanlar yazılır', () => {
    const h = hedefSatirlar()
    expect(h).toHaveLength(43)
    expect(h.every((x) => Object.keys(x).sort().join() === 'ad_en,sku')).toBe(true)
    expect(yazilacaklar(h, canliKur())).toHaveLength(43)
    expect(yazilacaklar(h, canliKur((k, s) => (k === 'VRT-11100' ? { ...s, ad_en: PAKET[0].yeni } : s)))).toHaveLength(42)
    const geri = hedefSatirlar(yedekKur() as never)
    expect(geri.map((x) => x.ad_en)).toEqual(PAKET.map((p) => p.once))
  })

  describe('geri alma', () => {
    it('canlı yedek ya da paket hedefiyse temiz; başka değerse hiçbiri yazılmaz', () => {
      expect(geriAlmaKilidi(canliKur(), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((_k, s) => ({ ...s, ad_en: PAKET.find((p) => p.sku === s.sku)?.yeni ?? s.ad_en })), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((k, s) => (k === 'VRT-12010' ? { ...s, ad_en: 'Elle değişmiş' } : s)), yedekKur()).join()).toMatch(/geri alma yazılmaz/)
    })
    it('yedek bu işin yedeği olmalı', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toMatch(/aynı değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, ad_tr: 'x' } : s)) }, KIRACI).join()).toMatch(/dışında kolon/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, ad_en: 'Vortice basic' } : s)) }, KIRACI).join()).toMatch(/beklenen önceki metin değil/)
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
    const hedef = new Map(PAKET.map((p) => [p.sku, p.yeni]))
    it('yalnız ad_en değiştiyse temiz', () => {
      const sonra = once.map((s) => (hedef.has(s.sku as string) ? { ...s, ad_en: hedef.get(s.sku as string), updated_at: 't' } : s))
      expect(sonDenetim(once, sonra, hedef)).toEqual([])
    })
    it('paket dışı ya da başka kolon değiştiyse, satır kaybolduysa ya da ad_en beklenen değilse uyarır', () => {
      const dogru = once.map((s) => (hedef.has(s.sku as string) ? { ...s, ad_en: hedef.get(s.sku as string) } : s))
      expect(sonDenetim(once, dogru.map((s) => (s.sku === 'VRT-1' ? { ...s, ad_en: 'z' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(ad_en\)/)
      expect(sonDenetim(once, dogru.map((s, i) => (i === 0 ? { ...s, ad_tr: 'z' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(ad_tr\)/)
      expect(sonDenetim(once, dogru.slice(1), hedef).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, hedef).join()).toMatch(/ad_en beklenen değerde değil/)
    })
  })
})
