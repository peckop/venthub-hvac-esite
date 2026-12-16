#!/usr/bin/env node
'use strict'
/**
 * KANBAN TUTARSIZLIK ONARIMI KANCASI — ARC-125 (PostToolUse, matcher `mcp__wrongstack-kanban__kanban_manage`).
 *
 * NE YAPAR: bir kart Done'a gittiğinde ya da `karar-verildi` etiketi aldığında, o KARTI düzeltmek için
 * `scripts/board/kanban-tutarlilik.cjs --onar --kart <id> --pano <pano>` betiğini KOPARILMIŞ süreç olarak başlatır
 * (hafta-NN etiketi eksikse ekler; `karar-verildi` Backlog kartını To Do'ya taşır). Kural ve SINIR betiktedir; bu kanca
 * yalnız tetikler. Çıktı vermez, hiçbir zaman engellemez (exit 0), hata açılışı/aracı bozmaz.
 *
 * ÖZYİNELEME YOK: betik Kanban'a doğrudan MCP sunucusuyla yazar (Claude aracı değil), yani bu kanca onun yazımlarında
 * tetiklenmez.
 *
 * VANA: `VENTHUB_KANBAN_ONARIM_KAPALI=1` kancayı tamamen susturur (test ve acil durum).
 *
 * ALT-326 EKİ — KART DURUMU TAZELEME: aynı tetikte (kart Done'a geçti) kart, `apps/site/e2e/kart-durum.json`'daki bekleyen menü
 * listesinde ise `scripts/board/kart-durum.cjs --yaz --degisirse` koşar ve bağlama TEK satır yazar ("yeniden üretildi; commit + PR
 * gerekli"). Neden burada: tazelik kimseye kalmasın (3 gün sonra canlı menü testi kırmızı olur); bu kanca zaten her Done geçişini görür,
 * yeni kanca kaydı gerekmedi (settings.json DEĞİŞMEDİ). SINIR: dosyayı YALNIZ bu kancanın çalıştığı ağaçta (CLAUDE_PROJECT_DIR) günceller;
 * commit ve push YAPMAZ, hiçbir zaman engellemez (fail-open: ölçülemezse yalnız uyarı satırı). `--degisirse`: içerik (hash) aynıysa
 * dosyaya dokunulmaz, yani "done" kelimesi geçen ilgisiz çağrı ağacı kirletmez. Vana: `VENTHUB_KART_DURUM_KAPAT=1` yalnız bu eki susturur.
 */
const path = require('node:path')
const fs = require('node:fs')
const { spawnSync } = require('node:child_process')

const ARAC = 'mcp__wrongstack-kanban__kanban_manage'
const IZLENEN = new Set(['move_task', 'transition_task', 'update_task'])
const TETIK = /\b(done|completed)\b|karar-verildi/i

/**
 * Araç cevabı başarısız (`ok:false`) mı? SAF. Cevap üç biçimde gelebilir: düz dizge (JSON metni), nesne (`{ok:false}`)
 * ve MCP içerik dizisi (`{content:[{type:'text', text:'{"ok":false,...}'}]}`). JSON.stringify içerik dizisindeki metnin
 * tırnaklarını kaçırır (`\"ok\":false`), düz regex onu kaçırırdı (OPS ölçümü, #1932); bu yüzden nesne çözülür.
 * Çözülemeyen cevap başarılı sayılır (kanca yalnız ek onarım tetikler; yanlışlıkla tetiklenmesi zararsızdır, betik
 * kartı kendisi okuyup ihlal yoksa dokunmaz).
 */
function cagriBasarisizMi(cevap, derinlik = 0) {
  if (cevap === null || cevap === undefined || derinlik > 8) return false
  if (typeof cevap === 'string') {
    const s = cevap.trim()
    if (s.startsWith('{') || s.startsWith('[')) {
      try {
        return cagriBasarisizMi(JSON.parse(s), derinlik + 1)
      } catch {
        /* JSON değil: aşağıdaki metin eşleşmesi */
      }
    }
    return /"ok"\s*:\s*false/.test(s)
  }
  if (Array.isArray(cevap)) return cevap.some((x) => cagriBasarisizMi(x, derinlik + 1))
  if (typeof cevap === 'object') {
    if (cevap.ok === false) return true
    return ['content', 'text', 'result'].some((k) => k in cevap && cagriBasarisizMi(cevap[k], derinlik + 1))
  }
  return false
}

/**
 * Bu araç çağrısı için onarım gerekli mi? SAF.
 * @returns {{gerekli: boolean, kartKimligi?: string, panoKimligi?: string, sebep: string}}
 */
function onarimGerekli(girdi) {
  if (!girdi || girdi.tool_name !== ARAC) return { gerekli: false, sebep: 'baska-arac' }
  const ti = girdi.tool_input || {}
  if (!IZLENEN.has(ti.action)) return { gerekli: false, sebep: 'izlenmeyen-islem' }
  if (typeof ti.taskId !== 'string' || ti.taskId === '') return { gerekli: false, sebep: 'kart-yok' }
  // Başarısız çağrı (ok:false) kartı değiştirmemiştir.
  if (cagriBasarisizMi(girdi.tool_response)) return { gerekli: false, sebep: 'cagri-basarisiz' }
  if (!TETIK.test(JSON.stringify(ti))) return { gerekli: false, sebep: 'tetik-yok' }
  return { gerekli: true, kartKimligi: ti.taskId, panoKimligi: typeof ti.boardId === 'string' ? ti.boardId : undefined, sebep: 'tetik' }
}

/**
 * ALT-326: Done'a geçen kart bekleyen menü listesindeyse kart-durum.json'u yeniden üretir. Bağlama yazılacak satırı döner; null = sessiz
 * (kart listede değil, dosya yok, içerik değişmedi). Asla fırlatmaz.
 * @param {{ kartKimligi?: string }} k  onarimGerekli sonucu
 * @param {{ kok?: string, calistir?: (args: string[]) => { status: number|null, stdout?: string, stderr?: string } }} [secenek]
 *   kok ve calistir yalnız testler içindir.
 * @returns {string|null}
 */
function kartDurumuTazele(k, secenek = {}) {
  try {
    if (!k || typeof k.kartKimligi !== 'string' || k.kartKimligi === '') return null
    const kok = secenek.kok || path.join(__dirname, '..', '..')
    let dosya
    try {
      dosya = JSON.parse(fs.readFileSync(path.join(kok, 'apps', 'site', 'e2e', 'kart-durum.json'), 'utf8'))
    } catch {
      return null // bu ağaçta bekleyen menü listesi yok ya da dosya okunamıyor: tazelenecek bir şey yok
    }
    const kart = dosya && Array.isArray(dosya.kartlar) ? dosya.kartlar.find((x) => x && x.id === k.kartKimligi) : null
    if (!kart) return null
    const betik = path.join(kok, 'scripts', 'board', 'kart-durum.cjs')
    const calistir =
      secenek.calistir ||
      ((args) => spawnSync(process.execPath, [betik, ...args], { cwd: kok, encoding: 'utf8', timeout: 20000, windowsHide: true }))
    const r = calistir(['--yaz', '--degisirse'])
    const cikti = `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n')[0] || ''
    if (r.status === 0) {
      if (/değişmedi/.test(cikti)) return null
      return (
        `KART DURUMU (ALT-326): ${kart.urn} bekleyen menü listesinde ve durumu değişti; apps/site/e2e/kart-durum.json yeniden üretildi ` +
        `(${cikti}). COMMIT + PR GEREKLİ (bu kanca commit/push yapmaz): dosyayı bir ALTYAPI/ÜRÜN worktree'sinde commit'le; kart Done ise ` +
        `sayfa yayındaysa adresleri apps/site/e2e/bekleyen-menu.ts'ten de çıkar. Kontrol: node scripts/board/kart-durum.cjs --dogrula`
      )
    }
    return (
      `KART DURUMU UYARI (ALT-326): ${kart.urn} bekleyen menü listesinde ama kart-durum.json yeniden ÜRETİLEMEDİ ` +
      `(çıkış ${r.status === null || r.status === undefined ? 'yok/zaman aşımı' : r.status}${cikti ? `: ${cikti.slice(0, 160)}` : ''}). ` +
      'Elle: node scripts/board/kart-durum.cjs --yaz; yoksa 3 gün sonra canlı menü testi kırmızıya döner.'
    )
  } catch {
    return null
  }
}

function main() {
  if (process.env.VENTHUB_KANBAN_ONARIM_KAPALI === '1') return
  let girdi = {}
  try {
    girdi = JSON.parse(require('node:fs').readFileSync(0, 'utf8') || '{}')
  } catch {
    return
  }
  const k = onarimGerekli(girdi)
  if (!k.gerekli) return
  const betik = path.join(__dirname, '..', '..', 'scripts', 'board', 'kanban-tutarlilik.cjs')
  const args = ['--onar', '--kart', k.kartKimligi]
  if (k.panoKimligi) args.push('--pano', k.panoKimligi)
  try {
    // `detached: true` yalnız ortak başlatıcıda (INV-KOPUK-1, REC-415): konsolsuz süreç gizli-konsol ön yüklemesini alır.
    require(path.join(__dirname, '..', '..', 'scripts', 'board', 'kopuk-baslat.cjs')).kopukBaslat(betik, args)
  } catch {
    /* tetiklenemedi: onarım bir sonraki taramada yapılır, çağrı bozulmaz */
  }
  // ALT-326: bekleyen menü kartı Done'a geçtiyse kart-durum.json'u tazele ve tek satır bildir (fail-open).
  if (process.env.VENTHUB_KART_DURUM_KAPAT !== '1') {
    const satir = kartDurumuTazele(k)
    if (satir) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: satir } }) + '\n')
  }
}

if (require.main === module) {
  try { require('./kanca-sayac.cjs').say('kanban-tutarlilik-onarimi', 'kosu') } catch { /* sayaç kancayı bozmaz */ }
  try {
    main()
  } catch {
    /* kanca asla engellemez */
  }
  process.exit(0)
}

module.exports = { onarimGerekli, cagriBasarisizMi, kartDurumuTazele, IZLENEN, TETIK }
