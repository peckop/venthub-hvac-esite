import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAKET, adCakismasi, argumanlar, geriAlmaKilidi, hedefSatirlar, kilit, ozet, paketDenetle, sonDenetim, trliMi, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-model-ad-en.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const temelMi = (p: { onceTr?: string }) => p.onceTr !== undefined
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...PAKET.map((p, i) => degis(p.sku, { id: `id${i}`, sku: p.sku, durum: 'yayinda', slug_tr: `slug-${p.sku}`, slug_en: `slug-${p.sku}`, ad_tr: p.onceTr ?? `tr ${p.sku}`, ad_en: p.once })),
  { id: 'baska', sku: 'VRT-1', durum: 'yayinda', slug_tr: 's', slug_en: 's', ad_tr: 'Y', ad_en: 'Vortice Y' },
]
const yedekKur = (kiraci = KIRACI) => ({
  is: 'ops824', kiraci,
  satirlar: PAKET.map((p) => (temelMi(p) ? { sku: p.sku, ad_en: p.once, ad_tr: p.onceTr } : { sku: p.sku, ad_en: p.once })),
})

describe('katalog-model-ad-en (OPS-824)', () => {
  it('paket 43 model (23 temel + 20 kısa gövde); özet ve onay numarası başlıktaki ile aynı; hedef EN ad Türkçe sözcük taşımaz', () => {
    expect(PAKET).toHaveLength(43)
    expect(paketDenetle()).toEqual([])
    expect(PAKET.filter(temelMi)).toHaveLength(23)
    expect(PAKET.filter((p) => p.yeni.endsWith('(short casing)'))).toHaveLength(20)
    expect(PAKET.every((p) => trliMi(p.once) && !trliMi(p.yeni))).toBe(true)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-model-ad-en.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('824')
  })

  it('örnek hedefler: "temel" iki dilde de silinir (yerine sözcük yok), (kısa gövde) → (short casing), Dahlander korunur', () => {
    const e = (sku: string) => PAKET.find((p) => p.sku === sku)!
    expect(e('VRT-11100').yeni).toBe('Vortice PUNTO GHOST MG 100/4” LL')
    expect(e('VRT-11100').yeniTr).toBe('PUNTO GHOST MG 100/4” LL')
    expect(e('VRT-11201').yeni).toBe('Vortice PUNTO M 100/4”')
    expect(e('VRT-11201').yeniTr).toBe('PUNTO M 100/4”')
    expect(e('VRT-11995').yeniTr).toBe('VORT PRESS 110 LL I')
    expect(e('VRT-EDF-450-SC').yeni).toBe('Vortice MPC ED F400 450 (short casing)')
    expect(e('VRT-EDF-1250-SC-D').yeni).toBe('Vortice MPC ED F400 1250 (Dahlander) (short casing)')
    expect(e('VRT-EDF-450-SC').onceTr).toBeUndefined()
    expect(PAKET.some((p) => /basic/i.test(p.yeni) || /basic/i.test(p.yeniTr ?? ''))).toBe(false)
  })

  describe('önceki değer kilidi', () => {
    it('canlı beklenen önceki değerdeyse temiz; kısmen yazılmış (hedefte) de kabul', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur((k, s) => (k === 'VRT-11100' ? { ...s, ad_en: PAKET[0].yeni, ad_tr: PAKET[0].yeniTr } : s)))).toEqual([])
    })
    it('model yok, taslak ya da ad başka bir değerse durur', () => {
      expect(kilit(canliKur().filter((s) => s.sku !== 'VRT-11100')).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canliKur((k, s) => (k === 'VRT-11100' ? { ...s, durum: 'taslak' } : s))).join()).toMatch(/yayında olmalı/)
      expect(kilit(canliKur((k, s) => (k === 'VRT-11100' ? { ...s, ad_en: 'Başka metin' } : s))).join()).toMatch(/değişmiş, yazılmaz/)
      expect(kilit(canliKur((k, s) => (k === 'VRT-11100' ? { ...s, ad_tr: 'Başka metin' } : s))).join()).toMatch(/ad_tr .* değişmiş, yazılmaz/)
    })
  })

  describe('ad çakışması bekçisi', () => {
    it('hedef adlar başka modelle çakışmıyorsa temiz', () => {
      expect(adCakismasi(hedefSatirlar(), canliKur())).toEqual([])
    })
    it('başka bir modelin adıyla (büyük/küçük harf duyarsız) çakışan hedefte durur', () => {
      const h = hedefSatirlar()
      const cakisan = canliKur().map((s) => (s.sku === 'VRT-1' ? { ...s, ad_en: h[0].ad_en.toUpperCase() } : s))
      expect(adCakismasi(h, cakisan).join()).toMatch(/VRT-11100: hedef ad_en .* başka modelle \(VRT-1\) aynı/)
      const trCakisan = canliKur().map((s) => (s.sku === 'VRT-1' ? { ...s, ad_tr: h[0].ad_tr } : s))
      expect(adCakismasi(h, trCakisan).join()).toMatch(/hedef ad_tr/)
    })
    it('hedefler kendi aralarında tekrarlıysa uyarır', () => {
      const h = hedefSatirlar()
      h[1] = { ...h[1], ad_en: h[0].ad_en }
      expect(adCakismasi(h, canliKur()).join()).toMatch(/kendi aralarında tekrarlı/)
    })
  })

  it('hedef satırlar: temel satırı sku+ad_en+ad_tr, kısa gövde satırı yalnız sku+ad_en taşır; yalnız farklı olanlar yazılır', () => {
    const h = hedefSatirlar()
    expect(h).toHaveLength(43)
    expect(h.filter((x) => Object.keys(x).sort().join() === 'ad_en,ad_tr,sku')).toHaveLength(23)
    expect(h.filter((x) => Object.keys(x).sort().join() === 'ad_en,sku')).toHaveLength(20)
    expect(yazilacaklar(h, canliKur())).toHaveLength(43)
    expect(yazilacaklar(h, canliKur((k, s) => (k === 'VRT-11100' ? { ...s, ad_en: PAKET[0].yeni, ad_tr: PAKET[0].yeniTr } : s)))).toHaveLength(42)
    // yalnız ad_en hedefte, ad_tr değil: hâlâ yazılacak
    expect(yazilacaklar(h, canliKur((k, s) => (k === 'VRT-11100' ? { ...s, ad_en: PAKET[0].yeni } : s)))).toHaveLength(43)
    const geri = hedefSatirlar(yedekKur() as never)
    expect(geri.map((x) => x.ad_en)).toEqual(PAKET.map((p) => p.once))
    expect(geri.filter((x) => 'ad_tr' in x)).toHaveLength(23)
  })

  describe('geri alma', () => {
    it('canlı yedek ya da paket hedefiyse temiz; başka değerse hiçbiri yazılmaz', () => {
      expect(geriAlmaKilidi(canliKur(), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((_k, s) => {
        const p = PAKET.find((q) => q.sku === s.sku)
        return p ? { ...s, ad_en: p.yeni, ...(temelMi(p) ? { ad_tr: p.yeniTr } : {}) } : s
      }), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((k, s) => (k === 'VRT-12010' ? { ...s, ad_en: 'Elle değişmiş' } : s)), yedekKur()).join()).toMatch(/geri alma yazılmaz/)
      expect(geriAlmaKilidi(canliKur((k, s) => (k === 'VRT-12010' ? { ...s, ad_tr: 'Elle değişmiş' } : s)), yedekKur()).join()).toMatch(/ad_tr ne yedek ne paket hedefi/)
    })
    it('yedek bu işin yedeği olmalı; temel satırında ad_tr da taşır', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toMatch(/aynı değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, slug_tr: 'x' } : s)) }, KIRACI).join()).toMatch(/beklenen kolonlar/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { sku: s.sku, ad_en: s.ad_en } : s)) }, KIRACI).join()).toMatch(/beklenen kolonlar/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, ad_en: 'Vortice basic' } : s)) }, KIRACI).join()).toMatch(/ad_en beklenen önceki metin değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, ad_tr: 'x' } : s)) }, KIRACI).join()).toMatch(/ad_tr beklenen önceki metin değil/)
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
    const hedef = new Map(hedefSatirlar().map((x) => [x.sku as string, x]))
    const uygula = (s: Satir): Satir => {
      const h = hedef.get(s.sku as string)
      return h ? { ...s, ...h, updated_at: 't' } : s
    }
    it('yalnız ad kolonları değiştiyse temiz (slug değişmedi)', () => {
      expect(sonDenetim(once, once.map(uygula), hedef)).toEqual([])
    })
    it('slug, paket dışı ya da başka kolon değiştiyse, satır kaybolduysa ya da ad beklenen değilse uyarır', () => {
      const dogru = once.map(uygula)
      expect(sonDenetim(once, dogru.map((s) => (s.sku === 'VRT-11100' ? { ...s, slug_tr: 'degisti' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(slug_tr\)/)
      expect(sonDenetim(once, dogru.map((s) => (s.sku === 'VRT-1' ? { ...s, ad_en: 'z' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(ad_en\)/)
      expect(sonDenetim(once, dogru.map((s, i) => (i === 0 ? { ...s, durum: 'taslak' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(durum\)/)
      expect(sonDenetim(once, dogru.slice(1), hedef).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, hedef).join()).toMatch(/ad_en beklenen değerde değil/)
      expect(sonDenetim(once, dogru.map((s) => (s.sku === 'VRT-11100' ? { ...s, ad_tr: 'x' } : s)), hedef).join()).toMatch(/ad_tr beklenen değerde değil/)
    })
  })
})
