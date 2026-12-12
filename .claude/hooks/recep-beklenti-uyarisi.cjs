#!/usr/bin/env node
// recep-beklenti-uyarisi — Stop ÖLÇERİ + UserPromptSubmit UYARICISI (ARC-166; Recep 16 Ekim: "hem benden bir şey
// beklenmiyor yazıyorsunuz hem beklenen iş var"; OPS onayı ARC-166).
//
// KURAL: turun SON asistan metni "senden bir şey istemiyor/beklemiyor/beklenmiyor" derken
//   (a) o pencerenin panosunda recep-bekliyor / karar-bekliyor / recep-teyidi-bekliyor etiketli AÇIK kart varsa, ya da
//   (b) aynı metindeki tabloda Durum sütunu "Onayında" olan bir satır varsa
// çelişki vardır: Recep'e hem "bekleyen yok" hem "bekleyen var" denmiştir.
//
// GERİ ÇEVİRMEZ (OPS 7 Kasım dersi, soz-bekcisi ile aynı): Stop'ta exit 2 cevabı ekrana düştükten sonra yeniden yazdırır,
// Recep aynı mesajı iki kez görür. Bu yüzden iki aşama:
//   1. Stop (hook_event_name "Stop" ya da yok): bulguyu durum dosyasına yazar, exit 0.
//   2. UserPromptSubmit: durum dosyası varsa KIRMIZI uyarıyı modele additionalContext olarak verir ve dosyayı SİLER (bir kez).
// FAIL-OPEN ama sessiz değil: okunamayan girdi/Kanban stderr'e yazılır, tur geçer. Pano okunamazsa yalnız (b) çalışır.
// Vana: VENTHUB_RECEP_BEKLENTI_KAPAT=1. Test için: RECEP_BEKLENTI_KANBAN (sahte betik), RECEP_BEKLENTI_DURUM_DIZINI.
//
// settings.json'a bağlama: Stop (kartsiz-beklenti-kapisi'nin yanına) ve UserPromptSubmit; bu dosya tek başına etkisizdir.
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { kuyrukSatirlari } = require('./transkript-kuyrugu.cjs')
const { turuOku } = require('./kartsiz-beklenti-kapisi.cjs')

const ETIKETLER = ['recep-bekliyor', 'karar-bekliyor', 'recep-teyidi-bekliyor']
// "senden bir şey istemiyor/istemiyorum/beklemiyor/beklemiyorum/beklenmiyor/istenmiyor" (+ "şu an"/"şimdi"/"hiçbir").
const SENDEN_YOK = /\bsenden\s+(?:şu\s+an\s+|şimdi\s+)?(?:bir|hiçbir)\s+(?:şey|beklentim)\s+(?:istenmiyor|istemiyor(?:um)?|beklemiyor(?:um)?|beklenmiyor|yok)\b/i
const TIRNAK = /«[^»]*»|"[^"]*"|“[^”]*”|`[^`]*`/g
const SEPARATOR = /^\s*\|[\s:|-]+\|\s*$/

const ascii = (s) =>
  String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')

function hucreler(satir) {
  return String(satir).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((h) => h.trim())
}

/** Metindeki tablolarda Durum sütunu "Onayında" olan satırların kısa metinleri. Tırnak/kod içi alıntı sayılmaz. */
function onayindaSatirlari(metin) {
  const satirlar = String(metin).replace(/```[\s\S]*?```/g, ' ').split(/\r?\n/)
  const bulunan = []
  for (let i = 0; i < satirlar.length - 1; i++) {
    if (!/^\s*\|/.test(satirlar[i]) || !SEPARATOR.test(satirlar[i + 1])) continue
    const baslik = hucreler(satirlar[i])
    const durum = baslik.findIndex((h) => /^durum$/i.test(h.replace(/\*/g, '')))
    if (durum < 0) continue
    for (let k = i + 2; k < satirlar.length && /^\s*\|/.test(satirlar[k]); k++) {
      const h = hucreler(satirlar[k])
      if (/^onay[ıi]nda$/i.test((h[durum] || '').replace(/\*/g, '').trim().toLocaleLowerCase('tr'))) bulunan.push(satirlar[k].trim().slice(0, 140))
    }
  }
  return bulunan
}

/** Tırnaklı/kod içi alıntıdaki cümle çelişki sayılmaz ("…" diye örnek anan satır). */
function sendenYokMu(metin) {
  const temiz = String(metin).replace(/```[\s\S]*?```/g, ' ').replace(TIRNAK, ' ')
  return SENDEN_YOK.test(temiz)
}

function kanbanBetigi() {
  return process.env.RECEP_BEKLENTI_KANBAN || path.resolve(__dirname, '..', '..', 'scripts', 'board', 'kanban-anlik.cjs')
}

/** Pencerenin rol adı (ARAC, OPS…). Okunamazsa ''. Alt ajan (agent_id) → '' (kural yalnız müdür penceresi içindir). */
function rolBul(girdi) {
  try {
    if (!girdi || girdi.agent_id) return ''
    const pk = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'pencere-kimligi.cjs'))
    return String(pk.rolAdi(pk.agentAdi({ cwd: girdi.cwd, agentType: girdi.agent_type })) || '')
  } catch {
    return ''
  }
}

/** Rolün panosundaki açık, Recep'e bağlı etiketli kartlar. Dönüş: { kartlar: ['ARC-5 …'] } ya da { olculemedi }. */
function acikBeklentiKartlari(rol) {
  if (!rol) return { kartlar: [] }
  const arg = [kanbanBetigi(), '--acik', '--kisa']
  for (const e of ETIKETLER) arg.push('--label', e)
  const r = spawnSync(process.execPath, arg, { encoding: 'utf8', timeout: 8000, maxBuffer: 8 * 1024 * 1024 })
  if (r.error || r.status !== 0) return { olculemedi: 'Kanban betiği çalışmadı (' + (r.error ? r.error.code || r.error.message : 'çıkış ' + r.status) + ')' }
  let govde
  try {
    govde = JSON.parse(String(r.stdout).trim())
  } catch {
    return { olculemedi: 'Kanban cevabı çözülemedi' }
  }
  if (!govde || govde.ok === false || !Array.isArray(govde.tasks)) return { olculemedi: 'Kanban okunamadı' }
  // GEO-SEO rolünün panosu 'VentHub SEO' (denetçi bulgusu, ölçüldü).
  const rolAscii = ascii(rol) === 'geo-seo' ? 'seo' : ascii(rol)
  const kartlar = []
  for (const t of govde.tasks) {
    const task = t && t.task
    if (!task) continue
    if (task.status === 'completed' || task.status === 'archived' || task.status === 'failed' || task.columnId === 'done') continue
    const baslik = ascii((t.board && t.board.title) || '')
    if (!(baslik === rolAscii || baslik.endsWith(' ' + rolAscii))) continue
    kartlar.push(String(task.title || '').slice(0, 90))
  }
  return { kartlar }
}

/** Saf karar: { cakisma: bool, kartlar, tablo, olculemedi }. */
function degerlendir(metin, kartKaynagi) {
  if (!sendenYokMu(metin)) return { cakisma: false, kartlar: [], tablo: [] }
  const tablo = onayindaSatirlari(metin)
  const k = kartKaynagi()
  const kartlar = k.kartlar || []
  return { cakisma: kartlar.length > 0 || tablo.length > 0, kartlar, tablo, ...(k.olculemedi ? { olculemedi: k.olculemedi } : {}) }
}

function uyariMetni(s) {
  const parcalar = []
  if (s.kartlar.length) parcalar.push('açık Recep beklentisi kartı: ' + s.kartlar.slice(0, 3).join(' | ') + (s.kartlar.length > 3 ? ' (+' + (s.kartlar.length - 3) + ')' : ''))
  if (s.tablo.length) parcalar.push('aynı mesajın tablosunda "Onayında" satırı: ' + s.tablo.slice(0, 2).join(' | '))
  return (
    '⚠KIRMIZI (ARC-166): önceki cevabında Recep\'e "senden bir şey istemiyor/beklemiyor" yazdın, ama ' +
    parcalar.join('; ') +
    '. Bu iki cümle birlikte doğru olamaz. Bu turda tek satırla düzelt: neyin beklendiğini söyle ya da kartın/satırın gerçek durumunu ölç.'
  )
}

function durumDizini() {
  return process.env.RECEP_BEKLENTI_DURUM_DIZINI || path.join(os.homedir(), '.claude', 'mod-durum')
}
const durumYolu = (oturum) => path.join(durumDizini(), 'recep-beklenti-uyari-' + String(oturum).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) + '.txt')

function main() {
  if (process.env.VENTHUB_RECEP_BEKLENTI_KAPAT === '1') process.exit(0)
  let raw = ''
  process.stdin.on('data', (c) => {
    raw += c
  })
  process.stdin.on('end', () => {
    let input
    try {
      input = JSON.parse(raw)
    } catch {
      process.stderr.write('[recep-beklenti-uyarisi] stdin okunamadi, karisilmadi\n')
      process.exit(0)
    }
    if (!input || typeof input !== 'object') {
      process.stderr.write('[recep-beklenti-uyarisi] girdi nesne degil, karisilmadi\n')
      process.exit(0)
    }
    const oturum = input.session_id || 'x'
    // 2. aşama: yeni kullanıcı turu — bekleyen uyarı varsa bir kez ver ve sil.
    if (input.hook_event_name === 'UserPromptSubmit') {
      try {
        const yol = durumYolu(oturum)
        if (fs.existsSync(yol)) {
          const metin = fs.readFileSync(yol, 'utf8').trim()
          fs.unlinkSync(yol)
          if (metin) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: metin } }) + '\n')
        }
      } catch (e) {
        process.stderr.write('[recep-beklenti-uyarisi] uyari okunamadi (' + ((e && e.code) || (e && e.message) || 'bilinmeyen') + ')\n')
      }
      process.exit(0)
    }
    // 1. aşama: Stop — ölç ve kaydet; geri çevirme.
    const tp = input.transcript_path
    if (!tp || !fs.existsSync(tp)) process.exit(0)
    try {
      const kayitlar = []
      for (const s of kuyrukSatirlari(tp)) {
        try {
          kayitlar.push(JSON.parse(s))
        } catch {
          /* yut */
        }
      }
      const tur = turuOku(kayitlar)
      if (!tur || !tur.sonMetin || !sendenYokMu(tur.sonMetin)) process.exit(0)
      const s = degerlendir(tur.sonMetin, () => acikBeklentiKartlari(rolBul(input)))
      if (s.olculemedi) process.stderr.write('[recep-beklenti-uyarisi] pano olculemedi: ' + s.olculemedi + ' (yalniz tablo kontrolu)\n')
      if (s.cakisma) {
        fs.mkdirSync(durumDizini(), { recursive: true })
        fs.writeFileSync(durumYolu(oturum), uyariMetni(s) + '\n', 'utf8')
      }
    } catch (e) {
      process.stderr.write('[recep-beklenti-uyarisi] olculemedi (' + ((e && e.code) || (e && e.message) || 'bilinmeyen') + '), karisilmadi\n')
    }
    process.exit(0)
  })
}

module.exports = { sendenYokMu, onayindaSatirlari, degerlendir, uyariMetni, acikBeklentiKartlari, ETIKETLER, SENDEN_YOK }

if (require.main === module) main()
