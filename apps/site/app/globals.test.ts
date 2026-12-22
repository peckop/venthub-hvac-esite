import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/** TSR-154: preflight satır yüksekliği farkı. Kural `globals.css`'te, `@tailwind base`'ten SONRA durur (önce olsaydı preflight ezerdi). */
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'globals.css'), 'utf8')

describe('globals.css satır yüksekliği', () => {
  it('html satır yüksekliği normal (prototip) ve preflight\'tan sonra gelir', () => {
    const kural = css.match(/(^|\n)html\s*\{\s*line-height:\s*normal;?\s*\}/)
    expect(kural, 'html{line-height:normal} kuralı globals.css içinde olmalı').toBeTruthy()
    expect(css.indexOf('@tailwind base')).toBeGreaterThan(-1)
    expect((kural?.index ?? 0)).toBeGreaterThan(css.indexOf('@tailwind utilities'))
  })
})
