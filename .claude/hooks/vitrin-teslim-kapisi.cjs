#!/usr/bin/env node
'use strict'
/**
 * VİTRİN TESLİM KAPISI — ARC-418. PreToolUse, matcher `mcp__wrongstack-kanban__kanban_manage`.
 *
 * Niçin: 15 Ara, yeni.venthub menü bağlantıları 404 iken testler yeşil diye "sayfalar açıldı" dendi; testler yerel derlemeye karşı koşuyordu.
 * Ne yapar: vitrin kartı Done'a taşınırken, yayındaki adrese karşı koşan testin (`.github/workflows/yeni-site-canli.yml`,
 * ALTYAPI) yeşilini gösteren, PASSED bir kanıt satırı arar; yoksa DENY.
 * Vitrin kartı: OPS'un verdiği `vitrin-sayfa` etiketi, ya da açıklamada `apps/site/app/…/(vitrin)` yolu (`yeni-site`/`vitrin` etiketleri
 * altyapı ve karar kartlarını da kapsadığı için kullanılmaz). Kanıt: `command` türünde, passed, birebir KANIT_KALIBI satırı; iş akışının
 * `name:` alanı yeni-site-canli olmalı. Sınır: koşunun bu değişiklikten sonraki commit'e ait olduğu ölçülmez.
 * Fail-open: test dosyası depoda yoksa (henüz kurulmadı), kart/veritabanı okunamazsa, `kanit-muaf` etiketliyse sessiz geçer.
 * Vana: VENTHUB_VITRIN_KAPI_KAPAT=1. Salt okur; settings.json kaydı OPS'ta.
 */
const fs = require('node:fs')
const path = require('node:path')
const { doneIstegiMi, veritabaniYolu } = require('./done-kanit-kapisi.cjs')

const CANLI_TEST = 'yeni-site-canli.yml'
const ETIKET = 'vitrin-sayfa'
const AD = 'yeni-site-canli'
// gh tek komutta hem sonucu hem iş akışı adını denetler; verify_completion komutu kabuksuz koşturur (yorum/`||` işlemez).
const KANIT_KALIBI = /^gh run view \d+ --json workflowName,conclusion -q 'if \.conclusion=="success" and \.workflowName=="yeni-site-canli" then \. else error\("kanit degil"\) end'$/
const YOL = /apps\/site\/app\/\S*\(vitrin\)/

const ORNEK = `gh run view <koşu-no> --json workflowName,conclusion -q 'if .conclusion=="success" and .workflowName=="${AD}" then . else error("kanit degil") end'`

const NEDEN =
  "VİTRİN TESLİM KAPISI (ARC-418): vitrin sayfa kartı, yeni.venthub'a karşı koşan tarayıcı testi yeşil kanıtı olmadan Done'a geçemez. " +
  'Yol: `gh run list --workflow ' + CANLI_TEST + ' --limit 1` ile koşu no bul; add_check (checkType command), checkNotes birebir: ' +
  ORNEK + ' ; verify_completion passed, sonra taşı. Kanıtsız kalacaksa OPS `kanit-muaf` etiketini verir.'

function vitrinKartiMi(kart) {
  const etiketler = (kart.etiketler || []).map((e) => String(e).toLowerCase())
  return etiketler.includes(ETIKET) || YOL.test(String(kart.aciklama || ''))
}

/** Passed, command türünde, birebir kanıt komutu var mı? */
function canliKanitiVarMi(kart) {
  // add_check status'u elle yazabilir; satır verify_completion raporunda da koşulup passed olmalı (not değişince rapor silinir).
  const kosulan = new Set(((kart.rapor && kart.rapor.checks) || []).filter((c) => c && c.status === 'passed').map((c) => c.checkId))
  return (kart.kriterler || []).some(
    (k) => k && k.type === 'command' && k.status === 'passed' && kosulan.has(k.id) && KANIT_KALIBI.test(String(k.notes || '').trim())
  )
}

/** @returns {string} red metni ya da '' */
function degerlendir(kart, testKurulu) {
  if (!testKurulu || !kart) return ''
  const etiketler = (kart.etiketler || []).map((e) => String(e).toLowerCase())
  if (etiketler.includes('kanit-muaf') || etiketler.includes('karar-verildi') || kart.kolon === 'done') return ''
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
    return k ? { etiketler: k.labels, aciklama: k.description, kriterler: k.successCriteria, rapor: k.verificationReport, kolon: k.columnId } : null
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

function koklar() {
  if (process.env.VENTHUB_VITRIN_KOK) return [process.env.VENTHUB_VITRIN_KOK]
  const kendi = path.join(__dirname, '..', '..')
  try {
    return [kendi, require('../../tools/wrongstack-mcp/posta-kutusu.cjs').kanonikKok(kendi)]
  } catch {
    return [kendi]
  }
}

function main() {
  if (process.env.VENTHUB_VITRIN_KAPI_KAPAT === '1') return
  const girdi = JSON.parse(fs.readFileSync(0, 'utf8'))
  if (!doneIstegiMi(girdi)) return
  // Eski daldaki worktree'de dosya henüz yoksa ana ağaca da bak (kanonik kök).
  const kurulu = koklar().some((kok) => fs.existsSync(path.join(kok, '.github', 'workflows', CANLI_TEST)))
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
