#!/usr/bin/env node
'use strict'

/**
 * PreToolUse(Agent) — ALT AJAN DİZİN/DAL HATIRLATMASI (ARC-162, OPS-168 ÜRÜN B4).
 *
 * Niçin: uygulayıcı alt ajan yanlış ağaca/dala yazabiliyor. Kural (ARAC-kurallar 7): görev metni çalışma dizinini ve dalı
 * yazar, ajan işe başlamadan doğrular. Bu kanca yazabilen alt ajan açılırken metinde ikisi yoksa HATIRLATIR; bloklamaz.
 * Salt-okuma tipleri (arastirmaci/curutucu/dogrulayici, Explore, Plan) kapsam dışı. FAIL-OPEN. Vana: VENTHUB_ALT_AJAN_DIZIN_KAPAT=1.
 */

const YAZAN = /(^$|-uygulayici$|^general-purpose$|^claude$|^fork$)/

function uyari(girdi) {
  const g = (girdi && girdi.tool_input) || {}
  if (girdi.tool_name !== 'Agent' || !YAZAN.test(String(g.subagent_type || ''))) return null
  if (g.isolation === 'worktree') return null // kendi ağacını alır
  const metin = String(g.prompt || '').toLocaleLowerCase('tr')
  const dizin = /çalışma dizini|depo dizini|show-toplevel/.test(metin)
  const dal = /\bdal[ıa]?\b|show-current|branch/.test(metin)
  if (dizin && dal) return null
  return (
    'ALT AJAN: görev metninde ' + [dizin ? null : 'çalışma dizini', dal ? null : 'dal'].filter(Boolean).join(' ve ') +
    ' yok. Ekle: "çalışma dizini: <yol>, dal: <ad>; işe başlamadan git rev-parse --show-toplevel ve git branch --show-current ' +
    'ile doğrula, uymuyorsa dur ve açana yaz" (ARAC-kurallar 7).'
  )
}

module.exports = { uyari }

if (require.main === module) {
  try {
    if (process.env.VENTHUB_ALT_AJAN_DIZIN_KAPAT !== '1') {
      const u = uyari(JSON.parse(require('fs').readFileSync(0, 'utf8')))
      if (u) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: u } }))
    }
  } catch {
    // fail-open: kanca bozulursa ajan açılışı etkilenmez
  }
  process.exit(0)
}
