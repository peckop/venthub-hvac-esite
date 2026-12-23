import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, geriAlmaKilidi, hedefSatirlar, kilit, ozet, paket, paketDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-aile-sira.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const p = paket()
const kat = (kod: string): string => `kat-${kod}`
const ust = (kod: string): string => `ust-${kod}`
const kategoriKod = new Map<string, string>([...new Set([...p.values()].map((t) => t.tur).filter((x): x is string => x !== null))].map((k) => [kat(k), k]))
const ustKod = new Map<string, string>([...new Set([...p.values()].map((t) => t.ust).filter((x): x is string => x !== null))].map((k) => [ust(k), k]))
const canliKur = (degis: (kod: string, s: Satir) => Satir = (_k, s) => s): Satir[] =>
  [...p].map(([kod, t], i) => degis(kod, { id: `id${i}`, kod, durum: 'yayinda', kategori_id: kat(t.tur ?? 'bos'), ust_aile_id: t.ust ? ust(t.ust) : null, sira: 0, tur_sira: 0, ad_tr: `ad ${kod}` }))
const yedekKur = (kiraci = KIRACI) => ({ is: 'ktl225', kiraci, satirlar: [...p.keys()].map((kod) => ({ kod, sira: 0, tur_sira: 0 })) })

describe('katalog-aile-sira (KTL-225)', () => {
  it('paket: 20 tür, 88 seride tur_sira, 17 üst ailede 54 seride sira; özet ve onay numarası başlıktaki ile aynı', () => {
    const veri = veriOku()
    expect(Object.keys(veri.tur)).toHaveLength(20)
    expect([...p.values()].filter((t) => t.tur_sira !== null)).toHaveLength(88)
    expect(Object.keys(veri.izgara)).toHaveLength(17)
    expect([...p.values()].filter((t) => t.sira !== null)).toHaveLength(54)
    expect(paketDenetle(veri)).toEqual([])
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-aile-sira.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('831')
  })

  it('değerler liste sırası × 10; kanal tipi 16 seri, Lineo tür listesinde ES önce, ızgarada ana seri önce (çelişki ayrı kolonlarda)', () => {
    expect(p.get('vortice-ca-es')).toMatchObject({ tur: 'duct-fans', tur_sira: 10, ust: null, sira: null })
    expect(p.get('vortice-ca-we-d')).toMatchObject({ tur_sira: 160 })
    expect(p.get('vortice-lineo-es')).toMatchObject({ tur_sira: 80, sira: 20 })
    expect(p.get('vortice-lineo')).toMatchObject({ tur_sira: 110, sira: 10 })
    expect(p.get('vortice-jet-a')).toMatchObject({ tur: null, tur_sira: null, ust: 'vort-jet', sira: 10 })
  })

  it('paket denetimi: boş liste, tekrar, iki listede birden olan seri ve kod biçimi hatalarını yakalar', () => {
    const veri = veriOku()
    expect(paketDenetle({ tur: { ...veri.tur, 'plug-fans': [] }, izgara: veri.izgara }).join()).toMatch(/boş liste/)
    expect(paketDenetle({ tur: { ...veri.tur, 'plug-fans': ['avens-plug-fanlar', 'avens-plug-fanlar'] }, izgara: veri.izgara }).join()).toMatch(/tekrar/)
    expect(paketDenetle({ tur: { ...veri.tur, 'plug-fans': ['vortice-lineo'] }, izgara: veri.izgara }).join()).toMatch(/birden çok listede/)
    expect(paketDenetle({ tur: { ...veri.tur, 'plug-fans': ['Bozuk Kod'] }, izgara: veri.izgara }).join()).toMatch(/kod biçimi/)
  })

  describe('önceki değer kilidi', () => {
    it('hepsi 0 ise temiz; kısmen yazılmış (hedefte) de kabul', () => {
      expect(kilit(canliKur(), kategoriKod, ustKod)).toEqual([])
      expect(kilit(canliKur((k, s) => (k === 'vortice-lineo' ? { ...s, sira: 10, tur_sira: 110 } : s)), kategoriKod, ustKod)).toEqual([])
    })
    it('kolon yok (migration inmemiş), seri yok, taslak, değer değişmiş, kategori ya da üst aile farklıysa durur', () => {
      const yok = canliKur().map((s) => { const { tur_sira: _t, ...diger } = s; return diger })
      expect(kilit(yok, kategoriKod, ustKod).join()).toMatch(/MIGRATION YOK/)
      expect(kilit(canliKur().filter((s) => s.kod !== 'vortice-lineo'), kategoriKod, ustKod).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canliKur((k, s) => (k === 'vortice-lineo' ? { ...s, durum: 'taslak' } : s)), kategoriKod, ustKod).join()).toMatch(/yayında olmalı/)
      expect(kilit(canliKur((k, s) => (k === 'vortice-lineo' ? { ...s, tur_sira: 7 } : s)), kategoriKod, ustKod).join()).toMatch(/tur_sira 7.*değişmiş, yazılmaz/)
      expect(kilit(canliKur((k, s) => (k === 'vortice-lineo' ? { ...s, sira: 7 } : s)), kategoriKod, ustKod).join()).toMatch(/sira 7.*değişmiş, yazılmaz/)
      expect(kilit(canliKur((k, s) => (k === 'vortice-lineo' ? { ...s, kategori_id: 'kat-baska' } : s)), kategoriKod, ustKod).join()).toMatch(/kategori .* pakette duct-fans/)
      expect(kilit(canliKur((k, s) => (k === 'vortice-lineo' ? { ...s, ust_aile_id: null } : s)), kategoriKod, ustKod).join()).toMatch(/üst aile yok, pakette lineo/)
    })
  })

  it('hedef satırlar yalnız kod, sira ve tur_sira taşır; pakette olmayan kolon canlı değeriyle gider; geri almada yedek gelir', () => {
    const canli = canliKur()
    const h = hedefSatirlar(canli)
    expect(h).toHaveLength(p.size)
    for (const x of h) expect(Object.keys(x).sort()).toEqual(['kod', 'sira', 'tur_sira'])
    expect(h.find((x) => x.kod === 'vortice-ca-es')).toEqual({ kod: 'vortice-ca-es', sira: 0, tur_sira: 10 })
    expect(h.find((x) => x.kod === 'vortice-jet-a')).toEqual({ kod: 'vortice-jet-a', sira: 10, tur_sira: 0 })
    expect(yazilacaklar(h, canli)).toHaveLength(p.size)
    expect(yazilacaklar(h, canli.map((s, i) => ({ ...s, ...h[i] })))).toHaveLength(0)
    expect(hedefSatirlar(canli, yedekKur()).every((x) => x.sira === 0 && x.tur_sira === 0)).toBe(true)
  })

  it('geri alma kilidi: canlı yedek ya da hedef ise temiz, başka değerse durur', () => {
    const y = yedekKur()
    expect(geriAlmaKilidi(canliKur(), y)).toEqual([])
    const hedefte = canliKur((k, s) => { const t = p.get(k)!; return { ...s, sira: t.sira ?? 0, tur_sira: t.tur_sira ?? 0 } })
    expect(geriAlmaKilidi(hedefte, y)).toEqual([])
    expect(geriAlmaKilidi(canliKur((k, s) => (k === 'vortice-lineo' ? { ...s, tur_sira: 5 } : s)), y).join()).toMatch(/ne yedek ne paket hedefi/)
  })

  it('yedek denetimi: iş, kiracı, seri kümesi, kolon kümesi ve değer tipi', () => {
    expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
    expect(yedekDenetle({ ...yedekKur(), is: 'ops826' }, KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
    expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
    const eksik = yedekKur(); eksik.satirlar.pop()
    expect(yedekDenetle(eksik, KIRACI).join()).toMatch(/aynı değil/)
    const fazla = yedekKur(); (fazla.satirlar[0] as Satir).ad_tr = 'x'
    expect(yedekDenetle(fazla, KIRACI).join()).toMatch(/dışında kolon var/)
    const tip = yedekKur(); (tip.satirlar[0] as Satir).sira = '0'
    expect(yedekDenetle(tip, KIRACI).join()).toMatch(/tamsayı değil/)
  })

  it('son denetim: paket satırında yalnız sira ve tur_sira hedefe gider; başka kolon ya da paket dışı satır değişirse uyarır', () => {
    const once = [...canliKur(), { id: 'dis', kod: 'dis-seri', durum: 'yayinda', kategori_id: 'x', ust_aile_id: null, sira: 0, tur_sira: 0, ad_tr: 'D' }]
    const hedefler = hedefSatirlar(once.slice(0, -1))
    const beklenen = new Map(hedefler.map((x) => [x.kod, x]))
    const sonra = once.map((s) => ({ ...s, ...(beklenen.get(s.kod as string) ?? {}), updated_at: 'x' }))
    expect(sonDenetim(once, sonra, beklenen)).toEqual([])
    expect(sonDenetim(once, sonra.map((s, i) => (i === 0 ? { ...s, ad_tr: 'oynanmış' } : s)), beklenen).join()).toMatch(/beklenmeyen değişiklik \(ad_tr\)/)
    expect(sonDenetim(once, sonra.map((s) => (s.kod === 'dis-seri' ? { ...s, tur_sira: 9 } : s)), beklenen).join()).toMatch(/dis-seri: beklenmeyen değişiklik \(tur_sira\)/)
    expect(sonDenetim(once, sonra.map((s, i) => (i === 0 ? { ...s, tur_sira: 999 } : s)), beklenen).join()).toMatch(/tur_sira 999, beklenen/)
    expect(sonDenetim(once, sonra.slice(1), beklenen).join()).toMatch(/satır sayısı/)
  })

  describe('yazım onayı ve argümanlar', () => {
    it('kuru koşu onay istemez; yazım özet ve OPS onayı olmadan reddedilir', () => {
      expect(() => yazimOnayi({ yaz: false })).not.toThrow()
      expect(() => yazimOnayi({ yaz: true })).toThrow(/YAZIM ONAYI YOK/)
      expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'a'.repeat(64) })).toThrow(/eşleşmiyor/)
      expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': ozet() }, {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    })
    it('argüman çözümü: bayrak=değer ve bilinmeyen bayrak reddedilir', () => {
      expect(argumanlar(['--kiraci', KIRACI, '--cikti', 'c', '--yaz', '--beklenen-ozet', 'x'])).toMatchObject({ kiraci: KIRACI, cikti: 'c', yaz: true, 'beklenen-ozet': 'x' })
      expect(() => argumanlar([`--kiraci=${KIRACI}`])).toThrow(/bilinmeyen argüman/)
      expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
    })
  })
})
