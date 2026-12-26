#!/usr/bin/env node
'use strict'

/**
 * PreToolUse(Bash) — FIND KÖK KAPISI (ARC-460).
 *
 * Niçin: 26 Aralık'ta iki `find / -name ...` (02:54 ve 09:10) saatlerce diski taradı, CPU'yu %90'a çıkardı ve kod dizini
 * yenilemesi sunucu bekçisini aştı; `find C:/Users/<kullanıcı>` (ev klasörü) aynı sonucu verir. Kök ya da ev klasörü kökünden
 * `find` REDDEDİLİR. Serbest: `-maxdepth 0|1|2` taşıyan (sığ) arama ve daha dar bir yol (`find ~/.claude`, `find /tmp`).
 * Kapsanan kökler: `/`, `C:`, `C:/`, `C:\`, `/c`, `/c/Users`, `C:/Users`, `~`, `$HOME`, `${HOME}`, ev klasörü (os.homedir()),
 * ve `/c/Users/<ad>` / `C:/Users/<ad>` biçimleri.
 * Sınır: yalnız komut konumundaki `find` (zincir, `bash -c "..."`, `cmd //c "..."` iç komutu açılır); `xargs find`,
 * `$(...)` içi ve değişkenle kurulan yollar görülmez. Bozuk girdi, başka araç, kanca hatası → açık. Vana: VENTHUB_FIND_KOK_KAPISI_KAPAT=1.
 */
const os = require('node:os')
const path = require('node:path')

const ONEKLER = new Set(['time', 'nice', 'command', 'env', 'nohup', 'sudo'])

/** Tırnakları sökerek boşluktan böler (tek ve çift tırnak). */
function belirtecler(s) {
  const t = []
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g
  let m
  while ((m = re.exec(s))) t.push(m[1] ?? m[2] ?? m[3])
  return t
}

function duzle(y) {
  let s = String(y).replace(/\\/g, '/')
  if (s.length > 1) s = s.replace(/\/+$/, '')
  return s
}

/** Ev klasörünün ve sürücü kökünün her yazımı (git bash `/c/..` ve `C:/..`), küçük harf. */
function evAdaylari(ev) {
  const e = duzle(ev).toLowerCase()
  const k = new Set([e])
  const m = e.match(/^([a-z]):\/(.*)$/)
  if (m) k.add(`/${m[1]}/${m[2]}`)
  return k
}

/** Yol "geniş" mi: sürücü/kök, kullanıcılar klasörü ya da ev klasörü kökü. */
function genisMi(yol, ev = os.homedir()) {
  const s = duzle(yol)
  const kucuk = s.toLowerCase()
  if (kucuk === '' || kucuk === '/' || kucuk === '~' || kucuk === '$home' || kucuk === '${home}' || kucuk === '%userprofile%') return true
  if (/^[a-z]:$/.test(kucuk) || /^\/[a-z]$/.test(kucuk)) return true // C:  /c
  if (/^([a-z]:|\/[a-z])\/users$/.test(kucuk)) return true // C:/Users  /c/Users
  if (/^([a-z]:|\/[a-z])\/users\/[^/]+$/.test(kucuk)) return true // başka kullanıcı da ev kökü
  if (kucuk === '/users' || /^\/users\/[^/]+$/.test(kucuk) || /^\/home\/[^/]+$/.test(kucuk) || kucuk === '/home') return true
  return evAdaylari(ev).has(kucuk)
}

function sigMi(arg) {
  for (let i = 0; i < arg.length; i++) {
    if (arg[i] === '-maxdepth' && /^[0-2]$/.test(arg[i + 1] || '')) return true
  }
  return false
}

/** Saf: komuttaki geniş `find` taramaları → [{ yol }]. */
function genisFindler(komut, ev = os.homedir()) {
  const bulunan = []
  const parcalar = String(komut).split(/&&|\|\||;|\n|\|/)
  for (const ham of parcalar) {
    let t = belirtecler(ham.trim())
    while (t.length && (ONEKLER.has(t[0]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(t[0]))) t = t.slice(1)
    if (!t.length) continue
    const ic = t.findIndex((x) => /^(\/\/c|\/c|-Command|-c)$/i.test(x))
    if (ic !== -1 && /^(cmd(\.exe)?|powershell(\.exe)?|pwsh(\.exe)?|bash|sh)$/i.test(path.basename(t[0]))) {
      bulunan.push(...genisFindler(t.slice(ic + 1).join(' '), ev))
      continue
    }
    if (!/^find(\.exe)?$/i.test(path.basename(t[0]))) continue
    let i = 1
    while (i < t.length && /^-(H|L|P|D\w*|O\d)$/.test(t[i])) i++
    const yollar = []
    for (; i < t.length; i++) {
      if (t[i].startsWith('-') || t[i] === '(' || t[i] === '!') break
      yollar.push(t[i])
    }
    if (!yollar.length) continue // yolsuz find = çalışma klasörü
    if (sigMi(t)) continue
    for (const y of yollar) if (genisMi(y, ev)) bulunan.push({ yol: y })
  }
  return bulunan
}

function red(girdi, ev) {
  if (!girdi || girdi.tool_name !== 'Bash' || !girdi.tool_input || !girdi.tool_input.command) return null
  const b = genisFindler(girdi.tool_input.command, ev)
  if (!b.length) return null
  return (
    `FIND KÖK KAPISI (ARC-460): "find ${b[0].yol}" tüm diski ya da ev klasörünü tarar (26 Aralık: iki find saatlerce CPU'yu yedi, kod dizini yenilemesi düştü). ` +
    'Aradığını dar yerde ara: proje içinde `git ls-files | grep <ad>` ya da `find . -name <ad>`; kod için codebase_search / CodeGraph; ' +
    'dosyanın yerini biliyorsan ilgili klasör (`find C:/tmp -maxdepth 1`). Gerçekten kök gerekiyorsa `-maxdepth 2` ekle.'
  )
}

module.exports = { red, genisFindler, genisMi }

if (require.main === module) {
  try {
    if (process.env.VENTHUB_FIND_KOK_KAPISI_KAPAT !== '1') {
      const girdi = JSON.parse(require('node:fs').readFileSync(0, 'utf8'))
      const neden = red(girdi)
      try { require('./kanca-sayac.cjs').say('find-kok-kapisi', neden ? 'deny' : 'kosu', girdi && girdi.session_id) } catch { /* sayaç kancayı bozmaz */ }
      if (neden) {
        process.stdout.write(
          JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: neden } }),
        )
      }
    }
  } catch {
    // fail-open: ölçemediyse komut engellenmez
  }
  process.exit(0)
}
