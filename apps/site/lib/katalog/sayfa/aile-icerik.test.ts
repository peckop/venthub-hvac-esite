import { describe, expect, it } from 'vitest'
import { aileIcerigiCoz, aileMetni, ilkCumle, katalogDosyasiAdi } from './aile-icerik'

describe('ilkCumle (prototip Aile.dc.html:151)', () => {
  it('ilk cümlede keser; sonu ya da tek cümle varsa olduğu gibi bırakır', () => {
    expect(ilkCumle('Birinci cümle. İkinci cümle.')).toBe('Birinci cümle.')
    expect(ilkCumle('Soru mu? Evet.')).toBe('Soru mu?')
    expect(ilkCumle('Tek cümle')).toBe('Tek cümle')
    expect(ilkCumle('Tek cümle.')).toBe('Tek cümle.')
    expect(ilkCumle('Ø100–150 iki, Ø200 üç hızlı; s.58 sayfası. Sonra.')).toBe('Ø100–150 iki, Ø200 üç hızlı; s.58 sayfası.')
  })
})

/** Katalog paketinin (KTL-224) bildirdiği biçim: düz yazılmış örnek; bağımsız kaynak = Katalog'un mesajı. */
const TAM = {
  iddia: { tr: 'Sessiz çalışan, karma akışlı kanal fanı', en: 'Quiet-running mixed-flow inline duct fan' },
  kaynak: { tr: 'Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)', en: 'Source: Vortice LINEO catalogue, May 2026 (193047)' },
  ozet: {
    'vortice-lineo': { metin: { tr: 'Ses emici kabuk taşımayan seri.', en: 'A series with no sound-absorbing shell.' }, sinir: { tr: 'Sessiz oda için değil.', en: 'Not for quiet rooms.' } },
  },
  sss: [{ s: { tr: 'Fark nedir?', en: 'What is the difference?' }, c: { tr: 'Quiet kaplamalıdır.', en: 'Quiet is lined.' } }],
  sesNot: { tr: 'Katalog değeri: ses basıncı, emiş, 3 m.', en: 'Catalogue value: sound pressure, inlet, 3 m.' },
  katalogModu: {
    baslik: { tr: 'Katalog modu', en: 'Catalogue mode' },
    toplam: 40,
    sayfa: { 'vortice-lineo': [28, 30] },
    giris: { no: 4, baslik: { tr: 'Giriş', en: 'Intro' }, metin: { tr: ['a', 'b'], en: ['a', 'b'] }, kaynakSayfa: { tr: 's.4', en: 'p.4' } },
    tabloBaslik: { tr: 'Tablo', en: 'Table' },
    tabloMetin: { tr: 'metin', en: 'text' },
    sutunlar: { tr: ['1', '2', '3', '4', '5'], en: ['1', '2', '3', '4', '5'] },
    egriBaslik: { tr: 'Eğri', en: 'Curve' },
    egriMetin: { tr: 'metin', en: 'text' },
  },
}

describe('aileIcerigiCoz (KTL-224 biçimi)', () => {
  it('dolu içerik: bütün alanlar çözülür, dile göre okunur', () => {
    const c = aileIcerigiCoz(TAM)
    expect(c).not.toBeNull()
    expect(aileMetni(c?.iddia, 'tr')).toBe('Sessiz çalışan, karma akışlı kanal fanı')
    expect(aileMetni(c?.iddia, 'en')).toBe('Quiet-running mixed-flow inline duct fan')
    expect(c?.ozet['vortice-lineo']?.metin?.tr).toBe('Ses emici kabuk taşımayan seri.')
    expect(c?.sss).toHaveLength(1)
    expect(c?.katalogModu?.toplam).toBe(40)
    expect(c?.katalogModu?.sayfa['vortice-lineo']).toEqual([28, 30])
    // Tek elemanlı eşleme geçerli ([tablo, null]); üç elemanlı ya da sayı olmayan düşer.
    const tekEl = aileIcerigiCoz({ ...TAM, katalogModu: { ...TAM.katalogModu, sayfa: { a: [5], b: [1, 2, 3], c: ['x'], d: [7, 9] } } })
    expect(tekEl?.katalogModu?.sayfa).toEqual({ a: [5, null], d: [7, 9] })
    expect(c?.katalogModu?.giris?.metin.tr).toEqual(['a', 'b'])
  })

  it('null, nesne olmayan değer ve boş nesne: içerik yok (hiçbir bölüm çizilmez)', () => {
    for (const ham of [null, undefined, 'x', 3, [], {}, { ozet: {} }, { sss: [] }]) expect(aileIcerigiCoz(ham)).toBeNull()
  })

  it('katalog modu: katalog adı yoksa null (varsayılan yok; yalnız üst aile kodu lineo iken katalogDosyasiAdi lineo verir), geçerli ad okunur, geçersiz ad (büyük harf, yol kaçırma) tüm kipi düşürür', () => {
    const mod = (katalog?: unknown) => ({ ...(katalog === undefined ? {} : { katalog }), baslik: { tr: 'K', en: 'C' }, toplam: 9 })
    const oku = (katalog?: unknown) => aileIcerigiCoz({ katalogModu: mod(katalog) })?.katalogModu?.katalog
    expect(oku()).toBeNull()
    const km = aileIcerigiCoz({ katalogModu: mod() })?.katalogModu
    expect(km && katalogDosyasiAdi(km, 'lineo')).toBe('lineo')
    expect(km && katalogDosyasiAdi(km, 'ca-md')).toBeNull()
    expect(km && katalogDosyasiAdi(km, null)).toBeNull()
    const adli = aileIcerigiCoz({ katalogModu: mod('ariett') })?.katalogModu
    expect(adli && katalogDosyasiAdi(adli, 'lineo')).toBe('ariett')
    expect(oku('ca-in-line')).toBe('ca-in-line')
    expect(oku('Ariett')).toBeUndefined()
    expect(oku('../x')).toBeUndefined()
    expect(oku(7)).toBeUndefined()
  })

  it('yarım çeviri (iki dilden biri boş) yüzeye çıkmaz; bozuk soru ve bozuk katalog modu atlanır', () => {
    const c = aileIcerigiCoz({
      iddia: { tr: 'Var', en: '' },
      sss: [{ s: { tr: 'Soru', en: '' }, c: { tr: 'C', en: 'A' } }, { s: { tr: 'S2', en: 'Q2' }, c: { tr: 'C2', en: 'A2' } }, 'bozuk'],
      katalogModu: { baslik: { tr: 'K', en: 'C' }, toplam: 0 },
      kaynak: { tr: 'Kaynak', en: 'Source' },
    })
    expect(c?.iddia).toBeNull()
    expect(c?.sss.map((q) => q.s.tr)).toEqual(['S2'])
    expect(c?.katalogModu).toBeNull()
    expect(aileMetni(c?.kaynak, 'en')).toBe('Source')
  })

  it('seri özeti anahtarı olmayan seri (Lineo ES) çözümde yoktur; metinsiz özet girdisi metin null verir', () => {
    const c = aileIcerigiCoz({ ozet: { 'vortice-lineo': { metin: { tr: 'a', en: 'b' } }, 'vortice-lineo-es': {} }, kaynak: { tr: 'K', en: 'S' } })
    expect(c?.ozet['vortice-lineo-quiet']).toBeUndefined()
    expect(c?.ozet['vortice-lineo-es']?.metin).toBeNull()
    expect(c?.ozet['vortice-lineo']?.sinir).toBeNull()
  })
})
