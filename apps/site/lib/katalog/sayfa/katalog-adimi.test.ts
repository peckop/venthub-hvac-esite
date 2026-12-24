import { describe, expect, it } from 'vitest'
import { katalogAdimi } from './katalog-adimi'

const METIN = { ac: 'Kataloğu açın', indir: 'Kataloğu indirin (PDF · {n} sayfa)' }
const PDF = { pdf: 'https://katalog.venthub.com.tr/vortice/lineo.pdf', sayfa: 40 as number | null }

describe('katalogAdimi (URN-352): üç dal', () => {
  it('(a) katalog modu varsa mod açılır; PDF olsa da olmasa da', () => {
    expect(katalogAdimi(true, PDF, METIN)).toEqual({ tur: 'ac', ad: 'Kataloğu açın' })
    expect(katalogAdimi(true, null, METIN)).toEqual({ tur: 'ac', ad: 'Kataloğu açın' })
  })

  it('(b) mod yok, PDF var: indirme, sayfa sayısı yazılır; sayfa sayısı yoksa sayfa parçası atılır (boş sayı yazılmaz)', () => {
    expect(katalogAdimi(false, PDF, METIN)).toEqual({ tur: 'indir', ad: 'Kataloğu indirin (PDF · 40 sayfa)', href: PDF.pdf })
    expect(katalogAdimi(false, { ...PDF, sayfa: null }, METIN)).toEqual({ tur: 'indir', ad: 'Kataloğu indirin (PDF)', href: PDF.pdf })
    expect(katalogAdimi(false, { ...PDF, sayfa: null }, { ...METIN, indir: 'Download the catalogue (PDF · {n} pages)' })?.ad).toBe('Download the catalogue (PDF)')
  })

  it('(c) ikisi de yoksa adım yok (boş PDF adresi de PDF sayılmaz)', () => {
    expect(katalogAdimi(false, null, METIN)).toBeNull()
    expect(katalogAdimi(false, { pdf: '  ', sayfa: 3 }, METIN)).toBeNull()
  })
})
