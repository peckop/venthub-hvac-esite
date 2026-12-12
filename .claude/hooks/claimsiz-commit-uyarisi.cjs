#!/usr/bin/env node
// claimsiz-commit-uyarisi — PreToolUse(Bash) UYARICISI (ARC-113, OPS-120 madde 4; OPS onayı 12 Aralık).
//
// NİÇİN: müdür pencereleri şerit claim'i almak ZORUNDA değil (canlılık satırı bilgidir, ◦ŞERİTSİZ MÜDÜR PENCERESİ). Uyarı
// gerçek risk anına taşındı: pencere claim'siz ve ÇOK DOSYALI bir commit atmak üzereyken tek satır hatırlatır
// ("başka pencere aynı dosyalara dokunuyor olabilir, board.cjs claim al"). Kapıyı GEVŞETMEZ, yeni engel de koymaz.
//
// KURAL: komut `git commit` içeriyorsa, oturumun canlı bir şerit claim'i yoksa ve commit'e girecek dosya sayısı ≥ ESIK (6)
// ise additionalContext olarak tek satır uyarı verir. Alt ajan (agent_id) için sessiz (claim ebeveynindir).
// Dosya sayısı: komutta `git add`/`-a`/`--all` yoksa hazırlık alanı (`git diff --cached`), varsa çalışma ağacı değişikliği.
// BLOKLAMAZ (exit hep 0). FAIL-OPEN ama sessiz değil: pano/git okunamazsa stderr'e yazar. Vana: VENTHUB_CLAIMSIZ_COMMIT_KAPAT=1.
// settings.json kaydı OPS kapısıdır (PreToolUse, matcher Bash); bu dosya tek başına etkisizdir.
'use strict'
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ESIK = Number(process.env.VENTHUB_CLAIMSIZ_COMMIT_ESIK) > 0 ? Number(process.env.VENTHUB_CLAIMSIZ_COMMIT_ESIK) : 6
// `git commit-tree` commit DEĞİLDİR; `--no-pager`/`-P`/`-C dir`/`-c k=v` genel seçenekleri commit'ten önce gelebilir (denetçi bulguları, PR 2917).
const COMMIT = /(?:^|[\s;&|(])git(?:\s+(?:-[cC]\s+\S+|--no-pager|-P))*\s+commit(?![\w-])/
const EKLEME = /(?:^|[\s;&|(])git\s+add\b|\bcommit\b[^;&|]*\s(?:-[a-zA-Z]*a[a-zA-Z]*|--all)\b/

function commitMi(komut) {
  return COMMIT.test(String(komut || ''))
}
function calismaAgaciMi(komut) {
  return EKLEME.test(String(komut || ''))
}

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 5000, maxBuffer: 4 * 1024 * 1024 })
  if (r.error || r.status !== 0) return null
  return String(r.stdout).split(/\r?\n/).filter(Boolean)
}

/** `git -C <dizin> commit` hedef deposu (cwd'ye göre çözülür); yoksa cwd. */
function hedefDizin(cwd, komut) {
  const m = /(?:^|[\s;&|(])git\s+(?:[^;&|]*?\s)?-C\s+("[^"]+"|'[^']+'|\S+)/.exec(String(komut || ''))
  return m ? path.resolve(cwd, m[1].replace(/^["']|["']$/g, '')) : cwd
}

/** Commit'e girecek dosya sayısı; okunamazsa null. */
function dosyaSayisi(cwdAna, komut) {
  const cwd = hedefDizin(cwdAna, komut)
  const satirlar = calismaAgaciMi(komut) ? git(cwd, ['status', '--porcelain']) : git(cwd, ['diff', '--cached', '--name-only'])
  return satirlar === null ? null : satirlar.length
}

/** Saf karar. */
function karar({ komut, agentId, claimVar, sayi, esik = ESIK }) {
  if (agentId) return { uyar: false, sebep: 'alt-ajan' }
  if (!commitMi(komut)) return { uyar: false, sebep: 'commit-degil' }
  if (claimVar) return { uyar: false, sebep: 'claim-var' }
  if (sayi === null || sayi === undefined) return { uyar: false, sebep: 'sayi-okunamadi' }
  if (sayi < esik) return { uyar: false, sebep: 'az-dosya' }
  return { uyar: true, sebep: 'claimsiz-cok-dosya' }
}

function uyariMetni(sayi) {
  return (
    '⚠CLAIMSIZ COMMIT (ARC-113): bu pencerenin canlı şerit claim\'i yok ve commit ' +
    sayi +
    ' dosya içeriyor. Başka pencere aynı dosyalara dokunuyor olabilir; çok dosyalı işte önce `node scripts/board/board.cjs claim --sid <sid> --lane <şerit> --globs "<desenler>"`. Bloklanmadı.'
  )
}

function main() {
  if (process.env.VENTHUB_CLAIMSIZ_COMMIT_KAPAT === '1') process.exit(0)
  let raw = ''
  process.stdin.on('data', (c) => {
    raw += c
  })
  process.stdin.on('end', () => {
    let input
    try {
      input = JSON.parse(raw)
    } catch {
      process.stderr.write('[claimsiz-commit-uyarisi] stdin okunamadi, karisilmadi\n')
      process.exit(0)
    }
    if (!input || typeof input !== 'object') process.exit(0)
    const komut = input.tool_input && input.tool_input.command
    if (input.tool_name !== 'Bash' || !commitMi(komut) || input.agent_id) process.exit(0)
    const sid = input.session_id || ''
    try {
      const board = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'board.cjs'))
      const claimVar = !!sid && board.liveClaims().some((c) => c && c.sid === sid)
      const sayi = claimVar ? null : dosyaSayisi(input.cwd || process.cwd(), komut)
      const k = karar({ komut, agentId: input.agent_id, claimVar, sayi })
      if (k.uyar) {
        process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: uyariMetni(sayi) } }) + '\n')
      }
    } catch (e) {
      process.stderr.write('[claimsiz-commit-uyarisi] olculemedi (' + ((e && (e.code || e.message)) || 'bilinmeyen') + '), karisilmadi\n')
    }
    process.exit(0)
  })
}

module.exports = { commitMi, calismaAgaciMi, hedefDizin, karar, uyariMetni, ESIK }

if (require.main === module) main()
