import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/* TSR-130 (VE-143): telefonda kayıt üst çubuğu ‹ gösterirken sayfa başlığındaki ikinci ‹ (data-panel-geri) çizilmez.
 * Kural belge.css'te ve düğmenin satır içi display'ini geçmek için !important taşır; PanelShell o düğmeyi hâlâ çiziyor. */
describe('telefon kabuk başlığında tek geri düğmesi', () => {
  const css = readFileSync(path.join(process.cwd(), 'styles/tokens/belge.css'), 'utf8')
  const panelShell = readFileSync(path.join(process.cwd(), 'components/ds/shell/PanelShell.tsx'), 'utf8')

  it('kayıt üst çubuğundan sonraki başlıkta data-panel-geri gizlenir', () => {
    expect(css).toMatch(/\[data-tel-kayit-ust\] \+ \[data-baslik-komut\] \[data-panel-sayfa-ust\] \[data-panel-geri\]\{display:none!important\}/)
  })

  it('gizlenen öznitelik PanelShell tarafından gerçekten basılıyor (kural boşa gitmez)', () => {
    expect(panelShell).toContain('data-panel-geri')
  })
})
