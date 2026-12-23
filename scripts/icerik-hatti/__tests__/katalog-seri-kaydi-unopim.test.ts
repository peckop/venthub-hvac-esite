import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, jsonEsit, raporDenetle, sonDenetim, yazimOnayi, yedekGeriAlmayaUygun } from '../katalog-seri-kaydi-unopim.mjs'
import { hangisiAyir, ozetAyir, paketOzeti, seriKaydiKur, seriKaydiPlani } from '../katalog-seri-kaydi-unopim-kurallar.mjs'

type Cift = { tr: string; en: string }
type Kayit = { kaynak: Cift; kisaAd?: Cift; ozet: { b: Cift; d: Cift }[]; hangisi: { ad: Cift; ne: Cift }[] }
type Fixture = Record<string, { kisaAd: { tr: string | null; en: string | null }; unopim: { tr: { short: string; desc: string }; en: { short: string; desc: string } }; canli: Pick<Kayit, 'kaynak' | 'ozet' | 'hangisi'> }>

// Canlıdaki DOLU iki seri kaydı (circular, Lineo Quiet) ve UnoPIM'deki metinleri (23 Aralık 2026 dökümü); kaynakSayfa alanı çıkarılmış.
const F = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'seri-kaydi-dolu-iki-kayit.json'), 'utf8')) as Fixture
const kur = (k: string) => {
  const f = F[k]!
  const r = seriKaydiKur(f.unopim.tr, f.unopim.en, f.kisaAd)
  if ('hata' in r) throw new Error(r.hata)
  return r.kayit as Kayit
}
const sirali = (v: unknown): unknown => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, sirali((v as Record<string, unknown>)[x])])) : v)

describe('dönüşüm dolu iki canlı kayda karşı sınanır (KTL-251)', () => {
  it('vort-commercial-in-line-circular: ozet, hangisi ve kaynak canlı kayıtla BİREBİR (yalnız sayfa atfı farkı)', () => {
    const k = kur('vortice-vort-commercial-in-line-circular')
    const c = F['vortice-vort-commercial-in-line-circular']!.canli
    expect(sirali(k.ozet)).toEqual(sirali(c.ozet))
    expect(sirali(k.hangisi)).toEqual(sirali(c.hangisi))
    expect(sirali(k.kaynak)).toEqual(sirali(c.kaynak))
    expect(k.hangisi).toHaveLength(3)
    expect(k.ozet.some((o) => o.d.tr.startsWith('Ø100'))).toBe(true)
  })
  it('lineo-quiet: ozet ve kaynak birebir; hangisi canlıdakinin alt kümesi (EC/Quiet ES bölümü UnoPIM metninde yok)', () => {
    const k = kur('vortice-lineo-quiet')
    const c = F['vortice-lineo-quiet']!.canli
    expect(sirali(k.ozet)).toEqual(sirali(c.ozet))
    expect(sirali(k.kaynak)).toEqual(sirali(c.kaynak))
    expect(k.kisaAd).toEqual({ tr: 'Lineo Quiet', en: 'Lineo Quiet' })
    expect(k.hangisi.map((h) => h.ad.tr)).toEqual(['AC motor (Quiet)', 'Zamanlayıcılı AC (Quiet T)'])
    // Canlı kayıtta iki ayrıntı var: bölümlere elle eklenmiş `filtre` alanı ve bir EN cümlesinin yeniden kelimelenmesi; TR ad ve TR metin aynıdır.
    for (const h of k.hangisi) {
      const canli = c.hangisi.find((x) => x.ad.tr === h.ad.tr)
      expect(canli).toBeDefined()
      expect(canli!.ad).toEqual(h.ad)
      expect(canli!.ne.tr).toBe(h.ne.tr)
    }
  })
  it('sayfa atfı hiçbir alana girmez; "Model: 12 kod" gibi madde olduğu gibi kalır', () => {
    const k = kur('vortice-vort-commercial-in-line-circular')
    expect(JSON.stringify(k)).not.toMatch(/\((?:s|p)\.\s*\d/)
    expect(ozetAyir('<ul><li>Model: 12 kod</li></ul>')).toEqual({ ozet: [{ b: 'Model', d: '12 kod' }] })
  })
})

describe('ayrıştırıcılar tahmin etmez (KTL-251)', () => {
  it('ozetAyir: ilk ": " ayırır; ayrılamayan madde ve ul olmayan metin HATA', () => {
    expect(ozetAyir('<ul><li>Ses: 30,8 – 52,4 dB(A) · 3 m: orta</li></ul>')).toEqual({ ozet: [{ b: 'Ses', d: '30,8 – 52,4 dB(A) · 3 m: orta' }] })
    expect(ozetAyir('<ul><li>iki nokta yok</li></ul>')).toHaveProperty('hata')
    expect(ozetAyir('<p>düz</p>')).toHaveProperty('hata')
    expect(ozetAyir('')).toEqual({ hata: 'bos' })
  })
  it('hangisiAyir: h3+p çifti; başlıksız gövde, gövdesiz başlık ve blok dışı içerik HATA; Kaynak paragrafı ayrılır', () => {
    expect(hangisiAyir('<h3>A</h3><p>gövde bir (s.5).</p><p><em>Kaynak: X (1)</em></p>')).toEqual({ hangisi: [{ ad: 'A', ne: 'gövde bir.' }], kaynak: 'Kaynak: X (1)' })
    expect(hangisiAyir('<p>başlıksız</p>')).toHaveProperty('hata')
    expect(hangisiAyir('<h3>A</h3><h3>B</h3><p>x</p>')).toHaveProperty('hata')
    expect(hangisiAyir('<h3>A</h3>')).toHaveProperty('hata')
    expect(hangisiAyir('serbest <h3>A</h3><p>x</p>')).toHaveProperty('hata')
  })
  it('TR ve EN aynı sırada eşleşmeli: madde sayısı farklıysa HATA', () => {
    const f = F['vortice-vort-commercial-in-line-circular']!
    const bozuk = { short: f.unopim.en.short.replace(/<li>[^<]*<\/li>/, ''), desc: f.unopim.en.desc }
    expect(seriKaydiKur(f.unopim.tr, bozuk, f.kisaAd)).toHaveProperty('hata')
  })
  it('kisaAd yalnız aile kısa adı iki dilde de doluysa yazılır; kaynak satırı yoksa HATA', () => {
    const f = F['vortice-vort-commercial-in-line-circular']!
    const r = seriKaydiKur(f.unopim.tr, f.unopim.en, { tr: null, en: null }) as { kayit: Kayit }
    expect('kisaAd' in r.kayit).toBe(false)
    expect(seriKaydiKur({ short: f.unopim.tr.short, desc: '<h3>A</h3><p>b</p>' }, { short: f.unopim.en.short, desc: '<h3>A</h3><p>b</p>' }, f.kisaAd)).toEqual({ hata: 'kaynak satiri yok' })
  })
})

describe('seriKaydiPlani (KTL-251)', () => {
  const f = F['vortice-vort-commercial-in-line-circular']!
  const U = (s: string, d: string, es: string, ed: string) => ({ channel_locale_specific: { default: { tr_TR: { short_description: s, description: d }, en_US: { short_description: es, description: ed } } } })
  const tek = U(f.unopim.tr.short, f.unopim.tr.desc, f.unopim.en.short, f.unopim.en.desc)
  const baska = U(f.unopim.tr.short.replace('340', '341'), f.unopim.tr.desc, f.unopim.en.short, f.unopim.en.desc)
  const unopim = new Map<string, unknown>([['A1', tek], ['A2', tek], ['B1', tek], ['B2', baska], ['D1', tek]])
  const aile = (kod: string, seri_kaydi: unknown = null, durum = 'yayinda') => ({ kod, id: `id-${kod}`, seri_kaydi, kisa_ad_tr: null, kisa_ad_en: null, durum })
  const uyeler = new Map([['id-a', ['A1', 'A2']], ['id-b', ['B1', 'B2']], ['id-c', ['C1']], ['id-d', ['D1']], ['id-e', ['A1']], ['id-x', ['A1']]])
  const p = seriKaydiPlani([aile('a'), aile('b'), aile('c'), aile('d', { ozet: [] }), aile('e', {}), aile('x', null, 'taslak')], uyeler, unopim as Map<string, never>)

  it('tek metinli boş seri yazılır; çok metinli ve metinsiz ayrı liste; dolu kayda dokunulmaz; taslak atlanır', () => {
    expect(p.hedef.map((x: { kod: string }) => x.kod)).toEqual(['a', 'e'])
    expect(p.hedef[0]).toMatchObject({ uyeSayisi: 2, skuSayisi: 2 })
    expect(p.cokMetinli.map((x: { kod: string }) => x.kod)).toEqual(['b'])
    expect(p.yok).toEqual([{ kod: 'c' }])
    expect(p.dolu).toEqual(['d'])
  })
  it('paketOzeti sıradan bağımsız, anahtar sırasından bağımsız ve dökümün sha256\'sına bağlı', () => {
    const h = p.hedef as { kod: string; seri_kaydi: unknown }[]
    expect(paketOzeti(h, 'd1')).toBe(paketOzeti([...h].reverse(), 'd1'))
    expect(paketOzeti(h, 'd1')).not.toBe(paketOzeti(h, 'd2'))
    expect(paketOzeti(h, 'd1')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('koşucu kapıları (KTL-251)', () => {
  it('argümanlar: bilinmeyen bayrak ve değersiz bayrak durur', () => {
    expect(argumanlar(['--kiraci', 'k', '--yaz'])).toEqual({ yaz: true, kiraci: 'k' })
    expect(() => argumanlar(['--bilinmeyen', 'x'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
  })
  it('yazım bayrağı olmadan onay istenmez; yazımda --beklenen-ozet olmadan ya da yanlışsa REDDEDİLİR', () => {
    expect(() => yazimOnayi({ yaz: false }, 'o', 'd')).not.toThrow()
    const bos = {} as NodeJS.ProcessEnv
    expect(() => yazimOnayi({ yaz: true }, 'o', 'd', bos)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'yanlis' }, 'o', 'd', bos)).toThrow(/eşleşmiyor/)
  })
  it('raporDenetle: ekleme, silme, hedef dışı kolon ve sayı farkı reddedilir', () => {
    const temiz = { ok: true, ozet: { toplam: 2, ekle: 0, guncelle: 2, degismez: 0, hata: 0, sil: 0 }, satirlar: [{ sira: 1, hatalar: [], fark: { seri_kaydi: {} } }] }
    expect(raporDenetle(temiz, 2)).toEqual([])
    expect(raporDenetle(temiz, 3)).toHaveLength(1)
    expect(raporDenetle({ ...temiz, ozet: { ...temiz.ozet, ekle: 1 } }, 2)).toHaveLength(1)
    expect(raporDenetle({ ...temiz, satirlar: [{ sira: 1, hatalar: [], fark: { ad_tr: {} } }] }, 2)[0]).toMatch(/hedef dışı kolon/)
  })
  it('sonDenetim: hedef dışı kolon değişirse ve satır eksilirse yakalar; jsonb anahtar sırası fark değildir', () => {
    const once = [{ id: '1', kod: 'a', seri_kaydi: null, ad_tr: 'A', updated_at: 't0' }]
    const hedef = [{ kod: 'a', seri_kaydi: { b: 1, a: 2 } }]
    expect(sonDenetim(once, [{ ...once[0]!, seri_kaydi: { a: 2, b: 1 }, updated_at: 't1' }], hedef)).toEqual([])
    expect(sonDenetim(once, [{ ...once[0]!, seri_kaydi: { a: 2, b: 1 }, ad_tr: 'B' }], hedef)).toEqual(['a: beklenmeyen değişiklik (ad_tr)'])
    expect(sonDenetim(once, [], hedef)).toHaveLength(2)
    expect(jsonEsit({ x: [1, { b: 1, a: 2 }] }, { x: [1, { a: 2, b: 1 }] })).toBe(true)
  })
  it('geri alma yedeği (ortak kurallar): özet üçlüsü, yazılan paket özeti, onaylı kod, boş eski değer; başka paketin ya da elle değiştirilmiş yedek reddedilir', () => {
    const kayit = { kaynak: { tr: 'Kaynak: x', en: 'Source: x' }, ozet: [], hangisi: [] }
    const yazilan = [{ kod: 'a', seri_kaydi: kayit }]
    const dokum = 'd'.repeat(64)
    const ozet = paketOzeti(yazilan, dokum)
    const betik = join(mkdtempSync(join(tmpdir(), 'sk-')), 'b.mjs')
    writeFileSync(betik, ` * OPS-ONAY-MANIFEST-SHA256: ${ozet}\n`)
    const yedek = () => ({ is: 'seri-kaydi', kiraci: 'k', ozet, dokumSha: dokum, yazilan: JSON.parse(JSON.stringify(yazilan)), satirlar: [{ kod: 'a', seri_kaydi: null as unknown }] })
    expect(yedekGeriAlmayaUygun(yedek(), 'k', ozet, betik)).toEqual([])
    expect(yedekGeriAlmayaUygun(yedek(), 'k', undefined, betik).join()).toMatch(/--beklenen-ozet verilmemiş/)
    expect(yedekGeriAlmayaUygun(yedek(), 'k', 'e'.repeat(64), betik).join()).toMatch(/eşleşmiyor/)
    expect(yedekGeriAlmayaUygun({ ...yedek(), ozet: undefined }, 'k', ozet, betik).join()).toMatch(/özeti yok/)
    expect(yedekGeriAlmayaUygun({ ...yedek(), satirlar: [{ kod: 'b', seri_kaydi: null }] }, 'k', ozet, betik).join()).toMatch(/onaylı pakette yok/)
    expect(yedekGeriAlmayaUygun({ ...yedek(), satirlar: [{ kod: 'a', seri_kaydi: { dolu: 1 } }] }, 'k', ozet, betik).join()).toMatch(/eski değer boş değil/)
    const oynanmis = yedek()
    oynanmis.yazilan[0]!.seri_kaydi.kaynak.tr = 'Kaynak: elle'
    expect(yedekGeriAlmayaUygun(oynanmis, 'k', ozet, betik).join()).toMatch(/yedek değiştirilmiş/)
    expect(yedekGeriAlmayaUygun(yedek(), 'baska', ozet, betik).join()).toMatch(/kiracı/)
  })
})
