#!/usr/bin/env node
'use strict'

/**
 * PreToolUse(Bash) — FIND KÖK KAPISI (ARC-460).
 *
 * GÜVENLİK KAPISI DEĞİLDİR: dalgınlıkla başlatılan tüm disk taramasını durduran bir UYARIDIR; kimse atlatmaya çalışmıyor.
 * Tırnak/ters bölü/heredoc/here-string/yorum kaçışları BİLİNÇLİ OLARAK kapsam dışı; ayrıştırıcıyı büyütme (OPS, 26 Aralık).
 * Engelleyici kusur yalnız meşru komutu yanlış yere durdurmak ya da kapının çökmesidir.
 *
 * Niçin: 26 Aralık'ta iki `find / -name ...` (02:54 ve 09:10) saatlerce diski taradı, CPU'yu %90'a çıkardı ve kod dizini
 * yenilemesi sunucu bekçisini aştı; `find C:/Users/<kullanıcı>` (ev klasörü) aynı sonucu verir. Kök ya da ev klasörü kökünden
 * `find` REDDEDİLİR. Serbest: `-maxdepth 0|1|2` taşıyan (sığ) arama ve daha dar bir yol (`find ~/.claude`, `find /tmp`).
 * Kapsanan kökler: `/`, `C:`, `C:/`, `C:\`, `/c`, `/mnt/c`, `/cygdrive/c`, `/c/Users`, `C:/Users`, `~`, `~ad`, `$HOME`, `${HOME}`,
 * `$USERPROFILE`, ev klasörü (os.homedir()), `/c/Users/<ad>`; `/.`, `/./`, `/*` sonekleri düzleştirilir; `cd <geniş> && find .`
 * ve çalışma klasörü geniş iken yolsuz/`.` find de reddedilir.
 * Komut ayrıştırma: tırnak ve heredoc içi bölünmez (commit/PR gövdesi yanlış reddedilmez); zincir, alt kabuk `( )`/`{ }`,
 * `if/then/do`, `timeout`/`nice`/`time` önekleri, `bash -c|-lc|-ic`, `cmd //c`, `eval` iç komutu açılır.
 * Sınır: `xargs find`, `$(...)` içi, değişkenle kurulan yol ve `find` dışı kök taramaları (`ls -R /`, `du /`, `grep -r x /`)
 * görülmez (ARC-462). Bozuk girdi, başka araç, kanca hatası → açık. Vana: VENTHUB_FIND_KOK_KAPISI_KAPAT=1.
 */
const os = require('node:os')
const path = require('node:path')

/** Komutun önüne gelebilen ve find'ı sarmayan sözcükler. */
const ONEKLER = new Set(['time', 'nice', 'command', 'env', 'nohup', 'sudo', 'timeout', 'then', 'do', 'else', 'elif', 'if', 'while', 'until', '!', 'exec'])

/** Tırnakları sökerek boşluktan böler (tek ve çift tırnak). */
function belirtecler(s) {
  const t = []
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g
  let m
  while ((m = re.exec(s))) t.push(m[1] ?? m[2] ?? m[3])
  return t
}

/** Komutu `&& || ; \n |` ve `&` üzerinden böler; tırnak içi ve heredoc gövdesi bölünmez. */
function parcala(komut) {
  const s = String(komut)
  const parcalar = []
  let akim = ''
  let tirnak = ''
  let heredoc = null
  const bitir = () => {
    if (akim.trim()) parcalar.push(akim)
    akim = ''
  }
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (heredoc) {
      // heredoc gövdesi: sonlandırıcı satıra dek atlanır
      const son = s.indexOf('\n', i)
      const satir = s.slice(i, son === -1 ? s.length : son).trim()
      if (satir === heredoc) heredoc = null
      i = son === -1 ? s.length : son
      continue
    }
    if (tirnak) {
      akim += c
      if (c === tirnak) tirnak = ''
      continue
    }
    if (c === '"' || c === "'") {
      tirnak = c
      akim += c
      continue
    }
    const h = s.slice(i).match(/^<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/)
    if (h) {
      heredoc = h[2]
      akim += ' '
      const son = s.indexOf('\n', i)
      i = son === -1 ? s.length : son
      bitir()
      continue
    }
    if (c === '\n' || c === ';' || c === '|' || c === '&') {
      bitir()
      while (s[i + 1] === c || (c === '&' && s[i + 1] === '|')) i++ // && || ;; birlikte
      continue
    }
    akim += c
  }
  bitir()
  return parcalar
}

function duzle(y) {
  let s = String(y).replace(/\\/g, '/')
  s = s.replace(/^\/(mnt|cygdrive)\/([a-zA-Z])(?=\/|$)/, '/$2')
  s = s.replace(/\/\*+$/, '/') // /* → /  (kabuk kökün çocuklarına açar)
  if (/^[A-Za-z]:\//.test(s) || s.startsWith('/') || s.startsWith('~')) s = path.posix.normalize(s)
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
  if (kucuk === '' || kucuk === '/' || kucuk === '~' || kucuk === '$home' || kucuk === '${home}') return true
  if (kucuk === '%userprofile%' || kucuk === '$userprofile' || kucuk === '${userprofile}' || kucuk === '$homepath') return true
  if (/^~[a-z0-9_.-]+$/.test(kucuk)) return true // ~ad
  if (/^[a-z]:$/.test(kucuk) || /^\/[a-z]$/.test(kucuk)) return true // C:  /c
  if (/^([a-z]:|\/[a-z])\/users$/.test(kucuk)) return true // C:/Users  /c/Users
  if (/^([a-z]:|\/[a-z])\/users\/[^/]+$/.test(kucuk)) return true // başka kullanıcı da ev kökü
  if (kucuk === '/users' || /^\/users\/[^/]+$/.test(kucuk) || /^\/home\/[^/]+$/.test(kucuk) || kucuk === '/home') return true
  return evAdaylari(ev).has(kucuk)
}

/** `-maxdepth 0|1|2` (ilk eylemden önce) varsa arama sığdır. */
function sigMi(arg) {
  for (let i = 0; i < arg.length; i++) {
    if (/^-(exec|execdir|ok|okdir)$/.test(arg[i])) break
    if (arg[i] === '-maxdepth' && /^0*[0-2]$/.test(arg[i + 1] || '')) return true
  }
  return false
}

/** Komut konumundaki sözcüklerden öneki ve ayraç artıklarını (`(`, `{`, `then`, `timeout 60`) ayıkla. */
function onekSoy(t) {
  let a = t.slice()
  for (;;) {
    if (!a.length) return a
    const bas = a[0].replace(/^[({]+/, '')
    if (bas !== a[0]) {
      a[0] = bas
      if (!bas) a = a.slice(1)
      continue
    }
    if (ONEKLER.has(a[0]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(a[0])) {
      const timeout = a[0] === 'timeout'
      a = a.slice(1)
      if (timeout) {
        while (a.length) {
          if (/^(-s|-k|--signal|--kill-after)$/.test(a[0])) a = a.slice(2) // seçeneğin değeri de gider
          else if (a[0].startsWith('-') || /^\d+(\.\d+)?[smhd]?$/.test(a[0])) a = a.slice(1)
          else break
        }
      }
      continue
    }
    return a
  }
}

/** Saf: komuttaki geniş `find` taramaları → [{ yol }]. `cwd` geniş ise yolsuz/`.` find de geniş sayılır. */
function genisFindler(komut, ev = os.homedir(), cwd) {
  const bulunan = []
  let cwdGenis = !!cwd && genisMi(cwd, ev)
  for (const ham of parcala(komut)) {
    const t = onekSoy(belirtecler(ham.trim()))
    if (!t.length) continue
    const ad = path.basename(t[0]).toLowerCase()
    if (ad === 'cd' || ad === 'pushd') {
      cwdGenis = t[1] ? genisMi(t[1], ev) : false
      continue
    }
    if (ad === 'eval') {
      bulunan.push(...genisFindler(t.slice(1).join(' '), ev, cwdGenis ? '/' : undefined))
      continue
    }
    const ic = t.findIndex((x) => /^(\/\/c|\/c|-Command|-[a-z]*c)$/i.test(x))
    if (ic !== -1 && /^(cmd|powershell|pwsh|bash|sh|zsh)(\.exe)?$/i.test(ad)) {
      bulunan.push(...genisFindler(t.slice(ic + 1).join(' '), ev, cwdGenis ? '/' : undefined))
      continue
    }
    if (!/^find(\.exe)?$/i.test(ad)) continue
    let i = 1
    while (i < t.length && /^-(H|L|P|D\w*|O\d)$/.test(t[i])) i++
    const yollar = []
    for (; i < t.length; i++) {
      if (t[i].startsWith('-') || t[i] === '(' || t[i] === '!') break
      yollar.push(t[i])
    }
    if (sigMi(t)) continue
    if (!yollar.length) {
      if (cwdGenis) bulunan.push({ yol: '(çalışma klasörü)' })
      continue
    }
    for (const y of yollar) {
      if (genisMi(y, ev) || (cwdGenis && (y === '.' || y === './'))) bulunan.push({ yol: y })
    }
  }
  return bulunan
}

function red(girdi, ev) {
  if (!girdi || girdi.tool_name !== 'Bash' || !girdi.tool_input || !girdi.tool_input.command) return null
  const b = genisFindler(girdi.tool_input.command, ev, girdi.cwd)
  if (!b.length) return null
  return (
    `FIND KÖK KAPISI (ARC-460): "find ${b[0].yol}" tüm diski ya da ev klasörünü tarar (26 Aralık: iki find saatlerce CPU'yu yedi, kod dizini yenilemesi düştü). ` +
    'Aradığını dar yerde ara: proje içinde `git ls-files | grep <ad>` ya da `find . -name <ad>`; kod için codebase_search / CodeGraph; ' +
    'dosyanın yerini biliyorsan ilgili klasör (`find C:/tmp -maxdepth 1`). Gerçekten kök gerekiyorsa `-maxdepth 2` ekle.'
  )
}

module.exports = { red, genisFindler, genisMi, parcala }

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
