#!/usr/bin/env node
'use strict'
/**
 * VİTRİN TESLİM KAPISI — ARC-418. PreToolUse, matcher `mcp__wrongstack-kanban__kanban_manage`.
 *
 * Niçin: 15 Ara, yeni.venthub menü bağlantıları 404 iken testler yeşil diye "sayfalar açıldı" dendi; testler yerel derlemeye karşı koşuyordu.
 * Ne yapar: vitrin kartı Done'a taşınırken, yayındaki adrese karşı koşan testin (`.github/workflows/yeni-site-canli.yml`,
 * ALTYAPI) yeşilini gösteren, PASSED bir kanıt satırı arar; yoksa DENY.
 * Vitrin kartı: OPS'un verdiği `vitrin-sayfa` etiketi, ya da açıklamada `apps/site/app/…/(vitrin)` yolu (`yeni-site`/`vitrin` etiketleri
 * altyapı ve karar kartlarını da kapsadığı için kullanılmaz). Kanıt: `command` türünde, passed, birebir KANIT_KALIBI satırı; iş akışının
 * `name:` alanı yeni-site-canli olmalı. Sınır: koşunun bu değişiklikten sonraki commit'e ait olduğu ölçülmez.
 * Fail-open: test dosyası depoda yoksa (henüz kurulmadı), kart/veritabanı okunamazsa, `kanit-muaf` etiketliyse sessiz geçer.
 * BEKLEYEN MENÜ (ALT-326): kartın numarası (başlık "URN-202 · …") apps/site/e2e/bekleyen-menu.ts listesindeyse Done DENY; sayfası yayında
 * değildir ama canlı test o 404'ü "bilinen" sayıp yeşil kalır. Liste origin/master'dan (git yoksa diskten) okunur; dosya yoksa bu kural
 * susar, varsa ve okunamıyorsa URN/vitrin kartını reddeder. `kanit-muaf` geçer, `karar-verildi` bu kuralda GEÇMEZ.
 * KABUL (ARC-424, OPS-786): `vitrin-sayfa` etiketli kart ayrıca KABUL NOTU "KABUL: fark 0" ve `Şartname: <ÖN EK>-<sayı>` bağı olmadan Done olamaz; `kanit-muaf` geçer, `karar-verildi` geçmez.
 * KABUL notu ayrıca (ALT-393): altı hâli sayar (1366, 375, dolu, boş, oturumsuz, oturumlu; "ölçülmedi" geçmez), "bilinçli"/"peşinden gidilmez" için Recep onaylı OPS kart numarası ister, prototip dosya yolunu ister.
 * Vana: VENTHUB_VITRIN_KAPI_KAPAT=1. Salt okur; settings.json kaydı OPS'ta.
 */
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { doneIstegiMi, veritabaniYolu } = require('./done-kanit-kapisi.cjs')

const CANLI_TEST = 'yeni-site-canli.yml'
const ETIKET = 'vitrin-sayfa'
const AD = 'yeni-site-canli'
// gh tek komutta hem sonucu hem iş akışı adını denetler; verify_completion komutu kabuksuz koşturur (yorum/`||` işlemez).
const KANIT_KALIBI = /^gh run view \d+ --json workflowName,conclusion,headBranch -q 'if \.conclusion=="success" and \.headBranch=="master" and \.workflowName=="yeni-site-canli" then \. else error\("kanit degil"\) end'$/

// ARC-422: arşivli kart (status=archived) Done KOLONUNDA durur ama teslim edilmiş değildir; muafiyet yalnız gerçekten tamamlanmış karta.
function zatenDone(kart) {
  return kart.kolon === 'done' && kart.durum !== 'archived'
}
const YOL = /apps\/site\/app\/\S*\(vitrin\)/

const ORNEK = `gh run view <koşu-no> --json workflowName,conclusion,headBranch -q 'if .conclusion=="success" and .headBranch=="master" and .workflowName=="${AD}" then . else error("kanit degil") end'`

const NEDEN =
  "VİTRİN TESLİM KAPISI (ARC-418): vitrin sayfa kartı, yeni.venthub'a karşı koşan tarayıcı testi yeşil kanıtı olmadan Done'a geçemez. " +
  'Yol: `gh run list --workflow ' + CANLI_TEST + ' --limit 1` ile koşu no bul; add_check (checkType command), checkNotes birebir: ' +
  ORNEK + ' ; verify_completion passed, sonra taşı. Kanıtsız kalacaksa OPS `kanit-muaf` etiketini verir.'

const LISTE = 'apps/site/e2e/bekleyen-menu.ts'
const LISTE_SATIRI = /^'\/[^']*':\s*'(URN-\d+)',?$/

/** Liste metni → URN kümesi; biçim tanınmıyorsa null (okunamadı). */
function listedekiUrnler(metin) {
  const blok = /BEKLEYEN_MENU\b[^=]*=\s*\{\r?\n([\s\S]*?)^\}/m.exec(metin || '')
  if (!blok) return null
  const urnler = new Set()
  for (const ham of blok[1].split('\n')) {
    const satir = ham.trim()
    if (!satir || satir.startsWith('//')) continue
    const m = LISTE_SATIRI.exec(satir)
    if (!m) return null
    urnler.add(m[1])
  }
  return urnler
}

/** undefined: liste dosyası yok · null: var ama okunamadı · string: içerik. */
function listeMetni(kok) {
  const git = (...a) => spawnSync('git', ['-C', kok, ...a], { encoding: 'utf8', timeout: 5000 })
  const agac = git('ls-tree', '--name-only', 'origin/master', '--', LISTE)
  if (agac.status === 0) {
    if (!agac.stdout.trim()) return undefined
    const icerik = git('show', 'origin/master:' + LISTE)
    return icerik.status === 0 ? icerik.stdout : null
  }
  try {
    return fs.readFileSync(path.join(kok, LISTE), 'utf8')
  } catch (e) {
    return e.code === 'ENOENT' ? undefined : null
  }
}

/** @returns {string} red metni ya da '' */
function listeReddi(kart, metin) {
  if (metin === undefined || !kart || zatenDone(kart)) return ''
  if ((kart.etiketler || []).some((e) => String(e).toLowerCase() === 'kanit-muaf')) return ''
  const urn = (/^\s*(URN-\d+)\b/.exec(String(kart.baslik || '')) || [])[1]
  const urnler = metin === null ? null : listedekiUrnler(metin)
  if (!urnler) {
    return urn || vitrinKartiMi(kart)
      ? `VİTRİN TESLİM KAPISI (ALT-326): ${LISTE} okunamadı (biçim ya da git hatası); kartın sayfasının yayında olduğu söylenemez. Dosya düzelince dene; istisna için OPS \`kanit-muaf\` verir.`
      : ''
  }
  return urn && urnler.has(urn)
    ? `VİTRİN TESLİM KAPISI (ALT-326): ${urn} bekleyen menü listesinde (${LISTE}); sayfası yayında sayılmaz, canlı testin yeşili bunu göstermez. Sayfayı yayına al, adresi listeden aynı PR'da çıkar, master'a birleşince (git fetch) Done'a taşı; istisna için OPS \`kanit-muaf\` verir.`
    : ''
}

function vitrinKartiMi(kart) {
  const etiketler = (kart.etiketler || []).map((e) => String(e).toLowerCase())
  return etiketler.includes(ETIKET) || YOL.test(String(kart.aciklama || ''))
}

// ARC-424 (OPS-786): sayfa kartı Done'a ancak tek yan yana ölçümün "fark 0" notu ve şartname kartı bağı varken geçer.
// KABUL notu karta NOT olarak yazılır (açıklamadaki şablon metni sayılmaz); "fark 0 değil", "fark 03", "fark 0.5", "fark 0 ama ..." geçmez; "fark 0" ardından yalnız satır sonu, ( , ; ya da nokta gelir.
// Şartname bağı: açıklamada ya da bir notta `Şartname: <ÖN EK>-<sayı>` satırı (PR gövdesindeki satırla aynı biçim).
const KABUL_KALIBI = /^[ \t]*KABUL:[ \t]+fark 0(?![ \t(]*[Dd][Ee][ĞğGg][İIıi][Ll])[ \t]*(?:$|[(;]|[,.](?!\d))/im
const SARTNAME_KALIBI = /^[ \t>*_-]*[ŞşSs]artname[ \t]*:[ \t]*[A-Z][A-Z0-9]{1,3}-\d+/m

const KABUL_NEDEN =
  'VİTRİN TESLİM KAPISI (OPS-786): `vitrin-sayfa` kartı Done için eksik: {EKSIK}. ' +
  'Yol: şartname kartını yaz (cetvel docs/standards/yeni-site-sayfa-yapim-standard.md, S13), kartın açıklamasına ya da bir nota `Şartname: <ÖN EK>-<sayı>` satırı koy; ' +
  'tek yan yana ölçümden (S12: 1366 + 375, şartname satırı başına, ölçümü TASARIM yazar) sonra karta NOT olarak `KABUL: fark 0` yaz (bilinçli farklar hariç); sonra taşı. İstisna için OPS `kanit-muaf` verir.'

// ALT-393 (Hesabım dersi, 23 Ara): oturumlu hâl hiç ölçülmeden ve prototipten farkı "bilinçli" sayılarak sayfa kapandı. KABUL notu artık
// (1) altı hâli tek tek sayar: `1366: eşit · 375: eşit · dolu: eşit · boş: eşit · oturumsuz: yok · oturumlu: eşit` (sayfada olmayan hâl "yok" yazılır;
//     "ölçülmedi"/"ölçülemedi" ya da boş değer ret sebebidir), (2) "bilinçli"/"peşinden gidilmez" geçiyorsa aynı notta Recep onaylı OPS kart numarası taşır,
// (3) prototip dosya yolunu (`.../vitrin/templates/<sayfa>.html`) yazar.
const HALLER = [
  ['1366', '1366'],
  ['375', '375'],
  ['dolu', 'dolu'],
  ['boş', 'bo[sş]'],
  ['oturumsuz', 'oturumsuz'],
  ['oturumlu', 'oturumlu'],
]
// Değer ALLOWLIST'tir (S12 sonuçları): eşit · yok (yalnız sayfada olmayan hâl; 1366 ve 375 "yok" olamaz) · veri farkı · bilinçli fark. "fark var", "ölçülmemiş" gibi her şey düşer.
// Tüm değer eşleşir: çekirdek + isteğe bağlı kapalı parantez açıklaması (olumsuzlama içermeyen) + isteğe bağlı sonda nokta/virgül.
const DEGER_KALIBI = /^(?:e[sş][iı]t|yok|veri fark[iı]|bilin[cç]li fark)(?:[ \t]*\([^)]*\))?[ \t]*[.,]?$/u
const DEGER_OLUMSUZ = /de[ğg]il|bak[ıi]lmad[ıi]|al[ıi]nmad[ıi]|yap[ıi]lmad[ıi]|yok\b.*\(/u
const YOK_OLAMAZ = new Set(['1366', '375'])
const OLCULMEDI = /[oö]l[cç][uü]lme\p{L}*|[oö]l[cç][uü]lemed[iı]|[oö]lcemed[iı]|[oö]lçemed[iı]/u
const BILINCLI = /bilin[cç]li|kas[ıi]tl[ıi]|pe[sş]inden gidilmez/u
// "bilinçli fark yok" ve S12'nin "bilinçli farklar hariç" kalıbı kaçış sayılmaz; ama hemen ardından açıklama (`: ...`, `- ...`) geliyorsa sayılır.
const BILINCLI_ISTISNA = /bilin[cç]li\s+fark(?:lar)?\s+(?:yok|hari[cç])(?![ \t]*[:=\-–—]|[\p{L}\d])/gu
// Kapalı olumlu biçim: `OPS-<sayı>` + `Recep onayı`, ardından yalnız isteğe bağlı `)` ve satır sonu/ayraç (`Recep onayı yok`, `(Recep onayı) yok`, `Recep onayı alınmadı` geçmez).
const OPS_ONAY = /OPS-\d+[ \t,;(]*Recep[ \t]+onay[ıi][ \t]*\)?[ \t]*(?=$|[\n.;·|,])/imu
const PROTOTIP_YOLU = /vitrin\/templates\/[^\s"'`)]+\.html?(?![\p{L}\d])/u

/** KABUL notu → eksik parça adları (boş dizi = tam). Kanca BİÇİMİ denetler; OPS kartının varlığını ya da Recep onayının gerçekliğini doğrulamaz (OPS'un işi). */
function kabulNotuEksikleri(ham) {
  // ters bölü yolları ve büyük harf (İ/I) normalize edilir
  const not = String(ham).replace(/\\/g, '/').toLocaleLowerCase('tr').replace(/ı/g, 'i') // I→ı (BILINCLI) ve İ→i aynı biçime iner
  const eksik = []
  const kotu = []
  for (const [ad, desen] of HALLER) {
    const sonuclar = [...not.matchAll(new RegExp(`(?<![\\p{L}\\d])(?:${desen})[ \\t]*[:=][ \\t]*([^\\n·;|]*)`, 'gu'))].map((m) => m[1].trim())
    const iyi = sonuclar.length > 0 && sonuclar.every((d) => DEGER_KALIBI.test(d) && !DEGER_OLUMSUZ.test(d) && !(YOK_OLAMAZ.has(ad) && /^yok(?![\p{L}])/u.test(d)))
    if (!iyi) kotu.push(ad)
  }
  if (OLCULMEDI.test(not) && kotu.length === 0) kotu.push('"ölçülmedi" geçen satır')
  if (kotu.length) eksik.push(`KABUL notu şu hâlleri ölçülü saymıyor (değer eşit/yok/veri farkı/bilinçli fark olmalı; sayfada olmayan hâl "yok" yazılır; "ölçülmedi"/"ölçülemedi" geçmez; 1366 ve 375 "yok" olamaz): ${kotu.join(', ')} (biçim \`1366: eşit · 375: eşit · dolu: eşit · boş: eşit · oturumsuz: yok · oturumlu: eşit\`)`)
  if (BILINCLI.test(not.replace(BILINCLI_ISTISNA, '')) && !OPS_ONAY.test(not)) {
    eksik.push('KABUL notunda "bilinçli"/"peşinden gidilmez" var ama Recep onaylı OPS kart numarası yok (`OPS-<sayı> (Recep onayı)`)')
  }
  if (!PROTOTIP_YOLU.test(not)) eksik.push('KABUL notunda prototip dosya yolu yok (`C:/tmp/ops653/site/vitrin/templates/<sayfa>.dc.html`)')
  return eksik
}

/** @returns {string} red metni ya da '' (yalnız `vitrin-sayfa` etiketli kart; kanit-muaf geçer, karar-verildi bu kuralda GEÇMEZ) */
function kabulReddi(kart) {
  if (!kart || zatenDone(kart)) return ''
  const etiketler = (kart.etiketler || []).map((e) => String(e).toLowerCase())
  if (!etiketler.includes(ETIKET) || etiketler.includes('kanit-muaf')) return ''
  const notlar = (kart.notlar || []).map((n) => String(n || ''))
  const eksik = []
  const adaylar = notlar.filter((n) => KABUL_KALIBI.test(n))
  if (adaylar.length === 0) eksik.push('"KABUL: fark 0" notu yok')
  else if (!adaylar.some((n) => kabulNotuEksikleri(n).length === 0)) eksik.push(...kabulNotuEksikleri(adaylar[adaylar.length - 1]))
  if (![kart.aciklama, ...notlar].some((m) => SARTNAME_KALIBI.test(String(m || '')))) eksik.push('şartname kart bağı yok (`Şartname: <ÖN EK>-<sayı>` satırı)')
  return eksik.length ? KABUL_NEDEN.replace('{EKSIK}', eksik.join(' ve ')) : ''
}

/** Passed, command türünde, birebir kanıt komutu var mı? */
function canliKanitiVarMi(kart) {
  // add_check status'u elle yazabilir; satır verify_completion raporunda da koşulup passed olmalı (not değişince rapor silinir).
  const kosulan = new Set(((kart.rapor && kart.rapor.checks) || []).filter((c) => c && c.status === 'passed').map((c) => c.checkId))
  return (kart.kriterler || []).some(
    (k) => k && k.type === 'command' && k.status === 'passed' && kosulan.has(k.id) && KANIT_KALIBI.test(String(k.notes || '').trim())
  )
}

/** @returns {string} red metni ya da '' */
function degerlendir(kart, testKurulu) {
  if (!testKurulu || !kart) return ''
  const etiketler = (kart.etiketler || []).map((e) => String(e).toLowerCase())
  if (etiketler.includes('kanit-muaf') || etiketler.includes('karar-verildi') || zatenDone(kart)) return ''
  if (!vitrinKartiMi(kart) || canliKanitiVarMi(kart)) return ''
  return NEDEN
}

function kartiOku(dbYolu, taskId) {
  let db
  try {
    if (!fs.existsSync(dbYolu)) return null
    process.removeAllListeners('warning')
    const { DatabaseSync } = require('node:sqlite')
    db = new DatabaseSync(dbYolu, { readOnly: true })
    const satirlar = db
      .prepare(
        "select t.value as kart from kanban_boards b, json_each(b.payload, '$.tasks') t " +
          "where json_extract(t.value,'$.id') = ? or substr(json_extract(t.value,'$.id'), 1, length(?)) = ? limit 3"
      )
      .all(taskId, taskId, taskId)
    const kartlar = satirlar.map((s) => JSON.parse(s.kart))
    const k = kartlar.find((x) => x.id === taskId) || (kartlar.length === 1 ? kartlar[0] : null)
    return k
      ? { etiketler: k.labels, aciklama: k.description, baslik: k.title, kriterler: k.successCriteria, rapor: k.verificationReport, kolon: k.columnId, durum: k.status, notlar: (k.notes || []).map((n) => n && n.content) }
      : null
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

function koklar() {
  if (process.env.VENTHUB_VITRIN_KOK) return [process.env.VENTHUB_VITRIN_KOK]
  const kendi = path.join(__dirname, '..', '..')
  try {
    return [kendi, require('../../tools/wrongstack-mcp/posta-kutusu.cjs').kanonikKok(kendi)]
  } catch {
    return [kendi]
  }
}

function main() {
  if (process.env.VENTHUB_VITRIN_KAPI_KAPAT === '1') return
  const girdi = JSON.parse(fs.readFileSync(0, 'utf8'))
  if (!doneIstegiMi(girdi)) return
  // Eski daldaki worktree'de dosya henüz yoksa ana ağaca da bak (kanonik kök).
  const kurulu = koklar().some((kok) => fs.existsSync(path.join(kok, '.github', 'workflows', CANLI_TEST)))
  const kart = kartiOku(veritabaniYolu(), girdi.tool_input.taskId)
  let metin
  for (const kok of koklar()) {
    metin = listeMetni(kok)
    if (metin !== undefined) break
  }
  const red = listeReddi(kart, metin) || degerlendir(kart, kurulu) || kabulReddi(kart)
  if (!red) return
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: red } }))
}

if (require.main === module) {
  try {
    main()
  } catch {
    /* kanca asla araç akışını bozmaz */
  }
  process.exit(0)
}

module.exports = { kabulReddi, listeReddi, listedekiUrnler, degerlendir, vitrinKartiMi, canliKanitiVarMi, NEDEN, CANLI_TEST }
