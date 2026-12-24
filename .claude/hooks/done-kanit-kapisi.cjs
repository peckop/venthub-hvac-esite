#!/usr/bin/env node
'use strict'
/**
 * DONE KANIT KAPISI — ARC-150 (OPS 16 Ekim "B: önleme"). PreToolUse, matcher `mcp__wrongstack-kanban__kanban_manage`.
 *
 * ── NİÇİN VAR (ÖLÇÜLDÜ 16 Ekim) ──
 *
 * "Done yalnız kanıt komutuyla" kuralını araç YALNIZ yönetilen (managed) panoda zorlar. Yönetilmeyen panoda
 * `completionGate: strict` yazısı etkisizdir, `move_task` kanıtsız kartı Done'a alır
 * (docs/audits/skill-yonetilen-pano-deneyi-2026-10-01.md satır 10, 24, 52). Bugün 16 panodan yalnız YETENEK yönetilen;
 * öbür panolarda Done'a alınan kartların verify_completion `passed` raporu taşıma oranı: OPS 10/68, HARİTA 11/41,
 * URUN 29/56, ALTYAPI 43/66 (kopya veritabanı sayımı, 16 Ekim). Yönetilen moda geçmek 7 panoda mümkün değil
 * (arşivli kart `stage-mismatch` ile adopt'u reddeder, deneme panosunda ölçüldü) ve iş akışını (mark_assignment) değiştirir;
 * bu kanca AYNI kuralı pano ayarına dokunmadan, her panoda zorlar.
 *
 * ── NE YAPAR ──
 *
 * `move_task` / `transition_task` kartı Done'a (columnId, targetColumnId ya da lifecycleStage = done) taşıyacaksa,
 * kartın en son `verificationReport.verdict` değerini kanban veritabanından SALT-OKUMA okur; `passed` değilse DENY verir ve
 * yolu söyler: kanıt komutu ekle (add_check), verify_completion koştur, sonra taşı.
 * ARC-422 kapsamı: update_task, copy/transfer_task, add/split/merge_tasks ve graf yazımları da aynı kararı alır.
 * ⚠BİLİNEN AÇIK YOL (kapatılmadı): yumuşak panolarda (completionGate tanımsız: ADMIN, EDGE, TASARIM, SATIS, I18N, MEVZUAT,
 * TAKİP, MUHASEBE, VİTRİN-ERP) mark_assignment assignmentStatus=completed kartı raporsuz Done yapabilir (kod okumasıyla; canlı ölçülmedi).
 * Strict panoda aracın kendi kapısı koşar; kancayla engellemek meşru akışı kırar. Ayrı kart ile izlenir.
 *
 * ── NE YAPMAZ (fail-open) ──
 *
 * Veritabanı/kart okunamazsa, kart zaten Done'daysa, araç başka eylemse sessiz geçer. Muaf: `kanit-muaf` ya da
 * `karar-verildi` etiketli kart (kanıt komutu olmayan karar/kayıt kartları; etiketi OPS verir) ve "Linear Bekleyenler"
 * panosu (taşınan arşiv). Kanban'a YAZMAZ, kartı değiştirmez.
 *
 * VANA: `VENTHUB_DONE_KAPISI_KAPALI=1` kapıyı kapatır (acil durum ve test). `VENTHUB_KANBAN_DB` veritabanı yolunu ezer (test).
 * KURULUM: `.claude/settings.json` PreToolUse kaydı OPS'ta (ayarı OPS uygular); bu dosya tek başına etkisizdir.
 *
 * stdin: { tool_name, tool_input: { action, taskId, boardId, columnId|targetColumnId|lifecycleStage } }
 * Çıkış: DAİMA 0. Engel varsa stdout'a { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', ... } }.
 */
const fs = require('node:fs')
const path = require('node:path')

const ARAC = 'mcp__wrongstack-kanban__kanban_manage'
// ARC-422 (22 Aralık ölçümü): update_task status=completed / columnId=done kartı kapıdan GEÇMEDEN Done yaptı (DENEME panosunda ölçüldü).
// copy_task / transfer_task: hedef kolon Done ise kart (kopya) Done'a girer; kopya YENİ kart sayılır ve kapıdan geçer (cloneTaskForBoard raporu yalnız yönetilmeyen hedef panoya taşır; YETENEK hariç, kapı buna güvenmez),
// bu yüzden copy_task kendi kararını alır (karar(kart, true): 'zaten-done' ve 'verify-passed' muafiyeti yok).
const EYLEMLER = new Set(['move_task', 'transition_task', 'update_task', 'copy_task', 'transfer_task'])
// Yeni kart üreten eylemler (verify raporu olamaz): kolon Done ya da durum completed ise reddedilir.
const YENI_KART_EYLEMLERI = new Set(['add_task', 'split_task', 'merge_tasks'])
// Done kartı ÜRETEN toplu yazımlar (düğüm status=completed, includeCompletedTasks varsayılanı AÇIK): kartın verify raporu olamaz.
// Kapsam dışı (kodu okunarak): import_session_tasks (görevleri oturum dosyasından okur, girdide düğüm yok; yalnız `session:` etiketli
// oturum panosuna yazar, proje panolarına dokunmaz), update_check (kanıt maddesi durumu yazar, kartı Done'a taşımaz; Done yine
// verify_completion raporu ister).
const GRAF_EYLEMLER = new Set(['sync_task_graph', 'create_from_graph'])
const MUAF_ETIKETLER = new Set(['kanit-muaf', 'karar-verildi'])
const MUAF_PANO = /^Linear Bekleyenler/i
const VANA = 'VENTHUB_DONE_KAPISI_KAPALI'

/**
 * Kolon başvurusu Done'a çözülür mü? Araç kolonu TAM kimlik ya da BENZERSİZ ÖNEK ile çözer (kanban existingColumnId: 'd', 'do', 'don'
 * de 'done' demektir), kapı da aynı kuralı uygular: 'done'un boş olmayan her öneki Done sayılır (tek yönlü, üst küme; yanlış pozitif
 * yalnız o önekle zaten hata verecek panoda olur). SAF.
 */
function doneRef(v) {
  if (typeof v !== 'string') return false
  const t = v.trim().toLowerCase()
  return t !== '' && 'done'.startsWith(t)
}

const tamamlandi = (v) => typeof v === 'string' && v.trim().toLowerCase() === 'completed'
// update_task status=archived (mükerrer kart kapatma: departmanların MEŞRU işi, OPS 22 Aralık) kolon verilmeden kartı Done KOLONUNA düşürür
// (DENEME panosunda ölçüldü) ama durum "archived" kalır, tamamlanmış sayılmaz: tamamlandı iddiası değildir, KAPIYA TAKILMAZ (bilinçli, testte sabit).

/** Bu çağrı bir kartı Done'a taşıyor (ya da kopyalıyor) mu? SAF. */
function doneIstegiMi(girdi) {
  if (!girdi || girdi.tool_name !== ARAC) return false
  const t = girdi.tool_input || {}
  if (!EYLEMLER.has(t.action)) return false
  if (typeof t.taskId !== 'string' || t.taskId === '') return false
  if (t.action === 'update_task' && tamamlandi(t.status)) return true
  return [t.columnId, t.targetColumnId, t.lifecycleStage].some(doneRef)
}

/** add_task / split_task / merge_tasks Done kolonunda ya da completed durumda YENİ kart üretiyor mu? (Verify raporu olamaz; DENEME panosunda ölçüldü.) SAF. */
function yeniDoneMu(girdi) {
  if (!girdi || girdi.tool_name !== ARAC) return false
  const t = girdi.tool_input || {}
  if (!YENI_KART_EYLEMLERI.has(t.action)) return false
  return tamamlandi(t.status) || [t.columnId, t.targetColumnId, t.lifecycleStage].some(doneRef)
}

/** sync_task_graph / create_from_graph tamamlanmış düğümle Done kartı üretecek mi? SAF; bozuk girdide false (fail-open). */
function grafDoneMu(girdi) {
  if (!girdi || girdi.tool_name !== ARAC) return false
  const t = girdi.tool_input || {}
  if (!GRAF_EYLEMLER.has(t.action) || t.includeCompletedTasks === false) return false
  const g = t.taskGraph
  if (!g || typeof g !== 'object') return false
  const dugumler = Array.isArray(g.nodes) ? g.nodes.map((e) => (Array.isArray(e) ? e[1] : e)) : g.nodes && typeof g.nodes === 'object' ? Object.values(g.nodes) : []
  return dugumler.some((d) => d && typeof d === 'object' && typeof d.status === 'string' && d.status.trim().toLowerCase() === 'completed')
}

/**
 * Kart bilgisi → karar. SAF.
 * @param {null | {pano?: string, kolon?: string, verdict?: string|null, etiketler?: string[]}} kart
 * @param {boolean} [kopya] copy_task: kopya yeni karttır; kaynağın 'zaten-done' ve 'verify-passed' durumu kopyaya geçmez, yalnız muaf etiket/pano geçer.
 * @returns {{izin: true, sebep: string} | {izin: false, sebep: string}}
 */
function karar(kart, kopya = false) {
  if (!kart) return { izin: true, sebep: 'kart-okunamadi' }
  // Arşivlenmiş kart Done KOLONUNDA durur (status=archived, rapor yok): 'zaten-done' sayılmaz, yoksa arşiv→completed ile kapı aşılır (tarama bulgusu).
  const arsiv = String(kart.durum || '').toLowerCase() === 'archived'
  if (!kopya && !arsiv && String(kart.kolon || '').toLowerCase() === 'done') return { izin: true, sebep: 'zaten-done' }
  if (MUAF_PANO.test(String(kart.pano || ''))) return { izin: true, sebep: 'muaf-pano' }
  const etiketler = Array.isArray(kart.etiketler) ? kart.etiketler.map((e) => String(e).toLowerCase()) : []
  if (etiketler.some((e) => MUAF_ETIKETLER.has(e))) return { izin: true, sebep: 'muaf-etiket' }
  if (!kopya && kart.verdict === 'passed') return { izin: true, sebep: 'verify-passed' }
  if (kopya) return { izin: false, sebep: 'kopya-done' }
  return { izin: false, sebep: kart.verdict ? 'verify-' + kart.verdict : 'verify-yok' }
}

/** Reddetme metni: neden ve çalışan yol. */
function redMetni(sebep) {
  if (sebep === 'kopya-done') {
    return (
      'DONE KANIT KAPISI (ARC-422): copy_task kopyayı Done kolonuna koyuyor; kopya YENİ kart sayılır ve kaynağın raporuna güvenilmez. ' +
      'Kopyayı backlog\'a al (targetColumnId verme/backlog yaz), kanıt ekle ve verify_completion koştur; karar/kayıt kartıysa kaynakta `kanit-muaf` ya da `karar-verildi` etiketi olmalı (kanit-muaf\'ı OPS verir). ' +
      'Mükerrer kartı kapatmak için kopyalama değil update_task status=archived kullan (kapıya takılmaz).'
    )
  }
  const durum =
    sebep === 'verify-yok'
      ? 'bu kartta verify_completion raporu yok'
      : 'kartın son verify_completion raporu "' + sebep.replace('verify-', '') + '"'
  return (
    'DONE KANIT KAPISI (ARC-150): ' +
    durum +
    ', kart Done\'a taşınamaz. Yol: (1) add_check ile kanıt komutu ekle (checkType command/test/file_matches; PR için `gh api repos/peckop/venthub-hvac-esite/pulls/<N>/merge`), ' +
    '(2) verify_completion koştur ve rapor passed olsun, (3) kartı yeniden Done\'a taşı. Kanıt komutu olmayan karar/kayıt kartıysa OPS `kanit-muaf` etiketini verir. ' +
    'Kural: .claude/rules/filo-ortak.md "İş ve kart".'
  )
}

/** Veritabanı yolu: ortam ezmesi, yoksa kanonik (ana ağaç) kök. */
function veritabaniYolu(ortam = process.env, cwd = process.cwd()) {
  if (ortam.VENTHUB_KANBAN_DB) return ortam.VENTHUB_KANBAN_DB
  let kok = ortam.CLAUDE_PROJECT_DIR || cwd
  try {
    kok = require('../../tools/wrongstack-mcp/posta-kutusu.cjs').kanonikKok(kok)
  } catch {
    /* kanonik kök çözülemedi: verilen kök kalır */
  }
  return path.join(kok, '.wrongstack', 'kanbans', '_kanban.sqlite')
}

/** Kartı veritabanından SALT-OKUMA oku; herhangi bir sorunda null (fail-open). */
function kartiOku(dbYolu, taskId) {
  let db
  try {
    if (!fs.existsSync(dbYolu)) return null
    // node:sqlite deneysel uyarısı kanca çıktısını kirletmesin
    process.removeAllListeners('warning')
    const { DatabaseSync } = require('node:sqlite')
    db = new DatabaseSync(dbYolu, { readOnly: true })
    // ARC-255: kart kimliği 8 haneli önekle de verilir (kanban araçları önek kabul eder, uzunluk sınırı koymaz); tam eşleşme
    // yoksa ÖNEK eşleşmesi (tek kart) kullanılır; birden çok kart eşleşirse araç zaten "Ambiguous" der, kapı karışmaz. Eskiden yalnız tam eşleşme vardı: kısa kimlikle Done'a taşıma kapıyı
    // "kart-okunamadi" diye sessizce atlıyordu (6 Kasım ölçümü, ARC-252 needs_human iken Done oldu).
    const satirlar = db
      .prepare(
        "select json_extract(t.value,'$.id') as kid, json_extract(b.payload,'$.title') as pano, " +
          "json_extract(t.value,'$.columnId') as kolon, json_extract(t.value,'$.status') as durum, " +
          "json_extract(t.value,'$.verificationReport.verdict') as verdict, " +
          "json_extract(t.value,'$.labels') as etiketler " +
          'from kanban_boards b, json_each(b.payload, \'$.tasks\') t ' +
          "where json_extract(t.value,'$.id') = ? " +
          "or (length(?) >= 1 and substr(json_extract(t.value,'$.id'), 1, length(?)) = ?) limit 3"
      )
      .all(taskId, taskId, taskId, taskId)
    const satir = satirlar.find((s) => s.kid === taskId) || (satirlar.length === 1 ? satirlar[0] : null)
    if (!satir) return null
    let etiketler = []
    try {
      etiketler = JSON.parse(satir.etiketler || '[]')
    } catch {
      /* etiket okunamadı: boş */
    }
    return { pano: satir.pano, kolon: satir.kolon, durum: satir.durum, verdict: satir.verdict, etiketler }
  } catch {
    return null
  } finally {
    try {
      db && db.close()
    } catch {
      /* kapanış hatası önemsiz */
    }
  }
}

const GUNLUK_TAVAN = 512 * 1024

/**
 * ARC-255 (OPS-232): her Done isteğinin kimlik biçimi ve kararı TEK satır olarak depo DIŞINA yazılır; böylece "hangi çağrı hangi
 * kimlikle, hangi sebeple geçti" ölçülebilir (6 Kasım'da 11 kapısız Done'un kimlik biçimi ayrıştırılamamıştı).
 * Satır: ISO zaman · kimlik uzunluğu · tam|önek · kimliğin ilk 8 karakteri · sebep · izin|RED. Dosya pano dizininde `done-kapisi.log`,
 * 512 KB'ı geçince yazılmaz (tavan). Yazılamazsa sessiz (fail-open); Kanban'a yazmaz.
 */
function gunluguYaz(taskId, k, ortam = process.env) {
  try {
    const dir = ortam.VENTHUB_BOARD_DIR || ortam.VENTHUB_PANO_DIR || require('../../scripts/board/pano-dizini.cjs').VARSAYILAN
    const dosya = path.join(dir, 'done-kapisi.log')
    fs.mkdirSync(dir, { recursive: true })
    try {
      if (fs.statSync(dosya).size > GUNLUK_TAVAN) return
    } catch {
      /* dosya henüz yok */
    }
    const kimlik = String(taskId)
    const bicim = kimlik.length >= 36 ? 'tam' : 'önek'
    fs.appendFileSync(dosya, [new Date().toISOString(), kimlik.length, bicim, kimlik.slice(0, 8).replace(/[\t\r\n]/g, '?'), k.sebep, k.izin ? 'izin' : 'RED'].join('\t') + '\n')
  } catch {
    /* günlük yazılamadı: kapı kararını etkilemez */
  }
}

function main() {
  if (process.env[VANA] === '1') return
  let ham = ''
  try {
    ham = fs.readFileSync(0, 'utf8')
  } catch {
    return
  }
  let girdi
  try {
    girdi = JSON.parse(ham)
  } catch {
    return
  }
  if (grafDoneMu(girdi) || yeniDoneMu(girdi)) {
    gunluguYaz('-', { sebep: 'yeni-kart-done', izin: false })
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason:
            'DONE KANIT KAPISI (ARC-422): bu çağrı Done kolonunda ya da completed durumda YENİ kart üretiyor (add_task columnId=done/status=completed ya da taskGraph "completed" düğüm); yeni kartın verify_completion raporu olamaz. Kartı bekleyen durumla aç (graf için düğümleri bekleyen gönder ya da includeCompletedTasks:false ver), ' +
            'kanıt komutunu add_check ile ekle, verify_completion koştur, sonra kartı Done\'a taşı. Kural: .claude/rules/filo-ortak.md "İş ve kart".',
        },
      })
    )
    return
  }
  const t = girdi.tool_input || {}
  const kopya = t.action === 'copy_task'
  let kart = null
  let istek = doneIstegiMi(girdi)
  // copy_task hedef kolon vermezse kopya KAYNAĞIN kolonuna düşer (cloneTaskForBoard): kaynak Done ise kopya da Done olur.
  if (!istek && kopya && typeof t.taskId === 'string' && t.taskId !== '' && !t.targetColumnId) {
    kart = kartiOku(veritabaniYolu(), t.taskId)
    istek = Boolean(kart) && String(kart.kolon || '').toLowerCase() === 'done'
  }
  if (!istek) return
  const k = karar(kart || kartiOku(veritabaniYolu(), t.taskId), kopya)
  gunluguYaz(girdi.tool_input.taskId, k)
  if (k.izin) return
  console.log(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: redMetni(k.sebep) },
    })
  )
}

if (require.main === module) {
  try {
    main()
  } catch {
    /* kanca asla araç akışını bozmaz */
  }
  process.exit(0)
}

module.exports = { doneIstegiMi, grafDoneMu, yeniDoneMu, karar, redMetni, veritabaniYolu, kartiOku, gunluguYaz, MUAF_ETIKETLER }
