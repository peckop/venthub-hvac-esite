// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  TUR,
  belgeNo,
  eBelgeSeriGecerli,
  kurus,
  numaraBicimle,
  revizyonKodu,
  satirTutar,
  silinebilir,
  toplam,
  type BelgeNoGirdisi,
  type BelgeSatiri,
  type BelgeTuru,
  type NumaraAyarlari,
} from './belge'

/**
 * ADM-16 dilim 1 · belge alanı (saf işlevler: numara biçimi, revizyon kodu, silinebilirlik, kuruş toplamı).
 * İki katman:
 *  A. Sözleşme testleri: beklenen değerler ELLE çözülmüş örneklerden (kodun formülünden değil) gelir.
 *  B. Eşlik: `__eslik__/belge.json` prototip işlevlerinden üretilmiş {girdi, beklenen} çiftleridir (üretici: `__eslik__/uret.mjs`,
 *     elle koşar). Her vakada lib çıktısı beklenenle JSON eşdeğerliğiyle karşılaştırılır (-0 ve NaN JSON'da 0 ve null olur).
 *     Grup başına en az vaka sayısı sabittir; boş ya da kısalmış eşlik dosyası kırmızı verir.
 */
interface Vaka<G, B> {
  girdi: G
  beklenen: B
}
interface EslikDosyasi {
  kaynak: string
  gruplar: {
    turTablosu: Vaka<null, unknown>[]
    numaraBicimle: Vaka<{ tur: BelgeTuru; yil: number; sira: number; ayar?: NumaraAyarlari }, string>[]
    belgeNo: Vaka<BelgeNoGirdisi | null, string>[]
    silinebilir: Vaka<{ kod?: string; bag?: unknown[] } | null, boolean>[]
    satirTutar: Vaka<BelgeSatiri, unknown>[]
    toplam: Vaka<{ satirlar?: BelgeSatiri[] }, unknown>[]
  }
}

const eslik: EslikDosyasi = JSON.parse(
  readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '__eslik__', 'belge.json'), 'utf8'),
)
const jsonEsdeger = (x: unknown): unknown => JSON.parse(JSON.stringify(x))

describe('belge alanı: sözleşme (elle çözülmüş örnekler)', () => {
  it('tür tablosu on tür taşır; yalnız irsaliye ve fatura e-belgedir; hepsi taslakla başlar', () => {
    expect(Object.keys(TUR).sort()).toEqual(
      ['alis', 'fatura', 'gider_pusulasi', 'iade_fatura', 'irsaliye', 'mal_kabul', 'satinalma', 'servis', 'siparis', 'teklif'],
    )
    const eBelgeler = Object.entries(TUR)
      .filter(([, t]) => 'eBelge' in t)
      .map(([ad]) => ad)
      .sort()
    expect(eBelgeler).toEqual(['fatura', 'irsaliye'])
    expect(Object.values(TUR).every((t) => t.ilk === 'taslak')).toBe(true)
  })

  it.each<[BelgeTuru, number, number, string]>([
    ['teklif', 2026, 142, 'TK20260142'],
    ['siparis', 2026, 2, 'SP20260002'],
    ['irsaliye', 2026, 7, 'IRS2026000000007'],
    ['fatura', 2026, 142, 'FTR2026000000142'],
    ['iade_fatura', 2026, 3, 'GIF20260003'],
    ['gider_pusulasi', 2027, 1, 'GP20270001'],
    ['alis', 2026, 10, 'AF20260010'],
    ['satinalma', 2026, 11, 'SA20260011'],
    ['mal_kabul', 2026, 12, 'MK20260012'],
    ['servis', 2026, 13, 'SV20260013'],
  ])('%s yıl %i sıra %i numarası %s olur', (tur, yil, sira, beklenen) => {
    expect(numaraBicimle(tur, yil, sira)).toBe(beklenen)
  })

  it('e-belge numarası 16 karakterdir: 3 seri + 4 yıl + 9 sıra', () => {
    expect(numaraBicimle('fatura', 2026, 1)).toHaveLength(16)
    expect(numaraBicimle('irsaliye', 2026, 999999999)).toHaveLength(16)
  })

  it('ayardaki önek ve biçim değişir; başka türün ayarı etkilemez', () => {
    expect(numaraBicimle('teklif', 2026, 142, { teklif: { onek: 'XY' } })).toBe('XY20260142')
    expect(numaraBicimle('siparis', 2026, 5, { siparis: { onek: 'SIP', bicim: '{O}{YYYY}{00000}' } })).toBe('SIP202600005')
    expect(numaraBicimle('teklif', 2026, 5, { siparis: { onek: 'ZZ' } })).toBe('TK20260005')
  })

  it('biçimde tire, eğik çizgi ya da boşluk varsa varsayılan biçim geçer', () => {
    expect(numaraBicimle('teklif', 2026, 1, { teklif: { bicim: '{O}-{YYYY}-{0000}' } })).toBe('TK20260001')
    expect(numaraBicimle('teklif', 2026, 1, { teklif: { bicim: '{O}/{YYYY}/{0000}' } })).toBe('TK20260001')
    expect(numaraBicimle('teklif', 2026, 1, { teklif: { bicim: '{O} {YYYY} {0000}' } })).toBe('TK20260001')
  })

  it('e-belgede biçim sabittir ve seri tam 3 büyük harf ya da rakamdır; kısa seri numaraya girmez', () => {
    expect(numaraBicimle('fatura', 2026, 1, { fatura: { bicim: '{O}{YYYY}{0000}' } })).toBe('FTR2026000000001')
    expect(numaraBicimle('fatura', 2026, 1, { fatura: { onek: 'ABC' } })).toBe('ABC2026000000001')
    expect(numaraBicimle('fatura', 2026, 1, { fatura: { onek: 'AB' } })).toBe('FTR2026000000001')
    expect(numaraBicimle('fatura', 2026, 1, { fatura: { onek: 'abc' } })).toBe('FTR2026000000001')
    expect(numaraBicimle('irsaliye', 2026, 1, { irsaliye: { onek: 'ABCD' } })).toBe('IRS2026000000001')
    expect(eBelgeSeriGecerli('ABC')).toBe(true)
    expect(eBelgeSeriGecerli('A1B')).toBe(true)
    expect(eBelgeSeriGecerli('AB')).toBe(false)
    expect(eBelgeSeriGecerli('abc')).toBe(false)
    expect(eBelgeSeriGecerli('')).toBe(false)
    expect(eBelgeSeriGecerli(undefined)).toBe(false)
  })

  it('revizyon kodu ilk sürümde boş, sonrakilerde -R(revizyon+1)', () => {
    expect(revizyonKodu(undefined)).toBe('')
    expect(revizyonKodu(0)).toBe('')
    expect(revizyonKodu(1)).toBe('-R2')
    expect(revizyonKodu(9)).toBe('-R10')
    expect(belgeNo({ kod: 'TK20260142' })).toBe('TK20260142')
    expect(belgeNo({ kod: 'TK20260142', revizyon: 2 })).toBe('TK20260142-R3')
  })

  it('numarasız belgede geçici numara görünür (revizyon sonekiyle birleşmez); belge yoksa boş', () => {
    expect(belgeNo({ kod: '', geciciNo: 'G-AB12-0003', revizyon: 2 })).toBe('G-AB12-0003')
    expect(belgeNo({ kod: '' })).toBe('')
    expect(belgeNo(null)).toBe('')
    expect(belgeNo(undefined)).toBe('')
  })

  it('yalnız numarasız ve bağsız belge silinebilir', () => {
    expect(silinebilir({ kod: '' })).toBe(true)
    expect(silinebilir({ kod: '', bag: [] })).toBe(true)
    expect(silinebilir({ kod: 'TK20260142' })).toBe(false)
    expect(silinebilir({ kod: '', bag: [{ belge: 'x1', tur: 'siparis' }] })).toBe(false)
    expect(silinebilir(null)).toBe(false)
  })

  it('kuruş: ondalık tutar tamsayı kuruşa yuvarlanır', () => {
    expect(kurus(100.5)).toBe(10050)
    expect(kurus('12.5')).toBe(1250)
    expect(kurus(undefined)).toBe(0)
    expect(kurus(null)).toBe(0)
    expect(kurus('')).toBe(0)
    // Virgüllü ham metin Number() ile NaN olur (prototipteki davranış); ondalık ayrıştırma ekranın işidir.
    expect(Number.isNaN(kurus('12,5'))).toBe(true)
  })

  it('satır tutarı: 100,50 × 3, %10 + %5 iskonto, %20 KDV', () => {
    // brüt 10050 × 3 = 30150; net 30150 × 0,9 × 0,95 = 25778,25 → 25778; KDV 5155,6 → 5156
    expect(satirTutar({ fiyat: 100.5, miktar: 3, isk: [10, 5, 0], kdv: 20 })).toEqual({
      brut: 30150,
      net: 25778,
      iskonto: 4372,
      kdv: 5156,
      tevkifat: 0,
    })
  })

  it('satır tutarı: yarım kuruş yukarı yuvarlanır ve tevkifat KDV oranıdır', () => {
    // brüt 25000 × 4 = 100000; net 100000 × 0,875 × 0,875 = 76562,5 → 76563; KDV 15312,6 → 15313; tevkifat 15313 × 0,7 = 10719,1 → 10719
    expect(satirTutar({ fiyat: 250, miktar: 4, isk: [12.5, 12.5], kdv: 20, tevkifat: 0.7 })).toEqual({
      brut: 100000,
      net: 76563,
      iskonto: 23437,
      kdv: 15313,
      tevkifat: 10719,
    })
  })

  it('belge toplamı: alternatif, opsiyonel ve fiyatsız (dahil, hariç, bedelsiz) satır toplama girmez; KDV orana göre ayrışır', () => {
    // 20000 (KDV 4000) + 5000 (KDV 500); 999 alternatif ve 10 bedeli dahil satır dışarıda
    expect(
      toplam({
        satirlar: [
          { fiyat: 100, miktar: 2, kdv: 20 },
          { fiyat: 50, miktar: 1, kdv: 10 },
          { fiyat: 999, miktar: 1, kdv: 20, alternatif: true },
          { fiyat: 10, miktar: 1, kdv: 20, bedel: 'dahil' },
        ],
      }),
    ).toEqual({
      brut: 25000,
      iskonto: 0,
      net: 25000,
      kdv: 4500,
      tevkifat: 0,
      kdvOran: { '20': 4000, '10': 500 },
      genel: 29500,
    })
  })

  it('genel toplam = net + KDV - tevkifat; satırsız belge sıfırdır', () => {
    expect(toplam({ satirlar: [{ fiyat: 250, miktar: 4, isk: [12.5, 12.5], kdv: 20, tevkifat: 0.7 }] }).genel).toBe(81157)
    expect(toplam({}).genel).toBe(0)
    expect(toplam({ satirlar: [] })).toEqual({ brut: 0, iskonto: 0, net: 0, kdv: 0, tevkifat: 0, kdvOran: {}, genel: 0 })
  })
})

describe('belge alanı: prototiple eşlik (__eslik__/belge.json)', () => {
  it('eşlik dosyası beklenen boyuttadır (boş dosya yeşil sayılmaz)', () => {
    expect(eslik.kaynak).toBe('prototip _kart/belge.js, ADM-16')
    expect(eslik.gruplar.turTablosu).toHaveLength(1)
    expect(eslik.gruplar.numaraBicimle.length).toBeGreaterThanOrEqual(200)
    expect(eslik.gruplar.belgeNo.length).toBeGreaterThanOrEqual(10)
    expect(eslik.gruplar.silinebilir.length).toBeGreaterThanOrEqual(10)
    expect(eslik.gruplar.satirTutar.length).toBeGreaterThanOrEqual(150)
    expect(eslik.gruplar.toplam.length).toBeGreaterThanOrEqual(60)
  })

  it('tür tablosu prototiple birebir aynıdır', () => {
    for (const v of eslik.gruplar.turTablosu) expect(jsonEsdeger(TUR)).toEqual(v.beklenen)
  })

  it('numaraBicimle', () => {
    eslik.gruplar.numaraBicimle.forEach((v, i) => {
      const { tur, yil, sira, ayar } = v.girdi
      expect(numaraBicimle(tur, yil, sira, ayar), `vaka ${i}: ${JSON.stringify(v.girdi)}`).toBe(v.beklenen)
    })
  })

  it('belgeNo', () => {
    eslik.gruplar.belgeNo.forEach((v, i) => {
      expect(belgeNo(v.girdi), `vaka ${i}: ${JSON.stringify(v.girdi)}`).toBe(v.beklenen)
    })
  })

  it('silinebilir', () => {
    eslik.gruplar.silinebilir.forEach((v, i) => {
      expect(silinebilir(v.girdi), `vaka ${i}: ${JSON.stringify(v.girdi)}`).toBe(v.beklenen)
    })
  })

  it('satirTutar', () => {
    eslik.gruplar.satirTutar.forEach((v, i) => {
      expect(jsonEsdeger(satirTutar(v.girdi)), `vaka ${i}: ${JSON.stringify(v.girdi)}`).toEqual(v.beklenen)
    })
  })

  it('toplam', () => {
    eslik.gruplar.toplam.forEach((v, i) => {
      expect(jsonEsdeger(toplam(v.girdi)), `vaka ${i}: ${JSON.stringify(v.girdi).slice(0, 200)}`).toEqual(v.beklenen)
    })
  })
})
