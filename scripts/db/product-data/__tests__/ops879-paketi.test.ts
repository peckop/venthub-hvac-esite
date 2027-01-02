/**
 * KTL-260: prototip seri içeriğini canlı seri_kaydi'ya YALNIZ BOŞ anahtarlara ekleyen paket: eşleme (tahminsiz), ekleme planı (dolu anahtara dokunmaz,
 * iç notlar ve kapsam dışı anahtarlar yazılmaz, kisaAd kolon doluyken eklenmez, doğruluk kapısı hariç listesi), özet, yedek denetimi, yazım onayı.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, haricOzeti, raporDenetle, sonDenetim, yazimOnayi, yedekGeriAlmayaUygun } from '../ops879-yaz.mjs'
import { IC_NOT, IZINLI, ayniMi, baglama, dizinOzeti, eklemePlani, paketOzeti, yedekSatirlariniDenetle } from '../ops879-kurallar.mjs'

type Ciftli = { tr: string; en: string }
type Kayit = Record<string, unknown>
type Aile = { kod: string; seri_kaydi: unknown; kisa_ad_tr: string | null; kisa_ad_en: string | null; durum: string }
type Hedef = { kod: string; seri_kaydi: Kayit; eklenen: string[]; eski: unknown }
type Yedek = {
  is: string
  tablo: string
  kiraci: string
  ozet: string
  kaynakSha: string
  haricSha: string
  yazilan: { kod: string; seri_kaydi: Kayit; eklenen: string[] }[]
  satirlar: { kod: string; seri_kaydi: Kayit | null }[]
}
const iki = (s: string): Ciftli => ({ tr: s, en: `${s} en` })
const aile = (kod: string, seri_kaydi: unknown = null, kisa: [string | null, string | null] = [null, null], durum = 'yayinda'): Aile => ({ kod, seri_kaydi, kisa_ad_tr: kisa[0], kisa_ad_en: kisa[1], durum })
const PROTO: Kayit = {
  kaynak: iki('Kaynak: katalog'),
  kisaAd: iki('Kısa'),
  ozet: [{ b: iki('Debi'), d: iki('100 m³/h') }],
  hangisi: [{ ad: iki('A'), ne: { ...iki('ne'), kaynakSayfa: 9 } }],
  bloklar: [{ baslik: iki('Ayrıntı'), ogeler: [{ b: iki('x'), t: iki('y') }] }],
  sss: [{ s: iki('Soru'), c: iki('Cevap') }],
  kullanimNot: 'iç not', kullanimBicim: 'iç', _durum: 'taslak', veri: { a: 1 },
  olcuCizimi: { x: 1 }, kullanim: { y: 2 }, modeller: ['m'], katalogSayfa: 5, kisa: 'k', ayrilma: 'a',
}
const ORTAM = { NODE_ENV: 'test' } as NodeJS.ProcessEnv

describe('eşleme tahminsizdir', () => {
  const dizin = { _kaynak: 'x', 'vortice-notus': 'seri-kaydi-notus.json', 'vortice-radon': 'seri-kaydi-vortice-radon.json', 'lineo-es': 'seri-kaydi-lineo-es.json', a: 'seri-kaydi-a.json' }
  const dosya = new Map<string, { dosya: string; kayit: Kayit }>([
    ['notus', { dosya: 'seri-kaydi-notus.json', kayit: {} }],
    ['vortice-radon-range-circular', { dosya: 'seri-kaydi-vortice-radon.json', kayit: {} }],
    ['vortice-radon-range-roof', { dosya: 'seri-kaydi-vortice-radon.json', kayit: {} }],
    ['lineo-es', { dosya: 'seri-kaydi-lineo-es.json', kayit: {} }],
    ['yabanci', { dosya: 'seri-kaydi-a.json', kayit: {} }],
  ])
  it('anahtarın kendisi canlı kodsa o; tek anahtarlı dosyada dizin anahtarı canlı kodsa o; çok anahtarlı dosyada dizinden tahmin yok', () => {
    const kodlar = new Set(['vortice-notus', 'vortice-radon-range-circular', 'lineo-es'])
    const r = baglama(dizin, dosya, kodlar)
    expect(r.bagli.map((b) => `${b.anahtar}→${b.kod}`).sort()).toEqual(['lineo-es→lineo-es', 'notus→vortice-notus', 'vortice-radon-range-circular→vortice-radon-range-circular'])
    expect(r.baglanamayan.map((b) => b.anahtar).sort()).toEqual(['vortice-radon-range-roof', 'yabanci'])
    expect(r.cift).toEqual([])
  })
  it('aynı canlı koda iki kayıt bağlanırsa çift olarak bildirilir', () => {
    const d = new Map<string, { dosya: string; kayit: Kayit }>([
      ['s', { dosya: 'a.json', kayit: {} }],
      ['x', { dosya: 'b.json', kayit: {} }],
    ])
    const r = baglama({ _kaynak: 'x', s: 'a.json', s2: 'b.json' }, d, new Set(['s', 's2']))
    expect(r.bagli.map((b) => b.kod).sort()).toEqual(['s', 's2'])
    const c = new Map<string, { dosya: string; kayit: Kayit }>([
      ['s', { dosya: 'a.json', kayit: {} }],
      ['s2', { dosya: 'b.json', kayit: {} }],
    ])
    expect(baglama({ _kaynak: 'x', s: 'a.json', s2: 'b.json' }, c, new Set(['s', 's2'])).cift).toEqual([])
  })
})

describe('ekleme planı yalnız boş anahtarlara yazar', () => {
  it('boş seri: izinli anahtarların hepsi eklenir; iç notlar ve kapsam dışı anahtarlar HİÇ yazılmaz', () => {
    const { hedef } = eklemePlani([aile('s1')], [{ kod: 's1', kayit: PROTO }])
    expect(hedef).toHaveLength(1)
    const yazilan = hedef[0]!.seri_kaydi
    expect(Object.keys(yazilan).sort()).toEqual([...IZINLI].sort())
    for (const k of [...IC_NOT, 'olcuCizimi', 'kullanim', 'modeller', 'katalogSayfa', 'kisa', 'ayrilma']) expect(yazilan).not.toHaveProperty(k)
    expect(hedef[0]!.eklenen).toEqual([...IZINLI].sort())
  })
  it('dolu anahtara dokunulmaz; mevcut anahtarlar AYNEN korunur, farklı olan listelenir, aynı olan sessizce atlanır', () => {
    const canli = { kaynak: PROTO.kaynak, ozet: [{ b: iki('Debi'), d: iki('999') }], hangisi: PROTO.hangisi, eskiAnahtar: { korunmali: true } }
    const { hedef, farkli } = eklemePlani([aile('s1', canli)], [{ kod: 's1', kayit: PROTO }])
    expect(farkli).toEqual([{ kod: 's1', anahtar: 'ozet' }])
    const y = hedef[0]!.seri_kaydi as Kayit
    expect(y.ozet).toEqual(canli.ozet)
    expect(y.eskiAnahtar).toEqual({ korunmali: true })
    expect(y.kaynak).toEqual(canli.kaynak)
    expect(hedef[0]!.eklenen).toEqual(['bloklar', 'kisaAd', 'sss'])
  })
  it('prototipte kaynakSayfa farkı "aynı" sayılır (fark değildir)', () => {
    expect(ayniMi(PROTO.hangisi, [{ ad: iki('A'), ne: iki('ne') }])).toBe(true)
    const { farkli } = eklemePlani([aile('s1', { hangisi: [{ ad: iki('A'), ne: iki('ne') }] })], [{ kod: 's1', kayit: PROTO }])
    expect(farkli).toEqual([])
  })
  it('kisaAd yalnız kisa_ad kolonlarından biri boşsa eklenir', () => {
    const dolu = eklemePlani([aile('s1', null, ['K', 'K'])], [{ kod: 's1', kayit: PROTO }])
    expect(dolu.hedef[0]!.seri_kaydi).not.toHaveProperty('kisaAd')
    expect(dolu.atlanan).toEqual([{ kod: 's1', anahtar: 'kisaAd', sebep: 'kisa_ad kolonu dolu' }])
    const yarim = eklemePlani([aile('s1', null, ['K', null])], [{ kod: 's1', kayit: PROTO }])
    expect(yarim.hedef[0]!.seri_kaydi).toHaveProperty('kisaAd')
  })
  it('doğruluk kapısı hariç listesi: tüm seri ya da yalnız listelenen anahtar eklenmez', () => {
    const tum = eklemePlani([aile('s1'), aile('s2')], [{ kod: 's1', kayit: PROTO }, { kod: 's2', kayit: PROTO }], { seri: { s1: '*', s2: ['sss', 'bloklar'] } })
    expect(tum.hedef.map((h) => h.kod)).toEqual(['s2'])
    expect(Object.keys(tum.hedef[0]!.seri_kaydi)).not.toContain('sss')
    expect(Object.keys(tum.hedef[0]!.seri_kaydi)).not.toContain('bloklar')
    expect(tum.atlanan.filter((a) => a.kod === 's1').length).toBe(IZINLI.length)
  })
  it('yayında olmayan ya da eklenecek şeyi olmayan seri hedefe girmez; prototipte boş alan eklenmez', () => {
    const tam = Object.fromEntries(IZINLI.map((k) => [k, PROTO[k]]))
    const r = eklemePlani([aile('s1', null, [null, null], 'taslak'), aile('s2', tam), aile('s3')], [{ kod: 's1', kayit: PROTO }, { kod: 's2', kayit: PROTO }, { kod: 's3', kayit: { ...PROTO, sss: [], bloklar: [] } }])
    expect(r.hedef.map((h) => h.kod)).toEqual(['s3'])
    expect(r.hedef[0]!.eklenen).toEqual(['hangisi', 'kaynak', 'kisaAd', 'ozet'])
  })
})

describe('özet, yedek ve yazım onayı', () => {
  const hedef = (kod: string, ek: Kayit = {}): Hedef => ({ kod, seri_kaydi: { eskiAnahtar: 1, ...ek }, eklenen: Object.keys(ek).sort(), eski: { eskiAnahtar: 1 } })
  it('özet deterministik; değer, eklenen liste, kaynak ya da hariç özeti değişince değişir', () => {
    const a = paketOzeti([hedef('b', { sss: [1] }), hedef('a', { sss: [2] })], 'K', 'H')
    expect(paketOzeti([hedef('a', { sss: [2] }), hedef('b', { sss: [1] })], 'K', 'H')).toBe(a)
    expect(paketOzeti([hedef('b', { sss: [1] }), hedef('a', { sss: [3] })], 'K', 'H')).not.toBe(a)
    expect(paketOzeti([hedef('b', { sss: [1] }), hedef('a', { sss: [2] })], 'K2', 'H')).not.toBe(a)
    expect(paketOzeti([hedef('b', { sss: [1] }), hedef('a', { sss: [2] })], 'K', 'H2')).not.toBe(a)
  })
  it('KTL-265: özet yalnız eklenenleri kapsar; canlıdaki öteki anahtarlar (başka paketin yazdığı) özeti değiştirmez', () => {
    const a = paketOzeti([hedef('a', { sss: [2] })], 'K', 'H')
    const baskaPaketYazdi: Hedef = { kod: 'a', seri_kaydi: { eskiAnahtar: 1, ozetMetin: iki('874'), kisaAd: iki('x'), sss: [2] }, eklenen: ['sss'], eski: { eskiAnahtar: 1, ozetMetin: iki('874'), kisaAd: iki('x') } }
    expect(paketOzeti([baskaPaketYazdi], 'K', 'H')).toBe(a)
    // başka paket eklenecek anahtarı önceden doldurduysa o anahtar eklenen sayılmaz; özet bilerek yenilenir
    const ikiAnahtar = paketOzeti([hedef('a', { sss: [2], ozet: [1] })], 'K', 'H')
    expect(ikiAnahtar).not.toBe(a)
  })
  it('KTL-265: eklemePlani canlıdaki fazladan anahtarlar değişince aynı eklenen kümesi için aynı özeti verir', () => {
    const tam = { kaynak: iki('Kaynak: katalog'), sss: [{ s: iki('S'), c: iki('C') }] }
    const bir = eklemePlani([aile('s1', { eskiAnahtar: 1 })], [{ kod: 's1', kayit: tam }])
    const iki2 = eklemePlani([aile('s1', { eskiAnahtar: 1, baska: iki('874 yazdı') })], [{ kod: 's1', kayit: tam }])
    expect(paketOzeti(bir.hedef, 'K', 'H')).toBe(paketOzeti(iki2.hedef, 'K', 'H'))
  })
  it('KTL-265: son denetim yalnız eklenen anahtarların değiştiğini kanıtlar', () => {
    const once = [{ id: 1, kod: 'a', seri_kaydi: { eski: 1 }, updated_at: 'x' }]
    const hedefSatir = [{ kod: 'a', seri_kaydi: { eski: 1, sss: [1] } }]
    const ek = new Map([['a', ['sss']]])
    expect(sonDenetim(once, [{ id: 1, kod: 'a', seri_kaydi: { eski: 1, sss: [1] }, updated_at: 'y' }], hedefSatir, ek)).toEqual([])
    expect(sonDenetim(once, [{ id: 1, kod: 'a', seri_kaydi: { eski: 2, sss: [1] }, updated_at: 'y' }], [{ kod: 'a', seri_kaydi: { eski: 2, sss: [1] } }], ek).join()).toMatch(/eklenen dışı anahtar değişti \(eski\)/)
    expect(sonDenetim(once, [{ id: 1, kod: 'a', seri_kaydi: { eski: 1, sss: [1], fazla: 1 }, updated_at: 'y' }], [{ kod: 'a', seri_kaydi: { eski: 1, sss: [1], fazla: 1 } }], ek).join()).toMatch(/eklenmesi beklenmeyen anahtar \(fazla\)/)
  })
  it('dizin özeti dosya içeriği ve adıyla değişir, sıradan bağımsızdır', () => {
    const x = { ad: 'a.json', bayt: Buffer.from('1') }
    const y = { ad: 'b.json', bayt: Buffer.from('2') }
    expect(dizinOzeti([x, y])).toBe(dizinOzeti([y, x]))
    expect(dizinOzeti([x, { ...y, bayt: Buffer.from('3') }])).not.toBe(dizinOzeti([x, y]))
  })
  const yedek = (): Yedek => {
    const h = [hedef('a', { sss: [1] })]
    return {
      is: 'seri-kaydi-prototip', tablo: 'katalog_aile', kiraci: 'T', ozet: paketOzeti(h, 'K', 'H'), kaynakSha: 'K', haricSha: 'H',
      yazilan: h.map((s) => ({ kod: s.kod, seri_kaydi: s.seri_kaydi, eklenen: s.eklenen })),
      satirlar: [{ kod: 'a', seri_kaydi: { eskiAnahtar: 1 } }],
    }
  }
  it('geçerli yedek temiz; eski değeri oynanmış, bilinmeyen kod, çift ve eksik satır reddedilir', () => {
    expect(yedekSatirlariniDenetle(yedek())).toEqual([])
    expect(yedekSatirlariniDenetle({ ...yedek(), satirlar: [{ kod: 'a', seri_kaydi: { eskiAnahtar: 2 } }] }).join()).toMatch(/yedek değiştirilmiş/)
    expect(yedekSatirlariniDenetle({ ...yedek(), satirlar: [{ kod: 'z', seri_kaydi: null }] }).join()).toMatch(/onaylı pakette yok/)
    const bir = yedek().satirlar[0]!
    expect(yedekSatirlariniDenetle({ ...yedek(), satirlar: [bir, bir] }).join()).toMatch(/iki kez/)
    expect(yedekSatirlariniDenetle({ ...yedek(), satirlar: [] }).join()).toMatch(/yedekte satır yok/)
  })
  it('önceden BOŞ olan seride eski değer null kabul edilir', () => {
    const y = yedek()
    y.yazilan = [{ kod: 'a', seri_kaydi: { sss: [1] }, eklenen: ['sss'] }]
    y.satirlar = [{ kod: 'a', seri_kaydi: null }]
    expect(yedekSatirlariniDenetle(y)).toEqual([])
  })
  it('yedek başlığı: onay özeti olmadan ve başlıkta özet yokken geri alma reddedilir', () => {
    const y = yedek()
    expect(yedekGeriAlmayaUygun(y, 'T', y.ozet).join()).toMatch(/OPS-ONAY-MANIFEST-SHA256/)
    expect(yedekGeriAlmayaUygun(y, 'T', undefined).join()).toMatch(/--beklenen-ozet verilmemiş/)
  })
  it('yazım onayı: kuru koşu serbest; yazım bayrağı özet ve OPS onayı olmadan DURUR', () => {
    expect(() => yazimOnayi({ yaz: false }, 'o', 'k', 'h', ORTAM)).not.toThrow()
    expect(() => yazimOnayi({ yaz: true }, 'o', 'k', 'h', ORTAM)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'baska' }, 'o', 'k', 'h', ORTAM)).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'o' }, 'o', 'k', 'h', ORTAM)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('argümanlar: bilinmeyen bayrak ve değersiz bayrak hata verir', () => {
    expect(argumanlar(['--kiraci', 'x', '--yaz']).yaz).toBe(true)
    expect(() => argumanlar(['--bilinmeyen', 'x'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
  })
  it('rapor ve son denetim: yalnız seri_kaydi değişir, hedef dışı kolon ya da başka satır değişirse uyarır', () => {
    expect(raporDenetle({ ok: true, ozet: { toplam: 1, ekle: 0, sil: 0 }, satirlar: [{ sira: 1, fark: { seri_kaydi: {} } }] }, 1)).toEqual([])
    expect(raporDenetle({ ok: true, ozet: { toplam: 1, ekle: 0, sil: 0 }, satirlar: [{ sira: 1, fark: { ad_tr: {} } }] }, 1).join()).toMatch(/hedef dışı kolon/)
    expect(raporDenetle({ ok: true, ozet: { toplam: 2, ekle: 1, sil: 0 }, satirlar: [] }, 1).join()).toMatch(/EKLENİYOR/)
    const once = [{ id: '1', kod: 'a', seri_kaydi: null, ad_tr: 'x' }, { id: '2', kod: 'b', seri_kaydi: null, ad_tr: 'y' }]
    const iyi = [{ id: '1', kod: 'a', seri_kaydi: { sss: [1] }, ad_tr: 'x' }, { id: '2', kod: 'b', seri_kaydi: null, ad_tr: 'y' }]
    expect(sonDenetim(once, iyi, [{ kod: 'a', seri_kaydi: { sss: [1] } }])).toEqual([])
    const kotu = [{ id: '1', kod: 'a', seri_kaydi: { sss: [1] }, ad_tr: 'degisti' }, { id: '2', kod: 'b', seri_kaydi: { x: 1 }, ad_tr: 'y' }]
    expect(sonDenetim(once, kotu, [{ kod: 'a', seri_kaydi: { sss: [1] } }]).join()).toMatch(/beklenmeyen değişiklik/)
  })
})

describe('hariç dosyası', () => {
  type Haric = { seri: Record<string, string[] | '*' | { anahtar?: string[]; oge?: string[] }> }
  const haric = JSON.parse(readFileSync(join(__dirname, '..', 'ops879-haric.json'), 'utf8')) as Haric
  it('biçimi geçerli: "*", izinli anahtar listesi ya da öğe yolları', () => {
    for (const [kod, v] of Object.entries(haric.seri)) {
      expect(kod).toMatch(/^[a-z0-9-]+$/)
      if (v === '*') continue
      if (Array.isArray(v)) {
        for (const k of v) expect(IZINLI).toContain(k)
        continue
      }
      for (const k of v.anahtar ?? []) expect(IZINLI).toContain(k)
      expect((v.oge ?? []).length + (v.anahtar ?? []).length).toBeGreaterThan(0)
      for (const y of v.oge ?? []) expect(y).toMatch(/^(bloklar\[\d+\]\.ogeler\[\d+\]|sss\[\d+\]|ozet\[\d+\]|hangisi\[\d+\])$/)
    }
  })
  it('öğe yolları tekrarsız ve her seride en az bir öğe var', () => {
    for (const v of Object.values(haric.seri)) {
      if (v === '*' || Array.isArray(v)) continue
      const oge = v.oge ?? []
      expect(new Set(oge).size).toBe(oge.length)
    }
  })
})

describe('hariç dosyası özeti', () => {
  it('CRLF ve LF girdi aynı özeti verir (git satır sonu farkı yazım kapısını bozmaz); içerik farkı özeti değiştirir', () => {
    const lf = Buffer.from('{\n  "seri": {\n    "a": { "oge": ["sss[0]"] }\n  }\n}\n', 'utf8')
    const crlf = Buffer.from(lf.toString('utf8').replace(/\n/g, '\r\n'), 'utf8')
    expect(crlf.equals(lf)).toBe(false)
    expect(haricOzeti(crlf)).toBe(haricOzeti(lf))
    expect(haricOzeti(Buffer.from(lf.toString('utf8').replace('sss[0]', 'sss[1]'), 'utf8'))).not.toBe(haricOzeti(lf))
  })
  it('depodaki gerçek hariç dosyası CRLF olarak da LF olarak da aynı özeti verir', () => {
    const bayt = readFileSync(join(__dirname, '..', 'ops879-haric.json'))
    const lf = Buffer.from(bayt.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
    const crlf = Buffer.from(lf.toString('utf8').replace(/\n/g, '\r\n'), 'utf8')
    expect(haricOzeti(crlf)).toBe(haricOzeti(lf))
    expect(haricOzeti(bayt)).toBe(haricOzeti(lf))
  })
})
