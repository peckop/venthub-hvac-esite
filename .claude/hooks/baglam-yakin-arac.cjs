#!/usr/bin/env node
'use strict'
/**
 * BAĞLAM YAKIN, ARAÇ ÇAĞRISI KOLU — ARC-372 (OPS onayı, 8 Aralık 2026).
 *
 * NİÇİN: "COMPACT YAKIN" uyarısı yalnız UserPromptSubmit'te (defter-tazelik-satiri → baglam-doluluk) basılıyordu.
 * Mesajsız uzun turda bağlam uyarı eşiğinden tetiğe (~490k) araç çıktılarıyla çıkıyor; 5-8 Aralık'ta 44 otomatik
 * compact'ın 10'unda ilk uyarı compact'tan 1 dk'dan az önce geldi (docs/audits/compact-esik-olcumu-2026-12-08.md).
 *
 * NE YAPAR: her PostToolUse'ta kaydın SON 512 KB'ını baglam-doluluk.sonBaglam ile okur (tam okuma yok). Bağlam uyarı
 * eşiğinin (baglam-doluluk.esikler) üstündeyse ve bu oturumda bu doluluk için henüz uyarmadıysa tek satır uyarı verir
 * ve işaret dosyası yazar. Bağlam eşiğin altına inince (compact sonrası) işaret silinir: ikinci dolulukta yine uyarır.
 * Alt ajan (agent_id) sessiz. Fail-open: her hata sessiz çıkış. Vana: VENTHUB_BAGLAM_YAKIN_ARAC_KAPAT=1.
 */
const fs = require('node:fs')
const path = require('node:path')

const bd = require('./baglam-doluluk.cjs')

function isaretYolu(sid, dizin) {
  return path.join(dizin, `.baglam-yakin-${String(sid).replace(/[^\w-]/g, '').slice(0, 64)}`)
}

/** SAF karar: { uyari: metin|null, isaret: 'yaz'|'sil'|null }. */
function karar(token, pencere, isaretVar) {
  if (token === null || token === undefined) return { uyari: null, isaret: null }
  const alti = token === bd.COMPACT_SONRASI || token < bd.esikler(pencere).yakin
  if (alti) return { uyari: null, isaret: isaretVar ? 'sil' : null }
  if (isaretVar) return { uyari: null, isaret: null }
  return { uyari: bd.satir(token, pencere), isaret: 'yaz' }
}

function calistir(girdi, dizin) {
  if (girdi.agent_id || !girdi.session_id || !girdi.transcript_path) return null
  const yol = isaretYolu(girdi.session_id, dizin)
  const k = karar(bd.sonBaglam(girdi.transcript_path), bd.compactPenceresi(), fs.existsSync(yol))
  if (k.isaret === 'yaz') {
    fs.mkdirSync(dizin, { recursive: true })
    // wx: aynı mesajdaki paralel araç çağrılarından yalnız biri işareti alır ve uyarır
    fs.writeFileSync(yol, String(Date.now()), { flag: 'wx' })
  } else if (k.isaret === 'sil') {
    fs.rmSync(yol, { force: true })
  }
  return k.uyari
}

if (require.main === module) {
  try {
    if (process.env.VENTHUB_BAGLAM_YAKIN_ARAC_KAPAT !== '1') {
      const girdi = JSON.parse(fs.readFileSync(0, 'utf8') || '{}')
      const dizin = require(path.join(__dirname, '..', '..', 'scripts', 'hijyen', 'sage-enjeksiyon-defteri.cjs')).panoDizini()
      const uyari = calistir(girdi, dizin)
      if (uyari) {
        process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: uyari } }) + '\n')
      }
    }
  } catch {
    /* fail-open: bağlam uyarısı aracı durdurmaz */
  }
}

module.exports = { karar, calistir, isaretYolu }
