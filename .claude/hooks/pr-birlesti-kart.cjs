'use strict'
/**
 * PR BİRLEŞTİ → KART KAPAT HATIRLATMASI (ARC-235, OPS 1 Kasım) — PostToolUse · Bash.
 *
 * NİÇİN: PR birleşince kartı kapatmayı tetikleyen adım yoktu (REC-376 #1334 Eylül'de bitti, kart ay sonra To Do).
 * `merge-ritueli.cjs --merge` kendi "KART KAPAT" satırını basar; pencereler çoğu zaman doğrudan `gh pr merge`
 * kullanıyor (merge-sonrasi-ileri-sar.cjs aynı boşluk için var). Bu kanca o yolu kapatır.
 *
 * NE YAPAR: komut `gh pr merge <N>` ise PR'ı okur; BİRLEŞMİŞSE gövdedeki `Kanban: <no>` satırından
 * "KART KAPAT" satırını pencereye döner (ortak mantık: scripts/board/kart-kapat.cjs). Ritüel komutunda susar
 * (satırı zaten bastı). Otomatik Done YOK.
 *
 * GÜVENLİK: salt-okuma (gh pr view), fail-open (her hata sessiz çıkış 0), çıktı ≤ 600 karakter, tek gh çağrısı
 * 15 sn tavanlı (harness ~60 sn'de kancayı öldürür). VANA: VENTHUB_PR_KART_KANCA=0 kancayı kapatır.
 */
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const MERGE = /\bgh\s+pr\s+merge\s+(?:--\S+\s+)*#?(\d+)\b/
const TAVAN = 600

/** Komuttan PR numarası; merge değilse ya da ritüel komutuysa null. */
function prNumarasi(komut) {
  if (typeof komut !== 'string' || /merge-ritueli\.cjs/.test(komut)) return null
  const m = MERGE.exec(komut)
  return m ? m[1] : null
}

/** Kanca gövdesi: {tool_input:{command}} → satır metni ya da null. `oku` ve `depo` test için enjekte edilir. */
function satir(girdi, oku = prOku) {
  const pr = prNumarasi(girdi && girdi.tool_input && girdi.tool_input.command)
  if (!pr) return null
  const p = oku(pr)
  if (!p || p.state !== 'MERGED') return null
  const { kartKapatSatirlari } = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'kart-kapat.cjs'))
  return kartKapatSatirlari(pr, p.body, undefined, p.title).join('\n').slice(0, TAVAN)
}

// ARC-454 (OPS 25 Aralık): AÇILIŞ UYARISI. `gh pr create` ve `gh pr edit --body` sonrası gövdede kart işareti ("Kanban: <no> (sürüyor|kapatır)")
// ya da apps/site PR'ında "Şartname:" satırı eksikse tek satır uyarı basar; ritüel ve CI kapısı ise eksiği CI yeşil olduktan SONRA yakalayıp
// gövde düzenlemesiyle CI'yı baştan koşturuyordu. Karar işlevleri ritüelle ve CI ile AYNIDIR (kart-kapat-otomatik.isaretKapisi, pr-sartname-kapisi.degerlendir).
// Kapı değil uyarı: fail-open. VANA: VENTHUB_PR_ACILIS_UYARI=0.
const OLUSTUR = /\bgh\s+pr\s+create\b/
const DUZENLE = /\bgh\s+pr\s+edit\s+(?:--\S+\s+)*#?(\d+)\b[^\n]*--body\b/
const PR_URL = /github\.com\/peckop\/venthub-hvac-esite\/pull\/(\d+)/i

function cikti(tr) {
  if (tr == null) return ''
  if (typeof tr === 'string') return tr
  try {
    return [tr.stdout, tr.stderr, tr.output].filter((x) => typeof x === 'string').join('\n')
  } catch {
    return ''
  }
}

/** Açılış/gövde-düzenleme komutundan PR numarası; başka komutta null. */
function acilisPrNumarasi(girdi) {
  const komut = girdi && girdi.tool_input && girdi.tool_input.command
  if (typeof komut !== 'string') return null
  if (OLUSTUR.test(komut)) {
    const m = PR_URL.exec(cikti(girdi.tool_response))
    return m ? m[1] : null
  }
  const d = DUZENLE.exec(komut)
  return d ? d[1] : null
}

/** Saf: PR verisinden uyarı satırları (boş = eksik yok). `p`: {body, author:{login}, headRefName, files:[{path}]}. */
function acilisEksikleri(p) {
  const eksik = []
  const { isaretKapisi } = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'kart-kapat-otomatik.cjs'))
  const k = isaretKapisi(p.body, p.author && p.author.login, p.headRefName)
  if (k.dur) eksik.push(String(k.mesaj || '').replace(/\s*\(gh api[^)]*\),?\s*ritüeli yeniden koş\.?$/, '').trim())
  if (Array.isArray(p.files)) {
    const { degerlendir } = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'pr-sartname-kapisi.cjs'))
    const s = degerlendir({ govde: p.body, dosyalar: p.files.map((f) => f && f.path).filter(Boolean) })
    if (!s.gecti && s.tur === 'sartname-yok') eksik.push('Gövdede "Şartname: <ÖN EK>-<sayı>" satırı yok (apps/site sayfa kodu değişiyor; CI kapısı kırmızı verir).')
  }
  return eksik
}

/** Açılış uyarısı satırı ya da null. `oku` test için enjekte edilir. */
function acilisSatiri(girdi, oku = acilisOku) {
  const pr = acilisPrNumarasi(girdi)
  if (!pr) return null
  const p = oku(pr)
  if (!p) return null
  const eksik = acilisEksikleri(p)
  if (eksik.length === 0) return null
  return (
    ('PR #' + pr + ' AÇILIŞ UYARISI (CI başlamadan düzelt; gövde düzenlemesi CI\'yı baştan koşturur): ' + eksik.map((e) => (/[.!?]$/.test(e) ? e : e + '.')).join(' ') +
      ' Düzelt: gh api -X PATCH repos/peckop/venthub-hvac-esite/pulls/' + pr + ' -F body=@<gövde-dosyası>').slice(0, TAVAN)
  )
}

function acilisOku(pr) {
  const c = execFileSync('gh', ['pr', 'view', pr, '--repo', 'peckop/venthub-hvac-esite', '--json', 'body,author,headRefName,files'], {
    encoding: 'utf8',
    timeout: 15_000,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  return JSON.parse(c)
}

function prOku(pr) {
  const cikti = execFileSync('gh', ['pr', 'view', pr, '--json', 'state,body,title'], {
    encoding: 'utf8',
    timeout: 15_000,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  return JSON.parse(cikti)
}

if (require.main === module) {
  let veri = ''
  process.stdin.on('data', (d) => (veri += d))
  process.stdin.on('end', () => {
    try {
      if (process.env.VENTHUB_PR_KART_KANCA === '0') process.exit(0)
      const girdi = JSON.parse(veri || '{}')
      const s = satir(girdi) || (process.env.VENTHUB_PR_ACILIS_UYARI === '0' ? null : acilisSatiri(girdi))
      if (s) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: s } }))
    } catch {
      /* fail-open: kanca komutu asla engellemez */
    }
    process.exit(0)
  })
}

module.exports = { prNumarasi, satir, acilisPrNumarasi, acilisEksikleri, acilisSatiri }
