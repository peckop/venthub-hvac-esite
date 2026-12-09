#!/usr/bin/env node
'use strict'
/**
 * ENV YAZMA KAPISI — REC-410 S3 (sensitive-path-guard'ın Bash tarafı). Cetvel: izin-kapilari-standard.md §S3.
 *
 * ── NİÇİN VAR ──
 *
 * `sensitive-path-guard.cjs` `.env` ailesine Edit/Write'ı reddeder, ama yalnız o araçlara bağlı: Bash ile
 * `echo KEY=… >> .env.local` hiçbir kapıdan geçmiyordu. Kapı 2 (sır/anahtar yazma) Recep'te.
 *
 * ── ÖLÇÜM (09-28, bu makinedeki tüm kayıtlar) ──
 *
 * `.env` geçen 795 Bash komutunun 13'ü `.env` ailesine yazıyor. Çoğunluk zararsız: ana depodaki
 * `.env`/`.env.local`'ı bir worktree'ye AYNI ADLA kopyalamak (derleme için) ya da o kopyayı silmek.
 * Geri kalanı yeni içerik: başka projenin `.env`'ini üretmek, `~/.claude/.env.global`'a yazmak.
 *
 * ── KARAR ──
 *
 * Hedefi `.env` ailesi olan (`.env.example` hariç) her Bash yazması `ask`; iki istisna geçer:
 *   (a) `cp <kaynak>/.env[.x] <hedef>/.env[.x]` — kaynak ve hedef aynı ad, hedef ana depo DEĞİL
 *       (içerik zaten var olan dosyanın aynısı; yeni sır yazılmıyor);
 *   (b) `rm` — hedef ana depo DEĞİL (worktree kopyasının temizliği).
 * Ana depo = `git rev-parse --git-common-dir`'in üst dizini; çözülemezse her hedef ana depo sayılır.
 */
const path = require('path')
const { execFileSync } = require('child_process')

const ENV = /(^|[/\\])\.env(\.[^/\\\s]+)?$/
const envMi = (y) => ENV.test(String(y)) && !/\.example$/.test(String(y))

// ARC-296: takılan git (yük altında, kilitli indeks) kapıyı 30 sn zaman aşımına, onFailure=block ile de komutun
// reddine götürüyordu. git 5 sn'de kesilir; kesilince null döner ve "her hedef ana depo sayılır" (güvenli yön: sorar).
const GIT_ZAMAN_ASIMI_MS = 5000

function anaDepo(cwd, calistir = execFileSync) {
  try {
    const ortak = calistir('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
      timeout: GIT_ZAMAN_ASIMI_MS,
    }).trim()
    return path.dirname(ortak)
  } catch {
    return null
  }
}

const norm = (y) => path.resolve(String(y).replace(/^\/([a-zA-Z])\//, '$1:/')).replace(/\\/g, '/').toLowerCase()

/** Komutta sorulması gereken .env yazması varsa sebep, yoksa null. */
function incele(komut, cwd, ana, cikarici = require(path.join(__dirname, 'bash-write-targets.cjs'))) {
  const anaN = ana ? norm(ana) + '/' : null
  const anaDepoda = (y) => !anaN || norm(path.resolve(cwd, String(y).replace(/^\/([a-zA-Z])\//, '$1:/'))).startsWith(anaN)
  // Tırnak bilen bölme ile düz bölmenin BİRLEŞİMİ (ARC-363 B3): düz bölme tek başına `echo 'KEY=a;b' >> .env.local`
  // yazmasını tırnak içindeki `;` yüzünden görmüyordu. Birleşim yalnız sıkılaştırır.
  const k = String(komut)
  const parcalar = new Set([...cikarici.segmentle(k).segmentler, ...cikarici.duzBol(k)])
  for (const parca of parcalar) {
    const r = cikarici.yazmaHedefleri(parca)
    const hedefler = (r.hedefler || []).filter(envMi)
    if (!hedefler.length) continue
    const kelimeler = parca.trim().split(/\s+/).map((k) => k.replace(/^["']|["']$/g, ''))
    const komutAdi = kelimeler[0]
    for (const h of hedefler) {
      if (anaDepoda(h)) return '.env ailesine yazma ANA DEPODA: ' + path.basename(String(h))
      // rm/cp muafiyeti yalnız dış komutun kendi hedefine: ikame gövdesinden gelen hedef her zaman sorulur (ARC-363 güvenlik).
      // Dosyaya yönlendirme (rm x >> .env), süreç ikamesi <( >( ve ANSI-C $' muafiyeti düşürür (güvenlik incelemesi 2-3.
      // tur). 2>&1 ve 2>/dev/null dosyaya yazmaz, düşürmez (denetçi notu: worktree temizliği). Tek & gerekmez: tırnak
      // bilen bölme & ile ayırdığı için `rm x & echo K >> .env` parçası ayrıca sorulur (ölçüldü).
      const ikameli =
        /\$\(|`|<\(|>\(|\$'/.test(parca) ||
        />(?!>?\s*&(?:\d+|-)(?=\s|$|[;&|)])|>?\s*\/dev\/null(?=\s|$|[;&|)]))/.test(parca)
      if (komutAdi === 'rm' && !ikameli) continue
      if (komutAdi === 'cp' && !ikameli) {
        const argl = kelimeler.slice(1).filter((k) => !k.startsWith('-'))
        const kaynak = argl[argl.length - 2]
        if (kaynak && envMi(kaynak) && path.basename(kaynak) === path.basename(String(h))) continue
      }
      return '.env ailesine yeni icerik: ' + path.basename(String(h)) + ' (' + komutAdi + ')'
    }
  }
  return null
}

function main() {
  let girdi = {}
  try {
    girdi = JSON.parse(require('fs').readFileSync(0, 'utf8') || '{}')
  } catch {
    process.exit(0)
  }
  const komut = (girdi.tool_input || {}).command || ''
  if (girdi.tool_name !== 'Bash' || !/\.env/.test(komut)) process.exit(0)
  const cwd = girdi.cwd || process.cwd()
  let sebep
  try {
    sebep = incele(komut, cwd, anaDepo(cwd))
  } catch (e) {
    sebep = 'komut ayristirilamadi (' + ((e && e.message) || 'bilinmeyen') + ')'
  }
  if (!sebep) process.exit(0)
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: '[env-yazma-kapisi] ' + sebep + ' — sir dosyasi, Recep onayi gerekir (REC-410 S3).',
      },
    }),
  )
  process.exit(0)
}

module.exports = { incele, anaDepo, envMi, GIT_ZAMAN_ASIMI_MS }
if (require.main === module) main()
