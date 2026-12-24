import { describe, expect, it } from 'vitest'
import { katalogModuCoz } from '@/lib/katalog/icerik/katalog-modu'
import lineoTr from '@/lib/katalog/icerik/katalog-modu/lineo.tr.json'
import { katalogAnahtariniEsle, katalogModeliBul, katalogOzeti, katalogSeriSayfalari, katalogYazisiniEsle, type KatalogKipiModeli } from './katalog-kipi'

// Canlı Lineo ailesinin 44 modeli (sku, ad): 23 Aralık 2026 ölçümü.
const AD_LISTESI: ReadonlyArray<[string, string]> = [
  ['VRT-17143', 'Lineo 100 Q'], ['VRT-17144', 'Lineo 100'], ['VRT-17145', 'Lineo 125'], ['VRT-17146', 'Lineo 150'], ['VRT-17147', 'LINEO 160'],
  ['VRT-17148', 'LINEO 200 Q'], ['VRT-17149', 'LINEO 250 Q'], ['VRT-17177', 'LINEO 200 T'], ['VRT-17180', 'Lineo 200'], ['VRT-17181', 'Lineo 250'],
  ['VRT-17182', 'Lineo 315'], ['VRT-17184', 'LINEO 100 Q T'], ['VRT-17185', 'LINEO 100 T'], ['VRT-17186', 'LINEO 125 T'], ['VRT-17187', 'LINEO 150 T'],
  ['VRT-17188', 'LINEO 160 T'], ['VRT-17189', 'LINEO 200 Q T'], ['VRT-17197', 'LINEO 250 Q T'], ['VRT-17158', 'Lineo 100 Q ES'], ['VRT-17159', 'Lineo 100 ES'],
  ['VRT-17167', 'Lineo 200 ES'], ['VRT-17168', 'Lineo 250 ES'], ['VRT-17169', 'Lineo 315 ES'], ['VRT-17178', 'Lineo 125 ES'], ['VRT-17179', 'Lineo 150 ES'],
  ['VRT-17183', 'Lineo 160 ES'], ['VRT-17160', 'Lineo 100 Quiet'], ['VRT-17161', 'Lineo 125 Quiet'], ['VRT-17162', 'Lineo 150 Quiet'], ['VRT-17163', 'LINEO 160 QUIET'],
  ['VRT-17164', 'Lineo 200 Quiet'], ['VRT-17165', 'Lineo 250 Quiet'], ['VRT-17166', 'Lineo 315 Quiet'], ['VRT-17190', 'LINEO 100 T QUIET'], ['VRT-17191', 'LINEO 125 T QUIET'],
  ['VRT-17192', 'LINEO 150 T QUIET'], ['VRT-17193', 'LINEO 160 T QUIET'], ['VRT-17194', 'LINEO 200 T QUIET'], ['VRT-17170', 'Lineo 100 Quiet ES'], ['VRT-17171', 'Lineo 125 Quiet ES'],
  ['VRT-17172', 'Lineo 150 Quiet ES'], ['VRT-17173', 'LINEO 160 QUIET ES'], ['VRT-17174', 'Lineo 200 Quiet ES'], ['VRT-17175', 'Lineo 250 Quiet ES'], ['VRT-17176', 'Lineo 315 Quiet ES'],
]

const MODELLER: KatalogKipiModeli[] = AD_LISTESI.map(([sku, ad]) => ({ sku, ad, adlar: { tr: ad, en: ad }, adresler: { tr: `/tr/urunler/${sku}`, en: `/en/products/${sku}` } }))

describe('katalogAnahtariniEsle: marka öneksiz anahtar (prototip katModel, Aile.dc.html:130)', () => {
  const mpc: KatalogKipiModeli[] = ['VRT-ED-400', 'VRT-ED-400-D', 'VRT-HP-1400'].map((sku) => ({ sku, ad: sku, adlar: { tr: sku, en: sku }, adresler: { tr: '/tr/x', en: '/en/x' } }))
  it('"ED-400" sku kuyruğu olan modeli açar (VRT-ED-400, -D sürümü değil); bulunmayan anahtar null', () => {
    expect(katalogAnahtariniEsle('ED-400', mpc)?.sku).toBe('VRT-ED-400')
    expect(katalogAnahtariniEsle('hp-1400', mpc)?.sku).toBe('VRT-HP-1400')
    expect(katalogAnahtariniEsle('ED-500', mpc)).toBeNull()
  })
})

describe('katalogAnahtariniEsle: üretici sayfa anahtarı → model (şartname KM-6)', () => {
  it('çap + sözcükler: fazla sözcüğü en az model seçilir', () => {
    expect(katalogAnahtariniEsle('m100_QUIET_ES', MODELLER)?.sku).toBe('VRT-17170')
    expect(katalogAnahtariniEsle('m100_QUIET', MODELLER)?.sku).toBe('VRT-17160')
    expect(katalogAnahtariniEsle('m100_ES', MODELLER)?.sku).toBe('VRT-17159')
    expect(katalogAnahtariniEsle('m100_Q_ES', MODELLER)?.sku).toBe('VRT-17158')
    expect(katalogAnahtariniEsle('m100', MODELLER)?.sku).toBe('VRT-17144')
    expect(katalogAnahtariniEsle('m100_T', MODELLER)?.sku).toBe('VRT-17185')
    expect(katalogAnahtariniEsle('m100_Q_T', MODELLER)?.sku).toBe('VRT-17184')
    expect(katalogAnahtariniEsle('m315', MODELLER)?.sku).toBe('VRT-17182')
  })

  it('sözcük sırası önemsiz: m100_T_QUIET ve m100_QUIET_T aynı model', () => {
    expect(katalogAnahtariniEsle('m100_T_QUIET', MODELLER)?.sku).toBe('VRT-17190')
    expect(katalogAnahtariniEsle('m100_QUIET_T', MODELLER)?.sku).toBe('VRT-17190')
  })

  it('sku ve marka öneksiz kod doğrudan eşleşir; bilinmeyen anahtar null', () => {
    expect(katalogAnahtariniEsle('VRT-17144', MODELLER)?.sku).toBe('VRT-17144')
    expect(katalogAnahtariniEsle('17144', MODELLER)?.sku).toBe('VRT-17144')
    expect(katalogAnahtariniEsle('m999_QUIET', MODELLER)).toBeNull()
    expect(katalogAnahtariniEsle('', MODELLER)).toBeNull()
    expect(katalogAnahtariniEsle('x', MODELLER)).toBeNull()
  })

  it('katalog dosyasındaki model anahtarlarının HEPSİ canlı model adına eşlenir (veri ile ad kuralı ayrışırsa kırmızı)', () => {
    const veri = katalogModuCoz(lineoTr, 'tr')
    expect(veri).not.toBeNull()
    const anahtarlar = new Set<string>()
    for (const s of veri?.sayfalar ?? []) {
      for (const o of s.katman) {
        const a = o[7]
        if (typeof a === 'string') {
          if (a !== '') anahtarlar.add(a) // '' = düz yazı (DS: model anahtarı yok)
        }
        else if (Array.isArray(a)) for (const x of a) anahtarlar.add(x)
      }
    }
    expect(anahtarlar.size).toBeGreaterThan(40)
    const eslesmeyen = [...anahtarlar].filter((a) => katalogAnahtariniEsle(a, MODELLER) === null)
    expect(eslesmeyen).toEqual([])
  })
})

describe('seri sayfasında eşleme havuzu = ailenin bütün serileri (OPS: yanlış model kartı)', () => {
  // Dört seri (canlı sıra): Lineo 0-17, ES 18-25, Quiet 26-37, Quiet ES 38-43. Görüntüleyici 17 sayfanın hepsinde gezer; "LINEO 100" (m100) başka serinin sayfasında da çıkar.
  const SERILER = { lineo: MODELLER.slice(0, 18), es: MODELLER.slice(18, 26), quiet: MODELLER.slice(26, 38), quietEs: MODELLER.slice(38) }
  const anahtarlar = (): string[] => {
    const veri = katalogModuCoz(lineoTr, 'tr')
    const k = new Set<string>()
    for (const s of veri?.sayfalar ?? []) for (const o of s.katman) {
      const a = o[7]
      if (typeof a === 'string' && a !== '') k.add(a)
      else if (Array.isArray(a)) for (const x of a) k.add(x)
    }
    return [...k]
  }

  it('havuz yalnız serinin kendi modelleri olsaydı yanlış kart açılırdı (kusurun kanıtı)', () => {
    expect(katalogAnahtariniEsle('m100', SERILER.es)?.ad).toBe('Lineo 100 ES')
    expect(katalogAnahtariniEsle('m100_ES', SERILER.quietEs)?.ad).toBe('Lineo 100 Quiet ES')
  })

  it('havuz ailenin bütün modelleri: gerçek katalog anahtarlarının hepsi, dört seri sayfasından da aile sayfasındaki sku\'ya gider', () => {
    const aile = MODELLER
    for (const [seri, kendi] of Object.entries(SERILER)) {
      // Seri sayfasının havuzu: ailenin tüm serileri (kendi modelleri dahil, tekil sku).
      const havuz = [...new Map([...Object.values(SERILER).flat(), ...kendi].map((m) => [m.sku, m])).values()]
      for (const a of anahtarlar()) expect(katalogAnahtariniEsle(a, havuz)?.sku, `${seri}:${a}`).toBe(katalogAnahtariniEsle(a, aile)?.sku)
    }
  })
})

describe('katalogModeliBul: kod listesi', () => {
  it('"a,b": ilk eşleşen kod', () => {
    expect(katalogModeliBul('m999_X,m125_ES', MODELLER)?.sku).toBe('VRT-17178')
    expect(katalogModeliBul('m999_X,m888', MODELLER)).toBeNull()
  })
})

describe('katalogYazisiniEsle: anahtarsız yazı', () => {
  it('yalnız kod ya da ad birebir (boşluk ve büyük/küçük harf yok sayılır) eşleşirse sku; kısa ya da belirsiz yazı null', () => {
    expect(katalogYazisiniEsle('lineo 100 quiet es', MODELLER)).toBe('VRT-17170')
    expect(katalogYazisiniEsle('VRT 17144', MODELLER)).toBe('VRT-17144')
    expect(katalogYazisiniEsle('100', MODELLER)).toBeNull()
    expect(katalogYazisiniEsle('Lineo 100 Quiet ES kanal fanı', MODELLER)).toBeNull()
  })
})

describe('katalogOzeti: kart özeti yalnız değeri olan alanlardan', () => {
  const sutunlar = ['debi', 'basinc', 'ses']
  it('debi · ses', () => {
    expect(katalogOzeti(sutunlar, [{ v: '300', birim: 'm³/h' }, { v: '243', birim: 'Pa' }, { v: '40,7', birim: 'dB(A)' }])).toBe('300 m³/h · 40,7 dB(A)')
  })
  it('biri boşsa yalnız dolu olan; ikisi de yoksa undefined', () => {
    expect(katalogOzeti(sutunlar, [{ v: '300', birim: 'm³/h' }, { v: null }, { v: null }])).toBe('300 m³/h')
    expect(katalogOzeti(sutunlar, [{ v: null }, { v: '243' }, { v: '' }])).toBeUndefined()
    expect(katalogOzeti(['basinc'], [{ v: '243' }])).toBeUndefined()
  })
})

describe('katalogSeriSayfalari: aile sayfasında seri dizinine göre katalog sayfaları (prototip Aile.dc.html:127-128)', () => {
  const modu = { sayfa: { a: [5, 6] as [number, number | null], b: [18, null] as [number, number | null], c: [30, 31] as [number, number | null] } }
  it('eşlemesi olan seri [tablo, eğri] + sonraki seri sayfası; eşlemesiz ya da kodsuz seri null', () => {
    expect(katalogSeriSayfalari(modu, ['a', 'b', 'c', 'x', null])).toEqual([
      { tablo: 5, egri: 6, sonraki: 18 },
      { tablo: 18, egri: null, sonraki: 30 },
      { tablo: 30, egri: 31, sonraki: null },
      null,
      null,
    ])
  })
  it('katalog modu yoksa her seri null (kataloğun ilk sayfası, şeritsiz)', () => {
    expect(katalogSeriSayfalari(null, ['a', 'b'])).toEqual([null, null])
    expect(katalogSeriSayfalari(undefined, [])).toEqual([])
  })
})
