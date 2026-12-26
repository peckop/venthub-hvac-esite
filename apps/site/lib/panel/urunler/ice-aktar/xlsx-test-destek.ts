import { zipSakla } from '@/lib/panel/liste/disa-aktar'

/**
 * Test yardımcısı: GERÇEK .xlsx baytı kurar (yeni bağımlılık yok; mevcut sıkıştırmasız `zipSakla` ile minimal OOXML).
 * Hücre: metin → satır içi metin, sayı → sayı, `{ tarih }` → tarih biçimli sayı, `{ formul, deger }` → `<f>` + `<v>`,
 * boolean, `null` → hücre yok.
 */
export type TestHucresi =
  | string
  | number
  | boolean
  | null
  /** Zengin metin: sharedStrings'te birden çok `<r>` parçası (her biri `<rPr>` taşır); okuyucu tek dizede birleştirmeli. */
  | { readonly zengin: readonly string[] }
  /** Tarih biçimli (yerleşik `numFmtId` 14/15/22 → stil 1/2/3) ham Excel seri sayısı. */
  | { readonly seri: number; readonly stil?: 1 | 2 | 3 }
  | { readonly tarih: string } | { readonly formul: string; readonly deger: number }
export type TestSayfasi = { readonly ad: string; readonly satirlar: readonly (readonly TestHucresi[])[] }

const XMLNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

const kacis = (m: string): string => m.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 0 → A, 25 → Z, 26 → AA */
const harf = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : `${harf(Math.floor(i / 26) - 1)}${String.fromCharCode(65 + (i % 26))}`)

/** Excel gün numarası (1900 sistemi): 1899-12-30'dan bu yana gün. */
export const excelGunu = (tarih: string): number => (Date.parse(`${tarih}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000

/** Ortak metin tablosu: aynı metin aynı indeksi alır; zengin metin her seferinde kendi girdisini açar. */
class OrtakMetinler {
  readonly girdiler: string[] = []
  private readonly indeks = new Map<string, number>()
  duz(metin: string): number {
    const varsa = this.indeks.get(metin)
    if (varsa !== undefined) return varsa
    this.girdiler.push(`<si><t xml:space="preserve">${kacis(metin)}</t></si>`)
    this.indeks.set(metin, this.girdiler.length - 1)
    return this.girdiler.length - 1
  }
  zengin(parcalar: readonly string[]): number {
    // her parça kendi `<rPr>`siyle (kalın / italik) ayrı `<r>`; birleşik metin okuyucuda tek dize olmalı
    const govde = parcalar
      .map((p, i) => `<r><rPr>${i % 2 === 0 ? '<b/>' : '<i/>'}<sz val="11"/><rFont val="Calibri"/></rPr><t xml:space="preserve">${kacis(p)}</t></r>`)
      .join('')
    this.girdiler.push(`<si>${govde}</si>`)
    return this.girdiler.length - 1
  }
  xml(): string {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="${XMLNS}" count="${this.girdiler.length}" uniqueCount="${this.girdiler.length}">${this.girdiler.join('')}</sst>`
  }
}

function hucreXml(h: TestHucresi, ref: string, ortak: OrtakMetinler, duzOrtak: boolean): string {
  if (h === null) return ''
  if (typeof h === 'string') {
    if (duzOrtak) return `<c r="${ref}" t="s"><v>${ortak.duz(h)}</v></c>`
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${kacis(h)}</t></is></c>`
  }
  if (typeof h === 'number') return `<c r="${ref}"><v>${h}</v></c>`
  if (typeof h === 'boolean') return `<c r="${ref}" t="b"><v>${h ? 1 : 0}</v></c>`
  if ('zengin' in h) return `<c r="${ref}" t="s"><v>${ortak.zengin(h.zengin)}</v></c>`
  if ('seri' in h) return `<c r="${ref}" s="${h.stil ?? 1}"><v>${h.seri}</v></c>`
  if ('tarih' in h) return `<c r="${ref}" s="1"><v>${excelGunu(h.tarih)}</v></c>`
  return `<c r="${ref}"><f>${kacis(h.formul)}</f><v>${h.deger}</v></c>`
}

function sayfaXml(satirlar: TestSayfasi['satirlar'], ortak: OrtakMetinler, duzOrtak: boolean): string {
  const govde = satirlar
    .map((s, i) => {
      const hucreler = s.map((h, j) => hucreXml(h, `${harf(j)}${i + 1}`, ortak, duzOrtak)).join('')
      return hucreler === '' ? '' : `<row r="${i + 1}">${hucreler}</row>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${XMLNS}"><sheetData>${govde}</sheetData></worksheet>`
}

/**
 * `ortakMetin: true` → düz metin hücreleri de Excel gibi `xl/sharedStrings.xml`'e gider (`t="s"` + indeks, aynı metin aynı indeks);
 * kapalıysa satır içi metin. Zengin metin hücresi (`{ zengin }`) her durumda sharedStrings kullanır.
 */
export function xlsxBayti(sayfalar: readonly TestSayfasi[], secenek: { readonly ortakMetin?: boolean; readonly tarih1904?: boolean } = {}): Uint8Array {
  const kodla = new TextEncoder()
  const parca = (ad: string, icerik: string) => ({ ad, veri: kodla.encode(icerik) })
  const ust = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const ortak = new OrtakMetinler()
  const sayfaXmlleri = sayfalar.map((s) => sayfaXml(s.satirlar, ortak, secenek.ortakMetin === true))
  const ortakVar = ortak.girdiler.length > 0
  return zipSakla([
    parca(
      '[Content_Types].xml',
      `${ust}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ortakVar ? '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' : ''}${sayfalar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    ),
    parca('_rels/.rels', `${ust}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    parca(
      'xl/workbook.xml',
      `${ust}<workbook xmlns="${XMLNS}" xmlns:r="${REL}">${secenek.tarih1904 === true ? '<workbookPr date1904="1"/>' : ''}<sheets>${sayfalar.map((s, i) => `<sheet name="${kacis(s.ad)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ),
    parca(
      'xl/_rels/workbook.xml.rels',
      `${ust}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sayfalar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sayfalar.length + 1}" Type="${REL}/styles" Target="styles.xml"/>${ortakVar ? `<Relationship Id="rId${sayfalar.length + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/>` : ''}</Relationships>`,
    ),
    parca(
      'xl/styles.xml',
      `${ust}<styleSheet xmlns="${XMLNS}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="15" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="22" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    ),
    ...(ortakVar ? [parca('xl/sharedStrings.xml', ortak.xml())] : []),
    ...sayfaXmlleri.map((x, i) => parca(`xl/worksheets/sheet${i + 1}.xml`, x)),
  ])
}

/** Test içi dosya: baytlardan `Blob` + `name` (tarayıcıdaki `File`in okuyucuya görünen şekli). */
export const testDosyasi = (ad: string, bayt: Uint8Array): Blob & { readonly name: string } => Object.assign(new Blob([bayt.slice().buffer]), { name: ad })
