import { describe, expect, it } from 'vitest'
import { komsuTablosuKur, seriModelleri, type KomsuTablosuEtiketleri } from './model-komsu-tablosu'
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
const T = (debi: string | null, basinc: string | null, guc: string | null, ses: string | null, sesMesafe: number | null = null) => ({ debi, basinc, guc, ses, sesMesafe })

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

  it('seri TAM adı verilince kısa ad değil tam ad sözcükleri atılır (TSR-292): "Lineo Quiet" kısa adıyla "Ø125 Quiet T" kalmaz', () => {
    const ks = [komsu('A', 'LINEO 125 QUIET', 125, T('1', null, null, null)), komsu('B', 'LINEO 125 T QUIET', 125, T('2', null, null, null))]
    const t = komsuTablosuKur({ sku: 'A', seriAdi: 'Lineo', seriTamAdi: 'Lineo Quiet Sessiz Kanal Fanları', komsular: ks }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['Ø125', 'Ø125 T'])
  })

  // URN-414: canlı adlar (SELECT, 26 Aralık). "CA"/"MD" model adında geçer, aile adında geçmez; yalnız ÜST AİLE adındadır.
  const CA_AILE = 'Vortice VORT Commercial In-Line Yuvarlak Kanal Fanları'
  const caModelleri = () => [
    komsu('A', 'CA 100 MD', 100, T('1', null, null, null)),
    komsu('B', 'CA 150 MD', 150, T('2', null, null, null)),
    komsu('C', 'CA 150 Q MD', 150, T('3', null, null, null)),
    komsu('D', 'CA 200 MD', 200, T('4', null, null, null)),
  ]

  it('üst aile adı atılacak sözcüklere katılır: aile "VORT Commercial ...", üst aile "CA MD", "CA 150 MD" → "Ø150", "CA 150 Q MD" → "Ø150 Q" (URN-414)', () => {
    const t = komsuTablosuKur({ sku: 'B', seriAdi: 'Vortice VORT', seriTamAdi: CA_AILE, seriUstAdi: 'CA MD', komsular: caModelleri() }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['Ø100', 'Ø150', 'Ø150 Q', 'Ø200'])
  })

  it('üst aile adı verilmezse eski davranış (aile adı "CA"/"MD" içermez): "Ø150 CA MD" kalır; bu yüzden üst aile adı veriye taşınır', () => {
    const t = komsuTablosuKur({ sku: 'B', seriTamAdi: CA_AILE, komsular: caModelleri() }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['Ø100', 'Ø150 CA MD', 'Ø150 CA Q MD', 'Ø200'])
  })

  it('Lineo (üst aile "Lineo", aile "Lineo Quiet Sessiz Kanal Fanları"): büyük harfli ve T\'li modeller "Ø125", "Ø125 T"; prototip (aile adı sözcükleri) ile aynı çıkar', () => {
    const ks = [
      komsu('A', 'Lineo 125 Quiet', 125, T('1', null, null, null)),
      komsu('B', 'LINEO 125 T QUIET', 125, T('2', null, null, null)),
      komsu('C', 'LINEO 160 QUIET', 160, T('3', null, null, null)),
    ]
    const ad = 'Vortice Lineo Quiet Sessiz Kanal Fanları'
    const uste = komsuTablosuKur({ sku: 'A', seriTamAdi: ad, seriUstAdi: 'Lineo', komsular: ks }, ETIKET)
    const usteSiz = komsuTablosuKur({ sku: 'A', seriTamAdi: ad, komsular: ks }, ETIKET)
    expect(uste.kolonlar.map((k) => k.kisa)).toEqual(['Ø125', 'Ø125 T', 'Ø160'])
    expect(usteSiz.kolonlar.map((k) => k.kisa)).toEqual(uste.kolonlar.map((k) => k.kisa))
  })

  it('Vort Quadro (üst aile "Vort Quadro", çapsız modeller): kısa ad kalan sözcükler; kalan yoksa tam ad (çip boş kalmaz)', () => {
    const ks = [
      komsu('A', 'VORT QUADRO MEDIO', undefined, T('1', null, null, null)),
      komsu('B', 'VORT QUADRO SUPER THCS', undefined, T('2', null, null, null)),
      komsu('C', 'VORT QUADRO', undefined, T('3', null, null, null)),
    ]
    const t = komsuTablosuKur({ sku: 'A', seriTamAdi: 'Vortice Vort Quadro', seriUstAdi: 'Vort Quadro', komsular: ks }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['MEDIO', 'SUPER THCS', 'VORT QUADRO'])
    expect(t.kolonlar.every((k) => k.kisa !== '')).toBe(true)
  })

  it('atılan sözcük çipi boşaltmaz: çap modelde hep "Ø<çap>" kalır; ad yalnız seri sözcüklerinden oluşsa da', () => {
    const ks = [komsu('A', 'CA MD', 100, T('1', null, null, null)), komsu('B', 'CA 150 MD', 150, T('2', null, null, null))]
    const t = komsuTablosuKur({ sku: 'A', seriTamAdi: CA_AILE, seriUstAdi: 'CA MD', komsular: ks }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['Ø100', 'Ø150'])
  })

  it('çakışma: atma iki sütunu aynı yazıya düşürürse ayıran sözcük geri kalır; ortak sözcükler atılmış kalır, ayırt edilemeyen aynı adlar tam yazılmaz-bozulmaz', () => {
    // Aile adında "Q" var: atılınca "X 100" ve "X 100 Q" ikisi de "Ø100" olurdu.
    const ks = [komsu('A', 'X 100', 100, T('1', null, null, null)), komsu('B', 'X 100 Q', 100, T('2', null, null, null)), komsu('C', 'X 150', 150, T('3', null, null, null))]
    const t = komsuTablosuKur({ sku: 'A', seriTamAdi: 'Vortice X Q', seriUstAdi: 'X', komsular: ks }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['Ø100', 'Ø100 Q', 'Ø150'])
    expect(new Set(t.kolonlar.map((k) => k.kisa)).size).toBe(3)
  })

  it('çakışma, çapsız: "A B" ve "A B C" seri adındaki "C" atılınca ikisi "B" olur; ayıran sözcük "C" geri gelir', () => {
    const ks = [komsu('A', 'S1 B', undefined, T('1', null, null, null)), komsu('B', 'S1 B C', undefined, T('2', null, null, null))]
    const t = komsuTablosuKur({ sku: 'A', seriTamAdi: 'S1 C', komsular: ks }, ETIKET)
    expect(t.kolonlar.map((k) => k.kisa)).toEqual(['B', 'B C'])
  })

  it('girdi değişmez (üst aile adıyla da)', () => {
    const ks = caModelleri()
    const once = JSON.stringify(ks)
    komsuTablosuKur({ sku: 'B', seriTamAdi: CA_AILE, seriUstAdi: 'CA MD', komsular: ks }, ETIKET)
    expect(JSON.stringify(ks)).toBe(once)
  })

  it('seriModelleri (prototip "ayni"): bu modelle AYNI motor tipindekiler, debiye göre artan; debisiz sona, eşitlikte girdi sırası; motoru bilinmeyen model hepsini görür; girdi değişmez', () => {
    const m = (sku: string, motor: string | undefined, debiSayi: number | undefined): ModelKomsusu => ({ ...komsu(sku, sku, undefined, T(null, null, null, null)), ...(motor === undefined ? {} : { motor }), ...(debiSayi === undefined ? {} : { debiSayi }) })
    const hepsi = [m('B', 'AC', 320), m('EC1', 'EC', 100), m('A', 'AC', 260), m('AT', 'AC', 260), m('X', 'AC', undefined)]
    const kopya = JSON.stringify(hepsi)
    expect(seriModelleri('A', hepsi).map((k) => k.sku)).toEqual(['A', 'AT', 'B', 'X'])
    expect(seriModelleri('EC1', hepsi).map((k) => k.sku)).toEqual(['EC1'])
    const motorsuz = [m('P', undefined, 50), m('Q', 'AC', 10)]
    expect(seriModelleri('P', motorsuz).map((k) => k.sku)).toEqual(['Q', 'P'])
    expect(JSON.stringify(hepsi)).toBe(kopya)
  })

  it('komşu yoksa tablo boş (bölüm zaten tek modelli seride çizilmez); girdi değişmez', () => {
    const girdi = { sku: 'A', komsular }
    const once = JSON.stringify(girdi)
    expect(komsuTablosuKur({ sku: 'A', komsular: [] }, ETIKET)).toMatchObject({ kolonlar: [], satirlar: [], secili: -1 })
    komsuTablosuKur(girdi, ETIKET)
    expect(JSON.stringify(girdi)).toBe(once)
  })
})

describe('komsuTablosuKur: ses ölçüm mesafesi (URN-341)', () => {
  const ET: KomsuTablosuEtiketleri = {
    ...ETIKET,
    sesMesafeli: (m) => `Ses · Lp ${m} m`,
    hucreMesafeli: (d, m) => `${d} (${m} m)`,
  }
  const sesSatiri = (mesafeler: Array<number | null>) => {
    const komsular = mesafeler.map((m, i) => komsu(`S${i}`, `Model ${i}`, undefined, T('100', null, null, `3${i},0`, m)))
    return komsuTablosuKur({ sku: 'S0', komsular }, ET).satirlar.find((s) => s.birim === 'dB(A)')
  }

  it('hepsi 2 m: başlık "Ses · Lp 2 m", hücreler yalın', () => {
    expect(sesSatiri([2, 2])).toEqual({ ad: 'Ses · Lp 2 m', birim: 'dB(A)', degerler: ['30,0', '31,0'] })
  })

  it('hepsi 3 m: başlık "Ses · Lp 3 m"', () => {
    expect(sesSatiri([3, 3])?.ad).toBe('Ses · Lp 3 m')
  })

  it('mesafe boş: başlıkta ve hücrede mesafe yok', () => {
    expect(sesSatiri([null, null])).toEqual({ ad: 'Ses', birim: 'dB(A)', degerler: ['30,0', '31,0'] })
  })

  it('2 m ve 3 m karışık: başlıkta mesafe iddiası yok, mesafe her hücrede yazılır', () => {
    expect(sesSatiri([2, 3])).toEqual({ ad: 'Ses', birim: 'dB(A)', degerler: ['30,0 (2 m)', '31,0 (3 m)'] })
  })

  it('bilinen ve bilinmeyen karışık: başlıkta iddia yok, bilinmeyen hücre mesafesiz kalır', () => {
    expect(sesSatiri([2, null])).toEqual({ ad: 'Ses', birim: 'dB(A)', degerler: ['30,0 (2 m)', '31,0'] })
  })

  it('sesi boş komşu mesafe kümesini bozmaz', () => {
    const komsular = [
      komsu('A', 'A', undefined, T('1', null, null, '30,0', 2)),
      komsu('B', 'B', undefined, T('2', null, null, null, 3)),
    ]
    expect(komsuTablosuKur({ sku: 'A', komsular }, ET).satirlar.find((s) => s.birim === 'dB(A)')?.ad).toBe('Ses · Lp 2 m')
  })
})
