import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Site simgesi (URN-239): Next App Router `app/icon.svg` dosyasını kendiliğinden `<link rel="icon">` olarak yayınlar.
 * Kaynak prototipin favicon'u (venthub-favicon-32.svg). Proxy eşleştiricisi `.svg` uzantısını dışarıda bırakır,
 * bu yüzden adres dil önekine yönlenmez.
 */
const KLASOR = dirname(fileURLToPath(import.meta.url))
const SIMGE = join(KLASOR, 'icon.svg')

describe('site simgesi (app/icon.svg)', () => {
  it('var, kare 32 px SVG ve betik ya da dış bağlantı taşımıyor', () => {
    expect(existsSync(SIMGE)).toBe(true)
    const svg = readFileSync(SIMGE, 'utf8')
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('viewBox="0 0 32 32"')
    expect(svg).not.toMatch(/<script|\son[a-z]+=|href=|<foreignObject/i)
  })

  it('app altında ikinci simge dosyası yok (Next yalnız birini seçer)', () => {
    for (const ad of ['favicon.ico', 'icon.png', 'icon.ico']) expect(existsSync(join(KLASOR, ad)), ad).toBe(false)
  })
})
