import { describe, expect, it } from 'vitest'
import { crc32, csvUret, dosyaAdi, excelUret, formulKoru, sayfaAdiTemizle, sutunHarfi, zipSakla } from './disa-aktar'
import type { MotorSutunu } from './tipler'

interface Satir {
  ad: string
  tutar: string
  not: string
}

const SUTUN: MotorSutunu<Satir>[] = [
  { id: 'ad', ad: 'Ad', metin: (k) => k.ad },
  { id: 'tutar', ad: 'Tutar', hiza: 'sag', metin: (k) => k.tutar },
  { id: 'not', ad: 'Not', metin: (k) => k.not },
  { id: 'islem', ad: 'İşlem', eylem: true, metin: () => '' },
]

const ZIP_KOK = 'PK'

/** Bağımsız okuyucu: yerel başlıkları sırayla gezer, adı, CRC'yi ve verisini döker (stored varsayımıyla). */
function zipOku(z: Uint8Array): Array<{ ad: string; veri: string; crc: number; crcBaslik: number }> {
  const dv = new DataView(z.buffer, z.byteOffset, z.byteLength)
  const cikti: Array<{ ad: string; veri: string; crc: number; crcBaslik: number }> = []
  let o = 0
  while (dv.getUint32(o, true) === 0x04034b50) {
    const crcBaslik = dv.getUint32(o + 14, true)
    const boyut = dv.getUint32(o + 18, true)
    const adUz = dv.getUint16(o + 26, true)
    const ek = dv.getUint16(o + 28, true)
    const ad = new TextDecoder().decode(z.slice(o + 30, o + 30 + adUz))
    const veri = z.slice(o + 30 + adUz + ek, o + 30 + adUz + ek + boyut)
    cikti.push({ ad, veri: new TextDecoder().decode(veri), crc: crc32(veri), crcBaslik })
    o += 30 + adUz + ek + boyut
  }
  return cikti
}

describe('CRC32 ve ZIP (LB-5)', () => {
  it('CRC32 bilinen değer: "123456789" → CBF43926; boş → 0', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
    expect(crc32(new Uint8Array())).toBe(0)
  })

  it('zip: imza, dosya sayısı, UTF-8 ad, CRC başlıkla tutar, merkez dizini ve bitiş kaydı tutarlı', () => {
    const z = zipSakla([{ ad: 'a/ş.txt', veri: new TextEncoder().encode('merhaba') }, { ad: 'b.txt', veri: new Uint8Array() }])
    expect(String.fromCharCode(z[0]!, z[1]!)).toBe(ZIP_KOK)
    const dosyalar = zipOku(z)
    expect(dosyalar.map((d) => d.ad)).toEqual(['a/ş.txt', 'b.txt'])
    expect(dosyalar[0]?.veri).toBe('merhaba')
    for (const d of dosyalar) expect(d.crc).toBe(d.crcBaslik)
    const dv = new DataView(z.buffer)
    const son = z.length - 22
    expect(dv.getUint32(son, true)).toBe(0x06054b50)
    expect(dv.getUint16(son + 10, true)).toBe(2)
    expect(dv.getUint32(dv.getUint32(son + 16, true), true)).toBe(0x02014b50)
  })
})

describe('formül koruması (LK-9)', () => {
  it('=, +, -, @ ile başlayan metne \' öneki; sayı hücresi ve normal metin etkilenmez', () => {
    for (const m of ['=1+1', '+90 555', '-cmd', '@SUM(A1)']) expect(formulKoru(m)).toBe(`'${m}`)
    for (const m of ['\t=1+1', '\r=1+1', ' =1+1', '＝1+1', '＋1', '－1', '＠a', '\u0001@x']) expect(formulKoru(m), JSON.stringify(m)).toBe(`'${m}`)
    expect(formulKoru('Fan = x')).toBe('Fan = x')
    expect(formulKoru('Fan')).toBe('Fan')
    expect(formulKoru('-5', true)).toBe('-5')
    expect(formulKoru('')).toBe('')
  })
})

describe('CSV (LK-9)', () => {
  const veri: Satir[] = [
    { ad: 'A "tırnaklı"; ad', tutar: '1.250,50 ₺', not: '=HYPERLINK("x")' },
    { ad: '-1', tutar: '-5', not: '@a' },
    { ad: 'üç\nsatır', tutar: '=A1', not: '' },
  ]
  const csv = csvUret(SUTUN, veri)

  it('BOM, ayraç ;, her hücre tırnaklı, tırnak çiftlenir, CRLF, eylem sütunu dahil', () => {
    expect(csv.startsWith('\uFEFF"Ad";"Tutar";"Not";"İşlem"\r\n')).toBe(true)
    expect(csv).toContain('"A ""tırnaklı""; ad";"1.250,50 ₺";"\'=HYPERLINK(""x"")";""\r\n')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('metin hücresi korunur, sağa yaslı sayı hücresi korunmaz, formül sayılabilecek "=A1" korunur', () => {
    expect(csv).toContain('"\'-1";"-5";"\'@a";""')
    expect(csv).toContain('"üç\nsatır";"\'=A1";"";""')
  })
})

describe('formül öneki ve sayı istisnası (sağa yaslı sütun)', () => {
  const sutun: Array<{ id: string; ad: string; hiza: 'sag'; metin: (k: { v: string }) => string }> = [{ id: 'v', ad: 'Değer', hiza: 'sag', metin: (k) => k.v }]
  const satir = (v: string): string => csvUret(sutun, [{ v }]).split('\r\n')[1] ?? ''

  it('YALNIZ tam sayı önek almaz: -2, +2,5, -1.234,5', () => {
    for (const v of ['-2', '+2,5', '-1.234,5']) expect(satir(v), v).toBe(`"${v}"`)
  })

  it('sayı olmayan her şey önek alır: -2+x, -2 kW, =1+1, @a, tab/CR başlangıçlı', () => {
    for (const v of ['-2+x', '-2 kW', '+2x', '=1+1', '@a', '\t-2', '\r+1']) expect(satir(v), JSON.stringify(v)).toBe(`"'${v}"`)
  })
})

describe('XLSX (LK-9, LB-5)', () => {
  const veri: Satir[] = [
    { ad: 'Alfa & <Beta>', tutar: '1.250,50 ₺', not: '=1+1' },
    { ad: 'Kontrol\u0001', tutar: '2.000 ₺', not: '' },
    { ad: 'Üç', tutar: '–', not: 'x' },
  ]
  const dosyalar = zipOku(excelUret(SUTUN, veri, 'Talepler: [tümü]/?'))
  const oku = (ad: string): string => dosyalar.find((d) => d.ad === ad)?.veri ?? ''
  const sayfa = oku('xl/worksheets/sheet1.xml')

  it('altı parça, CRC tutar; sayfa adı temizlenir', () => {
    expect(dosyalar.map((d) => d.ad)).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml'])
    for (const d of dosyalar) expect(d.crc).toBe(d.crcBaslik)
    expect(oku('xl/workbook.xml')).toContain('name="Talepler tümü"')
  })

  it('ilk satır başlık stilinde; birim başlığa yazılır; eylem sütunu atlanır', () => {
    expect(sayfa).toContain('<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Ad</t></is></c>')
    expect(sayfa).toContain('<c r="B1" t="inlineStr" s="1"><is><t xml:space="preserve">Tutar (₺)</t></is></c>')
    expect(sayfa).not.toContain('İşlem')
    expect(sayfa).not.toContain('D1')
  })

  it('sayı hücresi sayıdır (birimsiz), ayrıştırılamayan hücre metin; XML kaçışı ve denetim karakteri; formül öneki', () => {
    expect(sayfa).toContain('<c r="B2"><v>1250.5</v></c>')
    expect(sayfa).toContain('<c r="B3"><v>2000</v></c>')
    expect(sayfa).toContain('<c r="B4" t="inlineStr"><is><t xml:space="preserve">–</t></is></c>')
    expect(sayfa).toContain('Alfa &amp; &lt;Beta&gt;')
    expect(sayfa).toContain('>Kontrol</t>')
    expect(sayfa).toContain("<t xml:space=\"preserve\">'=1+1</t>")
    expect(sayfa).not.toContain('r="C3"')
  })

  it('karışık birimli sütun sayısal olmaz: hücreler metin kalır, başlığa birim eklenmez', () => {
    const k = zipOku(excelUret(SUTUN, [{ ad: 'a', tutar: '1 ₺', not: '' }, { ad: 'b', tutar: '2 $', not: '' }], 'x'))
    const s = k.find((d) => d.ad === 'xl/worksheets/sheet1.xml')?.veri ?? ''
    expect(s).toContain('>Tutar</t>')
    expect(s).toContain('<c r="B2" t="inlineStr"><is><t xml:space="preserve">1 ₺</t></is></c>')
  })
})

describe('yardımcılar', () => {
  it('sütun harfi A…Z, AA…', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(sutunHarfi)).toEqual(['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA'])
  })
  it('sayfa adı ≤31 ve özel karakter yok; boşsa Liste', () => {
    expect(sayfaAdiTemizle('a'.repeat(40))).toHaveLength(31)
    expect(sayfaAdiTemizle('[]:*?/\\')).toBe('Liste')
  })
  it('dosya adı', () => {
    expect(dosyaAdi('talepler', 'csv')).toBe('talepler.csv')
    expect(dosyaAdi('ürünler / model', 'xlsx')).toBe('ürünler-model.xlsx')
    expect(dosyaAdi('///', 'csv')).toBe('liste.csv')
  })
})
