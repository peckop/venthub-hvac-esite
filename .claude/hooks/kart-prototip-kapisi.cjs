#!/usr/bin/env node
'use strict'

/**
 * PreToolUse hook (kanban_manage add_task) — YENİ SİTE KARAR KARTI "PROTOTİP:" SATIRI (ARC-404, OPS 11 Aralık öz-değerlendirme 3).
 *
 * NİÇİN: 11 Aralık'ta OPS adres sorularını prototipe bakmadan Recep'e sordu (OPS-701) ve VRP-37 kararı prototip kuralıyla
 * çelişip 7 dakikada geri alındı; "Recep'e araştırmadan soru" sınıfı 5+ kez tekrarladı. Prototipte cevabı olan konu Recep'e gitmez.
 *
 * NE YAPAR: kart yeni-site/ERP/VRP konusundaysa (etiket `defter:yeni-site-gecis`, `yeni-site`, `erp`, `vrp`) VE Recep'e bağlanıyorsa
 * (etiket `recep-bekliyor` ya da `karar-bekliyor`) VE açıklamada dolu bir "PROTOTİP: <dosya:satır>" ya da
 * "PROTOTİP: yok — aranan: <yer>" satırı yoksa kartı AÇTIRMAZ (permissionDecision deny).
 *
 * BEDEL (bilinen sınır): kanca satırın VARLIĞINI görür, doğruluğunu görmez; satır uydurulabilir. "yok" cevabı ise "aranan:" ister.
 * FAIL-OPEN: girdi okunamaz/etiket yok/başka eylem → kart açılır. Vana: VENTHUB_PROTOTIP_KAPISI_KAPAT=1.
 *
 * stdin: { tool_name, tool_input: { action, title, description, labels } }
 */

const fs = require('node:fs')

const ARAC_ADI = 'mcp__wrongstack-kanban__kanban_manage'
const VANA = 'VENTHUB_PROTOTIP_KAPISI_KAPAT'

const KONU_ETIKETLERI = new Set(['defter:yeni-site-gecis', 'yeni-site', 'erp', 'vrp'])
const KARAR_ETIKETLERI = new Set(['recep-bekliyor', 'karar-bekliyor'])

// Satır başında ya da " · " / "|" ayracından sonra; "yok" ise "aranan:" şart, aksi halde ":" sonrası dolu bir değer yeter.
const SATIR_RE = /(?:^|\n|·|\|)[ \t\r#>*_\-\d.)]*PROTOT[İI]P[ \t*_]*:[ \t*_]*([^\r\n]+)/giu
const YOK_RE = /^yok(?![\p{L}\d])/iu
const ARANAN_RE = /aranan\s*:\s*[^\s—·|]/iu

/** Etiket kümesi (küçük harf) → karta konu ve karar etiketi birlikte mi uyuyor? */
function kapsamda(etiketler) {
  const e = new Set((Array.isArray(etiketler) ? etiketler : []).filter((x) => typeof x === 'string').map((x) => x.trim().toLowerCase()))
  return [...e].some((x) => KONU_ETIKETLERI.has(x)) && [...e].some((x) => KARAR_ETIKETLERI.has(x))
}

/** Açıklamada geçerli bir PROTOTİP satırı var mı? */
function satirVar(aciklama) {
  const metin = String(aciklama || '')
  for (const m of metin.matchAll(SATIR_RE)) {
    const deger = m[1].trim().replace(/^[\s*_]+/, '')
    if (!deger) continue
    if (YOK_RE.test(deger)) {
      if (ARANAN_RE.test(deger)) return true
      continue
    }
    return true
  }
  return false
}

/** Saf çekirdek. @returns {string|null} ret gerekçesi ya da null */
function karar(girdi) {
  if (!girdi || girdi.action !== 'add_task' || !kapsamda(girdi.labels)) return null
  if (satirVar(girdi.description)) return null
  return (
    'KART AÇILMADI (ARC-404): yeni site/ERP/VRP konusunda Recep\'e bağlanan kartın açıklamasında "PROTOTİP:" satırı yok. ' +
    'Önce prototipe bak (C:/tmp/ops653/site, IS-TAKIP); cevap oradaysa Recep\'e sorma. Açıklamaya "PROTOTİP: <dosya:satır>" ' +
    'ya da "PROTOTİP: yok — aranan: <yer>" satırı ekle. (Kanca satırın varlığını görür, doğruluğunu görmez.) ' +
    `Vana: ${VANA}=1.`
  )
}

function calistir() {
  if (process.env[VANA] === '1') return
  const girdi = JSON.parse(fs.readFileSync(0, 'utf8') || '{}')
  if (girdi.tool_name !== ARAC_ADI) return
  const gerekce = karar(girdi.tool_input)
  if (gerekce) {
    fs.writeSync(1, JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: gerekce } }) + '\n')
  }
}

module.exports = { kapsamda, satirVar, karar }

if (require.main === module) {
  try {
    calistir()
  } catch {
    // fail-open
  }
  process.exit(0)
}
