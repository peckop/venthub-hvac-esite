#!/usr/bin/env node
'use strict'
/**
 * COMPANION — taşıyıcı anahtarı + borç sayımı + borç listesi, TEK BETİK (HRT-167).
 *
 * Eskiden üç dosyaydı: `tasiyici-anahtari.cjs` (REC-142), `companion-sayim.cjs` (§26) ve
 * `companion-borc.cjs` (REC-142). Üçü aynı konuyu işliyordu (companion uyku kipi: kimse
 * kapatamayacağı borç için kapı bloklar mı, borç kaç, liste nerede) ve birbirini
 * `require` ediyordu. Davranış DEĞİŞMEDİ; yalnız adres tek oldu. Modül API'si (oku,
 * uykudaMi, durumSatiri, olc, sayimCekirdegi, ozetSatiri ...) birebir korunur.
 *
 * KULLANIM:
 *   node scripts/hijyen/companion.cjs           → sayım özeti + adlarıyla eksik liste (eski companion-sayim CLI)
 *   node scripts/hijyen/companion.cjs sayim     → aynısı
 *   node scripts/hijyen/companion.cjs borc      → docs/proje-takip/companion-borc.md yazar (eski companion-borc CLI)
 *   node scripts/hijyen/companion.cjs anahtar   → taşıyıcı anahtarı durum satırı
 *
 * BÖLÜM 1 — TAŞIYICI ANAHTARI (tek okuma noktası, REC-142)
 * "companion üretici taşıyıcı KAPALI" bilgisi 2026-09-05'e kadar beş ayrı dosyada düz metin
 * olarak yaşıyordu; kapılar kendi davranışlarını sabit kodluyordu. Durum TEK yerde, davranış
 * ondan türer.
 *
 * ⭐FAIL-CLOSED YÖNÜ — BİLEREK "AÇIK": anahtar dosyası yoksa, bozuksa ya da değer
 * tanınmıyorsa okuyucu AÇIK döner, yani kapılar BLOKLAMAYA devam eder. Ters yön (KAPALI
 * varsaymak) anahtar silinirse bütün companion kapılarını sessizce susturur: susan kapı ile
 * olmayan kapı aynı şeydir. Gürültülü kırmızı görülür ve düzeltilir; sessiz yeşil görülmez.
 * SAF: dosya sistemi dışında yan etkisi yok; hem `.githooks` hem vitest `require` ile çağırır.
 *
 * BÖLÜM 2 — SAYIM (TEK KAYNAK §26)
 * Aynı sayı iki yerde gösterilir (conformance kolu + `board.cjs yoklama`); ikisi de buradan
 * okur. KAPSAM SSOT'U `.cc_docs.yaml`'dır, bu dosya DEĞİL: bekçi kendi dosya listesini
 * uydurmaz (companion-doc-standard §C5).
 *
 * BÖLÜM 3 — BORÇ LİSTESİ (uyku kipinin defterdarı)
 * Borç listesi bir DOSYA olmalı (uyandırma günü iş emri buradan çıkar) ama test koşumu onu
 * yazamaz; kalıcı kayıt bu betiğin işi (OPS hükmü, 2026-09-05). ⚠ÖLÇEMEMEK GEÇMEK DEĞİLDİR:
 * sayaç git okuyamazsa SIFIR borç yazmaz, "ölçülemedi" yazar ve 1 ile çıkar.
 */

const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

/* ======================================================================================
 * BÖLÜM 1 — TAŞIYICI ANAHTARI
 * ==================================================================================== */

/** Anahtarın kanonik adı; başka bir ad aranmaz (ikinci kayıt = ikinci gerçek). */
const ANAHTAR_ADI = '.companion-tasiyici.json'

/** Tanınan durumlar. Bunun dışındaki her değer "tanınmıyor" sayılır ve AÇIK'a düşer. */
const DURUMLAR = Object.freeze(['ACIK', 'KAPALI'])

/**
 * Anahtarı okur.
 *
 * @param {string} kok Depo kökü (mutlak yol). Çağıran verir — bu modül `git` çağırmaz,
 *   çünkü kancalar zaten kökü biliyor ve alt süreç açmak kancayı yavaşlatır.
 * @returns {{durum:'ACIK'|'KAPALI', yol:string, okundu:boolean, sebep:string}}
 *   `okundu:false` ise `durum` **ACIK**'tır ve `sebep` niçin okunamadığını söyler.
 */
function oku(kok) {
  const yol = path.join(kok, ANAHTAR_ADI)
  let ham
  try {
    ham = fs.readFileSync(yol, 'utf8')
  } catch (e) {
    return { durum: 'ACIK', yol, okundu: false, sebep: `anahtar dosyasi okunamadi (${e.code || 'hata'})` }
  }
  let veri
  try {
    veri = JSON.parse(ham)
  } catch (e) {
    return { durum: 'ACIK', yol, okundu: false, sebep: `anahtar JSON bozuk: ${e.message}` }
  }
  const d = veri && veri.durum
  if (!DURUMLAR.includes(d)) {
    return {
      durum: 'ACIK',
      yol,
      okundu: false,
      sebep: `durum taninmiyor: ${JSON.stringify(d)} (beklenen: ${DURUMLAR.join(' | ')})`,
    }
  }
  return { durum: d, yol, okundu: true, sebep: '' }
}

/**
 * Kapılar için kısa cevap: uyku kipinde miyiz?
 *
 * ⚠Bunu "borç yok" diye OKUMA. `true` yalnız *"bu borcu şu an kimse kapatamaz, o yüzden
 * bloklamak cezalandırmaktır"* demektir. Borç sayılmaya ve adlarıyla raporlanmaya devam
 * eder — kapı susmaz, yalnız durdurmaz.
 */
function uykudaMi(kok) {
  return oku(kok).durum === 'KAPALI'
}

/**
 * Rapor satırı — kapılar ve pano AYNI cümleyi buradan alır, kendileri yazmaz (§26).
 * İki metin ayrışırsa hangisinin hüküm olduğu belirsizleşir.
 */
function durumSatiri(kok) {
  const a = oku(kok)
  if (!a.okundu) {
    return `[tasiyici] ANAHTAR OKUNAMADI (${a.sebep}) — fail-closed: ACIK varsayildi, kapilar BLOKLUYOR. Duzelt: ${a.yol}`
  }
  return a.durum === 'KAPALI'
    ? '[tasiyici] UYKU KIPI (KAPALI) — companion URETILMEZ; kapilar SAYAR + RAPORLAR, BLOKLAMAZ. Borc silinmedi, ertelendi.'
    : '[tasiyici] ACIK — companion uretimi calisir; kapilar bloklar.'
}

/* ======================================================================================
 * BÖLÜM 2 — SAYIM
 * ==================================================================================== */

const KAYNAK_UZANTILARI = ['.ts', '.tsx', '.mjs', '.cjs']

/**
 * EŞİKLER BURADA DURUR, ÇAĞIRANDA DEĞİL (§26). Conformance kolu da `board.cjs` de bu
 * değerleri BURADAN okur; eşiği iki yere yazmak düzeltmeye çalıştığımız kusurun kendisidir.
 */
const YAS_ESIGI_GUN = 7

/**
 * Kapı kapsamı bu tarihten SONRA dokunulmuş kaynaklardır; öncesi TARİHSEL borçtur
 * (kapsam dışı ama görünür tutulur — `companion-parity-coverage.test.ts` onu basar).
 */
const KAPI_BASLANGIC = '2026-08-18'

function git(args, kok) {
  return execFileSync('git', kok ? ['-C', kok, ...args] : args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
}

function izlenenDosyalar(kok) {
  return git(['ls-files'], kok).split('\n').map((s) => s.trim()).filter(Boolean)
}

/**
 * Her izlenen dosyanın EN YENİ commit tarihi, TEK geçişte.
 * Dosya başına `git log -1` 600+ süreç doğurur (ölçüldü: 2 dakikada bitmedi).
 */
function sonCommitTarihleri(kok) {
  const ham = git(['log', '--format=@%cs', '--name-only', '--no-renames'], kok)
  const harita = new Map()
  let simdiki = null
  for (const satir of ham.split('\n')) {
    const s = satir.replace(/\r$/, '')
    if (s.startsWith('@')) simdiki = s.slice(1)
    else if (s.trim() && simdiki && !harita.has(s)) harita.set(s, simdiki)
  }
  return harita
}

/** `.cc_docs.yaml` — kapsamın SSOT'u. HEAD'den okunur (disk değil): ikize giden depo hâlidir. */
function yamlKapsamiOku(kok) {
  const metin = git(['show', 'HEAD:.cc_docs.yaml'], kok)
  const liste = (anahtar) => {
    const m = new RegExp(`^${anahtar}:\\s*\\[([^\\]]*)\\]`, 'm').exec(metin)
    if (!m) return []
    return m[1].split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
  }
  const sourceDirs = liste('source_dirs')
  const extraKokler = [...metin.matchAll(/source_dirs:\s*"([^"]+)"/g)].map((m) => m[1])
  return {
    koklerRecursive: [...sourceDirs.filter((d) => d !== '.'), ...extraKokler],
    skipDirs: new Set(liste('skip_dirs')),
    skipBasenames: new Set(liste('skip_files').map((f) => f.split('/').pop())),
  }
}

function kapsamdaMi(yol, k) {
  if (!KAYNAK_UZANTILARI.some((u) => yol.endsWith(u))) return false
  if (yol.endsWith('.d.ts')) return false
  const parcalar = yol.split('/')
  const ad = parcalar[parcalar.length - 1]
  if (k.skipBasenames.has(ad)) return false
  if (parcalar.slice(0, -1).some((p) => k.skipDirs.has(p))) return false
  if (k.koklerRecursive.some((kkok) => yol.startsWith(`${kkok}/`))) return true
  return !yol.includes('/')
}

function gunFarki(tarihISO, bugun) {
  const t = new Date(`${tarihISO}T00:00:00Z`).getTime()
  if (Number.isNaN(t)) return Number.MAX_SAFE_INTEGER
  return Math.floor((bugun.getTime() - t) / 86400000)
}

/**
 * SAF ÇEKİRDEK — girdileri dışarıdan alır, git'e DOKUNMAZ.
 *
 * NİÇİN SAF: kapı artık BLOKLAMIYOR, SAYIYOR. Bloklamayan bir kolun tek gerçek kanıtı
 * sayımın AYIRT ETTİĞİDİR — companion'sız bir dosya eklendiğinde sayı artmalı. Bunu
 * ancak fikstür verilebilen saf bir fonksiyonda kanıtlayabilirsin.
 */
function sayimCekirdegi({ izlenen, kapsam, tarihler, bugun, yasEsigiGun, kapiBaslangici }) {
  const mdSet = new Set(izlenen.filter((f) => f.endsWith('.md')))
  const kaynaklar = izlenen.filter((f) => kapsamdaMi(f, kapsam))

  const eksik = []
  const bayat = []
  const tarihselEksik = []
  const tarihselBayat = []
  let kapidakiKaynak = 0
  let eksikTaze = 0
  let bayatTaze = 0

  for (const kaynak of kaynaklar) {
    const companion = `${kaynak.replace(/\.[^./]+$/, '')}.md`
    const kaynakTarih = tarihler.get(kaynak) ?? ''
    const yas = kaynakTarih ? gunFarki(kaynakTarih, bugun) : Number.MAX_SAFE_INTEGER
    const kapidaMi = kaynakTarih >= kapiBaslangici
    if (kapidaMi) kapidakiKaynak++

    if (!mdSet.has(companion)) {
      if (yas <= yasEsigiGun) eksikTaze++
      else if (kapidaMi) eksik.push({ yol: kaynak, yasGun: yas })
      else tarihselEksik.push(kaynak)
      continue
    }
    const companionTarih = tarihler.get(companion) ?? ''
    if (kaynakTarih && companionTarih && kaynakTarih > companionTarih) {
      if (yas <= yasEsigiGun) bayatTaze++
      else if (kapidaMi) bayat.push(companion)
      else tarihselBayat.push(companion)
    }
  }

  eksik.sort((a, b) => b.yasGun - a.yasGun)
  return {
    kaynakSayisi: kaynaklar.length,
    eksik,
    bayat,
    eksikTaze,
    bayatTaze,
    tarihselEksik,
    tarihselBayat,
    kapidakiKaynak,
    enEskiYasGun: eksik.length ? eksik[0].yasGun : 0,
  }
}

/** Depoyu okuyup çekirdeği besler. */
function olc({ kok, bugun, yasEsigiGun, kapiBaslangici } = {}) {
  return sayimCekirdegi({
    izlenen: izlenenDosyalar(kok),
    kapsam: yamlKapsamiOku(kok),
    tarihler: sonCommitTarihleri(kok),
    bugun: bugun ?? new Date(),
    yasEsigiGun: yasEsigiGun ?? YAS_ESIGI_GUN,
    kapiBaslangici: kapiBaslangici ?? KAPI_BASLANGIC,
  })
}

/**
 * TEK SATIRLIK ÖZET — `board.cjs yoklama` ve conformance kolu AYNI cümleyi buradan alır.
 * Metin burada üretilir; iki çağıran da onu tekrar YAZMAZ (§26).
 */
function ozetSatiri(b) {
  if (!b.eksik.length) return 'companion: eksik YOK (kapı kapsamında)'
  return (
    `companion'siz ${b.eksik.length} dosya, en eskisi ${b.enEskiYasGun} gun — ` +
    `borc SAYILIYOR; bloklayip bloklamadigini TASIYICI ANAHTARI soyler ` +
    `(.companion-tasiyici.json)`
  )
}

/* ======================================================================================
 * BÖLÜM 3 — BORÇ LİSTESİ
 * ==================================================================================== */

const CIKTI = 'docs/proje-takip/companion-borc.md'

function depoKoku() {
  return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
}

function borcYaz() {
  const KOK = depoKoku()
  const durum = oku(KOK)

  let b
  try {
    b = olc({ kok: KOK })
  } catch (e) {
    process.stderr.write(`[companion-borc] OLCULEMEDI: ${(e && e.message) || e}\n`)
    process.stderr.write('[companion-borc] Dosya YAZILMADI — bos liste "borc bitti" yalanidir.\n')
    process.exit(1)
  }

  // ⭐DAMGA BETİKTEN ÜRETİLİR, ELLE YAZILMAZ. 2026-09-04'te elle yazılan bir damga üç
  // turda ancak düzeldi ve ileri damga bir tazelik kapısını KÖR edecekti. Tek biçim: ISO, UTC, saniyeli.
  const damga = new Date().toISOString()

  const satirlar = []
  satirlar.push('# Companion borç listesi (üretilmiş — elle düzenleme)')
  satirlar.push('')
  satirlar.push(`<!-- ureten: scripts/hijyen/companion.cjs borc · damga: ${damga} -->`)
  satirlar.push('')
  satirlar.push(`**Taşıyıcı:** ${durum.durum}${durum.okundu ? '' : ` (ANAHTAR OKUNAMADI: ${durum.sebep})`}`)
  satirlar.push('')
  satirlar.push('> Bu dosya UYANDIRMA GÜNÜNÜN İŞ EMRİDİR (companion-doc-standard §C9.4).')
  satirlar.push('> Taşıyıcı açıldığında bu listedeki her satır bir yapılacak iştir; liste')
  satirlar.push('> boşalmadan kapılar kırmızı verir ve bu DOĞRU davranıştır.')
  satirlar.push('')
  satirlar.push(`## C4 — companion'ı OLMAYAN kaynaklar (${b.eksik.length})`)
  satirlar.push('')
  if (b.eksik.length === 0) {
    satirlar.push('_yok_')
  } else {
    satirlar.push('| kaynak | borç yaşı (gün) |')
    satirlar.push('|---|---|')
    for (const e of b.eksik) satirlar.push(`| \`${e.yol}\` | ${e.yasGun} |`)
  }
  satirlar.push('')
  satirlar.push(`## C5 — kaynağından ESKİ companion'lar (${b.bayat.length})`)
  satirlar.push('')
  if (b.bayat.length === 0) {
    satirlar.push('_yok_')
  } else {
    satirlar.push('| companion |')
    satirlar.push('|---|')
    for (const y of b.bayat) satirlar.push(`| \`${y}\` |`)
  }
  satirlar.push('')
  satirlar.push('## Eşik penceresi (henüz borç DEĞİL, sıradaki)')
  satirlar.push('')
  satirlar.push(`- companion'ı olmayan, ${'7'} gün dolmamış: **${b.eksikTaze}**`)
  satirlar.push(`- bayat, ${'7'} gün dolmamış: **${b.bayatTaze}**`)
  satirlar.push('')
  satirlar.push('⚠Bu iki sayı, taşıyıcı kapalı kaldıkça **borca dönüşecek** olanlardır —')
  satirlar.push('uyku ne kadar uzarsa uyandırma o kadar pahalıdır.')
  satirlar.push('')
  satirlar.push('## Kapsam dışı (tarihsel borç)')
  satirlar.push('')
  satirlar.push(`- eksik: ${b.tarihselEksik.length} · bayat: ${b.tarihselBayat.length}`)
  satirlar.push(`- kapı kapsamındaki kaynak: ${b.kapidakiKaynak} / ${b.kaynakSayisi}`)
  satirlar.push('')

  const hedef = path.join(KOK, CIKTI)
  fs.mkdirSync(path.dirname(hedef), { recursive: true })
  fs.writeFileSync(hedef, satirlar.join('\n'), 'utf8')
  process.stdout.write(
    `[companion-borc] yazildi: ${CIKTI}\n` +
    `[companion-borc] C4 eksik ${b.eksik.length} · C5 bayat ${b.bayat.length} · ` +
    `pencerede ${b.eksikTaze + b.bayatTaze}\n`,
  )
}

/* ======================================================================================
 * DIŞA AÇIK API + CLI
 * ==================================================================================== */

module.exports = {
  // taşıyıcı anahtarı
  oku,
  uykudaMi,
  durumSatiri,
  ANAHTAR_ADI,
  DURUMLAR,
  // sayım
  olc,
  sayimCekirdegi,
  ozetSatiri,
  kapsamdaMi,
  gunFarki,
  KAYNAK_UZANTILARI,
  YAS_ESIGI_GUN,
  KAPI_BASLANGIC,
  // borç listesi
  CIKTI,
  borcYaz,
}

if (require.main === module) {
  const komut = process.argv[2] || 'sayim'
  if (komut === 'sayim') {
    const b = olc()
    process.stdout.write(ozetSatiri(b) + '\n')
    for (const e of b.eksik) process.stdout.write(`  ${String(e.yasGun).padStart(5)} gun  ${e.yol}\n`)
  } else if (komut === 'borc') {
    borcYaz()
  } else if (komut === 'anahtar') {
    process.stdout.write(durumSatiri(depoKoku()) + '\n')
  } else {
    process.stderr.write(`[companion] bilinmeyen komut: ${komut} (sayim | borc | anahtar)\n`)
    process.exit(2)
  }
}
