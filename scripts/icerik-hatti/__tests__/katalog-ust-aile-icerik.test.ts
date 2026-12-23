import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { KOD, SERILER, argumanlar, dayanakIhlalleri, geriAlmaKilidi, hedefSatirlar, icerikIhlalleri, kilit, ozet, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-ust-aile-icerik.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const veri = veriOku()
const kopya = () => JSON.parse(JSON.stringify(veri.icerik)) as Satir & { ozet: Record<string, Satir>; sss: Satir[]; katalogModu: Satir }
const canli = (icerik: unknown = null, durum = 'yayinda'): Satir[] => [
  { id: 'a', kod: 'lineo', durum, icerik, sira: 1 },
  { id: 'b', kod: 'baska', durum: 'yayinda', icerik: null, sira: 2 },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops825', kiraci, satirlar: [{ kod: 'lineo', icerik: null }] })

describe('katalog-ust-aile-icerik (OPS-825)', () => {
  it('veri dosyası tutarlı; özet ve onay numarası başlıktaki ile aynı', () => {
    expect(veri.kod).toBe(KOD)
    expect(icerikIhlalleri(veri.icerik)).toEqual([])
    expect(dayanakIhlalleri(veri)).toEqual([])
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-ust-aile-icerik.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('825')
  })

  it('üç seri, altı soru; katalogda bulunmayan ifadeler geri girerse yakalanır', () => {
    expect(Object.keys(veri.icerik.ozet).sort()).toEqual([...SERILER].sort())
    expect(veri.icerik.sss).toHaveLength(6)
    const a = kopya()
    a.sss = a.sss.slice(1)
    expect(icerikIhlalleri(a).join()).toMatch(/sss tam 6/)
    const b = kopya()
    ;(b.iddia as { tr: string }).tr = 'Kırmızı pervane halkası ile gelir'
    expect(icerikIhlalleri(b).join()).toMatch(/geri girmiş/)
    const c = kopya()
    ;(c.kaynak as { en: string }).en = 'Vortice catalog, May 2026'
    expect(icerikIhlalleri(c).join()).toMatch(/geri girmiş/)
    const d = kopya()
    ;(d.ozet['vortice-lineo'].metin as { en: string }).en = 'Sessiz çalışır'
    expect(icerikIhlalleri(d).join()).toMatch(/Türkçe harf/)
  })

  it('sayfa aralıkları ve seri anahtarları sabit', () => {
    const a = kopya()
    ;(a.katalogModu as { sayfa: unknown }).sayfa = { lineo: [28, 30] }
    expect(icerikIhlalleri(a).join()).toMatch(/aralıkları değişmiş/)
    const b = kopya()
    b.ozet.lineo = b.ozet['vortice-lineo']
    expect(icerikIhlalleri(b).join()).toMatch(/ozet serileri/)
  })

  it('dayanak satırı eksikse uyarır', () => {
    expect(dayanakIhlalleri({ dayanak: [] }).join()).toMatch(/eksik/)
    expect(dayanakIhlalleri({ ...veri, dayanak: [...veri.dayanak.slice(1), { ifade: 'x' }] }).join()).toMatch(/dayanak satırı eksik/)
  })

  describe('önceki değer kilidi', () => {
    it('icerik boşsa ya da hedefle aynıysa temiz', () => {
      expect(kilit(canli(), veri.icerik)).toEqual([])
      expect(kilit(canli(veri.icerik), veri.icerik)).toEqual([])
    })
    it('kolon yoksa MIGRATION YOK; satır yok, taslak ya da başkasının doldurduğu değerde durur', () => {
      expect(kilit([{ id: 'a', kod: 'lineo', durum: 'yayinda' }], veri.icerik).join()).toMatch(/MIGRATION YOK/)
      expect(kilit(canli().filter((s) => s.kod !== 'lineo'), veri.icerik).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canli(null, 'taslak'), veri.icerik).join()).toMatch(/yayında olmalı/)
      expect(kilit(canli({ iddia: 'başka' }), veri.icerik).join()).toMatch(/zaten dolu ve hedef değil/)
    })
  })

  it('hedef satır yalnız kod ve icerik taşır; hedef canlıda varsa yazılmaz', () => {
    const h = hedefSatirlar(veri)
    expect(h).toHaveLength(1)
    expect(Object.keys(h[0]).sort().join()).toBe('icerik,kod')
    expect(yazilacaklar(h, canli())).toHaveLength(1)
    expect(yazilacaklar(h, canli(veri.icerik))).toHaveLength(0)
    expect(hedefSatirlar(veri, yedekKur() as never)[0].icerik).toBeNull()
  })

  describe('geri alma', () => {
    it('canlı yedek ya da hedefse temiz; başka değerse yazılmaz', () => {
      expect(geriAlmaKilidi(canli(), yedekKur(), veri.icerik)).toEqual([])
      expect(geriAlmaKilidi(canli(veri.icerik), yedekKur(), veri.icerik)).toEqual([])
      expect(geriAlmaKilidi(canli({ elle: 1 }), yedekKur(), veri.icerik).join()).toMatch(/geri alma yazılmaz/)
    })
    it('yedek bu işin yedeği olmalı ve önceki değer boş olmalı', () => {
      expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
      expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: [{ kod: 'lineo', icerik: null, durum: 'x' }] }, KIRACI).join()).toMatch(/yalnız/)
      expect(yedekDenetle({ ...yedekKur(), satirlar: [{ kod: 'lineo', icerik: { a: 1 } }] }, KIRACI).join()).toMatch(/boş \(null\)/)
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
    const once = canli()
    it('yalnız lineo.icerik değiştiyse temiz', () => {
      const sonra: Satir[] = once.map((s) => (s.kod === 'lineo' ? { ...s, icerik: veri.icerik, updated_at: 't' } : s))
      expect(sonDenetim(once, sonra, veri.icerik)).toEqual([])
    })
    it('başka satır ya da kolon değiştiyse, satır kaybolduysa ya da değer beklenen değilse uyarır', () => {
      const dogru: Satir[] = once.map((s) => (s.kod === 'lineo' ? { ...s, icerik: veri.icerik } : s))
      expect(sonDenetim(once, dogru.map((s) => (s.kod === 'baska' ? { ...s, icerik: { z: 1 } } : s)), veri.icerik).join()).toMatch(/baska: beklenmeyen değişiklik \(icerik\)/)
      expect(sonDenetim(once, dogru.map((s) => (s.kod === 'lineo' ? { ...s, sira: 9 } : s)), veri.icerik).join()).toMatch(/lineo: beklenmeyen değişiklik \(sira\)/)
      expect(sonDenetim(once, dogru.slice(1), veri.icerik).join()).toMatch(/satır sayısı/)
      expect(sonDenetim(once, once, veri.icerik).join()).toMatch(/icerik beklenen değerde değil/)
    })
  })
})
