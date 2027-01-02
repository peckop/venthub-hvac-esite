import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, haricOzeti, sonDenetim, yazimOnayi } from '../ops880-yaz.mjs'
import { AILELER, dizinOzeti, geriAlmaKarari, icerikIhlalleri, icerikKur, kilit, ogeCikar, ogeYollari, paketOzeti, yedekDenetle } from '../ops880-kurallar.mjs'

const tr = {
  kaynak: 'Kaynak: Vortice X kataloğu',
  ozet: { x1: { metin: 'Metin bir.', sinir: 'Sınır bir.' }, x2: { metin: 'Metin iki.' } },
  sss: [{ soru: 'S1?', cevap: 'C1.' }, { soru: 'S2?', cevap: 'C2.' }],
  sesNot: 'Ses notu.',
}
const en = {
  kaynak: 'Source: Vortice X catalogue',
  ozet: { x1: { metin: 'Text one.', sinir: 'Limit one.' }, x2: { metin: 'Text two.' } },
  sss: [{ soru: 'Q1?', cevap: 'A1.' }, { soru: 'Q2?', cevap: 'A2.' }],
  sesNot: 'Sound note.',
}
const al = (o: unknown, ...yol: string[]): unknown => yol.reduce<unknown>((a, k) => (a as Record<string, unknown> | null | undefined)?.[k], o)
const seriler: [string, string][] = [['vortice-x1', 'x1'], ['vortice-x2', 'x2']]

describe('ops880 icerik kurulumu', () => {
  it('prototip tr+en dosyasından {tr,en} çiftleriyle kurar, seri kodunu canlı koda çevirir', () => {
    const { icerik, uyari } = icerikKur(tr, en, seriler)
    expect(uyari).toEqual([])
    expect(al(icerik, "kaynak")).toEqual({ tr: 'Kaynak: Vortice X kataloğu', en: 'Source: Vortice X catalogue' })
    expect(Object.keys(al(icerik, "ozet") as object)).toEqual(['vortice-x1', 'vortice-x2'])
    expect(al(icerik, "ozet", "vortice-x2", "sinir")).toBeNull()
    expect(al(icerik, "sss") as unknown[]).toHaveLength(2)
    expect((al(icerik, "sss") as unknown[])[1]).toEqual({ s: { tr: 'S2?', en: 'Q2?' }, c: { tr: 'C2.', en: 'A2.' } })
    expect(al(icerik, "sesNot", "en")).toBe('Sound note.')
    expect(al(icerik, "katalogModu")).toBeUndefined()
    expect(al(icerik, "iddia")).toBeUndefined()
  })
  it('iki dilden biri boşsa o alan yazılmaz, sayı farkı uyarı olur', () => {
    const e2 = { ...en, sesNot: '', sss: [en.sss[0]] }
    const { icerik, uyari } = icerikKur(tr, e2, seriler)
    expect(al(icerik, "sesNot")).toBeUndefined()
    expect(al(icerik, "sss") as unknown[]).toHaveLength(1)
    expect(uyari.join()).toMatch(/sss: TR 2, EN 1/)
  })
  it('eşlenmeyen seri uyarı verir, yazılmaz', () => {
    const { icerik, uyari } = icerikKur(tr, en, [['vortice-x1', 'x1']])
    expect(Object.keys(al(icerik, "ozet") as object)).toEqual(['vortice-x1'])
    expect(uyari.join()).toMatch(/x2 canlı kodla eşlenmedi/)
  })
  it('öğe yolları kaynak, ozet metin/sinir, sss ve sesNot', () => {
    const { icerik } = icerikKur(tr, en, seriler)
    expect(ogeYollari(icerik)).toEqual(['kaynak', 'ozet.vortice-x1.metin', 'ozet.vortice-x1.sinir', 'ozet.vortice-x2.metin', 'sss[0]', 'sss[1]', 'sesNot'])
  })
})

describe('ops880 öğe düzeyinde eleme', () => {
  const { icerik } = icerikKur(tr, en, seriler)
  it('yalnız belirtilen öğeyi düşürür; sss numarası kaynak sırasıdır', () => {
    const r = ogeCikar(icerik, ['sss[0]', 'ozet.vortice-x1.sinir'])
    expect(r.cikarilan).toBe(2)
    expect(r.bulunamayan).toEqual([])
    expect(al(r.icerik, "sss") as unknown[]).toHaveLength(1)
    expect(al(r.icerik, "sss", "0", "s", "tr")).toBe('S2?')
    expect(al(r.icerik, "ozet", "vortice-x1", "sinir")).toBeNull()
    expect(al(r.icerik, "ozet", "vortice-x1", "metin")).not.toBeNull()
  })
  it('seri özeti boşalırsa girdi, bölüm boşalırsa anahtar düşer', () => {
    const r = ogeCikar(icerik, ['ozet.vortice-x2.metin', 'ozet.vortice-x1.metin', 'ozet.vortice-x1.sinir', 'sss[0]', 'sss[1]', 'kaynak', 'sesNot'])
    expect(r.icerik).toEqual({})
    expect(r.cikarilan).toBe(7)
  })
  it('kaynakta olmayan yolu bulunamayan olarak bildirir', () => {
    expect(ogeCikar(icerik, ['sss[9]', 'ozet.yok.metin', 'saçma']).bulunamayan).toEqual(['sss[9]', 'ozet.yok.metin', 'saçma'])
  })
  it('girdiyi değiştirmez', () => {
    const kopya = JSON.stringify(icerik)
    ogeCikar(icerik, ['sss[0]'])
    expect(JSON.stringify(icerik)).toBe(kopya)
  })
})

describe('ops880 denetimler', () => {
  it('EN Türkçe harf taşıyamaz, garanti/stok/teslim sözü olamaz, "garanti etmez" kaçınmadır', () => {
    const { icerik } = icerikKur(tr, en, seriler)
    expect(icerikIhlalleri(icerik)).toEqual([])
    expect(icerikIhlalleri({ kaynak: { tr: 'x', en: 'çok' } }).join()).toMatch(/Türkçe harf/)
    expect(icerikIhlalleri({ kaynak: { tr: '2 yıl garanti', en: 'x' } }).join()).toMatch(/garanti/)
    expect(icerikIhlalleri({ kaynak: { tr: 'x', en: 'ten year guarantee' } }).join()).toMatch(/garanti/)
    expect(icerikIhlalleri({ kaynak: { tr: 'Fan değeri garanti etmez', en: 'does not guarantee the value' } })).toEqual([])
    expect(icerikIhlalleri({ kaynak: { tr: 'x', en: 'in stock' } }).join()).toMatch(/garanti|stok/)
    expect(icerikIhlalleri({}).join()).toMatch(/boş/)
  })
  it('kilit: yalnız yayında ve icerik boş aileler hazır; dolu atlanır, eksik/yayında değil ihlal', () => {
    const s = [
      { id: '1', kod: 'a', durum: 'yayinda', icerik: null },
      { id: '2', kod: 'b', durum: 'yayinda', icerik: { x: 1 } },
      { id: '3', kod: 'c', durum: 'taslak', icerik: null },
    ]
    const k = kilit(s, ['a', 'b', 'c', 'd'])
    expect(k.hazir).toEqual(['a'])
    expect(k.atlanan.join()).toMatch(/b: icerik dolu/)
    expect(k.ihlal.join()).toMatch(/c: durum taslak/)
    expect(k.ihlal.join()).toMatch(/d: canlıda 0 satır/)
    expect(kilit([{ id: '1', kod: 'a', durum: 'yayinda' }], ['a']).ihlal.join()).toMatch(/MIGRATION YOK/)
  })
  it('yedek denetimi: bu işin yedeği, yalnız {kod, icerik}, önceki değer boş', () => {
    const iyi = { is: 'ops880', kiraci: 'k', satirlar: [{ kod: 'a', icerik: null }] }
    expect(yedekDenetle(iyi, 'k')).toEqual([])
    expect(yedekDenetle({ ...iyi, is: 'ops825' }, 'k').join()).toMatch(/bu iş ya da kiracı/)
    expect(yedekDenetle({ ...iyi, satirlar: [{ kod: 'a', icerik: { x: 1 } }] }, 'k').join()).toMatch(/boş \(null\)/)
    expect(yedekDenetle({ ...iyi, satirlar: [{ kod: 'a', icerik: null, ad_tr: 'x' }] }, 'k').join()).toMatch(/yalnız \{kod, icerik\}/)
    expect(yedekDenetle({ ...iyi, satirlar: [] }, 'k').join()).toMatch(/satır yok/)
  })
  it('geri alma kararı: boş → iş yok, yazılan → geri al, başka → dur', () => {
    expect(geriAlmaKarari(null, { a: 1 })).toBe('is-yok')
    expect(geriAlmaKarari({ a: 1 }, { a: 1 })).toBe('geri-al')
    expect(geriAlmaKarari({ a: 2 }, { a: 1 })).toBe('dur')
    // jsonb anahtar sırasını değiştirir: aynı içerik farklı sırayla dönünce de geri alınır
    expect(geriAlmaKarari({ kaynak: { tr: 'a', en: 'b' }, ozet: { x: { sinir: 1, metin: 2 } } }, { ozet: { x: { metin: 2, sinir: 1 } }, kaynak: { en: 'b', tr: 'a' } })).toBe('geri-al')
    expect(geriAlmaKarari({ s: [1, 2] }, { s: [2, 1] })).toBe('dur')
  })
  it('paket özeti sıradan bağımsız ve her girdiye duyarlı', () => {
    const h1 = [{ kod: 'a', icerik: { x: 1 } }, { kod: 'b', icerik: { x: 2 } }]
    const h2 = [h1[1], h1[0]]
    expect(paketOzeti(h1, 's1', 'h1')).toBe(paketOzeti(h2, 's1', 'h1'))
    expect(paketOzeti(h1, 's1', 'h1')).not.toBe(paketOzeti(h1, 's2', 'h1'))
    expect(paketOzeti(h1, 's1', 'h1')).not.toBe(paketOzeti(h1, 's1', 'h2'))
    expect(paketOzeti([{ kod: 'a', icerik: { x: 3 } }, h1[1]], 's1', 'h1')).not.toBe(paketOzeti(h1, 's1', 'h1'))
  })
  it('kaynak dizin özeti satır sonuna (CRLF/LF) ve dosya sırasına bağlı değildir, içeriğe bağlıdır', () => {
    const a = [{ ad: 'a.json', metin: 'x\r\ny' }, { ad: 'b.json', metin: 'z' }]
    const b = [{ ad: 'b.json', metin: 'z' }, { ad: 'a.json', metin: 'x\ny' }]
    expect(dizinOzeti(a)).toBe(dizinOzeti(b))
    expect(dizinOzeti(a)).not.toBe(dizinOzeti([{ ad: 'a.json', metin: 'x\ny!' }, b[0]]))
  })
  it('16 aile, lineo yok', () => {
    expect(AILELER).toHaveLength(16)
    expect(AILELER).not.toContain('lineo')
    expect(new Set(AILELER).size).toBe(16)
  })
})

describe('ops880 yazım onayı ve son denetim', () => {
  it('argümanlar: bilinmeyen bayrak ve değersiz bayrak hata', () => {
    expect(argumanlar(['--kiraci', 'k', '--kaynak', 'd', '--cikti', 'c'])).toEqual({ yaz: false, kiraci: 'k', kaynak: 'd', cikti: 'c' })
    expect(() => argumanlar(['--yok'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
  })
  it('yazım bayrağı olmadan serbest; bayrakla özet ve onay ister', () => {
    expect(() => yazimOnayi({ yaz: false }, 'o', 's', 'h')).not.toThrow()
    expect(() => yazimOnayi({ yaz: true }, 'o', 's', 'h', {})).toThrow(/beklenen-ozet/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'baska' }, 'o', 's', 'h', {})).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'o' }, 'o', 's', 'h', {})).toThrow(/YAZIM ONAYI YOK/)
  })
  it('son denetim: hedef dışı satır ve kolon değişirse uyarır', () => {
    const once = [{ id: '1', kod: 'a', icerik: null, ad: 'A' }, { id: '2', kod: 'b', icerik: null, ad: 'B' }]
    const iyi = [{ id: '1', kod: 'a', icerik: { x: 1 }, ad: 'A' }, { id: '2', kod: 'b', icerik: null, ad: 'B' }]
    expect(sonDenetim(once, iyi, [{ kod: 'a', icerik: { x: 1 } }])).toEqual([])
    const kotu = [{ id: '1', kod: 'a', icerik: { x: 1 }, ad: 'degisti' }, { id: '2', kod: 'b', icerik: { x: 9 }, ad: 'B' }]
    expect(sonDenetim(once, kotu, [{ kod: 'a', icerik: { x: 1 } }]).join()).toMatch(/beklenmeyen değişiklik/)
    expect(sonDenetim(once, iyi.slice(0, 1), []).join()).toMatch(/satır sayısı/)
  })
})

describe('ops880 hariç dosyası', () => {
  type Haric = { aile: Record<string, { oge?: string[] }> }
  const haric = JSON.parse(readFileSync(join(__dirname, '..', 'ops880-haric.json'), 'utf8')) as Haric
  it('yalnız 16 ailenin yolları, geçerli biçim, tekrarsız', () => {
    for (const [ad, v] of Object.entries(haric.aile)) {
      expect(AILELER).toContain(ad)
      const oge = v.oge ?? []
      expect(new Set(oge).size).toBe(oge.length)
      for (const y of oge) expect(y).toMatch(/^(kaynak|sesNot|sss\[\d+\]|ozet\.[a-z0-9-]+\.(metin|sinir))$/)
    }
  })
})

describe('ops880 hariç dosyası özeti', () => {
  it('CRLF ve LF girdi aynı özeti verir; içerik farkı özeti değiştirir', () => {
    const lf = Buffer.from('{\n  "aile": {\n    "punto": { "oge": ["sss[0]"] }\n  }\n}\n', 'utf8')
    const crlf = Buffer.from(lf.toString('utf8').replace(/\n/g, '\r\n'), 'utf8')
    expect(crlf.equals(lf)).toBe(false)
    expect(haricOzeti(crlf)).toBe(haricOzeti(lf))
    expect(haricOzeti(Buffer.from(lf.toString('utf8').replace('sss[0]', 'sss[1]'), 'utf8'))).not.toBe(haricOzeti(lf))
  })
  it('depodaki gerçek hariç dosyası CRLF olarak da LF olarak da aynı özeti verir', () => {
    const bayt = readFileSync(join(__dirname, '..', 'ops880-haric.json'))
    const lf = Buffer.from(bayt.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
    const crlf = Buffer.from(lf.toString('utf8').replace(/\n/g, '\r\n'), 'utf8')
    expect(haricOzeti(crlf)).toBe(haricOzeti(lf))
    expect(haricOzeti(bayt)).toBe(haricOzeti(lf))
  })
})
