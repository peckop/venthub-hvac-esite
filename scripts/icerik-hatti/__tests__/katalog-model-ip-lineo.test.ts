import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, geriAlmaKilidi, hedefSatirlar, hedefTeknik, kilit, ozet, paket, paketDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-model-ip-lineo.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const p = paket()
const govde = { max_delivery_m3h: 120, insulation_class: 'Class II' }
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...[...p.keys()].map((sku, i) => degis(sku, { id: `id${i}`, sku, durum: 'yayinda', ad_tr: `ad ${sku}`, teknik: { ...govde, ip_rating: 'IP44' } })),
  { id: 'dogru', sku: 'VRT-17163', durum: 'yayinda', ad_tr: 'D', teknik: { ip_rating: 'IP45' } },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops827', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, teknik: { ...govde, ip_rating: 'IP44' } })) })

describe('katalog-model-ip-lineo (OPS-827)', () => {
  it('paket 15 model (9 IP45 + 6 IPX5); özet ve onay numarası başlıktaki ile aynı; doğru olan modeller pakette yok', () => {
    const veri = veriOku()
    expect(veri.IP45).toHaveLength(9)
    expect(veri.IPX5).toHaveLength(6)
    expect(p.size).toBe(15)
    expect(paketDenetle(veri)).toEqual([])
    for (const dogru of ['VRT-17143', 'VRT-17146', 'VRT-17163', 'VRT-17173', 'VRT-17190', 'VRT-17193']) expect(p.has(dogru), dogru).toBe(false)
    expect([...p].filter(([, d]) => d === 'IPX5').map(([s]) => s).sort()).toEqual(['VRT-17164', 'VRT-17165', 'VRT-17166', 'VRT-17180', 'VRT-17181', 'VRT-17182'])
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-model-ip-lineo.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('827')
  })

  it('paket denetimi: sayı, tekrar, önceki değer ve biçim hatalarını yakalar', () => {
    const veri = veriOku()
    expect(paketDenetle({ ...veri, IP45: veri.IP45.slice(1) }).join()).toMatch(/IP45 listesi 8/)
    expect(paketDenetle({ ...veri, IPX5: [...veri.IPX5.slice(1), veri.IP45[0]] }).join()).toMatch(/tekrarlı/)
    expect(paketDenetle({ ...veri, onceki: 'IP45' }).join()).toMatch(/önceki değer/)
    expect(paketDenetle({ ...veri, IP45: [...veri.IP45.slice(1), 'VRT-16160'] }).join()).toMatch(/SKU biçimi/)
  })

  it('hedef teknik yalnız ip_rating değiştirir', () => {
    expect(hedefTeknik({ ...govde, ip_rating: 'IP44' }, 'IPX5')).toEqual({ ...govde, ip_rating: 'IPX5' })
  })

  describe('önceki değer kilidi', () => {
    it('canlı IP44 ise temiz; kısmen yazılmış (hedefte) de kabul', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur((k, s) => (k === 'VRT-17164' ? { ...s, teknik: { ...govde, ip_rating: 'IPX5' } } : s)))).toEqual([])
    })
    it('model yok, taslak ya da başka bir değerse durur', () => {
      expect(kilit(canliKur().filter((s) => s.sku !== 'VRT-17160')).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canliKur((k, s) => (k === 'VRT-17160' ? { ...s, durum: 'taslak' } : s))).join()).toMatch(/yayında olmalı/)
      expect(kilit(canliKur((k, s) => (k === 'VRT-17160' ? { ...s, teknik: { ip_rating: 'IP54' } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
      // IPX5 beklenen modelde IP45 (başka hedef) görülürse durur
      expect(kilit(canliKur((k, s) => (k === 'VRT-17164' ? { ...s, teknik: { ip_rating: 'IP45' } } : s))).join()).toMatch(/VRT-17164/)
      expect(kilit(canliKur((k, s) => (k === 'VRT-17160' ? { ...s, teknik: null } : s))).join()).toMatch(/değişmiş, yazılmaz/)
    })
  })

  it('hedef satırlar yalnız sku ve teknik taşır; yalnız farklı olanlar yazılır; geri almada yedekteki nesne gelir', () => {
    const canli = canliKur()
    const h = hedefSatirlar(canli)
    expect(h).toHaveLength(15)
    expect(h.every((x) => Object.keys(x).sort().join() === 'sku,teknik')).toBe(true)
    expect(h.filter((x) => (x.teknik as Satir).ip_rating === 'IP45')).toHaveLength(9)
    expect(h.filter((x) => (x.teknik as Satir).ip_rating === 'IPX5')).toHaveLength(6)
    expect(h.every((x) => (x.teknik as Satir).insulation_class === 'Class II')).toBe(true)
    expect(yazilacaklar(h, canli)).toHaveLength(15)
    expect(yazilacaklar(h, canliKur((k, s) => (k === h[0].sku ? { ...s, teknik: h[0].teknik } : s)))).toHaveLength(14)
    expect(hedefSatirlar(canli, yedekKur() as never)[0].teknik).toEqual({ ...govde, ip_rating: 'IP44' })
  })

  describe('geri alma', () => {
    it('canlı yedek ya da paket hedefiyse temiz; başka değerse hiçbiri yazılmaz', () => {
      expect(geriAlmaKilidi(canliKur(), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((_k, s) => ({ ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(s.sku as string)!) })), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((k, s) => (k === 'VRT-17160' ? { ...s, teknik: { ...govde, ip_rating: 'IP99' } } : s)), yedekKur()).join()).toMatch(/geri alma yazılmaz/)
    })
    it('yedek bu işin yedeği olmalı; önceki ip_rating IP44 taşır', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toMatch(/aynı değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, ad_tr: 'x' } : s)) }, KIRACI).join()).toMatch(/dışında kolon/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { sku: s.sku, teknik: { ip_rating: 'IP45' } } : s)) }, KIRACI).join()).toMatch(/önceki durumda değil/)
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
    const uygula = (s: Satir): Satir => (hedef.has(s.sku as string) && s.id !== 'dogru' ? { ...s, teknik: hedef.get(s.sku as string), updated_at: 't' } : s)
    it('yalnız paket satırlarının teknik değeri değiştiyse temiz', () => {
      expect(sonDenetim(once, once.map(uygula), hedef)).toEqual([])
    })
    it('paket dışı satır, başka kolon, kayıp satır ya da beklenmeyen teknik uyarır', () => {
      const dogru = once.map(uygula)
      expect(sonDenetim(once, dogru.map((s) => (s.id === 'dogru' ? { ...s, teknik: { ip_rating: 'IPX5' } } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(teknik\)/)
      expect(sonDenetim(once, dogru.map((s, i) => (i === 0 ? { ...s, ad_tr: 'z' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(ad_tr\)/)
      expect(sonDenetim(once, dogru.slice(1), hedef).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, hedef).join()).toMatch(/teknik beklenen nesnede değil/)
    })
  })
})
