#!/usr/bin/env node
'use strict'

/**
 * PreToolUse hook (matcher SendMessage ve mcp__ccd_session_mgmt__send_message) — PENCERE KİLİDİ KAPISI (ARC-212, ARC-420).
 *
 * İKİNCİ KANAL (ARC-420): `send_message` alıcısı `session_id` alanındadır ve hep bir oturumdur (alt ajan yok), bu yüzden
 * departmana çözülmeyen alıcı reddedilir. Tek istisna departman penceresinden "parent" (onu başlatan OPS).
 *
 * NİÇİN: Recep "başka pencere açma" dediğinde bunu OPS `node scripts/board/pencere-kilidi.cjs --koy ARAC` ile yazar;
 * kural hafızada durunca OPS iki gün üst üste çiğnedi. Bu kanca kilidi gönderim anında okur: alıcı izinli değilse
 * mesaj GİTMEZ ve gönderene izinlilerin listesi döner. Kilit dosyası yoksa HİÇBİR ŞEY değişmez.
 *
 * KAPI SIKILAŞTIRIR, GEVŞETMEZ: yeni bir red yolu ekler; var olan hiçbir kapıya dokunmaz. Eşleme ve karar mantığı
 * scripts/board/pencere-kilidi.cjs'te (alıcı adı / UUID / local_ kimliği → departman; ayrıntı orada).
 *
 * FAIL-OPEN: stdin bozuk, araç SendMessage değil, `to` metin değil, kilit dosyası okunamıyor → mesaj gider. Tek istisna
 * sesli: kilit dosyası VAR ama BOZUKSA mesaj gider ve gönderene tek satır uyarı verilir (sessizce korumasız kalma).
 *
 * stdin: { tool_name, tool_input: { to, message }, cwd, agent_type, session_id }
 * Çıkış: DAİMA 0. Red: stdout'a { hookSpecificOutput: { hookEventName:'PreToolUse', permissionDecision:'deny',
 * permissionDecisionReason } }.
 */

const fs = require('fs')
const path = require('path')

function modul() {
  return require(path.join(__dirname, '..', '..', 'scripts', 'board', 'pencere-kilidi.cjs'))
}

function yaz(nesne) {
  try {
    fs.writeSync(1, JSON.stringify(nesne) + '\n')
  } catch {
    /* stdout kapalı: karar iletilemedi, mesaj yine gider */
  }
}

/** Göndericinin rolü: pencere ajanı (`arac-pencere`) → ARAC, yoksa oturum kimliğinden. Bilinmezse ''. */
function gonderenRoluBul(girdi, kilit) {
  try {
    const pk = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'pencere-kimligi.cjs'))
    const rol = pk.rolAdi(pk.agentAdi({ cwd: girdi.cwd, agentType: girdi.agent_type }))
    return rol || kilit.rolOturumdan(girdi.session_id) || ''
  } catch {
    return ''
  }
}

function calistir() {
  let girdi
  try {
    girdi = JSON.parse(fs.readFileSync(0, 'utf8') || '{}')
  } catch {
    return
  }
  const ccd = !!girdi && girdi.tool_name === 'mcp__ccd_session_mgmt__send_message'
  if (!girdi || (girdi.tool_name !== 'SendMessage' && !ccd)) return
  const alici = girdi.tool_input && (ccd ? girdi.tool_input.session_id : girdi.tool_input.to)
  if (typeof alici !== 'string' || !alici.trim()) return

  const kilit = modul()
  const o = kilit.kilitOku()
  if (o.durum === 'yok') return
  if (o.durum === 'bozuk') {
    yaz({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        additionalContext: `PENCERE KİLİDİ dosyası var ama okunamıyor (${o.sebep}); kilit UYGULANMADI. Düzeltmek için: node scripts/board/pencere-kilidi.cjs --koy <ROL> ya da --kaldir.`,
      },
    })
    return
  }

  const mesaj = girdi.tool_input && typeof girdi.tool_input.message === 'string' ? girdi.tool_input.message : ''
  const gonderenRol = gonderenRoluBul(girdi, kilit)
  if (ccd && alici === 'parent' && gonderenRol && gonderenRol !== kilit.DAIMA_IZINLI) return
  const cozum = ccd && kilit.aliciCoz(alici).tip === 'ad' ? { tip: 'kimlik-cozulemedi' } : undefined
  const sonuc = kilit.karar({ kilit: o.kilit, alici, cozum, gonderenRol, mesaj, gelen: kilit.gelenOku() })
  if (sonuc.izin) return

  const koyulma = kilit.saatOnce(o.kilit.koyulma)
  const neden =
    `PENCERE KİLİDİ: Recep "başka pencere açma" dedi${koyulma ? ` (${koyulma} kondu)` : ''}. İzinli departmanlar: ${sonuc.izinliler.join(', ')}. ` +
    `"${alici}" gönderilmedi (${sonuc.sebep}). Kartı yaz; göndermek gerekiyorsa Recep'e cevabında sor. Departman sana yazdıysa ` +
    'ona 30 dakika boyunca cevap verebilirsin. Kilidi yalnız Recep\'in sözüyle node scripts/board/pencere-kilidi.cjs --kaldir ile kaldır.'
  try { require('./kanca-sayac.cjs').say('pencere-kilidi-kapisi', 'deny') } catch { /* sayaç kancayı bozmaz */ }
  yaz({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: neden } })
}

if (require.main === module) {
  try { require('./kanca-sayac.cjs').say('pencere-kilidi-kapisi', 'kosu') } catch { /* sayaç kancayı bozmaz */ }
  try {
    calistir()
  } catch {
    // fail-open
  }
  process.exit(0)
}

module.exports = { calistir }
