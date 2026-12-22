import { describe, expect, it } from 'vitest'
import { komsuTablosuKur, type KomsuTablosuEtiketleri } from './model-komsu-tablosu'
import type { ModelKomsusu } from './model-sayfasi'

/** Komşu model tablosu (MD-46). Beklenen değerler şartnamedeki prototip ölçümünden (Ø100, 100 T, Ø125, 125 T, Ø150) düz yazılmıştır. */

const ETIKET: KomsuTablosuEtiketleri = { debi: 'Debi', basinc: 'Statik basınç', guc: 'Güç', ses: 'Ses', buModel: 'bu model', not: 'Değerler en yüksek kademede, katalog tablosundan.' }

const komsu = (sku: string, ad: string, cap: number | undefined, tablo: ModelKomsusu['tablo'], href?: string): ModelKomsusu => ({
  sku,
  ad,
  ...(cap === undefined ? {} : { cap }),
  ...(href === undefined ? {} : { href }),
  tablo,
  degerler: [],
  adlar: { tr: ad, en: ad },
  adresler: { tr: null, en: null },
})
const T = (debi: string | null, basinc: string | null, guc: string | null, ses: string | null) => ({ debi, basinc, guc, ses })

describe('komsuTablosuKur', () => {
  const komsular = [
    komsu('A', 'Lineo 100', 100, T('260', '147,1', '27', '35,3'), '/a'),
    komsu('B', 'Lineo 125', 125, T('320', '190', '38', '39'), '/b'),
    komsu('C', 'Lineo 125 T', 125, T('320', '190', '38', '39'), '/c'),
  ]

  it('her komşu bir sütun, dört satır birimleriyle; bu modelin sütunu seçili ve "bu model"', () => {
    const t = komsuTablosuKur({ sku: 'A', komsular }, ETIKET)
    expect(t.satirlar).toEqual([
      { ad: 'Debi', birim: 'm³/h', degerler: ['260', '320', '320'] },
      { ad: 'Statik basınç', birim: 'Pa', degerler: ['147,1', '190', '190'] },
      { ad: 'Güç', birim: 'W', degerler: ['27', '38', '38'] },
      { ad: 'Ses', birim: 'dB(A)', degerler: ['35,3', '39', '39'] },
    ])
    expect(t.secili).toBe(0)
    expect(t.seciliEtiketi).toBe('bu model')
    expect(t.not).toBe('Değerler en yüksek kademede, katalog tablosundan.')
  })

  it('sütun başlığı çaptan; aynı çaptaki modeller ad farkıyla ayrışır (Ø125 T); bu modelin başlığı kendi sayfasına gitmez, tam ad title olur', () => {
    const t = komsuTablosuKur({ sku: 'A', komsular, seriAdi: 'Lineo' }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['Ø100', 'Ø125', 'Ø125 T'])
    expect(t.kolonlar.map((k) => k.href)).toEqual([undefined, '/b', '/c'])
    expect(t.kolonlar.map((k) => k.tam)).toEqual(['Lineo 100', 'Lineo 125', 'Lineo 125 T'])
  })

  it('çapsız modelde seri sözcükleri atılmış kısa ad yazılır ("LINEO 160 QUIET" → "160"), kalan yoksa tam ad; hiçbir sütunda değeri olmayan satır tabloya girmez; seçili model listede yoksa -1', () => {
    const t = komsuTablosuKur(
      { sku: 'Z', komsular: [komsu('X', 'X', undefined, T('10', null, null, null)), komsu('Y', 'Y', undefined, T('20', null, null, null))] },
      ETIKET,
    )
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['X', 'Y'])
    expect(t.satirlar.map((s) => s.ad)).toEqual(['Debi'])
    expect(t.secili).toBe(-1)
  })

  it('seri sözcükleri büyük/küçük harf farkı olmadan atılır: "LINEO 160 T QUIET" → "160 T"; çapsız modelin başlığı kısa ad olur', () => {
    const t = komsuTablosuKur({ sku: 'A', seriAdi: 'Lineo Quiet', komsular: [komsu('A', 'Lineo 100 Quiet', 100, T('1', null, null, null)), komsu('B', 'LINEO 160 QUIET', undefined, T('2', null, null, null)), komsu('C', 'LINEO 160 T QUIET', undefined, T('3', null, null, null))] }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['Ø100', '160', '160 T'])
  })

  it('komşu yoksa tablo boş (bölüm zaten tek modelli seride çizilmez); girdi değişmez', () => {
    const girdi = { sku: 'A', komsular }
    const once = JSON.stringify(girdi)
    expect(komsuTablosuKur({ sku: 'A', komsular: [] }, ETIKET)).toMatchObject({ kolonlar: [], satirlar: [], secili: -1 })
    komsuTablosuKur(girdi, ETIKET)
    expect(JSON.stringify(girdi)).toBe(once)
  })
})
