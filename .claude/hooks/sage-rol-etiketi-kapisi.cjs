#!/usr/bin/env node
'use strict'

/**
 * PreToolUse(mcp__wrongstack-sage__remember) — ROL ETİKETİ KAPISI (ARC-164 madde 1, OPS-168 O10).
 *
 * Niçin: derslerin yarısı rol etiketsizdi; dosya dersi kancası etiketsizi sona atar. `audience.roles` boşsa kayıt REDDEDİLİR.
 * Muafiyet yok: MCP sunucusu (sage-mcp) otomatik rol eklemez, müdür pencerelerinde de agent_type doludur (PR 2950 denetçisi).
 * Yalnız etiket eksikliği reddedilir; bozuk girdi, başka araç, kanca hatası → açık. Vana: VENTHUB_SAGE_ROL_KAPISI_KAPAT=1.
 */

function red(girdi) {
  if (!girdi || girdi.tool_name !== 'mcp__wrongstack-sage__remember' || !girdi.tool_input) return null
  const g = girdi.tool_input
  const roller = g.audience && g.audience.roles
  if (Array.isArray(roller) && roller.some((r) => String(r || '').trim())) return null
  return (
    'Ders rol etiketi olmadan kaydedilmez: audience.roles=["<rol>"] ekle (ör. ["arac"]; birden çok rolü ilgilendiriyorsa hepsini yaz), ' +
    'tags=["<rol>","ders"] ile aynı çağrıyı yinele.'
  )
}

module.exports = { red }

if (require.main === module) {
  try {
    if (process.env.VENTHUB_SAGE_ROL_KAPISI_KAPAT !== '1') {
      const neden = red(JSON.parse(require('fs').readFileSync(0, 'utf8')))
      if (neden) {
        process.stdout.write(
          JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: neden } }),
        )
      }
    }
  } catch {
    // fail-open: ölçemediyse kayıt engellenmez
  }
  process.exit(0)
}
