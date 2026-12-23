import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ANAHTARLAR, argumanlar, geriAlmaKilidi, hedefSatirlar, hedefTeknik, kilit, ozet, paket, paketDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-teknik-degerler.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const p = paket()
const govde = { max_delivery_m3h: 120, insulation_class_x: 'korunur' }
/** Canlıyı kurar: her paket modelinde yazılacak anahtarlar boş, gövde dolu. */
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...[...p.keys()].map((sku, i) => degis(sku, { id: `id${i}`, sku, durum: 'yayinda', ad_tr: `ad ${sku}`, teknik: { ...govde } })),
  { id: 'baska', sku: 'VRT-00000', durum: 'yayinda', ad_tr: 'B', teknik: { phase: '1' } },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops832', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, teknik: { ...govde } })) })
const ilk = [...p.keys()][0]
const ilkYama = p.get(ilk)!

describe('katalog-teknik-degerler (OPS-832, KTL-231 dalga 1)', () => {
  it('paket iç tutarlı; özet ve onay numarası başlıktaki ile aynı; yalnız izinli anahtarlar', () => {
    const veri = veriOku()
    expect(p.size).toBe(veri.model)
    expect(p.size).toBeGreaterThan(700)
    expect(paketDenetle(veri)).toEqual([])
    const anahtarlar = new Set([...p.values()].flatMap((a) => Object.keys(a)))
    for (const k of anahtarlar) expect(ANAHTARLAR, k).toContain(k)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-teknik-degerler.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('832')
  })

  it('kaynak ifadesi: her değerin dosya+sayfa+alıntısı var ve değer alıntıda geçiyor (elle okuma kapısı)', () => {
    const kay = (JSON.parse(readFileSync(join(__dirname, '..', 'veri', 'katalog-teknik-degerler-kaynak.json'), 'utf8')) as { kaynak: Record<string, Record<string, { kaynak: string; alinti: string }>> }).kaynak
    const sayi = (v: unknown) => String(v).replace(/\./g, '[.,]')
    const var_ = (q: string, v: unknown) => new RegExp(`(^|[^\\d.,])${sayi(v)}0?(?![\\d])`).test(q.replace(/(\d),(\d)/g, '$1.$2').replace(/\./g, '.')) || new RegExp(`(^|[^\\d])${sayi(v)}0?(?![\\d])`).test(q)
    const hatalar: string[] = []
    for (const [sku, a] of p) {
      expect(Object.keys(kay[sku] ?? {}).sort(), sku).toEqual(Object.keys(a).sort())
      for (const [k, v] of Object.entries(a)) {
        const { kaynak, alinti } = kay[sku][k]
        const q = alinti.replace(/\s+/g, ' ')
        let ok: boolean
        if (!/\.pdf s\.\d+$/.test(kaynak) || q.length < 8) { hatalar.push(`${sku} ${k}: kaynak/alıntı biçimi`); continue }
        switch (k) {
          case 'phase': ok = v === '1' ? /monofase|single[- ]phase|mono[- ]?phase|tek faz|\b1\s*~|1\s*ph\b/i.test(q) : /trifase|three[- ]phase|3[- ]phase|üç faz|\b3\s*~|3\s*ph\b/i.test(q); break
          case 'ip_rating': ok = new RegExp(`IP\\s?${String(v).replace(/^IP\s?/, '')}`, 'i').test(q); break
          case 'electrical_protection_class': ok = new RegExp(`(class|classe|sınıf|klasse|isolation)[^.]{0,40}?\\b${String(v).split(' ')[1]}\\b`, 'i').test(q); break
          case 'frequency_hz': ok = /50\s*Hz|V\s*~\s*50|50\s*\/\s*60/i.test(q); break
          case 'motor_poles': ok = new RegExp(`(^|[^\\d.,])${v}(?![\\d.,])`).test(q) || /pole|poli|kutup/i.test(q); break
          case 'permissible_motor_power_w': ok = var_(q, Number(v) / 1000) || var_(q, v); break
          default: ok = var_(q, v)
        }
        if (!ok) hatalar.push(`${sku} ${k}=${v}: değer alıntıda yok (${q.slice(0, 80)})`)
        // satır değerlerinde alıntı modelin kodunu da taşır
        if (['absorbed_current_a', 'weight_kg', 'diameter_mm', 'blade_diameter_mm', 'permissible_motor_power_w', 'motor_poles'].includes(k) && !q.toUpperCase().includes(sku.slice(4))) hatalar.push(`${sku} ${k}: alıntıda model kodu yok`)
      }
    }
    expect(hatalar.slice(0, 20)).toEqual([])
  })

  it('akım kuralı: absorbed_current_a modelin voltage_v gerilimindeki akımdır (iki gerilimli satırda ikinci değer)', () => {
    expect(p.get('AVE-30100')).toMatchObject({ absorbed_current_a: 0.71, voltage_v: 400 })
    expect(p.get('SEA-51151000')).toMatchObject({ absorbed_current_a: 0.7 })
    expect(p.get('AVE-30101')).toMatchObject({ absorbed_current_a: 0.55 })
    // voltage_v'si paketten de canlıdan da gelmeyen modelde akım yazılmaz
    for (const s of ['VRT-40356', 'VRT-40556', 'VRT-40756']) expect(p.get(s) ?? {}).not.toHaveProperty('absorbed_current_a')
  })

  it('besleme kuralı: aralık min/max, tek sayı voltage_v, Δ/Y çifti 400+230; 50/60 Hz yazılmaz; VRT-41228..41231 pakette yok', () => {
    expect(p.get('VRT-42207')).toMatchObject({ min_voltage_v: 220, max_voltage_v: 240, phase: '1', frequency_hz: 50 })
    expect(p.get('VRT-42100')).toMatchObject({ voltage_v: 230, phase: '1', frequency_hz: 50 })
    expect(p.get('VRT-42106')).toMatchObject({ voltage_v: 400, voltage_alt_v: 230, phase: '3', frequency_hz: 50 })
    expect(p.get('VRT-41220')).toMatchObject({ min_voltage_v: 220, max_voltage_v: 240, phase: '1' })
    expect(p.get('VRT-41220')).not.toHaveProperty('frequency_hz')
    for (const s of ['VRT-41228', 'VRT-41229', 'VRT-41230', 'VRT-41231']) expect(p.has(s), s).toBe(false)
    // canlıda dolu olan dar değerli 16 modelden biri (A-E 42259): besleme anahtarı pakette yok
    expect(p.get('VRT-42259') ?? {}).not.toHaveProperty('voltage_v')
  })

  it('paket denetimi: biçim, aralık ve tutarsızlık hatalarını yakalar', () => {
    const veri = veriOku()
    const sat = (a: Satir) => ({ ...veri, satirlar: { ...veri.satirlar, [ilk]: a } })
    expect(paketDenetle(sat({ yok_anahtar: 1 })).join()).toMatch(/izinli olmayan anahtar/)
    expect(paketDenetle(sat({ phase: '2' })).join()).toMatch(/phase 2/)
    expect(paketDenetle(sat({ weight_kg: 'x' })).join()).toMatch(/değeri geçersiz/)
    expect(paketDenetle(sat({ min_voltage_v: 220 })).join()).toMatch(/birlikte olmalı/)
    expect(paketDenetle(sat({ min_voltage_v: 240, max_voltage_v: 220 })).join()).toMatch(/küçük olmalı/)
    expect(paketDenetle(sat({ voltage_v: 230, min_voltage_v: 220, max_voltage_v: 240 })).join()).toMatch(/birlikte yazılmaz/)
    expect(paketDenetle(sat({ voltage_alt_v: 230 })).join()).toMatch(/tek başına/)
    expect(paketDenetle(sat({ frequency_hz: 60 })).join()).toMatch(/yalnız 50/)
    expect(paketDenetle(sat({})).join()).toMatch(/boş yama/)
    expect(paketDenetle({ ...veri, model: veri.model + 1 }).join()).toMatch(/model sayısı/)
  })

  it('sınıf kuralı: Roma rakamı electrical_protection_class, insulation_class yalnız harf; "Class" ile başlayan insulation_class reddedilir', () => {
    const veri = veriOku()
    const sat = (a: Satir) => ({ ...veri, satirlar: { ...veri.satirlar, [ilk]: a } })
    expect(paketDenetle(sat({ insulation_class: 'Class II' })).join()).toMatch(/yalnız ısıl sınıf harfi/)
    expect(paketDenetle(sat({ insulation_class: 'II' })).join()).toMatch(/yalnız ısıl sınıf harfi/)
    expect(paketDenetle(sat({ insulation_class: 'F' }))).toEqual([])
    expect(paketDenetle(sat({ electrical_protection_class: 'II' })).join()).toMatch(/Class I\|II\|III/)
    expect(paketDenetle(sat({ electrical_protection_class: 'Class II' }))).toEqual([])
    for (const a of p.values()) if ('insulation_class' in a) expect(a.insulation_class).toMatch(/^[B-H]$/)
    expect([...p.values()].filter((a) => 'electrical_protection_class' in a).length).toBeGreaterThan(100)
  })

  it('pervane çapı: 100 mm altı değer reddedilir ve pakette yok (inç/cm/model numarası karışıklığı)', () => {
    const veri = veriOku()
    expect(paketDenetle({ ...veri, satirlar: { ...veri.satirlar, [ilk]: { blade_diameter_mm: 45 } } }).join()).toMatch(/< 100/)
    for (const a of p.values()) if ('blade_diameter_mm' in a) expect(a.blade_diameter_mm).toBeGreaterThanOrEqual(100)
    for (const s of ['VRT-30134', 'VRT-30138']) expect(p.get(s) ?? {}).not.toHaveProperty('blade_diameter_mm')
  })

  it('OPS-826 kesişimi yok: 82 modelin hiçbiri bu pakette değil (iki paket hangi sırayla yazılırsa yazılsın kilit düşmez)', () => {
    const k826 = JSON.parse(readFileSync(join(__dirname, '..', 'veri', 'katalog-model-koruma-sinifi.json'), 'utf8')) as Record<string, unknown>
    const set = new Set([...(k826.I as string[]), ...(k826.II as string[])])
    expect(set.size).toBe(82)
    expect([...p.keys()].filter((s) => set.has(s))).toEqual([])
  })

  it('hedef teknik yalnız pakettekileri ekler; gövde birebir korunur', () => {
    expect(hedefTeknik({ ...govde }, ilkYama)).toEqual({ ...govde, ...ilkYama })
  })

  describe('önceki değer kilidi', () => {
    it('yazılacak anahtarlar boşsa temiz; kısmen yazılmış (hedefte) de kabul', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, ...ilkYama } } : s)))).toEqual([])
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...govde, [Object.keys(ilkYama)[0]]: ilkYama[Object.keys(ilkYama)[0]] } } : s)))).toEqual([])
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
    expect(h.every((x) => (x.teknik as Satir).max_delivery_m3h === 120)).toBe(true)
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
    it('yedek bu işin yedeği olmalı; yazılacak anahtarlar yedekte boş', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toMatch(/aynı değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { ...s, ad_tr: 'x' } : s)) }, KIRACI).join()).toMatch(/dışında kolon/)
      const k0 = Object.keys(ilkYama)[0]
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.map((s, i) => (i === 0 ? { sku: s.sku, teknik: { [k0]: 'BASKA' } } : s)) }, KIRACI).join()).toMatch(/önceki durumda değil/)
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
      expect(sonDenetim(once, dogru.map((s, i) => (i === 0 ? { ...s, ad_tr: 'z' } : s)), hedef).join()).toMatch(/beklenmeyen değişiklik \(ad_tr\)/)
      expect(sonDenetim(once, dogru.slice(1), hedef).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, hedef).join()).toMatch(/teknik beklenen nesnede değil/)
    })
  })
})
