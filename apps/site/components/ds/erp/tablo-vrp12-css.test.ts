import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/* TSR-130 (VE-143, ikinci yarı): prototipin VRP-12 tablo standardı. Bütün panel tablolarında (DataTable, teklif kalemleri,
 * teklif tablosu) başlık ve satır hücreleri ince dikey çizgiyle ayrılır, başlığın altında orta çizgi olur. QuoteLineTable hücre
 * çizgisini satır içi stille verdiği için kalem tablosu kuralları !important taşır. */
describe('panel tablo standardı (VRP-12) tablo.css içinde', () => {
  const css = readFileSync(path.join(process.cwd(), 'styles/tokens/tablo.css'), 'utf8')
  const kaynak = (yol: string) => readFileSync(path.join(process.cwd(), yol), 'utf8')

  it('liste, teklif tablosu ve kalem tablosu hücreleri dikey çizgiyle ayrılır; kalem tablosunda !important', () => {
    expect(css).toContain('[data-dt-tablo] table th + th,[data-dt-tablo] table td + td,.pt-tablo th + th,.pt-tablo td + td{border-left:var(--cizgi-ince) solid hsl(var(--border-row))}')
    expect(css).toContain('[data-quote-lines] th + th,[data-quote-lines] td + td{border-left:var(--cizgi-ince) solid hsl(var(--border-row)) !important}')
  })

  it('başlığın altında orta çizgi; grup satırında dikey çizgi görünmez', () => {
    expect(css).toContain('[data-quote-lines] thead th{border-bottom:var(--cizgi-orta, 1.5px) solid hsl(var(--border-control)) !important}')
    expect(css).toContain('[data-dt-tablo] tr.vh-tablo-grup > td + td{border-left-color:transparent}')
  })

  it('filtre rayı hapları sığmayınca alt satıra iner (üç sütunlu ızgara yok)', () => {
    expect(css).toMatch(/\.vh-rail-haplar\{display:flex;flex-wrap:wrap;/)
    expect(css).not.toMatch(/\.vh-rail-haplar\{display:grid/)
  })

  it('seçilen öznitelikleri sitedeki bileşenler gerçekten basıyor (kural boşa gitmez)', () => {
    expect(kaynak('components/ds/data/DataTable.tsx')).toContain('data-dt-tablo')
    expect(kaynak('components/ds/erp/QuoteLineTable.tsx')).toContain('data-quote-lines')
    expect(kaynak('components/ds/erp/TeklifTablosu.tsx')).toContain('pt-tablo')
    expect(kaynak('components/ds/listing/FilterRail.tsx')).toContain('vh-rail-hap')
  })
})
