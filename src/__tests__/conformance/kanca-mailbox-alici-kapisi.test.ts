/** INV-KANCA-MAILBOX-ALICI-1 · REC-465: kısa (tam UUID olmayan onaltılık) alıcıya send reddedilir; yalnız bu kusur. */
import { spawnSync } from 'node:child_process'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const YOL = path.resolve(process.cwd(), '.claude', 'hooks', 'mailbox-alici-kapisi.cjs')
const AD = 'mcp__wrongstack-mailbox__mailbox_manage'
const UUID = 'ca8d9fdc-865e-4fe8-97fc-fdb5f02b7d07'

const kos = (girdi: unknown, env: Record<string, string> = {}) =>
  spawnSync(process.execPath, [YOL], {
    input: typeof girdi === 'string' ? girdi : JSON.stringify(girdi),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })

describe('INV-KANCA-MAILBOX-ALICI-1', () => {
  it('kısa kimlikli send reddedilir (8 hane, büyük harf, boşluklu, önek)', () => {
    for (const to of ['ca8d9fdc', 'CA8D9FDC', ' ca8d9fdc ', UUID.slice(0, 35), 'ca8d9fdc-865e']) {
      const r = kos({ tool_name: AD, tool_input: { action: 'send', to, type: 'note' } })
      expect(r.status).toBe(0)
      expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, to).toBe('deny')
    }
  })

  it('geçer: tam UUID, *, all, @oturum, ad, başka eylem, bozuk girdi, vana', () => {
    for (const [girdi, env] of [
      [{ tool_name: AD, tool_input: { action: 'send', to: UUID } }, {}],
      [{ tool_name: AD, tool_input: { action: 'send', to: '*' } }, {}],
      [{ tool_name: AD, tool_input: { action: 'send', to: 'all' } }, {}],
      [{ tool_name: AD, tool_input: { action: 'send', to: '@ca8d9fdc' } }, {}],
      [{ tool_name: AD, tool_input: { action: 'send', to: 'leaders' } }, {}],
      [{ tool_name: AD, tool_input: { action: 'send' } }, {}],
      [{ tool_name: AD, tool_input: { action: 'ack', to: 'ca8d9fdc' } }, {}],
      [{ tool_name: 'mcp__wrongstack-mailbox__mailbox_read', tool_input: { to: 'ca8d9fdc' } }, {}],
      ['bozuk{', {}],
      ['null', {}],
      [{ tool_name: AD, tool_input: { action: 'send', to: 'ca8d9fdc' } }, { VENTHUB_MAILBOX_ALICI_KAPISI_KAPAT: '1' }],
    ] as [unknown, Record<string, string>][]) {
      const r = kos(girdi, env)
      expect(r.status).toBe(0)
      expect(r.stdout, JSON.stringify(girdi)).toBe('')
    }
  })
})
