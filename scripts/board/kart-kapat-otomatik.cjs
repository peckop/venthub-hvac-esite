'use strict'
/**
 * KART KAPAT OTOMATİK (ARC-443, OPS-907): birleşen PR'ın kartını ritüel KENDİSİ kapatır; hatırlatma değil.
 *
 * NİÇİN: ARC-235 (hatırlatma satırı) ve ARC-402 (bayatlık uyarısı) var, yine de ~1.290 açık kartın en az 196'sı birleşmiş PR'la
 * açık kaldı (24 Aralık ölçümü): kapatmayı insan hatırlamasına bırakan yol iki kez yetmedi.
 *
 * NE YAPAR (merge-ritueli.cjs --merge başarılı olduktan sonra, yalnız TEK kartlı PR'da):
 *   1. PR gövdesindeki `Kanban: <no>` kartını Kanban'da bulur (WrongStack kanban MCP, stdio; kapıyı gevşetmez:
 *      add_check(command=gh api pulls/<N>/merge) → verify_completion → move_task done, aynı kanıt yolu).
 *   2. Kart zaten Done ise dokunmaz. Kartta PR'dan BAŞKA açık (passed olmayan) kabul ölçütü varsa TAŞIMAZ ve adını yazar.
 *   3. `Kanban: <no> (sürüyor)` yazılıysa (kartın birden çok PR'ı var) kapatmaz.
 *   4. Birden çok kartlı PR'da karar vermez (eski satır). Kanban erişilemezse ya da adım düşerse birleşmeyi BOZMAZ:
 *      satır basar ve bekleyen listesine yazar (hata yutulmaz, görünür).
 * Vana: VENTHUB_KART_KAPAT_OTOMATIK_KAPAT=1 → yalnız eski hatırlatma satırı.
 *
 * İSTEMCİ: `istemci.cagir(arac, girdi)` → ayrıştırılmış JSON. Gerçeği `mcpIstemci()` (stdio JSON-RPC); test sahtesini enjekte eder.
 */

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')

const KOK = path.resolve(__dirname, '..', '..')
const VANA = 'VENTHUB_KART_KAPAT_OTOMATIK_KAPAT'
const BEKLEYEN = path.join(os.homedir(), '.claude', 'kart-kapat-bekleyen.jsonl')
const KANBAN = 'wrongstack-kanban'
const VERIFY_BEKLEME_MS = 45000 // ARC-458: domainCall zaman aşımından sonra 40-60 sn bekle, yeniden dene

/** `Kanban: ARC-1 (sürüyor)` satırında bu kart "sürüyor" işaretli mi? */
function suruyorMu(govde, no) {
  const kacis = no.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const bicim = '^[ \\t>*-]*Kanban:[^\\n]*\\b' + kacis + '\\b[^\\n]*\\(\\s*s[üu]r[üu]yor\\s*\\)'
  return new RegExp(bicim, 'im').test(String(govde || ''))
}

/** `Kanban: ARC-1 (kapatır)` / `(kapatir)`: bu PR kartın SON işi, birleşince kart kapanır. */
function kapatirMi(govde, no) {
  const kacis = no.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const bicim = '^[ \\t>*-]*Kanban:[^\\n]*\\b' + kacis + '\\b[^\\n]*\\(\\s*kapat[ıi]r\\s*\\)'
  return new RegExp(bicim, 'im').test(String(govde || ''))
}

/** 'kapatir' | 'suruyor' | 'ikisi' | null (işaret yok). */
function isaret(govde, no) {
  const k = kapatirMi(govde, no)
  const s = suruyorMu(govde, no)
  return k && s ? 'ikisi' : k ? 'kapatir' : s ? 'suruyor' : null
}

/**
 * ARC-443 (OPS kararı B + zorunlu işaret): TEK kartlı PR'da ne "(kapatır)" ne "(sürüyor)" varsa merge-ritueli BİRLEŞTİRMEDEN durur.
 * Kartsız, çok kartlı ve dependabot PR'ları bugünkü davranışta kalır (dur=false). SAF.
 * @returns {{ dur: boolean, mesaj?: string }}
 */
function isaretKapisi(govde, yazar, dal) {
  if (/dependabot/i.test(String(yazar || '')) || /^dependabot\//i.test(String(dal || ''))) return { dur: false }
  const nolar = require('./kart-kapat.cjs').kanbanNumaralari(govde)
  if (nolar.length !== 1) return { dur: false }
  const no = nolar[0]
  const i = isaret(govde, no)
  if (i === 'kapatir' || i === 'suruyor') return { dur: false }
  return {
    dur: true,
    mesaj: (i === 'ikisi'
      ? `PR gövdesinde ${no} için HEM "(kapatır)" HEM "(sürüyor)" yazıyor; birini bırak. `
      : `PR gövdesinde ${no} kartı için işaret yok. `) +
      `Kartı aç, bu PR kartın SON işiyse "Kanban: ${no} (kapatır)", kartın başka PR'ı/işi varsa "Kanban: ${no} (sürüyor)" yaz ` +
      '(gh api -X PATCH repos/<depo>/pulls/<N> -F body=@dosya), ritüeli yeniden koş.',
  }
}

function bekleyeneYaz(kayit, dosya = BEKLEYEN) {
  try {
    fs.mkdirSync(path.dirname(dosya), { recursive: true })
    fs.appendFileSync(dosya, JSON.stringify({ zaman: new Date().toISOString(), ...kayit }) + '\n')
  } catch {
    // bekleyen listesi yazılamadıysa satır yine basılır (görünürlük kaybolmaz)
  }
}

const ARAC_ADI = 'mcp__' + KANBAN + '__kanban_manage'

/**
 * KAPI PARİTESİ (güvenlik taraması, ARC-443): Done kapıları (done-kanit-kapisi, vitrin-teslim-kapisi …) Claude oturumunun
 * move_task çağrısına bağlı PreToolUse kancalarıdır; bu betik MCP'ye doğrudan konuştuğu için onlardan GEÇMEZ. Burada aynı kancalar
 * aynı yük ile koşulur ve herhangi biri DENY derse kart TAŞINMAZ. Kancalar settings.json'dan okunur (yeni kapı otomatik gelir):
 * matcher'ı kanban aracına uyan ve betiği `move_task` geçen her kanca. Kanca çökerse/zaman aşarsa taşınmaz (kapalı düşer).
 * @returns {string|null} ret gerekçesi ya da null (geçti)
 */
function kapiReddi(yuk, { kok = KOK } = {}) {
  const { spawnSync } = require('node:child_process')
  const ayar = JSON.parse(fs.readFileSync(path.join(kok, '.claude', 'settings.json'), 'utf8'))
  const komutlar = new Set()
  for (const g of (ayar.hooks && ayar.hooks.PreToolUse) || []) {
    let uyar = false
    try { uyar = new RegExp('^(?:' + (g.matcher || '') + ')$').test(ARAC_ADI) } catch { uyar = false }
    if (!uyar) continue
    for (const h of g.hooks || []) {
      const m = /\.claude\/hooks\/([\w.-]+\.cjs)/.exec(String(h.command || ''))
      if (!m) continue
      let kaynak = ''
      try { kaynak = fs.readFileSync(path.join(kok, '.claude', 'hooks', m[1]), 'utf8') } catch { continue }
      // Done kapısı = betik `move_task` ya da done-kanit-kapisi'nin ortak `doneIstegiMi` tanıyıcısını kullanır (vitrin-teslim-kapisi gibi).
      if (kaynak.includes('move_task') || kaynak.includes('doneIstegiMi')) komutlar.add(m[1])
    }
  }
  for (const betik of komutlar) {
    const r = spawnSync(process.execPath, [path.join(kok, '.claude', 'hooks', betik)], {
      input: JSON.stringify({ tool_name: ARAC_ADI, tool_input: yuk, session_id: 'kart-kapat-otomatik' }),
      encoding: 'utf8', timeout: 20000, windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: kok },
    })
    if (r.error || (r.status !== 0 && r.status !== 2)) return `${betik} çalışmadı (${(r.error && r.error.message) || 'çıkış ' + r.status}); kapalı düşüldü`
    if (r.status === 2) return `${betik} reddetti: ${String(r.stderr || '').slice(0, 200)}`
    let j = null
    try { j = JSON.parse(String(r.stdout || '').trim().split('\n').pop() || 'null') } catch { j = null }
    const o = j && j.hookSpecificOutput
    if (o && o.permissionDecision === 'deny') return `${betik} reddetti: ${String(o.permissionDecisionReason || '').replace(/\s+/g, ' ').slice(0, 200)}`
  }
  return null
}

/**
 * @param {{ pr: string|number, govde: string, depo: string, istemci: { cagir: Function }, bekleyen?: string, kapi?: Function }} g
 * @returns {Promise<string[]>} pencereye basılacak satırlar
 */
async function kapat({ pr, govde, depo, istemci, bekleyen, kapi = kapiReddi, bekle = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const kk = require('./kart-kapat.cjs')
  const nolar = kk.kanbanNumaralari(govde)
  if (process.env[VANA] === '1' || nolar.length !== 1) return kk.kartKapatSatirlari(pr, govde, depo)
  const no = nolar[0]
  const is = isaret(govde, no)
  if (is === 'suruyor') return [`KART KAPAT: ${no} (sürüyor) — PR #${pr} birleşti, kartın başka PR'ı var; kapatılmadı, karta "PR #${pr} birleşti" notu düş.`]
  // OPS kararı B: yalnız açık "(kapatır)" işareti kapatır; işaretsiz (ritüel dışı birleşme, çift işaret) eski hatırlatma satırı.
  if (is !== 'kapatir') return kk.kartKapatSatirlari(pr, govde, depo)
  if (!/^\d+$/.test(String(pr))) return kk.kartKapatSatirlari(pr, govde, depo) // D1: sayısal olmayan PR (URL/dal) için komut kurulmaz
  const komut = `gh api repos/${depo}/pulls/${pr}/merge`
  let verifyYazildi = false
  try {
    // O1: arama sırası numara eşleşmesine göre değil; 5 sonuç eski kartı kaçırıyordu (URN-82, 9. sırada). 50'ye çıkar, başlık önekiyle süz.
    const ara = await istemci.cagir('kanban_read', { action: 'search_tasks', query: no, limit: 50 })
    const onek = new RegExp(`^\\s*${no}(?![\\p{L}\\d])`, 'iu')
    const adaylar = (ara.tasks || []).map((t) => ({ pano: t.board && t.board.id, ...t.task })).filter((t) => onek.test(String(t.title || '')))
    // O2: aynı numaralı iki kart (başka pano) varsa hangisi olduğu bilinmez; taşıma.
    if (adaylar.length > 1) throw new Error(`${no} birden çok kartla eşleşti (${adaylar.length}); otomatik karar yok`)
    const kart = adaylar[0]
    if (!kart) throw new Error(`${no} Kanban'da bulunamadı`)
    if (kart.columnId === 'done' || kart.status === 'completed') return [`KART KAPAT: ${no} zaten Done.`]
    // Yalnız MAKİNEYLE doğrulanamayan (manual) açık ölçüt kartı tutar. command/test/file_*/git_diff/metric ölçütünü verify_completion kendisi
    // koşar ve karar verir (geçerse kart kapanır, düşerse kapanmaz); eskiden bunlar da "açık ölçüt" diye kapatmayı baştan engelliyordu
    // (TSR-267: bekleyen file_exists ölçütü yüzünden birleşen kart açık kaldı).
    const MAKINE = new Set(['command', 'test', 'file_exists', 'file_matches', 'git_diff', 'metric'])
    const acik = (kart.successCriteria || []).filter((c) => c.status !== 'passed' && !(c.notes === komut) && !MAKINE.has(c.type))
    if (acik.length) {
      return [`KART KAPAT: ${no} KAPATILMADI — PR #${pr} birleşti ama kartta başka açık ölçüt var: ${acik.map((c) => `"${String(c.description).slice(0, 60)}"`).join('; ')}. Hepsi bitince kapat.`]
    }
    const ortak = { boardId: kart.pano, taskId: kart.id }
    await istemci.cagir('kanban_manage', { action: 'add_check', ...ortak, checkType: 'command', checkDescription: `PR ${pr} master'a birleşti`, checkNotes: komut })
    // ARC-458: verify_completion git anlık görüntüsü (boş indekste add --all, boşta ~11 sn) yüzünden yükte istemci 30 sn sınırını aşıp
    // `UNAVAILABLE ... domainCall timed out` verir; hata geçici, işlem tekrar güvenli. Bir kez bekleyip yeniden dene (kapı aynen kalır).
    let dogrulama
    try {
      dogrulama = await istemci.cagir('kanban_manage', { action: 'verify_completion', ...ortak })
    } catch (e) {
      if (!/domainCall timed out|UNAVAILABLE/i.test(String((e && e.message) || e))) throw e
      await bekle(VERIFY_BEKLEME_MS)
      dogrulama = await istemci.cagir('kanban_manage', { action: 'verify_completion', ...ortak })
    }
    verifyYazildi = true
    if (dogrulama.verdict !== 'passed') throw new Error(`verify_completion ${dogrulama.verdict || 'sonuçsuz'}`)
    const tasima = { action: 'move_task', ...ortak, targetColumnId: 'done' }
    const red = kapi(tasima)
    if (red) throw new Error(`Done kapısı geçirmedi: ${red}`)
    await istemci.cagir('kanban_manage', tasima)
    return [`KART KAPAT: ${no} OTOMATİK kapatıldı (kanıt: ${komut}).`]
  } catch (e) {
    // O3: kapı move_task'tan önce, add_check/verify'dan SONRA koşabilir; reddedilirse kartta passed rapor kalmış olur, bekleyen satırı bunu söyler.
    const sebep = String((e && e.message) || e).split('\n')[0].slice(0, 160) + (verifyYazildi ? ' [kartta PR ölçütü ve verify raporu yazıldı, kart taşınmadı]' : '')
    bekleyeneYaz({ pr: String(pr), kart: no, sebep }, bekleyen)
    return [`KART KAPAT: ${no} OTOMATİK KAPANMADI — ${sebep}; bekleyen listesine yazıldı (${BEKLEYEN}); elle: add_check (${komut}) → verify_completion → move_task done.`]
  }
}

/** Gerçek istemci: .mcp.json'daki kanban sunucusunu stdio ile açar; tek oturum, en çok 90 sn. */
function mcpIstemci({ zamanAsimi = 90000, cfg = JSON.parse(fs.readFileSync(path.join(KOK, '.mcp.json'), 'utf8')).mcpServers[KANBAN] } = {}) {
  const cocuk = spawn(cfg.command, cfg.args, { cwd: KOK, env: { ...process.env, ...(cfg.env || {}) }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  const bekleyenler = new Map()
  let tampon = ''
  let sayac = 0
  let kapali = null
  // ARC-449: 25 Aralık'ta iki birleşmede ("#3838", "#3848") yalnız "Kanban sunucusu kapandı" görüldü, sebep yoktu; sunucunun son stderr satırı mesaja girer.
  let hataKuyrugu = ''
  cocuk.stderr.on('data', (d) => { hataKuyrugu = (hataKuyrugu + d).slice(-300) })
  cocuk.on('error', (e) => { kapali = e })
  cocuk.on('close', () => {
    const son = hataKuyrugu.trim().split(/\r?\n/).pop() || ''
    kapali = kapali || new Error('Kanban sunucusu kapandı' + (son ? ': ' + son.slice(0, 120) : ''))
    for (const [, b] of bekleyenler) b.red(kapali)
  })
  cocuk.stdout.on('data', (d) => {
    tampon += d
    let i
    while ((i = tampon.indexOf('\n')) >= 0) {
      const satir = tampon.slice(0, i).trim()
      tampon = tampon.slice(i + 1)
      if (!satir) continue
      let m
      try { m = JSON.parse(satir) } catch { continue }
      const b = bekleyenler.get(m.id)
      if (!b) continue
      bekleyenler.delete(m.id)
      if (m.error) b.red(new Error(String(m.error.message || m.error)))
      else b.coz(m.result)
    }
  })
  const rpc = (yontem, params) => new Promise((coz, red) => {
    if (kapali) return red(kapali)
    const id = ++sayac
    const zaman = setTimeout(() => { bekleyenler.delete(id); red(new Error(`Kanban ${yontem} zaman aşımı`)) }, zamanAsimi)
    bekleyenler.set(id, { coz: (v) => { clearTimeout(zaman); coz(v) }, red: (e) => { clearTimeout(zaman); red(e) } })
    cocuk.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: yontem, params }) + '\n')
  })
  let hazir = null
  const baslat = () => hazir || (hazir = rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'kart-kapat-otomatik', version: '1' } })
    .then(() => cocuk.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')))
  return {
    async cagir(arac, girdi) {
      await baslat()
      const sonuc = await rpc('tools/call', { name: arac, arguments: girdi })
      const metin = (sonuc.content || []).map((c) => c.text || '').join('')
      if (sonuc.isError) throw new Error(metin.slice(0, 200) || 'araç hatası')
      try { return JSON.parse(metin) } catch { throw new Error('Kanban cevabı çözülemedi') }
    },
    kapat() { try { cocuk.kill() } catch { /* zaten kapalı */ } },
  }
}

/**
 * ARC-449: sunucu geçici kapanırsa (başka pencere sunucusu, kilit) bir kez yeniden dener; ilk denemenin düşüşü bekleyen listesine yazılmaz,
 * yalnız son deneme yazar. `uret()` yeni istemci verir, `bekle(ms)` denemeler arası bekleme (test enjekte eder).
 * @returns {Promise<string[]>}
 */
async function kapatTekrarli({ pr, govde, depo, uret, bekleyen = BEKLEYEN, deneme = 2, bekle = (ms) => new Promise((r) => setTimeout(r, ms)), kapi }) {
  let satirlar = []
  const gecici = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kk-deneme-')), 'b.jsonl')
  // Her deneme geçici dosyaya yazar; yalnız KARARLAŞAN denemenin kayıtları gerçek bekleyen listesine geçer (denetçi E1: ilk denemede
  // düşme-dışı hatayla biten kartın kaydı kaybolmasın).
  const aktar = () => {
    try { if (fs.existsSync(gecici)) fs.appendFileSync(bekleyen, fs.readFileSync(gecici, 'utf8')) } catch { /* bekleyen yazılamadıysa satır yine basılır */ }
  }
  for (let i = 1; i <= deneme; i++) {
    try { fs.rmSync(gecici, { force: true }) } catch { /* yoksa sorun değil */ }
    const istemci = uret()
    try {
      satirlar = await kapat({ pr, govde, depo, istemci, bekleyen: gecici, kapi })
    } finally {
      if (istemci && istemci.kapat) istemci.kapat()
    }
    const dustu = satirlar.some((s) => /Kanban sunucusu kapandı/.test(s))
    if (!dustu || i === deneme) break
    await bekle(3000)
  }
  aktar()
  return satirlar
}

module.exports = { kapat, kapatTekrarli, kapiReddi, suruyorMu, kapatirMi, isaret, isaretKapisi, mcpIstemci, BEKLEYEN, VANA }

// CLI (merge-ritueli.cjs senkron çağırır): node kart-kapat-otomatik.cjs <pr> <sahip/depo>  → satırlar stdout'a.
if (require.main === module) {
  ;(async () => {
    const [pr, depo] = process.argv.slice(2)
    try {
      const { execFileSync } = require('node:child_process')
      const pv = JSON.parse(execFileSync('gh', ['pr', 'view', pr, '--repo', depo, '--json', 'body,title'], { encoding: 'utf8', timeout: 30000, cwd: os.tmpdir() }))
      const govde = pv.body
      const satirlar = await kapatTekrarli({ pr, govde, depo, uret: () => (process.env[VANA] === '1' ? null : mcpIstemci()) })
      // ARC-469: ritüelin ASIL yolu burası. OPS-nnnn işareti (Kanban: satırında olmayan) BAŞLIĞI da görür; eski satır yollarında
      // (gövdeden) zaten basıldıysa yinelenmez.
      if (!satirlar.some((x) => String(x).startsWith('KART ISARETI'))) satirlar.push(...require('./kart-kapat.cjs').ekIsaretSatirlari(pr, pv.title, govde))
      for (const s of satirlar) console.log(s)
    } catch (e) {
      console.log(`KART KAPAT: OLCEMEDI — ${String((e && e.message) || e).split('\n')[0].slice(0, 120)} (PR govdesindeki Kanban: satirina elle bak)`)
    } finally {
      process.exit(0)
    }
  })()
}
