/** INV-KANCA-ALT-AJAN-DIZIN-1 · ARC-162: yazabilen alt ajan açılırken görev metninde dizin ve dal yoksa hatırlatılır; bloklamaz. */
import { spawnSync } from 'node:child_process'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const YOL = path.resolve(process.cwd(), '.claude', 'hooks', 'alt-ajan-dizin-hatirlatma.cjs')

const kos = (tool_input: Record<string, unknown> | string) =>
  spawnSync(process.execPath, [YOL], {
    input: typeof tool_input === 'string' ? tool_input : JSON.stringify({ tool_name: 'Agent', tool_input }),
    encoding: 'utf8',
  })

describe('INV-KANCA-ALT-AJAN-DIZIN-1', () => {
  it('yazan ajan + metinde dizin/dal yok → hatırlatır, çıkış 0', () => {
    const r = kos({ subagent_type: 'urun-uygulayici', prompt: 'sayfayı düzelt' })
    expect(r.status).toBe(0)
    expect(JSON.parse(r.stdout).hookSpecificOutput.additionalContext).toContain('çalışma dizini ve dal yoktu')
  })

  it('yalnız dal eksikse yalnız onu söyler', () => {
    const r = kos({ prompt: 'Çalışma dizini: C:/x. Sayfayı düzelt.' })
    expect(r.stdout).toContain('görev metninde dal yoktu')
  })

  it('kendi worktree’si yalnız dizini karşılar; dal yine istenir', () => {
    const r = kos({ subagent_type: 'urun-uygulayici', isolation: 'worktree', prompt: 'düzelt' })
    expect(r.stdout).toContain('görev metninde dal yoktu')
  })

  it('susar: ikisi de yazılı, salt-okuma ajanı, kendi worktree’si, bozuk girdi', () => {
    for (const g of [
      { subagent_type: 'general-purpose', prompt: 'Çalışma dizini: C:/x, dal: arac/y. İşe başla.' },
      { subagent_type: 'urun-curutucu', prompt: 'farkı oku' },
      { subagent_type: 'urun-uygulayici', isolation: 'worktree', prompt: 'dal: urun/x. düzelt' },
      { subagent_type: 'general-purpose', prompt: 'C:\\Users\\a\\venthub-hvac içinde, daldan ayrılma.' },
      { subagent_type: 'general-purpose', prompt: 'Salt-okuma tarama yap.' },
      'bozuk{',
      'null',
    ]) {
      const r = kos(g)
      expect(r.status).toBe(0)
      expect(r.stdout, JSON.stringify(g)).toBe('')
    }
  })
})
