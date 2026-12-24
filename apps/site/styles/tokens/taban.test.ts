import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/* TSR-150 MK-7: kendisi bağlantı olmayan bilgi kartı (marka kartı) data-etkin="cerceve" taşır; üstüne gelince yalnız kenar navy olur.
 * Kural taban.css'te tek yerde durur; bileşenler satır içi renk yazmaz. */
const css = readFileSync(join(__dirname, 'taban.css'), 'utf8')

describe('taban.css etkin durumları', () => {
  it('cerceve: üstüne gelince kenar navy, gölge ve yükselme yok', () => {
    const kural = css.split('\n').find((s) => s.startsWith('[data-etkin="cerceve"]:hover'))
    expect(kural, 'cerceve hover kuralı taban.css içinde olmalı').toBeTruthy()
    expect(kural).toContain('border-color:hsl(var(--primary-navy))')
    expect(kural).not.toContain('box-shadow')
    expect(kural).not.toContain('transform')
  })

  it('cerceve kuralı yalnız hover:hover ortamında geçerli (dokunmatikte yapışmaz)', () => {
    const medya = css.indexOf('@media (hover:hover){')
    const kural = css.indexOf('[data-etkin="cerceve"]:hover')
    expect(medya).toBeGreaterThan(-1)
    expect(kural).toBeGreaterThan(medya)
  })

  it('cerceve: kenar geçişi 160 ms (prototip), ortak hızlı süre 120 ms değişmez', () => {
    const kural = css.split('\n').find((s) => s.startsWith('[data-etkin="cerceve"]{'))
    expect(kural, 'cerceve geçiş kuralı taban.css içinde olmalı').toBeTruthy()
    expect(kural).toContain('transition:border-color 160ms')
    const hareket = readFileSync(join(__dirname, 'hareket.css'), 'utf8')
    expect(hareket).toContain('--hareket-hizli: 120ms')
  })
})

describe('taban.css odak halkası (TSR-150 EK-2, bilinçli fark, OPS onayı 21 Aralık)', () => {
  it("role=link tabindex=0 satırı odakta halka alır ve satır içi outline:none'ı ezer", () => {
    const kural = css.split('\n').find((s) => s.startsWith('[role="link"][tabindex="0"]:focus-visible'))
    expect(kural).toBeTruthy()
    expect(kural).toContain('outline:var(--odak-halka)!important')
  })

  it('çerçevesiz arama girişinin kabı odakta halka alır (liste arama kabı ve panel kendi kuralını korur)', () => {
    const kural = css.split('\n').find((s) => s.includes('input[data-cercevesiz]:focus-visible'))
    expect(kural).toContain(':not([data-vh-ara])')
    expect(kural).toContain(':not([data-panel-shell])')
    expect(kural).toContain('outline:var(--odak-halka)')
  })

  it('konum zorlaması sunucu çıktısındaki boşluksuz satır içi konumu da korur (başa dön düğmesi sabit kalır, TSR-192)', () => {
    /* React sunucu çıktısı `position:fixed` yazar (boşluksuz); yalnız `position: fixed` aranırsa düğme relative!important'a düşer. */
    for (const imza of ['[style*="position:absolute"]', '[style*="position:fixed"]', '[style*="position:sticky"]']) {
      const zorlama = css.split('\n').find((s) => s.includes('{position:relative!important}'))
      expect(zorlama, 'konum zorlama kuralı').toContain(imza)
      const dokunma = css.split('\n').find((s) => s.includes('::after{pointer-events:auto'))
      expect(dokunma, 'dokunma hedefi kuralı').toContain(imza)
    }
  })
})
