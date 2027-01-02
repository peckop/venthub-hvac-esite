#!/usr/bin/env node
'use strict'
/**
 * KANBAN TUTARSIZLIK ONARIMI KANCASI — ARC-125 (PostToolUse, matcher `mcp__wrongstack-kanban__kanban_manage`).
 *
 * NE YAPAR: bir kart Done'a gittiğinde ya da `karar-verildi` etiketi aldığında, o KARTI düzeltmek için
 * `scripts/board/kanban-tutarlilik.cjs --onar --kart <id> --pano <pano>` betiğini KOPARILMIŞ süreç olarak başlatır
 * (hafta-NN etiketi eksikse ekler; `karar-verildi` Backlog kartını To Do'ya taşır). Kural ve SINIR betiktedir; bu kanca
 * yalnız tetikler. Onarımın kendisi çıktı vermez; yalnız ALT-326 eki (aşağıda) Done geçişinde stdout'a PostToolUse `additionalContext`
 * JSON'u (TEK satır) basabilir. Hiçbir zaman engellemez (exit 0), hata açılışı/aracı bozmaz.
 *
 * ÖZYİNELEME YOK: betik Kanban'a doğrudan MCP sunucusuyla yazar (Claude aracı değil), yani bu kanca onun yazımlarında
 * tetiklenmez.
 *
 * VANA: `VENTHUB_KANBAN_ONARIM_KAPALI=1` kancayı tamamen susturur (test ve acil durum).
 *
 * ALT-326 EKİ — KART DURUMU TAZELEME: kart BAŞKA bir sütundan Done'a GEÇTİ (hedef sütun/aşama alanı `done`; başlıkta ya da açıklamada
 * "done" sözcüğü geçmesi sayılmaz) ve kart `apps/site/e2e/kart-durum.json`'daki bekleyen menü listesindeyse ek devreye girer. Kart
 * kimliği tam ya da TEK eşleşen önek olabilir (done-kanit-kapisi.cjs ile aynı kural).
 *   - YAZAR (`scripts/board/kart-durum.cjs --yaz --degisirse`, bağlama TEK satır: "yeniden üretildi; commit + PR gerekli") YALNIZ üç
 *     koşul birlikte sağlanırsa: bu kancanın çalıştığı ağaç ANA DEPO DEĞİL (git-common-dir'den türeyen ana yol ≠ proje dizini: bağlı
 *     worktree), dosyada commit'lenmemiş değişiklik yok (git status temiz) VE worktree'nin dalı `altyapi/` ile başlıyor (dosyanın
 *     sahibi ALTYAPI'dır; başka şeridin dalında yapılan yazma o şeridin PR'ına ilgisiz dosya sokardı). Ana ağaca kancayla dosya
 *     yazılmaz: ana ağaç kirlenirse her pencerenin açılışı, tazeleme ve merge ritüeli etkilenir.
 *   - YAZMAZ ve `--dogrula` (salt okuma) ile bayatlığı ölçer: dosya panoyla aynıysa sessiz; farklıysa TEK satır "kart-durum.json bayat:
 *     ALTYAPI worktree'sinde node scripts/board/kart-durum.cjs --yaz" (ağaç ana depoysa, dal `altyapi/` değilse ya da dosya kirliyse
 *     nedeni de söyler). Ağaç türü ya da dal belirlenemezse (git okunamadı, ayrık HEAD) de yazmaz (fail-closed).
 * Neden burada: tazelik kimseye kalmasın (3 gün sonra canlı menü testi kırmızı olur); bu kanca zaten her Done geçişini görür, yeni kanca
 * kaydı gerekmedi (settings.json DEĞİŞMEDİ). Hiçbir zaman engellemez (fail-open: ölçülemezse yalnız uyarı satırı). `--degisirse`: içerik
 * (hash) aynıysa dosyaya dokunulmaz. Vana: `VENTHUB_KART_DURUM_KAPAT=1` yalnız bu eki susturur.
 *
 * GIT KULLANIMI (ek yalnız ağaç türünü, dalı ve dosya temizliğini ölçmek için okur): `git rev-parse --path-format=absolute --git-common-dir`,
 * `git rev-parse --abbrev-ref HEAD` ve `git status --porcelain -- <dosya>`; başka git alt komutu çalıştırılmaz (IZINLI_GIT, kodda
 * zorlanır). Commit, push, add, checkout
 * YOK: commit ve PR ALTYAPI worktree'sinde elle yapılır.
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
  return {
    gerekli: true,
    kartKimligi: ti.taskId,
    panoKimligi: typeof ti.boardId === 'string' ? ti.boardId : undefined,
    // ALT-326: kart-durum.json tazelemesi için DAR tetik. `TETIK` (ARC-125 onarımı) tüm girdide "done/completed/karar-verildi" arar ve
    // zararsızca fazla tetikler; dosya yazan ek ise yalnız hedef sütun/aşama alanına bakar (done-kanit-kapisi.cjs doneIstegiMi ile aynı alanlar).
    doneGecisi: doneHedefiMi(ti),
    sebep: 'tetik',
  }
}

/** Çağrı kartı Done'a taşıyor mu? Yalnız hedef sütun/aşama alanları (başlık/açıklama/etiket sayılmaz). SAF. */
function doneHedefiMi(ti) {
  return [ti.columnId, ti.targetColumnId, ti.lifecycleStage].some((v) => typeof v === 'string' && v.trim().toLowerCase() === 'done')
}

/** Yalnız OKUMA git alt komutları (K4): kancanın git ile yapabileceği tek şey ağaç türünü ve dosya temizliğini ölçmektir. */
const IZINLI_GIT = new Set(['rev-parse', 'status'])
const KART_DURUM_DOSYASI = 'apps/site/e2e/kart-durum.json'
/** Kancanın dosyaya YAZABİLECEĞİ dal ön eki (Y5): dosyanın sahibi ALTYAPI'dır. TAM ön ek; benzer ad (`altyapi-x`) ya da büyük harf eşleşmez. */
const YAZMA_DAL_ONEKI = 'altyapi/'

/** `git -C <kök> <okuma komutu>`: izinli alt komut dışı reddedilir; başarısız çıkış ve zaman aşımı fırlatır. */
function gitOku(kok, args) {
  if (!IZINLI_GIT.has(args[0])) throw new Error(`kanca yalniz okuma git komutu calistirir: ${args[0]}`)
  const r = spawnSync('git', ['-C', kok, ...args], { encoding: 'utf8', timeout: 5000, windowsHide: true })
  if (r.status !== 0) throw new Error(`git ${args[0]} basarisiz`)
  return String(r.stdout || '')
}

/** Yol karşılaştırması için normalleştirme: gerçek yol (çözülebilirse), düz bölü, sondaki ayırıcı yok, Windows'ta küçük harf. */
function yolAnahtari(yol) {
  let y = String(yol)
  try { y = fs.realpathSync(y) } catch { y = path.resolve(y) }
  y = y.replace(/\\/g, '/').replace(/\/+$/, '')
  return process.platform === 'win32' ? y.toLowerCase() : y
}

/**
 * Kancanın çalıştığı ağaç: ANA DEPO mu, bağlı WORKTREE mi, belirlenemiyor mu; kart-durum.json'da commit'lenmemiş değişiklik var mı; hangi daldayız. Asla fırlatmaz.
 * Ana yol `git rev-parse --git-common-dir`'in üst dizinidir (ana depoda `<kök>/.git`, bağlı worktree'de `<ana>/.git`); proje dizinine eşitse ana depodur.
 * `temiz`: `git status --porcelain -- <dosya>` boş (izlenmeyen dosya da kirlidir); ağaç türü bilinmiyorsa null.
 * `dal`: `git rev-parse --abbrev-ref HEAD` (ayrık HEAD'de "HEAD"); okunamazsa (commit'siz depo, git hatası) ya da boşsa null: dal bilinmiyorsa yazılmaz.
 * @param {string} kok
 * @param {(args: string[]) => string} [git]  yalnız testler: varsayılan gitOku(kok, ·)
 * @returns {{ tur: 'ana'|'worktree'|'bilinmiyor', temiz: boolean|null, dal: string|null }}
 */
function agacDurumu(kok, git) {
  const calistir = git || ((args) => gitOku(kok, args))
  try {
    const ortak = String(calistir(['rev-parse', '--path-format=absolute', '--git-common-dir'])).trim()
    if (ortak === '') return { tur: 'bilinmiyor', temiz: null, dal: null }
    const tur = yolAnahtari(path.dirname(ortak)) === yolAnahtari(kok) ? 'ana' : 'worktree'
    const durum = String(calistir(['status', '--porcelain', '--', KART_DURUM_DOSYASI]))
    return { tur, temiz: durum.trim() === '', dal: dalOku(calistir) }
  } catch {
    return { tur: 'bilinmiyor', temiz: null, dal: null }
  }
}

/** Geçerli dal adı; okunamazsa ya da boşsa null (fırlatmaz: dal bilinmiyorsa kanca yazmaz, fail-closed). */
function dalOku(calistir) {
  try {
    const ad = String(calistir(['rev-parse', '--abbrev-ref', 'HEAD'])).trim()
    return ad === '' ? null : ad
  } catch {
    return null
  }
}

/**
 * Dosyadaki kartı bulur: önce TAM kimlik eşitliği, yoksa TEK eşleşen ÖNEK (done-kanit-kapisi.cjs ARC-255 ile aynı kural; kanban araçları
 * kısa kimlik kabul eder). Birden çok kart önekle eşleşirse tahmin edilmez (null). SAF.
 */
function kartBul(dosya, kimlik) {
  const kartlar = dosya && Array.isArray(dosya.kartlar) ? dosya.kartlar.filter((x) => x && typeof x.id === 'string') : []
  const tam = kartlar.find((x) => x.id === kimlik)
  if (tam) return tam
  const onekli = kimlik.length >= 1 ? kartlar.filter((x) => x.id.startsWith(kimlik)) : []
  return onekli.length === 1 ? onekli[0] : null
}

/**
 * ALT-326: Done'a geçen kart bekleyen menü listesindeyse kart-durum.json'u yeniden üretir ya da bayatladığını bildirir. Bağlama yazılacak
 * satırı döner; null = sessiz (kart listede değil, dosya yok, içerik güncel). Asla fırlatmaz.
 * YAZMA yalnız bağlı worktree + temiz dosya (agacDurumu); ana depoda, kirli dosyada ve belirsiz ağaçta YAZMAZ, `--dogrula` ile bayatlığı ölçer.
 * @param {{ kartKimligi?: string }} k  onarimGerekli sonucu
 * @param {{ kok?: string, calistir?: (args: string[]) => { status: number|null, stdout?: string, stderr?: string }, git?: (args: string[]) => string }} [secenek]
 *   kok, calistir ve git yalnız testler içindir.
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
    const kart = kartBul(dosya, k.kartKimligi)
    if (!kart) return null
    const betik = path.join(kok, 'scripts', 'board', 'kart-durum.cjs')
    const calistir =
      secenek.calistir ||
      ((args) => spawnSync(process.execPath, [betik, ...args], { cwd: kok, encoding: 'utf8', timeout: 20000, windowsHide: true }))
    const cikis = (r) => `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n')[0] || ''
    const kodMetni = (r) => (r.status === null || r.status === undefined ? 'yok/zaman aşımı' : r.status)

    const agac = agacDurumu(kok, secenek.git)
    const altyapiDali = typeof agac.dal === 'string' && agac.dal.startsWith(YAZMA_DAL_ONEKI)
    if (agac.tur === 'worktree' && agac.temiz === true && altyapiDali) {
      const r = calistir(['--yaz', '--degisirse'])
      const ilk = cikis(r)
      if (r.status === 0) {
        if (/değişmedi/.test(ilk)) return null
        return (
          `KART DURUMU (ALT-326): ${kart.urn} bekleyen menü listesinde ve durumu değişti; apps/site/e2e/kart-durum.json yeniden üretildi ` +
          `(${ilk}). COMMIT + PR GEREKLİ (bu kanca commit/push yapmaz): dosyayı bir ALTYAPI/ÜRÜN worktree'sinde commit'le; kart Done ise ` +
          `sayfa yayındaysa adresleri apps/site/e2e/bekleyen-menu.ts'ten de çıkar. Kontrol: node scripts/board/kart-durum.cjs --dogrula`
        )
      }
      return (
        `KART DURUMU UYARI (ALT-326): ${kart.urn} bekleyen menü listesinde ama kart-durum.json yeniden ÜRETİLEMEDİ ` +
        `(çıkış ${kodMetni(r)}${ilk ? `: ${ilk.slice(0, 160)}` : ''}). ` +
        'Elle: node scripts/board/kart-durum.cjs --yaz; yoksa 3 gün sonra canlı menü testi kırmızıya döner.'
      )
    }

    // YAZMA: ana depo, kirli dosya ya da belirsiz ağaç. Salt okuma doğrulamasıyla bayatlık ölçülür; yalnız bayatsa tek satır basılır.
    const neden =
      agac.tur === 'ana'
        ? 'bu ağaç ana depo (ana ağaca kancayla dosya yazılmaz; kirlenirse her pencerenin açılışı ve merge ritüeli etkilenir)'
        : agac.tur === 'worktree'
          ? agac.temiz !== true
            ? "bu worktree'de kart-durum.json'da commit'lenmemiş değişiklik var (üzerine yazılmadı)"
            : `bu worktree'nin dalı ${agac.dal ? `"${agac.dal}"` : 'okunamadı'}: yalnız "${YAZMA_DAL_ONEKI}" ile başlayan dalda yazılır (dosyanın sahibi ALTYAPI'dır)`
          : 'ağaç türü belirlenemedi (git okunamadı; yazılmadı, fail-closed)'
    const r = calistir(['--dogrula'])
    const ilk = cikis(r)
    if (r.status === 0) return null // dosya panoyla aynı: söylenecek bir şey yok
    if (r.status === 1) {
      return (
        `KART DURUMU (ALT-326): ${kart.urn} bekleyen menü listesinde ve kart-durum.json bayat: ${neden}. ` +
        `ALTYAPI worktree'sinde node scripts/board/kart-durum.cjs --yaz, commit + PR (3 günde canlı menü testi kırmızıya döner).` +
        (ilk ? ` [${ilk.slice(0, 140)}]` : '')
      )
    }
    return (
      `KART DURUMU UYARI (ALT-326): ${kart.urn} bekleyen menü listesinde; ${neden}; bayatlık ölçülemedi ` +
      `(çıkış ${kodMetni(r)}${ilk ? `: ${ilk.slice(0, 160)}` : ''}). ALTYAPI worktree'sinde node scripts/board/kart-durum.cjs --dogrula.`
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
  // Yalnız Done'a GEÇİŞTE (hedef sütun/aşama alanı): başlıkta/açıklamada "done" geçen ilgisiz çağrı hiçbir şey yapmaz.
  if (process.env.VENTHUB_KART_DURUM_KAPAT !== '1' && k.doneGecisi === true) {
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

module.exports = { onarimGerekli, cagriBasarisizMi, kartDurumuTazele, agacDurumu, kartBul, gitOku, IZLENEN, TETIK }
