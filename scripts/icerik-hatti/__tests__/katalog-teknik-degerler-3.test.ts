import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ANAHTARLAR, argumanlar, geriAlmaKilidi, hedefSatirlar, hedefTeknik, kilit, ozet, paket, paketDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-teknik-degerler-3.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const p = paket()
const govde = { rated_power_w: 120, korunur: 'evet' }
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...[...p.keys()].map((sku, i) => degis(sku, { id: `id${i}`, sku, durum: 'yayinda', ad_tr: `ad ${sku}`, teknik: { ...govde } })),
  { id: 'baska', sku: 'VRT-00000', durum: 'yayinda', ad_tr: 'B', teknik: { phase: '1' } },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops832e', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, teknik: { ...govde } })) })
const ilk = [...p.keys()][0]
const ilkYama = p.get(ilk)!

describe('katalog-teknik-degerler-3 (OPS-832, KTL-233 üçüncü paket)', () => {
  it('paket iç tutarlı; özet ve onay numarası başlıktaki ile aynı; yalnız izinli anahtarlar', () => {
    const veri = veriOku()
    expect(p.size).toBe(veri.model)
    expect(paketDenetle(veri)).toEqual([])
    for (const k of new Set([...p.values()].flatMap((a) => Object.keys(a)))) expect(ANAHTARLAR, k).toContain(k)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-teknik-degerler-3.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('835')
  })

  it('50/60 Hz çifti birlikte: frequency_alt_hz 60 yalnız frequency_hz 50 ile; ortam sıcaklığı yalnız CA-RM ES', () => {
    for (const a of p.values()) {
      if ('frequency_alt_hz' in a) expect(a).toMatchObject({ frequency_hz: 50, frequency_alt_hz: 60 })
    }
    const veri = veriOku()
    const sat = (a: Satir) => ({ ...veri, satirlar: { ...veri.satirlar, [ilk]: a } })
    expect(paketDenetle(sat({ frequency_alt_hz: 60 })).join()).toMatch(/frequency_alt_hz yalnız 60/)
    expect(paketDenetle(sat({ sec_kwh_m2_yil: -5.5 }))).toEqual([])
    expect(paketDenetle(sat({ sec_kwh_m2_yil: 0 })).join()).toMatch(/değeri geçersiz/)
    expect(paketDenetle(sat({ mounting_height_text: '2,3 / 4' }))).toEqual([])
    expect(paketDenetle(sat({ mounting_height_text: 4 })).join()).toMatch(/değeri geçersiz/)
    expect(paketDenetle(sat({ yok_anahtar: 1 })).join()).toMatch(/izinli olmayan anahtar/)
    expect(paketDenetle({ ...veri, is: 'ops832' }).join()).toMatch(/ops832e beklenir/)
  })

  it('kaynak ifadesi: her değerin dosya+sayfa+alıntısı var ve değer alıntıda geçiyor', () => {
    const kay = (JSON.parse(readFileSync(join(__dirname, '..', 'veri', 'katalog-teknik-degerler-3-kaynak.json'), 'utf8')) as { kaynak: Record<string, Record<string, { kaynak: string; alinti: string }>> }).kaynak
    const norm = (q: string) => q.replace(/\s+/g, ' ').replace(/[−–]\s?(?=\d)/g, '-').replace(/(\d),(\d)/g, '$1.$2')
    const hatalar: string[] = []
    for (const [sku, a] of p) {
      expect(Object.keys(kay[sku] ?? {}).sort(), sku).toEqual(Object.keys(a).sort())
      for (const [k, v] of Object.entries(a)) {
        const { kaynak, alinti } = kay[sku][k]
        const q = norm(alinti)
        if (!/\.pdf s\.\d+$/.test(kaynak) || q.length < 8) { hatalar.push(`${sku} ${k}: kaynak/alıntı biçimi`); continue }
        let ok: boolean
        if (k === 'frequency_alt_hz') ok = /50\s*\/\s*60|50\s*-\s*60/.test(q)
        else if (k === 'frequency_hz') ok = /50\s*Hz|V\s*~\s*50|50\s*\/\s*60|~\s*50/i.test(q)
        else if (k === 'phase') ok = /^\[görsel okuma/.test(q) && (v === '3' ? /400|PHASE/i.test(q) : /230/.test(q) && /single-phase/i.test(q))
        else if (k === 'max_delivery_m3h') ok = /^\[görsel okuma/.test(q) && (q.includes(String(v)) || q.includes(`${Math.floor(Number(v) / 1000)}.${String(Number(v) % 1000).padStart(3, '0')}`))
        else if (k === 'mounting_height_text') ok = q.includes(norm(String(v)))
        else if (k === 'motor_life_h') ok = new RegExp(String(v).replace(/(\d)(\d{3})$/, '$1[.,\\s]?$2')).test(q)
        else ok = new RegExp(`(^|[^\\d.])${String(v).replace('.', '\\.')}0?(?![\\d])`).test(q)
        if (!ok) hatalar.push(`${sku} ${k}=${v}: değer alıntıda yok (${q.slice(0, 80)})`)
      }
    }
    expect(hatalar.slice(0, 20)).toEqual([])
  })

  it('hedef teknik yalnız pakettekileri ekler; gövde birebir korunur', () => {
    expect(hedefTeknik({ ...govde }, ilkYama)).toEqual({ ...govde, ...ilkYama })
  })

  describe('önceki değer kilidi', () => {
    it('boşsa temiz; kısmen yazılmış da kabul', () => {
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

  it('hedef satırlar yalnız sku ve teknik taşır; yalnız farklı olanlar yazılır', () => {
    const canli = canliKur()
    const h = hedefSatirlar(canli)
    expect(h).toHaveLength(p.size)
    expect(h.every((x) => Object.keys(x).sort().join() === 'sku,teknik')).toBe(true)
    expect(yazilacaklar(h, canli)).toHaveLength(p.size)
    expect(yazilacaklar(h, canliKur((k, s) => (k === h[0].sku ? { ...s, teknik: h[0].teknik } : s)))).toHaveLength(p.size - 1)
    expect(hedefSatirlar(canli, yedekKur() as never)[0].teknik).toEqual({ ...govde })
  })

  describe('geri alma', () => {
    it('canlı yedek ya da yedek+paket hedefiyse temiz; başka değerse yazılmaz', () => {
      expect(geriAlmaKilidi(canliKur(), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((_k, s) => ({ ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(s.sku as string)!) })), yedekKur())).toEqual([])
      expect(geriAlmaKilidi(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, phase: 'x' } } : s)), yedekKur()).join()).toMatch(/geri alma yazılmaz/)
    })
    it('yedek bu işin yedeği olmalı', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), is: 'ops832b' }, KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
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
    it('paket dışı satır, kayıp satır ya da beklenmeyen teknik uyarır', () => {
      const dogru = once.map(uygula)
      expect(sonDenetim(once, dogru.map((s) => (s.id === 'baska' ? { ...s, teknik: { phase: '3' } } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(teknik\)/)
      expect(sonDenetim(once, dogru.slice(1), hedef).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, hedef).join()).toMatch(/teknik beklenen nesnede değil/)
    })
  })
})
