/**
 * OPS-881 (KTL-262) katalogModu paketi: kayıt kurulumu (tr+en), biçim denetimi, önceki değer kilidi, yeni kolon, geri alma kararı (jsonb anahtar sırası), özetler, yazım onayı. Ağa çıkmaz.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { argumanlar, haricOzeti, sonDenetim, yazimOnayi } from '../ops881-yaz.mjs'
import { dizinOzeti, geriAlmaKarari, katalogModuKur, kilit, kmIhlalleri, paketOzeti, yedekDenetle, yeniKolon } from '../ops881-kurallar.mjs'

const trK = {
  baslik: 'Ariett · katalog', toplam: 9, sayfa: { ariett: [58, 60] },
  giris: { no: 58, baslik: 'Ariett', metin: ['Birinci.', 'İkinci.'], kaynakSayfa: 's.58–68' },
  tabloBaslik: '{seri} · teknik tablo', tabloMetin: 'Serideki {n} modelin değerleri.', sutunlar: ['Model', 'Kod'], egriBaslik: '{seri} · eğriler', egriMetin: 'Eğriler.',
}
const enK = {
  baslik: 'Ariett · catalogue', toplam: 9, sayfa: { ariett: [58, 60] },
  giris: { no: 58, baslik: 'Ariett', metin: ['First.', 'Second.'], kaynakSayfa: 'p. 58–68' },
  tabloBaslik: '{seri} · technical table', tabloMetin: 'Catalogue values for the {n} models.', sutunlar: ['Model', 'Code'], egriBaslik: '{seri} · curves', egriMetin: 'Curves.',
}
const harita = { ariett: 'vortice-ariett' }
const klon = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

describe('katalogModuKur', () => {
  it('tr+en bloğundan Lineo biçiminde kayıt kurar; sayfa anahtarı canlı seri koduna çevrilir, değerler olduğu gibi kalır', () => {
    const { km, hata, uyari } = katalogModuKur('ariett', trK, enK, harita)
    expect(hata).toEqual([])
    expect(uyari).toEqual([])
    expect(km).toEqual({
      katalog: 'ariett', baslik: { tr: 'Ariett · katalog', en: 'Ariett · catalogue' }, toplam: 9, sayfa: { 'vortice-ariett': [58, 60] },
      giris: { no: 58, baslik: { tr: 'Ariett', en: 'Ariett' }, metin: { tr: ['Birinci.', 'İkinci.'], en: ['First.', 'Second.'] }, kaynakSayfa: { tr: 's.58–68', en: 'p. 58–68' } },
      tabloBaslik: { tr: '{seri} · teknik tablo', en: '{seri} · technical table' }, tabloMetin: { tr: 'Serideki {n} modelin değerleri.', en: 'Catalogue values for the {n} models.' },
      egriBaslik: { tr: '{seri} · eğriler', en: '{seri} · curves' }, egriMetin: { tr: 'Eğriler.', en: 'Curves.' }, sutunlar: { tr: ['Model', 'Kod'], en: ['Model', 'Code'] },
    })
  })
  it('tek elemanlı sayfa değeri geçerli, ikinci sayı uydurulmaz; sayfasız katalog (boş eşleme) geçerli', () => {
    const t = klon(trK); const e = klon(enK)
    t.sayfa = e.sayfa = { ariett: [39] } as never
    expect(katalogModuKur('ariett', t, e, harita).km?.sayfa).toEqual({ 'vortice-ariett': [39] })
    delete (t as { sayfa?: unknown }).sayfa; delete (e as { sayfa?: unknown }).sayfa
    expect(katalogModuKur('ariett', t, e, harita).km?.sayfa).toEqual({})
  })
  it('iki dilden biri boşsa alan yazılmaz (giris, tablo metni, sütunlar); zorunlu alan eksikse hata', () => {
    const e = klon(enK)
    e.giris.kaynakSayfa = '' ; e.tabloMetin = ''; e.sutunlar = []
    const { km, uyari } = katalogModuKur('ariett', trK, e, harita)
    expect(km?.giris).toBeUndefined()
    expect(km?.tabloMetin).toBeUndefined()
    expect(km?.sutunlar).toBeUndefined()
    expect(uyari.length).toBe(3)
    const t = klon(trK); t.baslik = ''
    expect(katalogModuKur('ariett', t, enK, harita).hata.join()).toMatch(/baslik/)
    const z = klon(trK); z.toplam = 0
    expect(katalogModuKur('ariett', z, enK, harita).hata.join()).toMatch(/toplam/)
  })
  it('tr/en toplam ya da sayfa eşlemesi farklıysa, haritada olmayan anahtar ve geçersiz değer hata verir', () => {
    const e = klon(enK); e.toplam = 10
    expect(katalogModuKur('ariett', trK, e, harita).hata.join()).toMatch(/toplam/)
    const e2 = klon(enK); e2.sayfa = { ariett: [58, 61] } as never
    expect(katalogModuKur('ariett', trK, e2, harita).hata.join()).toMatch(/sayfa eşlemesi/)
    expect(katalogModuKur('ariett', trK, enK, {}).hata.join()).toMatch(/seri haritasında yok/)
    const t = klon(trK); const e3 = klon(enK)
    t.sayfa = e3.sayfa = { ariett: [0, 2] } as never
    expect(katalogModuKur('ariett', t, e3, harita).hata.join()).toMatch(/geçersiz/)
    expect(katalogModuKur('Büyük_Ad', trK, enK, harita).hata.join()).toMatch(/biçimsiz/)
    expect(katalogModuKur('ariett', null, enK, harita).hata.join()).toMatch(/bloğu yok/)
  })
})

describe('kmIhlalleri', () => {
  const km = () => katalogModuKur('ariett', trK, enK, harita).km
  it('temiz kayıtta ihlal yok; EN Türkçe harf, garanti/stok ifadesi ve boyut sınırı yakalanır', () => {
    expect(kmIhlalleri(km() as never)).toEqual([])
    const a = klon(km()); a!.baslik.en = 'Katalog ışık'
    expect(kmIhlalleri(a).join()).toMatch(/Türkçe harf/)
    const b = klon(km()); b!.giris!.metin.tr = ['2 yıl garanti verir.']
    expect(kmIhlalleri(b).join()).toMatch(/garanti/)
    const c = klon(km()); c!.giris!.metin.en = ['x'.repeat(17000)]
    expect(kmIhlalleri(c).join()).toMatch(/bayt/)
    expect(kmIhlalleri(null as never)).toEqual(['katalogModu nesne değil'])
  })
})

describe('kilit ve yeni kolon', () => {
  const ust = (icerik: unknown, durum = 'yayinda') => [{ kod: 'punto', durum, icerik, seri_kaydi: undefined }]
  const tek = (seri_kaydi: unknown, durum = 'yayinda') => [{ kod: 'vortice-ariett', durum, seri_kaydi }]
  it('üst aile: icerik dolu ve katalogModu yok → yaz; katalogModu dolu → atla; icerik boş → atla (önce 880); görsel eksik → atla', () => {
    expect(kilit('UST', ust({ ozet: {} }), 'punto', 0).karar).toBe('yaz')
    expect(kilit('UST', ust({ katalogModu: { toplam: 1 } }), 'punto', 0).karar).toBe('atla')
    const bos = kilit('UST', ust(null), 'punto', 0)
    expect(bos.karar).toBe('atla')
    expect(bos.sebep).toMatch(/880/)
    expect(kilit('UST', ust({ ozet: {} }), 'punto', 3).sebep).toMatch(/3 zemin görseli/)
  })
  it('tek seri: seri_kaydi boşsa da yazılır (yalnız o anahtar); satır yok/çift ya da yayında değil → dur', () => {
    expect(kilit('TEK', tek(null), 'vortice-ariett', 0).karar).toBe('yaz')
    expect(kilit('TEK', tek({ a: 1 }), 'vortice-ariett', 0).karar).toBe('yaz')
    expect(kilit('TEK', tek({ katalogModu: {} }), 'vortice-ariett', 0).karar).toBe('atla')
    expect(kilit('TEK', [], 'vortice-ariett', 0).karar).toBe('dur')
    expect(kilit('TEK', [...tek(null), ...tek(null)], 'vortice-ariett', 0).karar).toBe('dur')
    expect(kilit('TEK', tek(null, 'taslak'), 'vortice-ariett', 0).karar).toBe('dur')
  })
  it('yeniKolon canlı değeri korur, yalnız katalogModu ekler; boş kolonda yalnız o anahtar', () => {
    expect(yeniKolon({ ozet: { a: 1 }, sss: [] }, { x: 1 })).toEqual({ ozet: { a: 1 }, sss: [], katalogModu: { x: 1 } })
    expect(yeniKolon(null, { x: 1 })).toEqual({ katalogModu: { x: 1 } })
  })
})

describe('geri alma ve yedek', () => {
  it('canlı yazılan değerse geri alınır (anahtar sırası değişse de), yedekse iş yok, üçüncü değerse dur', () => {
    const yedek = { ozet: { a: 1 }, seri: 2 }
    const yazilan = { ozet: { a: 1 }, seri: 2, katalogModu: { baslik: { tr: 'a', en: 'b' }, toplam: 3 } }
    const siraDegisik = { katalogModu: { toplam: 3, baslik: { en: 'b', tr: 'a' } }, seri: 2, ozet: { a: 1 } }
    expect(geriAlmaKarari(siraDegisik, yazilan, yedek)).toBe('geri-al')
    expect(geriAlmaKarari({ seri: 2, ozet: { a: 1 } }, yazilan, yedek)).toBe('is-yok')
    expect(geriAlmaKarari({ ...yazilan, ek: 1 }, yazilan, yedek)).toBe('dur')
    expect(geriAlmaKarari(null, yazilan, null)).toBe('is-yok')
  })
  it('yedek denetimi: iş, kiracı ve satır biçimi', () => {
    const iyi = { is: 'ops881', kiraci: 'k', satirlar: [{ tablo: 'katalog_aile', kod: 'x', kolon: 'seri_kaydi', onceki: null }] }
    expect(yedekDenetle(iyi, 'k')).toEqual([])
    expect(yedekDenetle({ ...iyi, is: 'ops880' }, 'k').join()).toMatch(/bu iş/)
    expect(yedekDenetle({ ...iyi, satirlar: [] }, 'k').join()).toMatch(/satır yok/)
    expect(yedekDenetle({ ...iyi, satirlar: [{ tablo: 'katalog_aile', kod: 'x' }] }, 'k').join()).toMatch(/taşımalı/)
    expect(yedekDenetle({ ...iyi, satirlar: [{ tablo: 'urunler', kod: 'x', kolon: 'icerik', onceki: null }] }, 'k').join()).toMatch(/beklenen değil/)
  })
})

describe('özetler ve yazım onayı', () => {
  const h = [{ tablo: 'katalog_aile', kod: 'b', km: { n: 1 } }, { tablo: 'katalog_ust_aile', kod: 'a', km: { n: 2 } }]
  it('paket özeti hedef sırasından bağımsız, içerik ya da liste değişince değişir', () => {
    const o = paketOzeti(h, 'k', 'l')
    expect(paketOzeti([...h].reverse(), 'k', 'l')).toBe(o)
    expect(paketOzeti([{ ...h[0], km: { n: 9 } }, h[1]], 'k', 'l')).not.toBe(o)
    expect(paketOzeti(h, 'k', 'l2')).not.toBe(o)
  })
  it('dizin ve hariç özeti satır sonundan (CRLF/LF) bağımsız', () => {
    expect(dizinOzeti([{ ad: 'a', metin: 'x\r\ny' }])).toBe(dizinOzeti([{ ad: 'a', metin: 'x\ny' }]))
    expect(haricOzeti(Buffer.from('a\r\nb'))).toBe(haricOzeti(Buffer.from('a\nb')))
  })
  it('argümanlar: bilinmeyen bayrak ve değersiz bayrak hata; yazım onayı özetsiz ya da yanlış özetle reddedilir', () => {
    expect(() => argumanlar(['--bilinmeyen', 'x'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
    expect(argumanlar(['--kiraci', 'k']).yaz).toBe(false)
    expect(() => yazimOnayi({ yaz: true }, 'o', 'k', 'h', {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'x' }, 'o', 'k', 'h', {} as NodeJS.ProcessEnv)).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi({ yaz: false }, 'o', 'k', 'h', {} as NodeJS.ProcessEnv)).not.toThrow()
  })
  it('son denetim: hedef dışı satır değişirse ve satır sayısı farklıysa uyarır', () => {
    const once = [{ id: 1, kod: 'a', icerik: { x: 1 }, durum: 'yayinda' }, { id: 2, kod: 'b', icerik: null, durum: 'yayinda' }]
    const iyi = [{ id: 1, kod: 'a', icerik: { x: 1, katalogModu: { n: 1 } }, durum: 'yayinda' }, { id: 2, kod: 'b', icerik: null, durum: 'yayinda' }]
    expect(sonDenetim(once, iyi, [{ kod: 'a', deger: { katalogModu: { n: 1 }, x: 1 } }], 'icerik')).toEqual([])
    const kotu = [iyi[0], { ...iyi[1], durum: 'taslak' }]
    expect(sonDenetim(once, kotu, [{ kod: 'a', deger: iyi[0].icerik }], 'icerik').join()).toMatch(/beklenmeyen değişiklik \(durum\)/)
    expect(sonDenetim(once, [iyi[0]], [{ kod: 'a', deger: iyi[0].icerik }], 'icerik').join()).toMatch(/satır sayısı/)
  })
  it('betik başlığında onay numarası 881 ve üç özet satırı yazılı; hariç dosyası biçimi', () => {
    const b = readFileSync(join(__dirname, '..', 'ops881-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-NO: 881\b/.test(b)).toBe(true)
    for (const a of ['OPS-ONAY-MANIFEST-SHA256', 'KAYNAK-DIZIN-SHA256', 'HARIC-SHA256']) expect(new RegExp(`${a}: [0-9a-f]{64}`).test(b)).toBe(true)
    const haric = JSON.parse(readFileSync(join(__dirname, '..', 'ops881-haric.json'), 'utf8'))
    expect(typeof haric.giris).toBe('object')
    for (const s of Object.values(haric.giris)) expect(typeof s).toBe('string')
  })
})
