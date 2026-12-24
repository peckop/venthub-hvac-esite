import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ANAHTARLAR, argumanlar, geriAlmaKilidi, hedefSatirlar, hedefTeknik, kilit, ozet, paket, paketDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-teknik-degerler-2.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const p = paket()
const govde = { rated_power_w: 120, korunur: 'evet' }
/** Canlıyı kurar: her paket modelinde yazılacak anahtarlar boş, gövde dolu. */
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...[...p.keys()].map((sku, i) => degis(sku, { id: `id${i}`, sku, durum: 'yayinda', ad_tr: `ad ${sku}`, teknik: { ...govde } })),
  { id: 'baska', sku: 'VRT-00000', durum: 'yayinda', ad_tr: 'B', teknik: { phase: '1' } },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops832b', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, teknik: { ...govde } })) })
const ilk = [...p.keys()][0]
const ilkYama = p.get(ilk)!

describe('katalog-teknik-degerler-2 (OPS-832, KTL-233 ikinci paket)', () => {
  it('paket iç tutarlı; özet ve onay numarası başlıktaki ile aynı; yalnız izinli anahtarlar', () => {
    const veri = veriOku()
    expect(p.size).toBe(veri.model)
    expect(p.size).toBeGreaterThan(150)
    expect(paketDenetle(veri)).toEqual([])
    const anahtarlar = new Set([...p.values()].flatMap((a) => Object.keys(a)))
    for (const k of anahtarlar) expect(ANAHTARLAR, k).toContain(k)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-teknik-degerler-2.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('832')
  })

  it('kaynak ifadesi: her değerin dosya+sayfa+alıntısı var ve değer alıntıda geçiyor (elle okuma kapısı)', () => {
    const kay = (JSON.parse(readFileSync(join(__dirname, '..', 'veri', 'katalog-teknik-degerler-2-kaynak.json'), 'utf8')) as { kaynak: Record<string, Record<string, { kaynak: string; alinti: string }>> }).kaynak
    const sayi = (v: unknown) => String(v).replace(/\./g, '[.,]')
    const var_ = (q: string, v: unknown) => new RegExp(`(^|[^\\d.,])${sayi(v)}0?(?![\\d])`).test(q)
    const hatalar: string[] = []
    for (const [sku, a] of p) {
      expect(Object.keys(kay[sku] ?? {}).sort(), sku).toEqual(Object.keys(a).sort())
      for (const [k, v] of Object.entries(a)) {
        const { kaynak, alinti } = kay[sku][k]
        const q = alinti.replace(/\s+/g, ' ')
        if (!/\.pdf s\.\d+$/.test(kaynak) || q.length < 8) { hatalar.push(`${sku} ${k}: kaynak/alıntı biçimi`); continue }
        let ok: boolean
        switch (k) {
          case 'electrical_protection_class': ok = new RegExp(`(class|classe|sınıf|klasse|isolation)[^.]{0,40}?\\b${String(v).split(' ')[1]}\\b`, 'i').test(q); break
          case 'max_delivery_m3h': ok = var_(q, v) || var_(q, (Number(v) / 1000).toFixed(3)) || var_(q, Number(v) / 1000); break
          default: ok = var_(q, v)
        }
        if (!ok) hatalar.push(`${sku} ${k}=${v}: değer alıntıda yok (${q.slice(0, 80)})`)
      }
    }
    expect(hatalar.slice(0, 20)).toEqual([])
  })

  it('Heatmaster F400 (VRT-15260..15332, 42 model) pakette yok; OPS-826 kesişimi yok', () => {
    const heat = [...p.keys()].filter((s) => /^VRT-15(2[6-9]\d|3[0-3]\d)$/.test(s) && Number(s.slice(4)) >= 15260 && Number(s.slice(4)) <= 15332)
    expect(heat).toEqual([])
    const k826 = JSON.parse(readFileSync(join(__dirname, '..', 'veri', 'katalog-model-koruma-sinifi.json'), 'utf8')) as Record<string, unknown>
    const set = new Set([...(k826.I as string[]), ...(k826.II as string[])])
    expect([...p.keys()].filter((s) => set.has(s))).toEqual([])
  })

  it('sıcaklık: iki anahtar aynı modelde olmaz; sayılar makul; frekans çifti 50+60', () => {
    for (const a of p.values()) {
      expect('max_operating_temperature_c' in a && 'max_ambient_temp_c' in a).toBe(false)
      if ('frequency_alt_hz' in a) expect(a).toMatchObject({ frequency_hz: 50, frequency_alt_hz: 60 })
    }
    expect([...p.values()].filter((a) => 'max_operating_temperature_c' in a).length).toBeGreaterThan(150)
    expect([...p.values()].filter((a) => 'max_ambient_temp_c' in a).length).toBe(0) // CA-RM ES 8 model OPS-826 kesişimi, ayrı
  })

  it('paket denetimi: biçim ve tutarsızlık hatalarını yakalar', () => {
    const veri = veriOku()
    const sat = (a: Satir) => ({ ...veri, satirlar: { ...veri.satirlar, [ilk]: a } })
    expect(paketDenetle(sat({ yok_anahtar: 1 })).join()).toMatch(/izinli olmayan anahtar/)
    expect(paketDenetle(sat({ phase: '2' })).join()).toMatch(/phase 2/)
    expect(paketDenetle(sat({ weight_kg: 'x' })).join()).toMatch(/değeri geçersiz/)
    expect(paketDenetle(sat({ frequency_alt_hz: 60 })).join()).toMatch(/frequency_alt_hz yalnız 60/)
    expect(paketDenetle(sat({ frequency_hz: 50, frequency_alt_hz: 50 })).join()).toMatch(/frequency_alt_hz yalnız 60/)
    expect(paketDenetle(sat({ frequency_hz: 60 })).join()).toMatch(/yalnız 50/)
    expect(paketDenetle(sat({ max_operating_temperature_c: 5 })).join()).toMatch(/20-400/)
    expect(paketDenetle(sat({ max_operating_temperature_c: 80, max_ambient_temp_c: 40 })).join()).toMatch(/birlikte yazılmaz/)
    expect(paketDenetle(sat({ max_operating_temperature_c: 80 }))).toEqual([])
    expect(paketDenetle({ ...veri, satirlar: { ...veri.satirlar, 'VRT-15260': { max_operating_temperature_c: 120 } }, model: veri.model + 1 }).join()).toMatch(/Heatmaster/)
    expect(paketDenetle(sat({})).join()).toMatch(/boş yama/)
    expect(paketDenetle({ ...veri, model: veri.model + 1 }).join()).toMatch(/model sayısı/)
    expect(paketDenetle({ ...veri, is: 'ops832' }).join()).toMatch(/ops832b beklenir/)
  })

  it('sınıf kuralı: electrical_protection_class "Class I|II|III"', () => {
    const veri = veriOku()
    const sat = (a: Satir) => ({ ...veri, satirlar: { ...veri.satirlar, [ilk]: a } })
    expect(paketDenetle(sat({ electrical_protection_class: 'II' })).join()).toMatch(/Class I\|II\|III/)
    expect(paketDenetle(sat({ electrical_protection_class: 'Class II' }))).toEqual([])
    expect(paketDenetle(sat({ insulation_class: 'F' })).join()).toMatch(/izinli olmayan anahtar/)
  })

  it('hedef teknik yalnız pakettekileri ekler; gövde birebir korunur', () => {
    expect(hedefTeknik({ ...govde }, ilkYama)).toEqual({ ...govde, ...ilkYama })
  })

  describe('önceki değer kilidi', () => {
    it('yazılacak anahtarlar boşsa temiz; kısmen yazılmış (hedefte) de kabul', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, ...ilkYama } } : s)))).toEqual([])
    })
    it('model yok, taslak, teknik nesne değil ya da dolu-farklı anahtar varsa durur', () => {
      expect(kilit(canliKur().filter((s) => s.sku !== ilk)).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, durum: 'taslak' } : s))).join()).toMatch(/yayında olmalı/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: null } : s))).join()).toMatch(/teknik nesne değil/)
      const k0 = Object.keys(ilkYama)[0]
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, [k0]: 'BASKA' } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
    })
  })

  it('hedef satırlar yalnız sku ve teknik taşır; yalnız farklı olanlar yazılır; geri almada yedekteki nesne gelir', () => {
    const canli = canliKur()
    const h = hedefSatirlar(canli)
    expect(h).toHaveLength(p.size)
    expect(h.every((x) => Object.keys(x).sort().join() === 'sku,teknik')).toBe(true)
    expect(h.every((x) => (x.teknik as Satir).rated_power_w === 120)).toBe(true)
    expect(yazilacaklar(h, canli)).toHaveLength(p.size)
    expect(yazilacaklar(h, canliKur((k, s) => (k === h[0].sku ? { ...s, teknik: h[0].teknik } : s)))).toHaveLength(p.size - 1)
    expect(hedefSatirlar(canli, yedekKur() as never)[0].teknik).toEqual({ ...govde })
  })

  describe('geri alma', () => {
    it('canlı yedek ya da yedek+paket hedefiyse temiz; başka değerse hiçbiri yazılmaz', () => {
      expect(geriAlmaKilidi(canliKur(), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((_k, s) => ({ ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(s.sku as string)!) })), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, phase: 'x' } } : s)), yedekKur()).join()).toMatch(/geri alma yazılmaz/)
    })
    it('yedek bu işin yedeği olmalı', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), is: 'ops832' }, KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toMatch(/aynı değil/)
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
    it('paket dışı satır, başka kolon, kayıp satır ya da beklenmeyen teknik uyarır', () => {
      const dogru = once.map(uygula)
      expect(sonDenetim(once, dogru.map((s) => (s.id === 'baska' ? { ...s, teknik: { phase: '3' } } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(teknik\)/)
      expect(sonDenetim(once, dogru.slice(1), hedef).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, hedef).join()).toMatch(/teknik beklenen nesnede değil/)
    })
  })
})
