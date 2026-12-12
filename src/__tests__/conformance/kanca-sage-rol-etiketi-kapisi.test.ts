/** INV-KANCA-SAGE-ROL-1 · ARC-164: rol etiketsiz sage remember reddedilir; yalnız etiket eksikliği reddedilir. */
import { spawnSync } from 'node:child_process'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const YOL = path.resolve(process.cwd(), '.claude', 'hooks', 'sage-rol-etiketi-kapisi.cjs')
const AD = 'mcp__wrongstack-sage__remember'

const kos = (girdi: unknown, env: Record<string, string> = {}) =>
  spawnSync(process.execPath, [YOL], {
    input: typeof girdi === 'string' ? girdi : JSON.stringify(girdi),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })

describe('INV-KANCA-SAGE-ROL-1', () => {
  it('etiketsiz (yok, boş dizi, boş dize, dizi değil) kayıt reddedilir', () => {
    for (const audience of [undefined, {}, { roles: [] }, { roles: [' '] }, { roles: 'arac' }]) {
      const r = kos({ tool_name: AD, tool_input: { text: 'ders', audience } })
      expect(r.status).toBe(0)
      expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, JSON.stringify(audience)).toBe('deny')
    }
  })

  it('alt ajan no_auto_audience ile etiketsiz yazamaz', () => {
    const r = kos({ tool_name: AD, agent_type: 'arac-arastirmaci', tool_input: { text: 'x', no_auto_audience: true } })
    expect(r.stdout).toContain('deny')
  })

  it('geçer: etiketli, alt ajanın otomatik rolü, başka araç, bozuk girdi, vana', () => {
    for (const [girdi, env] of [
      [{ tool_name: AD, tool_input: { text: 'x', audience: { roles: ['arac'] } } }, {}],
      [{ tool_name: AD, agent_type: 'arac-arastirmaci', tool_input: { text: 'x' } }, {}],
      [{ tool_name: 'mcp__wrongstack-sage__memory_search', tool_input: {} }, {}],
      ['bozuk{', {}],
      ['null', {}],
      [{ tool_name: AD, tool_input: { text: 'x' } }, { VENTHUB_SAGE_ROL_KAPISI_KAPAT: '1' }],
    ] as [unknown, Record<string, string>][]) {
      const r = kos(girdi, env)
      expect(r.status).toBe(0)
      expect(r.stdout, JSON.stringify(girdi)).toBe('')
    }
  })
})
