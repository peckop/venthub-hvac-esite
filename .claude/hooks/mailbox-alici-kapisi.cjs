#!/usr/bin/env node
'use strict'

/**
 * PreToolUse(mcp__wrongstack-mailbox__mailbox_manage) — KISA ALICI KAPISI (REC-465 / M3).
 *
 * Niçin: posta kutusu `send` alıcıyı tam oturum kimliğiyle eşler; 8 haneli kısa kimlik hata vermeden
 * kabul edilir ve mesaj kimseye ulaşmaz (22 Aralık canlı ölçüm: to="ca8d9fdc" kabul edildi).
 * Yalnız bu kusur reddedilir: send + alıcı yalnız onaltılık hane ve 36 karakterden kısa.
 * Tam UUID, "*", "all", "@oturum", ad vb. geçer; bozuk girdi, başka eylem, kanca hatası → açık.
 * Vana: VENTHUB_MAILBOX_ALICI_KAPISI_KAPAT=1.
 */

function red(girdi) {
  if (!girdi || girdi.tool_name !== 'mcp__wrongstack-mailbox__mailbox_manage' || !girdi.tool_input) return null
  const g = girdi.tool_input
  if (g.action !== 'send') return null
  const to = typeof g.to === 'string' ? g.to.trim() : ''
  if (!/^[0-9a-f-]{4,35}$/i.test(to) || !/[0-9a-f]{4}/i.test(to)) return null
  return (
    `Alıcı "${to}" kısa kimlik: posta kutusu kısa kimliği çözmez, mesaj sessizce kaybolur. ` +
    'Alıcıyı TAM oturum kimliğiyle (36 karakter) yaz; açık pencereye mesaj için SendMessage kullan.'
  )
}

module.exports = { red }

if (require.main === module) {
  try {
    if (process.env.VENTHUB_MAILBOX_ALICI_KAPISI_KAPAT !== '1') {
      const neden = red(JSON.parse(require('fs').readFileSync(0, 'utf8')))
      if (neden) {
        process.stdout.write(
          JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: neden } }),
        )
      }
    }
  } catch {
    // fail-open: ölçemediyse gönderim engellenmez
  }
  process.exit(0)
}
