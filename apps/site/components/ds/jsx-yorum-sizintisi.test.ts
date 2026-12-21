import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * Bekçi: JSX çocukları arasında çıplak yorum (`}  /* ... *​/` ya da `// ...`) React'te okura görünen YAZI olur. 21 Aralık'ta
 * TextField'da böyle bir yorum canlı sitede her alanın altında "alanHata.ts" yazısı olarak çıktı. Doğru biçim `{/* ... *​/}`.
 * Bu test apps/site altındaki bütün .tsx dosyalarını TypeScript ile ayrıştırır, metin düğümü `/*` ya da `//` ile başlayanı bulur.
 */
const KOK = join(__dirname, '..', '..')
const TARANAN = ['components', 'app', 'lib']
const ATLA = new Set(['node_modules', '.next', '_gecici'])

function tsxDosyalari(dizin: string): string[] {
  return readdirSync(dizin).flatMap((ad) => {
    if (ATLA.has(ad)) return []
    const yol = join(dizin, ad)
    if (statSync(yol).isDirectory()) return tsxDosyalari(yol)
    return ad.endsWith('.tsx') ? [yol] : []
  })
}

/** Yorum gibi görünen JSX metin düğümlerinin "dosya:satır" listesi. */
export function sizanYorumlar(kaynak: string, dosyaAdi: string): string[] {
  const sf = ts.createSourceFile(dosyaAdi, kaynak, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const bulunan: string[] = []
  const gez = (n: ts.Node): void => {
    if (ts.isJsxText(n)) {
      const metin = n.getText(sf).trim()
      if (metin.startsWith('/*') || metin.startsWith('//')) bulunan.push(`${dosyaAdi}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`)
    }
    ts.forEachChild(n, gez)
  }
  gez(sf)
  return bulunan
}

describe('JSX yorum sızıntısı', () => {
  it('ayrıştırıcı çıplak yorumu yakalar, süslü parantezli yorumu bırakır', () => {
    expect(sizanYorumlar('const a = <div>{x} /* sızar */</div>', 'a.tsx')).toHaveLength(1)
    expect(sizanYorumlar('const a = <div>{x}{/* sızmaz */}</div>', 'b.tsx')).toHaveLength(0)
    expect(sizanYorumlar('const a = <div>merhaba</div>', 'c.tsx')).toHaveLength(0)
  })

  it('apps/site kaynağında okura görünen çıplak yorum yok', () => {
    const sorunlar = TARANAN.flatMap((d) => tsxDosyalari(join(KOK, d))).flatMap((yol) => sizanYorumlar(readFileSync(yol, 'utf8'), relative(KOK, yol).replace(/\\/g, '/')))
    expect(sorunlar).toEqual([])
  })
})
