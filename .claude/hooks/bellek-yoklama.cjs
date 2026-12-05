#!/usr/bin/env node
'use strict'

/**
 * BELLEK YOKLAMASI — "3 GB üstü tek süreç" ve "boş bellek az" satırı (Ops emri 2026-09-25).
 *
 * ── NİÇİN VAR ──
 *
 * Recep: "bellek yüksek, gün ilerledikçe kasıyor." Ölçüm (2026-09-25 11:12Z): 31,8 GB'ın
 * 0,7 GB'ı boştu; iki süreç 7,3 GB tutuyordu. İkisi de Claude Code'un LSP aracının
 * (`typescript-lsp-win` eklentisi → typescript-language-server) açtığı tsserver'dı: biri bir
 * alt ajan worktree'sinde 3,5 GB, biri ALTYAPI'nın yan ağacında 3,6 GB. Aynı projenin tam tip
 * denetimi 730 MB kullanıyor (tsc --extendedDiagnostics) — yani 3,5 GB projenin ihtiyacı
 * değil, uzun oturumda biriken şişme. Kimse görmedi, çünkü hiçbir yüzey bunu göstermiyordu.
 *
 * ── NASIL ──
 *
 * Süreç listesi (komut satırıyla) Windows'ta ~1 sn sürer; `defter-tazelik-satiri` 300 ms
 * bütçeyle her turda koşar. Bu yüzden ölçüm burada YAPILMAZ: önbellek 10 dakikadan eskiyse
 * bu dosya kendini `--tazele` ile arka planda başlatır ve kanca önbelleği okur.
 *
 * ⛔windowsHide ZORUNLU: aynı gün Recep'in "cmd penceresi açılıp kapanıyor" şikâyeti ölçüldü;
 * arka planda konsol programı başlatan her kanca o pencereyi açar. Hem ayrık Node süreci hem
 * PowerShell çağrısı gizli başlatılır.
 *
 * ⭐EŞİKLİDİR (SAGE bloğu gibi): her şey yolundayken satır YOK. Konuştuğu dört hâl:
 *   · tek süreç ≥ 3 GB, · boş bellek < 2 GB, · sanal bellek (commit) ≥ %85,
 *   · önbellek 60 dakikadan eski (ölçüm düşüyor).
 * Windows dışında (CI) hiçbir şey yapmaz.
 *
 * ⭐ÖZEL BELLEK, working set DEĞİL (2026-09-27): tsserver 32060 karar 131 tavanıyla
 * (--max-old-space-size=2048) koşarken working set 4,4 GB, ÖZEL bellek 15,7 GB idi ve dakikada
 * ~120 MB büyüyordu — sızıntı V8 yığınının dışında, fazlası sıkıştırmaya/diske itilmişti. Satır
 * working set'e baktığı için 15,7 GB'ı "4,4 GB" diye gösterdi ve makinenin sanal bellek sınırına
 * (49,3/63,7 GB) yaklaştığını hiç söylemedi. Süreç sıralaması ve eşik artık özel belleğe,
 * makine riski commit oranına bakar.
 */

const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const MB = 1024 * 1024
const ESIK_SUREC_MB = Number(process.env.VENTHUB_BELLEK_SUREC_MB || 3072)
const ESIK_BOS_MB = Number(process.env.VENTHUB_BELLEK_BOS_MB || 2048)
const ESIK_COMMIT_ORAN = Number(process.env.VENTHUB_BELLEK_COMMIT_ORAN || 0.85)
const TAZELE_DK = 10
const BAYAT_DK = 60
// ARC-81 ölçümü (2026-10-10): 640 süreç; her pencere altında 32-56, pencereler toplamı ~300.
// Eşikler ölçülen dağılımın ÜSTÜNDE; kullanımla yeniden ayarlanır (env ile).
const ESIK_PENCERE_SUREC = Number(process.env.VENTHUB_BELLEK_PENCERE_SUREC || 80)
const ESIK_PENCERE_TOPLAM = Number(process.env.VENTHUB_BELLEK_PENCERE_TOPLAM || 400)
// Departman penceresinin ajan süreci: ...\claude-code\<sürüm>\...\claude.exe --output ...
const PENCERE_KOMUT = /claude-code[\\/][^"]*claude\.exe/i

function onbellekYolu() {
  const pano = process.env.VENTHUB_BOARD_DIR || process.env.VENTHUB_PANO_DIR || require('../../scripts/board/pano-dizini.cjs').VARSAYILAN
  return process.env.VENTHUB_BELLEK_ONBELLEK || path.join(pano, '.bellek-yoklama.json')
}

/** Komut satırından kısa, kimlik taşımayan ipucu: çalışma ağacı adı + betik adı. */
function ipucu(komut) {
  const k = String(komut || '').replace(/\\/g, '/')
  const agac = k.match(/(?:\/tmp\/|\/worktrees\/)([^/\s"]+)/i)
  const betik = k.match(/([A-Za-z0-9_.-]+\.(?:js|mjs|cjs))\b/)
  return [agac && agac[1], betik && betik[1]].filter(Boolean).join(' ')
}

/**
 * Süreç hâlâ yaşıyor mu? `process.kill(pid, 0)` sinyal GÖNDERMEZ, yalnız varlığı sorar (~0,4 ms,
 * alt süreç yok). EPERM = var ama yetkimiz yok → yaşıyor sayılır.
 */
function pidYasiyor(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return Boolean(e && e.code === 'EPERM')
  }
}

/**
 * Önbellekteki büyük süreçlerden ölmüş olan var mı? Varsa önbellek bayattır: boş bellek sayısı
 * da o süreç ölmeden önceki hâli gösterir.
 *
 * ⭐NİÇİN (2026-09-25, ilk gün): 58400 kapatıldıktan sonra üç pencere 10 dk boyunca aynı bayat
 * uyarıyı Ops'a ayrı ayrı bildirdi. Kapatılmış süreci göstermek, yanlış alarmdır.
 */
function oluVar(ob, yasiyor = pidYasiyor) {
  if (!ob || !Array.isArray(ob.surecler)) return false
  return ob.surecler.some((s) => s.mb >= ESIK_SUREC_MB && !yasiyor(s.pid))
}

/**
 * Pencere başına süreç sayımı (ARC-81 madde b). Girdi: tüm süreçlerin `{i,p,n,c}` listesi
 * (pid, ebeveyn pid, ad, yalnız claude.exe için komut satırı). Pencere = komut satırı
 * `claude-code\...\claude.exe` olan ajan süreci; sayı = altındaki TÜM torunlar (MCP sunucuları,
 * kabuklar, tsserver, conhost). Döngü ve kendi kendine ebeveyn güvenli.
 * @param {Array<{i:number,p:number,n:string,c?:string}>} liste
 * @returns {{toplam:number, pencereToplam:number, pencereler:Array<{pid:number,alt:number}>}}
 */
function pencereSayimi(liste) {
  const cocuklar = new Map()
  for (const s of liste || []) {
    if (s.p === s.i) continue
    if (!cocuklar.has(s.p)) cocuklar.set(s.p, [])
    cocuklar.get(s.p).push(s.i)
  }
  const say = (kok) => {
    const goruldu = new Set([kok])
    const yigin = [kok]
    let n = 0
    while (yigin.length) {
      for (const c of cocuklar.get(yigin.pop()) || []) {
        if (goruldu.has(c)) continue
        goruldu.add(c)
        n += 1
        yigin.push(c)
      }
    }
    return n
  }
  const pencereler = (liste || [])
    .filter((s) => /^claude\.exe$/i.test(String(s.n || '')) && PENCERE_KOMUT.test(String(s.c || '')))
    .map((s) => ({ pid: s.i, alt: say(s.i) }))
    .sort((a, b) => b.alt - a.alt)
  return {
    toplam: (liste || []).length,
    pencereToplam: pencereler.reduce((t, w) => t + w.alt, 0),
    pencereler: pencereler.slice(0, 10),
  }
}

/**
 * Önbellekten satır üretir; söyleyecek bir şey yoksa null. Büyük süreçlerden biri ölmüşse
 * satır SUSAR (önbellek bayat; kanca hemen yeniden ölçtürür).
 * @param {{ts:number,bosMb:number,commitMb?:number,commitToplamMb?:number,surecler:Array<{pid:number,ad:string,mb:number,ipucu:string}>}|null} ob
 *   `mb` = süreç ÖZEL belleği (working set değil); `commit*` = sanal bellek kullanımı/sınırı.
 * @param {number} simdi
 * @param {(pid:number)=>boolean} [yasiyor]
 */
function satir(ob, simdi, yasiyor = pidYasiyor) {
  if (!ob || typeof ob.ts !== 'number') return null
  const yasDk = Math.round((simdi - ob.ts) / 60000)
  if (yasDk > BAYAT_DK) return '⚠BELLEK: OLCULEMEDI (onbellek ' + yasDk + ' dk bayat — arka plan olcumu dusuyor)'
  if (oluVar(ob, yasiyor)) return null
  const buyukler = (ob.surecler || []).filter((s) => s.mb >= ESIK_SUREC_MB)
  const bosAz = typeof ob.bosMb === 'number' && ob.bosMb < ESIK_BOS_MB
  const commitYuksek =
    typeof ob.commitMb === 'number' &&
    typeof ob.commitToplamMb === 'number' &&
    ob.commitToplamMb > 0 &&
    ob.commitMb / ob.commitToplamMb >= ESIK_COMMIT_ORAN
  const kalabalik = (ob.pencereler || []).filter((w) => w.alt >= ESIK_PENCERE_SUREC)
  const pencereToplamYuksek = typeof ob.pencereToplam === 'number' && ob.pencereToplam >= ESIK_PENCERE_TOPLAM
  if (!buyukler.length && !bosAz && !commitYuksek && !kalabalik.length && !pencereToplamYuksek) return null
  const gb = (mb) => (mb / 1024).toFixed(1).replace('.', ',')
  const parca = ['bos ' + gb(ob.bosMb) + ' GB']
  if (kalabalik.length) {
    parca.push('KALABALIK pencere (>= ' + ESIK_PENCERE_SUREC + ' surec): ' + kalabalik.map((w) => 'claude ' + w.pid + ' altinda ' + w.alt).join(', '))
  }
  if (pencereToplamYuksek) parca.push('pencereler toplam ' + ob.pencereToplam + ' surec (esik ' + ESIK_PENCERE_TOPLAM + ')')
  if (commitYuksek) {
    const oran = Math.round((100 * ob.commitMb) / ob.commitToplamMb)
    parca.push('SANAL BELLEK ' + gb(ob.commitMb) + '/' + gb(ob.commitToplamMb) + ' GB (%' + oran + ') — dolarsa pencereler duser')
  }
  if (buyukler.length) {
    parca.push(
      gb(ESIK_SUREC_MB) + ' GB ustu (ozel bellek): ' + buyukler.map((s) => s.ad + ' ' + s.pid + ' ' + gb(s.mb) + ' GB' + (s.ipucu ? ' (' + s.ipucu + ')' : '')).join(', '),
    )
  }
  return '⚠BELLEK: ' + parca.join(' · ') + ' (' + yasDk + ' dk once olculdu)'
}

/**
 * Ağır komut başlatmamak için dar mı? (ARC-343 / OPS-592): boş bellek az YA DA yaşayan tek büyük süreç. Ölçüm yok,
 * bayat (60 dk) ya da büyük süreç ölmüşse false: ölçemeyen kapı işi atlatmaz.
 */
function dar(ob, simdi, yasiyor = pidYasiyor) {
  if (!ob || typeof ob.ts !== 'number' || (simdi - ob.ts) / 60000 > BAYAT_DK || oluVar(ob, yasiyor)) return false
  return (typeof ob.bosMb === 'number' && ob.bosMb < ESIK_BOS_MB) || (ob.surecler || []).some((s) => s.mb >= ESIK_SUREC_MB)
}

function oku() {
  try {
    return JSON.parse(fs.readFileSync(onbellekYolu(), 'utf8'))
  } catch {
    return null
  }
}

/**
 * Önbellek eskiyse ya da gösterdiği büyük süreç ölmüşse ölçümü arka planda, pencere açmadan
 * başlatır. Kilit: 2 dk.
 */
function gerekirseTazele(simdi) {
  if (process.platform !== 'win32') return
  const ob = oku()
  if (ob && simdi - ob.ts < TAZELE_DK * 60000 && !oluVar(ob)) return
  const kilit = onbellekYolu() + '.kilit'
  try {
    if (simdi - fs.statSync(kilit).mtimeMs < 2 * 60000) return
  } catch {
    /* kilit yok */
  }
  try {
    fs.mkdirSync(path.dirname(kilit), { recursive: true })
    fs.writeFileSync(kilit, String(simdi))
    // REC-415: kopuk süreç başlatmanın tek yolu (içindeki powershell pencere açmasın)
    require(path.join(__dirname, '..', '..', 'scripts', 'board', 'kopuk-baslat.cjs')).kopukBaslat(__filename, ['--tazele'])
  } catch {
    /* başlatılamadı: 60 dk sonra satır OLCULEMEDI der */
  }
}

/** Ölçüm: özel belleği en büyük 8 süreç + boş bellek + sanal bellek (commit). Yalnız `--tazele` ile, arka planda koşar. */
function tazele() {
  const ps =
    '$ErrorActionPreference="Stop";' +
    '$o=Get-CimInstance Win32_OperatingSystem;' +
    '$a=@(Get-CimInstance Win32_Process);' +
    '$p=$a | Sort-Object PrivatePageCount -Descending | Select-Object -First 8 ProcessId,Name,PrivatePageCount,CommandLine;' +
    // ARC-81: pencere başına süreç sayımı için hafif liste (komut satırı yalnız claude.exe için)
    '$t=@($a | ForEach-Object { @{i=[int]$_.ProcessId;p=[int]$_.ParentProcessId;n=[string]$_.Name;c=$(if($_.Name -eq "claude.exe"){[string]$_.CommandLine}else{""})} });' +
    '@{bos=[int64]$o.FreePhysicalMemory*1024;cTop=[int64]$o.TotalVirtualMemorySize*1024;cBos=[int64]$o.FreeVirtualMemory*1024;p=@($p);t=$t} | ConvertTo-Json -Depth 4 -Compress'
  const cikti = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30000,
  })
  const v = JSON.parse(cikti)
  const sayim = pencereSayimi(Array.isArray(v.t) ? v.t : [])
  const ob = {
    ts: Date.now(),
    toplamSurec: sayim.toplam,
    pencereToplam: sayim.pencereToplam,
    pencereler: sayim.pencereler,
    bosMb: Math.round(Number(v.bos) / MB),
    commitMb: Math.round((Number(v.cTop) - Number(v.cBos)) / MB),
    commitToplamMb: Math.round(Number(v.cTop) / MB),
    surecler: (v.p || []).map((s) => ({
      pid: s.ProcessId,
      ad: String(s.Name || '').replace(/\.exe$/i, ''),
      mb: Math.round(Number(s.PrivatePageCount) / MB),
      ipucu: ipucu(s.CommandLine),
    })),
  }
  fs.mkdirSync(path.dirname(onbellekYolu()), { recursive: true })
  fs.writeFileSync(onbellekYolu(), JSON.stringify(ob))
}

if (require.main === module && process.argv.includes('--tazele')) {
  try {
    tazele()
  } catch {
    /* ölçülemedi: önbellek eskir, satır bunu söyler */
  }
  try {
    fs.unlinkSync(onbellekYolu() + '.kilit')
  } catch {
    /* kilit yoksa sorun değil */
  }
}

module.exports = {
  satir,
  dar,
  ipucu,
  oku,
  oluVar,
  pidYasiyor,
  gerekirseTazele,
  tazele,
  pencereSayimi,
  ESIK_SUREC_MB,
  ESIK_BOS_MB,
  ESIK_COMMIT_ORAN,
  ESIK_PENCERE_SUREC,
  ESIK_PENCERE_TOPLAM,
}
