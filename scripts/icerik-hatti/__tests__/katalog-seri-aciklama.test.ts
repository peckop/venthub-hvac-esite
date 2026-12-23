import { describe, expect, it } from 'vitest'
import { argumanlar, raporDenetle, sonDenetim, yazimOnayi } from '../katalog-seri-aciklama.mjs'
import { htmlMetne, paketOzeti, seriAciklamaPlani, seriMetniUnopim } from '../katalog-seri-aciklama-kurallar.mjs'

const U = (tr: string, en: string) => ({ channel_locale_specific: { default: { tr_TR: { description: tr }, en_US: { description: en } } } })
const HTML_TR = '<h3>AB uyumlu · ErP 2018</h3><p>CA 100 V0 D (16008), 125 (16018): 3 hızlı (s.37).</p><h3>Yalnız AB dışı pazar</h3><p>CA 100 V0 D* (16034): 2 hızlı (s.37, 38).</p><p><em>Kaynak: Vortice Commercial (191875)</em></p>'
const HTML_EN = '<h3>EU compliant · ErP 2018</h3><p>CA 100 V0 D (16008), 125 (16018): 3-speed (p.37).</p><p><em>Source: Vortice Commercial (191875)</em></p>'

describe('htmlMetne (KTL-251)', () => {
  it('başlık "Başlık: gövde" olur, sayfa atfı ve Kaynak satırı metne girmez, kaynak ayrı döner', () => {
    const r = htmlMetne(HTML_TR)
    expect(r).toEqual({
      metin: 'AB uyumlu · ErP 2018: CA 100 V0 D (16008), 125 (16018): 3 hızlı. Yalnız AB dışı pazar: CA 100 V0 D* (16034): 2 hızlı.',
      kaynak: 'Vortice Commercial (191875)',
    })
    expect(htmlMetne(HTML_EN)).toMatchObject({ metin: 'EU compliant · ErP 2018: CA 100 V0 D (16008), 125 (16018): 3-speed.', kaynak: 'Vortice Commercial (191875)' })
  })
  it('varlıklar çözülür; bilinmeyen etiket, blok dışı içerik, boş ve kısa metin hata verir (yazılmaz)', () => {
    expect(htmlMetne('<p>Ağırlık 1,5 kg &amp; sessiz çalışma, kanal bağlantılı (s.58).</p>')).toEqual({ metin: 'Ağırlık 1,5 kg & sessiz çalışma, kanal bağlantılı.', kaynak: null })
    expect(htmlMetne('<ul><li>x</li></ul>')).toHaveProperty('hata')
    expect(htmlMetne('serbest metin <p>iki yüz karakterlik gövde burada duruyor</p>')).toHaveProperty('hata')
    expect(htmlMetne('')).toEqual({ hata: 'bos' })
    expect(htmlMetne('<p>kısa</p>')).toEqual({ hata: 'metin çok kısa' })
  })
  it('gövdesiz başlık nokta ile kapanır', () => {
    expect(htmlMetne('<h3>Yalnız başlık metni burada</h3>')).toEqual({ metin: 'Yalnız başlık metni burada.', kaynak: null })
  })
})

describe('seriMetniUnopim ve seriAciklamaPlani (KTL-251)', () => {
  const unopim = new Map<string, unknown>([
    ['A1', U(HTML_TR, HTML_EN)], ['A2', U(HTML_TR, HTML_EN)],
    ['B1', U(HTML_TR, HTML_EN)], ['B2', U('<p>başka bir metin tamamen farklı olan</p>', HTML_EN)],
    ['D1', U(HTML_TR, HTML_EN)],
  ])
  const aile = (kod: string, tr: string | null, en: string | null, durum = 'yayinda') => ({ kod, id: `id-${kod}`, aciklama_tr: tr, aciklama_en: en, durum })
  const uyeler = new Map([['id-a', ['A1', 'A2']], ['id-b', ['B1', 'B2']], ['id-c', ['C1']], ['id-d', ['D1']], ['id-e', ['A1']], ['id-f', ['A1']]])

  it('tek metin: yazılır; birden çok farklı metin: belirsiz; hiç yok: iki kaynakta da yok', () => {
    const p = seriAciklamaPlani([aile('a', null, null), aile('b', null, null), aile('c', null, null)], uyeler, unopim as Map<string, never>)
    expect(p.hedef.map((x: { kod: string }) => x.kod)).toEqual(['a'])
    expect(p.hedef[0]).toMatchObject({ uyeSayisi: 2, skuSayisi: 2, kaynak_tr: 'Vortice Commercial (191875)' })
    expect(p.belirsiz).toEqual([{ kod: 'b', tr: 'coklu', en: 'tamam' }])
    expect(p.ikisindeYok).toEqual([{ kod: 'c' }])
  })
  it('dolu açıklamanın üstüne yazılmaz: farklıysa çakışma, aynıysa sessiz; yarım dolu ayrı liste', () => {
    const aynisi = (htmlMetne(HTML_TR) as { metin: string }).metin
    const aynisiEn = (htmlMetne(HTML_EN) as { metin: string }).metin
    const p = seriAciklamaPlani([aile('d', 'canlıdaki farklı tanım', 'live different'), aile('e', aynisi, aynisiEn), aile('f', 'yalnız tr', null)], uyeler, unopim as Map<string, never>)
    expect(p.hedef).toEqual([])
    expect(p.catisma.map((x: { kod: string }) => x.kod)).toEqual(['d'])
    expect(p.kismen).toEqual([{ kod: 'f', tr_dolu: true, en_dolu: false }])
  })
  it('UnoPIM\'de hiç metni olmayan seri için ikinci kaynak prototip; taslak seri atlanır', () => {
    const p = seriAciklamaPlani([aile('c', null, null), aile('x', null, null, 'taslak')], uyeler, unopim as Map<string, never>, (k: string) => (k === 'c' ? { tr: 'prototip tanımı', en: 'prototype text' } : null))
    expect(p.hedef).toEqual([expect.objectContaining({ kod: 'c', aciklama_tr: 'prototip tanımı', kaynak_tr: 'prototip' })])
    expect(p.ikisindeYok).toEqual([])
  })
  it('seriMetniUnopim: dökümde olmayan SKU sayılmaz', () => {
    expect(seriMetniUnopim(['Z9'], unopim as Map<string, never>, 'tr_TR')).toEqual({ durum: 'yok', unopimdeUye: 0 })
  })
  it('paketOzeti sıradan bağımsız ve dökümün sha256\'sına bağlı', () => {
    const h = [{ kod: 'b', aciklama_tr: 'x', aciklama_en: 'y' }, { kod: 'a', aciklama_tr: 'p', aciklama_en: 'q' }]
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
    const temiz = { ok: true, ozet: { toplam: 2, ekle: 0, guncelle: 2, degismez: 0, hata: 0, sil: 0 }, satirlar: [{ sira: 1, hatalar: [], fark: { aciklama_tr: {} } }] }
    expect(raporDenetle(temiz, 2)).toEqual([])
    expect(raporDenetle(temiz, 3)).toHaveLength(1)
    expect(raporDenetle({ ...temiz, ozet: { ...temiz.ozet, ekle: 1 } }, 2)).toHaveLength(1)
    expect(raporDenetle({ ...temiz, satirlar: [{ sira: 1, hatalar: [], fark: { ad_tr: {} } }] }, 2)[0]).toMatch(/hedef dışı kolon/)
  })
  it('sonDenetim: hedef dışı kolon değişirse ve satır eksilirse yakalar', () => {
    const once = [{ id: '1', kod: 'a', aciklama_tr: null, aciklama_en: null, ad_tr: 'A', updated_at: 't0' }]
    const hedef = [{ kod: 'a', aciklama_tr: 'x', aciklama_en: 'y' }]
    expect(sonDenetim(once, [{ ...once[0], aciklama_tr: 'x', aciklama_en: 'y', updated_at: 't1' }], hedef)).toEqual([])
    expect(sonDenetim(once, [{ ...once[0], aciklama_tr: 'x', aciklama_en: 'y', ad_tr: 'B' }], hedef)).toEqual(['a: beklenmeyen değişiklik (ad_tr)'])
    expect(sonDenetim(once, [], hedef)).toHaveLength(2)
  })
})
