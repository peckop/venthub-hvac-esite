#!/usr/bin/env node
'use strict'
/**
 * GÖNDERİM TAKİP KAPISI — ARC-340 (OPS emri, 5 Aralık 2026).
 *
 * NİÇİN: OPS Design'a ya da bir departmana iş gönderiyor, araya giren soruyu cevaplayıp turu kapatıyor ve gönderilen işin
 * bitişi izlenmiyor (aynı gün üç kez; hafıza dersi yetmedi).
 *
 * NE YAPAR (yalnız OPS penceresi: agent_type "ops-pencere", agent_id yok):
 *  · PostToolUse ve PostToolUseFailure (ARC-370): Design mesajı (javascript_tool ile `execCommand('insertText'` + "(<harf>-N)" imzası, ör. f/s/i) ve departmana giden emir
 *    (SendMessage, "OPS" ile başlayan, emir gibi okunan) deftere AÇIK satır olarak yazılır.
 *    Hata dönen çağrının satırı "HATA DÖNDÜ" işaretlidir (yazma gitmiş de olabilir, gitmemiş de: kutu ölçülür);
 *    aynı imza sonra başarıyla giderse yeni satır açılmaz, işaret kalkar. ARC-373: reddedilen SendMessage hata olayı
 *    üretmez ({"success":false} döner); o da PostToolUse'ta "HATA DÖNDÜ" sayılır.
 *  · SessionStart (compact/resume, ARC-341): açık satırların tamamı + gözcü hatırlatması ayrı bir çıktı olarak basılır
 *    (kendi tavanı vardır; session-board'un durum bloğu kırpmasına takılmaz).
 *  · Stop: açık satırın 10 dakikadan yeni ölçümü yoksa tur kapanmaz (exit 2). Döngü koruması: bir turda en çok 3 blok.
 *  · Komutlar: `liste` · `ac "<kime>" "<ne>"` · `sur <id> "<ölçülmüş durum>"` · `kapat <id> "<kanıt>"`.
 *
 * Defter depo dışında (pano dizini; depo herkese açık). Fail-open: okunamayan defter ya da bozuk girdi turu tutmaz, stderr'e yazar.
 * Vana: VENTHUB_GONDERIM_KAPISI_KAPAT=1.
 * SINIR: Design'a insertText dışında bir yolla yazılan mesaj ve emir fiili taşımayan departman mesajı yakalanmaz; `ac` ile elle açılır.
 * ARC-369: Design'ın sohbetleri imza harfiyle (i, s, f) ayrı tutulur; bir sohbete daha büyük numaralı imzalı gönderim, o
 * sohbetin eski açık satırlarını kapatır. "Bitti ama sıradaki iş verilmedi" satırı ancak yeni gönderimle ya da elle `kapat`
 * ile kapanır. Gönderim ölçütü yazma (insertText) olarak kaldı: gönder tıklaması çoğu zaman ayrı çağrıdır ve imzayı yalnız
 * OKUR (OPS kaydı, 7 Aralık: yakalanan 86 yazmanın 36'sında tıklama ayrı çağrıda).
 */
const fs = require('node:fs')
const path = require('node:path')

const DOSYA_ADI = 'ops-acik-gonderimler.json'
const TAZE_MS = 10 * 60 * 1000
const EN_COK_BLOK = 3
const BITEN_SAKLAMA_MS = 7 * 24 * 3600 * 1000
const EN_AZ_METIN = 10
const GOSTERILEN = 5
const ACILIS_TAVAN = 9000
// Canlıda harf ekli ("f-96b") ve "OPS" bitişik olmayan imzalar da kullanılıyor (denetçi ölçümü, ARC-340).
// ARC-369: yalnız "f" tanınıyordu; "i" ve "s" sohbetlerine yapılan 13 yazma deftere girmedi (OPS kaydı, 7 Aralık).
// Harf sabit listede tutulmaz: yeni sohbet harfi (f 1 Ara, s 6 Ara, i 7 Ara) aynı kaçağı yeniden üretirdi (denetçi).
const DESIGN_IMZASI = /\(([a-z])-(\d{1,5})([a-z]?)\)/g
const DESIGN_ANAHTAR = /^design\|([a-z])-(\d{1,5})/
// Yazma ölçütü gerçek çağrı biçimi: "insertText" sözcüğünü anan okuma betiği satır açmaz (kayıtta 165/165 yazma bu biçimde).
const YAZMA = /execCommand\(\s*['"`]insertText['"`]/

function defterYolu() {
  return path.join(
    require(path.join(__dirname, '..', '..', 'scripts', 'hijyen', 'sage-enjeksiyon-defteri.cjs')).panoDizini(),
    DOSYA_ADI,
  )
}

/** Dosya yoksa boş defter; bozuksa FIRLATIR (çağıran görünür biçimde karışmaz, üstüne de yazmaz). */
function oku(yol) {
  let ham
  try {
    ham = fs.readFileSync(yol, 'utf8')
  } catch (e) {
    if (e && e.code === 'ENOENT') return { sira: 0, satirlar: [], blok: 0 }
    throw e
  }
  const j = JSON.parse(ham)
  if (!j || !Array.isArray(j.satirlar)) throw new Error('defter bicimi bozuk')
  return j
}

function yaz(yol, d, simdi) {
  d.satirlar = d.satirlar.filter((s) => s.durum === 'acik' || simdi - (s.bitis || 0) < BITEN_SAKLAMA_MS)
  fs.mkdirSync(path.dirname(yol), { recursive: true })
  const gecici = `${yol}.${process.pid}.tmp`
  fs.writeFileSync(gecici, JSON.stringify(d, null, 1))
  fs.renameSync(gecici, yol)
}

/** Paralel PostToolUse süreçleri satır ezmesin: tek yazar. 10 sn'den eski kilit artık sayılır. */
function kilitle(yol, is) {
  const kilit = yol + '.kilit'
  fs.mkdirSync(path.dirname(yol), { recursive: true })
  for (let i = 0; i < 150; i++) {
    let fd
    try {
      fd = fs.openSync(kilit, 'wx')
    } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e
      try {
        if (Date.now() - fs.statSync(kilit).mtimeMs > 10000) fs.rmSync(kilit, { force: true })
      } catch {
        /* kilit bu arada kalktı */
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
      continue
    }
    try {
      return is()
    } finally {
      fs.closeSync(fd)
      fs.rmSync(kilit, { force: true })
    }
  }
  throw new Error('defter kilidi alınamadı')
}

const tekSatir = (s, n = 90) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)
// ARC-370: hata dönen çağrının satırı gönderilmiş sanılmasın; ne yapılacağı satırın kendisinde.
const gorunum = (s) => (s.hata ? `HATA DÖNDÜ (kutuyu ölç: mesaj gitti mi; gitmediyse kapat ${s.id} "gönderilmedi") · ${s.ne}` : s.ne)
const saat = (ms) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })

/** Aynı anahtarlı açık satır varsa yenisi açılmaz: yeniden gönderim eski ölçümü düşürür. */
function ac(d, { kime, ne, anahtar }, simdi, hata = false) {
  d.blok = 0 // yeni gönderim: önceki turun blok sayacı onu geçirmesin
  const var_ = anahtar && d.satirlar.find((s) => s.durum === 'acik' && s.anahtar === anahtar)
  if (var_) {
    var_.olcum = null
    var_.saat = simdi
    var_.ne = tekSatir(ne)
    if (hata) var_.hata = true
    else delete var_.hata
    return var_
  }
  d.sira = (d.sira || 0) + 1
  const satir = { id: 'g' + d.sira, kime: tekSatir(kime, 40), ne: tekSatir(ne), anahtar: anahtar || null, saat: simdi, durum: 'acik', olcum: null, ...(hata ? { hata: true } : {}) }
  d.satirlar.push(satir)
  return satir
}

/** Araç çağrısından gönderim: { kime, ne, anahtar } ya da null. SAF. */
function gonderimBul(girdi) {
  const arac = String(girdi.tool_name || '')
  const t = girdi.tool_input || {}
  if (arac === 'SendMessage') {
    const metin = typeof t.message === 'string' ? t.message : ''
    const emir = require('./kartsiz-emir-uyarisi.cjs')
    const kart = (metin.match(emir.KART_NO) || [])[0]
    // Kart numaralı + emir fiilli mesaj "onay" sözcüğü geçse de gönderimdir ("… yayını onayladı; #12 birleştir").
    if (!emir.emirMi(metin) && !(kart && emir.emirFiiliVar(metin))) return null
    return { kime: t.to, ne: metin, anahtar: `${t.to}|${kart || tekSatir(metin, 60)}` }
  }
  const betikler = /browser_batch$/.test(arac)
    ? (Array.isArray(t.actions) ? t.actions : []).filter((a) => a && a.name === 'javascript_tool').map((a) => a.input || {})
    : /javascript_tool$/.test(arac)
      ? [t]
      : []
  for (const { text: b, tabId } of betikler) {
    if (typeof b !== 'string' || !YAZMA.test(b)) continue
    // Çağrıda birden çok imza olabilir ("(f-41) değilse YANLIS SOHBET, değilse (f-44) yaz"): en büyük numara gönderimdir
    // (kayıttaki 16 çok-imzalı yazmada ilk eşleşme 1 kez yanlış, en büyük numara 0 kez).
    // Harf ilk imzadan alınır: "(i-6) OPS — (f-139) raporuna göre" başka sohbetin satırını açıp kapatmasın (denetçi).
    const hepsi = [...b.matchAll(DESIGN_IMZASI)]
    const m = hepsi.filter((x) => hepsi[0] && x[1] === hepsi[0][1]).sort((x, y) => Number(y[2]) - Number(x[2]))[0]
    if (!m) continue
    const imza = `${m[1]}-${m[2]}${m[3]}`
    const sekme = tabId || t.tabId
    return { kime: `Design ${m[1]}-sohbeti${sekme ? ` · sekme ${sekme}` : ''}`, ne: `Design mesajı ${imza}`, anahtar: `design|${imza}` }
  }
  return null
}

/** ARC-369: aynı Design sohbetine daha büyük numaralı gönderim, o sohbetin eski açık satırlarını kapatır. Kapananların id'leri.
 *  ARC-370: hata dönen gönderim (yalnizHata) yalnız eski HATA satırlarını kapatır; gidip gitmediği bilinmeyen bir yazma,
 *  gittiği bilinen eski işin takibini düşürmesin. */
function oncekileriKapat(d, anahtar, simdi, yalnizHata = false) {
  const yeni = DESIGN_ANAHTAR.exec(anahtar || '')
  if (!yeni) return []
  const kapanan = []
  for (const s of d.satirlar) {
    const eski = s.durum === 'acik' && DESIGN_ANAHTAR.exec(s.anahtar || '')
    if (!eski || eski[1] !== yeni[1] || Number(eski[2]) >= Number(yeni[2]) || (yalnizHata && !s.hata)) continue
    Object.assign(s, { durum: 'bitti', bitis: simdi, kanit: `aynı sohbete yeni gönderim: ${anahtar.slice(7)}` })
    kapanan.push(s.id)
  }
  return kapanan
}

/** Turu tutan satırlar: açık ve son 10 dakikada ölçülmemiş. SAF. */
function bekleyenler(d, simdi) {
  return d.satirlar.filter((s) => s.durum === 'acik' && !(s.olcum && simdi - s.olcum.saat < TAZE_MS))
}

function engelMetni(liste) {
  const k = 'node .claude/hooks/gonderim-takip-kapisi.cjs'
  return [
    '[gonderim-takip-kapisi] KIRMIZI: gönderdiğin iş açık, tur kapanamaz.',
    ...liste.slice(0, GOSTERILEN).map((s) => `  açık gönderim ${s.id}: ${gorunum(s)} · kime: ${s.kime} · saat ${saat(s.saat)}`),
    ...(liste.length > GOSTERILEN ? [`  … +${liste.length - GOSTERILEN} satır daha (${k} liste)`] : []),
    'Durumunu ŞİMDİ ölç. Bittiyse sıradaki adımı başlat ve kapat:',
    ...(liste.some((s) => DESIGN_ANAHTAR.test(s.anahtar || ''))
      ? ['  Design işi bittiyse sohbete sıradaki imzalı işi gönder (eski satır kendiliğinden kapanır); iş yoksa boş kalma nedenini yaz:']
      : []),
    `  ${k} kapat <id> "<kanıt>"`,
    'Sürüyorsa tur içinde izle ya da ölçtüğünü kaydet ve çıkan "sürüyor:" satırını Recep\'e yaz (10 dk geçerli):',
    `  ${k} sur <id> "<ölçülmüş durum>"`,
  ].join('\n')
}

// OPS penceresi = ana oturum (canli-yazim-kapisi ile aynı ölçüt; alt ajan agent_id taşır).
const opsMu = (girdi) => girdi.agent_type === 'ops-pencere' && !girdi.agent_id

/** ARC-373: reddedilen SendMessage (ör. ENOINBOX) is_error değil, {"success":false} gövdeli normal sonuç döner ve
 *  PostToolUse tetiklenir (OPS g124, 8 Aralık). Sonuç nesne ya da JSON metin olarak gelebilir. SAF. */
function basarisizSonuc(girdi) {
  if (girdi.tool_name !== 'SendMessage') return false
  let r = girdi.tool_response
  if (typeof r === 'string') {
    try {
      r = JSON.parse(r)
    } catch {
      return false
    }
  }
  return !!r && typeof r === 'object' && r.success === false
}

/** Compact/resume dönüşü metni: açık satırlar kırpılmadan; çıktı sınırına sığmayanlar sayıyla bildirilir. SAF. */
function acilisMetni(d) {
  const acik = d.satirlar.filter((s) => s.durum === 'acik')
  if (!acik.length) return ''
  const son = [
    "GÖZCÜ: açık gönderim var; CronList'e bak, yoksa kur.",
    'Kapat: node .claude/hooks/gonderim-takip-kapisi.cjs kapat <id> "<kanıt>"',
  ]
  const satirlar = [`AÇIK GÖNDERİMLER (${acik.length}):`]
  let boy = son.join('\n').length + satirlar[0].length
  for (const [i, s] of acik.entries()) {
    const olcum = s.olcum ? ` · son ölçüm ${saat(s.olcum.saat)}: ${s.olcum.metin}` : ''
    const satir = `  ${s.id} · ${s.kime} · ${saat(s.saat)} · ${gorunum(s)}${olcum}`
    boy += satir.length + 1
    if (boy > ACILIS_TAVAN) {
      satirlar.push(`  … +${acik.length - i} satır sığmadı: node .claude/hooks/gonderim-takip-kapisi.cjs liste`)
      break
    }
    satirlar.push(satir)
  }
  return [...satirlar, ...son].join('\n')
}

/** Kanca yolu. Döner: { kod, hata }. */
function kanca(girdi, yol, simdi) {
  if (!opsMu(girdi)) return { kod: 0 }
  if (girdi.hook_event_name === 'SessionStart') {
    if (girdi.source !== 'compact' && girdi.source !== 'resume') return { kod: 0 }
    const metin = acilisMetni(oku(yol))
    return metin ? { kod: 0, cikti: metin } : { kod: 0 }
  }
  if (girdi.hook_event_name === 'Stop') {
    const d = oku(yol)
    const liste = bekleyenler(d, simdi)
    const blok = girdi.stop_hook_active ? d.blok || 0 : 0
    if (!liste.length) return { kod: 0 }
    if (blok >= EN_COK_BLOK) {
      return { kod: 0, hata: `[gonderim-takip-kapisi] ${EN_COK_BLOK} kez bloklandi, tur gecti; ${liste.length} gonderim HALA acik` }
    }
    d.blok = blok + 1
    yaz(yol, d, simdi)
    return { kod: 2, hata: engelMetni(liste) }
  }
  const g = gonderimBul(girdi)
  if (!g) return { kod: 0 }
  const d = oku(yol)
  const hata = girdi.hook_event_name === 'PostToolUseFailure' || basarisizSonuc(girdi)
  const kapanan = oncekileriKapat(d, g.anahtar, simdi, hata)
  const satir = ac(d, g, simdi, hata)
  yaz(yol, d, simdi)
  if (hata) {
    return {
      kod: 0,
      cikti: `GÖNDERİM DEFTERİ: ${satir.id} HATA DÖNDÜ olarak açıldı (${satir.kime}, ${g.ne}).${kapanan.length ? ` Aynı sohbetin eski satırı kapandı: ${kapanan.join(', ')}.` : ''} Kutuyu ölç: mesaj gitti mi? Gittiyse bitişini izle; gitmediyse: node .claude/hooks/gonderim-takip-kapisi.cjs kapat ${satir.id} "gönderilmedi"`,
    }
  }
  return {
    kod: 0,
    cikti: `GÖNDERİM DEFTERİ: ${satir.id} açıldı (${satir.kime}).${kapanan.length ? ` Aynı sohbetin eski satırı kapandı: ${kapanan.join(', ')}.` : ''} Bitişini bu turda izle; bitince: node .claude/hooks/gonderim-takip-kapisi.cjs kapat ${satir.id} "<kanıt>"`,
  }
}

/** Komut yolu. Döner: { kod, metin }. */
function komut(argv, yol, simdi) {
  const [eylem, a, b] = argv
  const d = oku(yol)
  if (eylem === 'liste') {
    const acik = d.satirlar.filter((s) => s.durum === 'acik')
    return { kod: 0, metin: acik.map((s) => `${s.id} · ${s.kime} · ${saat(s.saat)} · ${gorunum(s)}${s.olcum ? ` · son ölçüm ${saat(s.olcum.saat)}: ${s.olcum.metin}` : ''}`).join('\n') || 'açık gönderim yok' }
  }
  if (eylem === 'ac' && a && b) {
    const s = ac(d, { kime: a, ne: b }, simdi)
    yaz(yol, d, simdi)
    return { kod: 0, metin: `${s.id} açıldı` }
  }
  if (eylem === 'sur' || eylem === 'kapat') {
    const s = d.satirlar.find((x) => x.id === a && x.durum === 'acik')
    if (!s) return { kod: 1, metin: `açık satır yok: ${a}` }
    const metin = tekSatir(b, 200)
    if (metin.length < EN_AZ_METIN) return { kod: 1, metin: `en az ${EN_AZ_METIN} karakter ölçülmüş durum/kanıt yaz` }
    if (eylem === 'sur') {
      s.olcum = { metin, saat: simdi }
      delete s.hata // ölçüldü: "kutuyu ölç" yönergesi artık gürültü (ARC-370)
    }
    else Object.assign(s, { durum: 'bitti', bitis: simdi, kanit: metin })
    yaz(yol, d, simdi)
    return { kod: 0, metin: eylem === 'sur' ? `sürüyor: ${s.ne} (${s.kime}) — ${metin}, ${saat(simdi)}` : `${s.id} kapandı` }
  }
  return { kod: 1, metin: 'kullanım: liste | ac "<kime>" "<ne>" | sur <id> "<durum>" | kapat <id> "<kanıt>"' }
}

function calistir() {
  const argv = process.argv.slice(2)
  if (argv.length) {
    const yol = defterYolu()
    const r = kilitle(yol, () => komut(argv, yol, Date.now()))
    process.stdout.write(r.metin + '\n')
    return r.kod
  }
  if (process.env.VENTHUB_GONDERIM_KAPISI_KAPAT === '1') return 0
  const girdi = JSON.parse(fs.readFileSync(0, 'utf8') || '{}')
  if (!opsMu(girdi)) return 0
  let r
  try {
    const yol = defterYolu()
    r = kilitle(yol, () => kanca(girdi, yol, Date.now()))
  } catch (e) {
    r = { kod: 0, hata: `[gonderim-takip-kapisi] calisamadi, karisilmadi: ${(e && e.message) || e}` }
  }
  if (r.hata) process.stderr.write(r.hata + '\n')
  // Çıkış 0'da stderr görünmez: uyarı systemMessage ile de verilir.
  if (r.kod === 0 && r.hata) fs.writeSync(1, JSON.stringify({ systemMessage: r.hata }) + '\n')
  if (r.cikti) {
    fs.writeSync(1, JSON.stringify({ hookSpecificOutput: { hookEventName: girdi.hook_event_name, additionalContext: r.cikti } }) + '\n')
  }
  return r.kod
}

if (require.main === module) {
  let kod = 0
  try {
    kod = calistir()
  } catch (e) {
    process.stderr.write(`[gonderim-takip-kapisi] calisamadi, karisilmadi: ${(e && e.message) || e}\n`)
    kod = process.argv.length > 2 ? 1 : 0
  }
  process.exitCode = kod
}

module.exports = { gonderimBul, bekleyenler, kanca, komut, oku, TAZE_MS, EN_COK_BLOK }
