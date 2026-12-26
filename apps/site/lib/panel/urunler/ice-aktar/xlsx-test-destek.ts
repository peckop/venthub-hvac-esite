import { zipSakla } from '@/lib/panel/liste/disa-aktar'

/**
 * Test yardımcısı: GERÇEK .xlsx baytı kurar (yeni bağımlılık yok; mevcut sıkıştırmasız `zipSakla` ile minimal OOXML).
 * Hücre: metin → satır içi metin, sayı → sayı, `{ tarih }` → tarih biçimli sayı, `{ formul, deger }` → `<f>` + `<v>`,
 * boolean, `null` → hücre yok.
 */
export type TestHucresi = string | number | boolean | null | { readonly tarih: string } | { readonly formul: string; readonly deger: number }
export type TestSayfasi = { readonly ad: string; readonly satirlar: readonly (readonly TestHucresi[])[] }

const XMLNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

const kacis = (m: string): string => m.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 0 → A, 25 → Z, 26 → AA */
const harf = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : `${harf(Math.floor(i / 26) - 1)}${String.fromCharCode(65 + (i % 26))}`)

/** Excel gün numarası (1900 sistemi): 1899-12-30'dan bu yana gün. */
export const excelGunu = (tarih: string): number => (Date.parse(`${tarih}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000

function hucreXml(h: TestHucresi, ref: string): string {
  if (h === null) return ''
  if (typeof h === 'string') return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${kacis(h)}</t></is></c>`
  if (typeof h === 'number') return `<c r="${ref}"><v>${h}</v></c>`
  if (typeof h === 'boolean') return `<c r="${ref}" t="b"><v>${h ? 1 : 0}</v></c>`
  if ('tarih' in h) return `<c r="${ref}" s="1"><v>${excelGunu(h.tarih)}</v></c>`
  return `<c r="${ref}"><f>${kacis(h.formul)}</f><v>${h.deger}</v></c>`
}

function sayfaXml(satirlar: TestSayfasi['satirlar']): string {
  const govde = satirlar
    .map((s, i) => {
      const hucreler = s.map((h, j) => hucreXml(h, `${harf(j)}${i + 1}`)).join('')
      return hucreler === '' ? '' : `<row r="${i + 1}">${hucreler}</row>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${XMLNS}"><sheetData>${govde}</sheetData></worksheet>`
}

export function xlsxBayti(sayfalar: readonly TestSayfasi[]): Uint8Array {
  const kodla = new TextEncoder()
  const parca = (ad: string, icerik: string) => ({ ad, veri: kodla.encode(icerik) })
  const ust = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  return zipSakla([
    parca(
      '[Content_Types].xml',
      `${ust}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sayfalar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    ),
    parca('_rels/.rels', `${ust}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    parca(
      'xl/workbook.xml',
      `${ust}<workbook xmlns="${XMLNS}" xmlns:r="${REL}"><sheets>${sayfalar.map((s, i) => `<sheet name="${kacis(s.ad)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ),
    parca(
      'xl/_rels/workbook.xml.rels',
      `${ust}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sayfalar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sayfalar.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ),
    parca(
      'xl/styles.xml',
      `${ust}<styleSheet xmlns="${XMLNS}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    ),
    ...sayfalar.map((s, i) => parca(`xl/worksheets/sheet${i + 1}.xml`, sayfaXml(s.satirlar))),
  ])
}

/** Test içi dosya: baytlardan `Blob` + `name` (tarayıcıdaki `File`in okuyucuya görünen şekli). */
export const testDosyasi = (ad: string, bayt: Uint8Array): Blob & { readonly name: string } => Object.assign(new Blob([bayt.slice().buffer]), { name: ad })
