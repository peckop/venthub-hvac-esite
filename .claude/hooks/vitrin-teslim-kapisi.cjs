#!/usr/bin/env node
'use strict'
/**
 * VİTRİN TESLİM KAPISI — ARC-418. PreToolUse, matcher `mcp__wrongstack-kanban__kanban_manage`.
 *
 * Niçin: 15 Ara, yeni.venthub menü bağlantıları 404 iken testler yeşil diye "sayfalar açıldı" dendi; testler yerel derlemeye karşı koşuyordu.
 * Ne yapar: vitrin kartı Done'a taşınırken, yayındaki adrese karşı koşan testin (`.github/workflows/yeni-site-canli.yml`,
 * ALTYAPI) yeşilini gösteren, PASSED bir kanıt satırı arar; yoksa DENY.
 * Vitrin kartı: `vitrin` / `yeni-site` etiketi, ya da açıklamada `apps/site/app/…/(vitrin)` yolu.
 * Fail-open: test dosyası depoda yoksa (henüz kurulmadı), kart/veritabanı okunamazsa, `kanit-muaf` etiketliyse sessiz geçer.
 * Vana: VENTHUB_VITRIN_KAPI_KAPAT=1. Salt okur; settings.json kaydı OPS'ta.
 */
const fs = require('node:fs')
const path = require('node:path')
const { doneIstegiMi, veritabaniYolu } = require('./done-kanit-kapisi.cjs')

const CANLI_TEST = 'yeni-site-canli.yml'
const ETIKET = new Set(['vitrin', 'yeni-site'])
const YOL = /apps\/site\/app\/\S*\(vitrin\)/

const NEDEN =
  "VİTRİN TESLİM KAPISI (ARC-418): vitrin kartı, yeni.venthub'a karşı koşan tarayıcı testi yeşil kanıtı olmadan Done'a geçemez. " +
  'Yol: add_check (checkType command) → checkNotes `gh run view <koşu-no> --exit-status` ve koşunun adı ' +
  CANLI_TEST +
  ' olsun (ör. `gh run list --workflow ' +
  CANLI_TEST +
  ' --limit 1` ile no bul), verify_completion passed, sonra taşı. Kanıtsız kalacaksa OPS `kanit-muaf` etiketini verir.'

function vitrinKartiMi(kart) {
  const etiketler = (kart.etiketler || []).map((e) => String(e).toLowerCase())
  return etiketler.some((e) => ETIKET.has(e)) || YOL.test(String(kart.aciklama || ''))
}

/** Passed bir kanıt satırı, canlı testi `--exit-status` ile mi gösteriyor? */
function canliKanitiVarMi(kart) {
  return (kart.kriterler || []).some((k) => {
    const n = String((k && k.notes) || '')
    return k && k.status === 'passed' && n.includes(CANLI_TEST) && /gh\s+run\s+(view|watch)\b/.test(n) && n.includes('--exit-status')
  })
}

/** @returns {string} red metni ya da '' */
function degerlendir(kart, testKurulu) {
  if (!testKurulu || !kart) return ''
  const etiketler = (kart.etiketler || []).map((e) => String(e).toLowerCase())
  if (etiketler.includes('kanit-muaf') || etiketler.includes('karar-verildi')) return ''
  if (!vitrinKartiMi(kart) || canliKanitiVarMi(kart)) return ''
  return NEDEN
}

function kartiOku(dbYolu, taskId) {
  let db
  try {
    if (!fs.existsSync(dbYolu)) return null
    process.removeAllListeners('warning')
    const { DatabaseSync } = require('node:sqlite')
    db = new DatabaseSync(dbYolu, { readOnly: true })
    const satirlar = db
      .prepare(
        "select t.value as kart from kanban_boards b, json_each(b.payload, '$.tasks') t " +
          "where json_extract(t.value,'$.id') = ? or substr(json_extract(t.value,'$.id'), 1, length(?)) = ? limit 3"
      )
      .all(taskId, taskId, taskId)
    const kartlar = satirlar.map((s) => JSON.parse(s.kart))
    const k = kartlar.find((x) => x.id === taskId) || (kartlar.length === 1 ? kartlar[0] : null)
    return k ? { etiketler: k.labels, aciklama: k.description, kriterler: k.successCriteria } : null
  } catch {
    return null
  } finally {
    try {
      db && db.close()
    } catch {
      /* kapanış hatası önemsiz */
    }
  }
}

function main() {
  if (process.env.VENTHUB_VITRIN_KAPI_KAPAT === '1') return
  const girdi = JSON.parse(fs.readFileSync(0, 'utf8'))
  if (!doneIstegiMi(girdi)) return
  const kok = process.env.VENTHUB_VITRIN_KOK || path.join(__dirname, '..', '..')
  const kurulu = fs.existsSync(path.join(kok, '.github', 'workflows', CANLI_TEST))
  const red = degerlendir(kurulu ? kartiOku(veritabaniYolu(), girdi.tool_input.taskId) : null, kurulu)
  if (!red) return
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: red } }))
}

if (require.main === module) {
  try {
    main()
  } catch {
    /* kanca asla araç akışını bozmaz */
  }
  process.exit(0)
}

module.exports = { degerlendir, vitrinKartiMi, canliKanitiVarMi, NEDEN, CANLI_TEST }
