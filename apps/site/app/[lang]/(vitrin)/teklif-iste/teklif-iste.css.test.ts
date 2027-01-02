import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * STS-83 (şartname TT-29): talep alındı ekranında telefonda düğme en az 44 px. Kural CSS'te durur (jsdom düzen çizmez), bu
 * test kuralın silinmediğini ve doğru kapsama bağlı olduğunu sabitler; başlık boyu (24 px) mobil kabuk jetonundan gelir.
 */
const css = readFileSync(join(__dirname, 'teklif-iste.css'), 'utf8')

describe('teklif-iste.css, talep alındı mobil ölçüleri (STS-83)', () => {
  it('mobil talep alındı kapsamında düğme min-height jetonu --hedef-min (44 px) ile verilir', () => {
    expect(css).toMatch(/\[data-vh-talep-alindi\]\[data-mob='1'\] button[^{]*\{[^}]*min-height:\s*var\(--hedef-min\)/)
  })

  it('başlık boyu piksel yazılmaz, mobil jetondan gelir (24 px kaynağı olcu.css kabuk kapsamı)', () => {
    expect(css).toMatch(/\[data-vh-teklif\]\[data-mob='1'\] h1\s*\{[^}]*font-size:\s*var\(--size-h1-mobil\)/)
    expect(css).not.toMatch(/font-size:\s*\d+px/)
  })
})
