#!/usr/bin/env node
'use strict'

/**
 * DEFTER ÜRET (HRT-168; ÜÇ DEFTER BETİĞİNİN BİRLEŞİMİ — defter-tazelik.cjs, defter-kartlari.cjs, defter-envanter.cjs).
 * Her bölümün gövdesi eski dosyasından DEĞİŞMEDEN taşındı; bölümler kendi kapsamında durur (ad çakışması yok).
 *
 * KULLANIM (CLI):
 *   node scripts/hijyen/defter-uret.cjs --bolum kartlari <ad>|--hepsi [--yaz|--kontrol]   (eski defter-kartlari.cjs; çıkış hep 0)
 *   node scripts/hijyen/defter-uret.cjs --bolum envanter yeni-site-gecis [--yaz|--iz]     (eski defter-envanter.cjs; --iz için 2)
 *   tazelik bölümünün CLI'si yoktur (kanca ve betikler modül olarak okur).
 * MODÜL: require('./defter-uret.cjs') → { tazelik, kartlari, envanter }; her biri eski modülün dışa açtığı adların aynısını verir.
 */

// ───────────────────────── ORTAK (HRT-168 devamı; OPS-911 tekrar ölçütü) ─────────────────────────
// İki gerçek tekrar tek yere iner: (1) docs/defter/manifest.json okuyucusu (tazelik doğrulamalı okuyordu, kartlari ham JSON.parse
// ediyordu); (2) "bloğu yerinde değiştir, yoksa bölüm başlığının altına ekle" (kartlari ve envanter aynı kodu taşıyordu).
const ortak = (() => {
  const fs = require('node:fs')
  const path = require('node:path')

  const MANIFEST_YOLU = 'docs/defter/manifest.json'
  const varsayilanOku = (yol) => fs.readFileSync(yol, 'utf8')

  function bozuk(sebep) {
    return { durum: 'bozuk', sebep, defterler: [] }
  }

  function yolGuvenli(y) {
    return typeof y === 'string' && y !== '' && !path.isAbsolute(y) && !/^[a-z]:/i.test(y) && !y.split(/[\\/]/).includes('..')
  }

  /**
   * @returns {{durum:'yok'|'tamam'|'bozuk', sebep?:string, defterler:Array<{ad:string,dosya:string,sahip:string,izlenen?:string[],tazelikGun?:number,durum?:string}>}}
   */
  function manifestOku(kok, { oku = varsayilanOku } = {}) {
    let ham
    try {
      ham = oku(path.join(kok, ...MANIFEST_YOLU.split('/')))
    } catch (hata) {
      if (hata && hata.code === 'ENOENT') return { durum: 'yok', defterler: [] }
      return bozuk(`okunamadı (${(hata && hata.code) || 'hata'})`)
    }
    let j
    try {
      j = JSON.parse(ham)
    } catch {
      return bozuk('JSON ayrıştırılamadı')
    }
    if (!j || !Array.isArray(j.defterler)) return bozuk('"defterler" dizisi yok')
    // HARİTA şeması (docs/defter/README.md, PR #2440): sema 1. Bilinmeyen sürüm tahmin edilmez; 'ölçülemedi' denir.
    if (j.sema !== undefined && j.sema !== 1) return bozuk(`bilinmeyen şema sürümü: ${String(j.sema).slice(0, 20)}`)
    for (let i = 0; i < j.defterler.length; i++) {
      const d = j.defterler[i]
      if (!d || typeof d.ad !== 'string' || !d.ad || typeof d.sahip !== 'string' || !d.sahip) return bozuk(`kayıt ${i}: ad/sahip eksik`)
      if (!yolGuvenli(d.dosya)) return bozuk(`kayıt ${i} (${d.ad}): dosya yolu geçersiz`)
    }
    return { durum: 'tamam', defterler: j.defterler }
  }

  /**
   * Blok varsa yerinde değiştirir, yoksa baslikRe'ye uyan ilk satırın altına boş satır + blok ekler; başlık yoksa null.
   * `metin` LF'e çevrilmiş olmalı (CRLF koruması çağıranda); `blokRe` g bayraksız.
   */
  function blokYaz(metin, blokRe, baslikRe, yeni) {
    if (blokRe.test(metin)) return metin.replace(blokRe, () => yeni)
    const satirlar = metin.split('\n')
    const i = satirlar.findIndex((s) => baslikRe.test(s))
    if (i === -1) return null
    satirlar.splice(i + 1, 0, '', yeni)
    return satirlar.join('\n')
  }

  return { MANIFEST_YOLU, varsayilanOku, manifestOku, blokYaz }
})()

// ───────────────────────── BÖLÜM: tazelik (eski defter-tazelik.cjs) ─────────────────────────
const tazelik = (() => {

/**
 * DEFTER TAZELİK (ARC-288, OPS-258 adım 4; tasarım: docs/plans/departman-defter-duzeni-2026-11-09.md §4.1, §6.1, §6.2;
 * görüş: docs/audits/departman-defter-kanca-gorusu-2026-11-09.md).
 *
 * Üç tüketici TEK okuyucudan beslenir (ikinci liste tutulmaz): (1) açılış satırı `⚠DEFTER (ROL): …`
 * (.claude/hooks/gorev-tazelik-satiri.cjs), (2) scripts/arac/onceki-calisma.cjs defter kaynağı,
 * (3) scripts/board/onceki-calisma-adaylari.cjs defter adayı.
 *
 * MANİFEST: docs/defter/manifest.json (HARİTA). Dosya YOKSA düzen henüz kurulmamıştır: satır SESSİZ (durum 'yok').
 * Dosya VAR ama bozuksa "ölçülemedi" denir; sessizlik "taze" demek değildir. Bozuk sayılanlar: okunamayan dosya,
 * JSON hatası, "defterler" dizisi yok, kaydın ad/dosya/sahip alanı eksik, dosya yolu mutlak ya da ".." içeriyor.
 *
 * TAZELİK (yenisi değil, ilk bulunan kazanır): (1) defterin kendi "Son doğrulama: YYYY-MM-DD" satırı, (2) dosya adındaki tarih,
 * (3) git'te dosyayı değiştiren son commit'in tarihi. mtime KULLANILMAZ (yeniden yazma/biçim commit'i bayat defteri taze gösterir).
 * Gelecek tarihli "Son doğrulama" (>1 gün) ölçülemedi sayılır: yazım hatası bayatlığı gizlemesin.
 *
 * SATIR: rolün defterlerinden EN KÖTÜSÜ tek satırda, hepsi tazeyse ''. Tavan 160 bayt (UTF-8): önce kaynak notu atılır,
 * en sonda başlık kısalır. Satır yalnız TARİH okur; "izlenen yolda N commit" PR kapısının işidir (denetçi U1). Her istemde koşar:
 * git çağrısı çalıştırma başına en çok 3 (gecikme tavanı). Çıkış hiçbir yerde fırlatmaz (kanca fail-open çağırır).
 */

const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const GUN_MS = 86400000
const { MANIFEST_YOLU } = ortak
const VARSAYILAN_ESIK = 14
const SATIR_TAVAN_BAYT = 160
const EN_FAZLA_SATIR = 500
const OKUMA_TAVANI = 256 * 1024

/** Rol/sahip karşılaştırması: ARAÇ = ARAC, GEO-SEO = geo-seo. */
function rolKatla(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .trim()
}

// MANIFEST_YOLU, varsayilanOku, manifestOku: ORTAK bölümde (kartlari da aynı doğrulamalı okuyucuyu kullanır)
const { varsayilanOku, manifestOku } = ortak

/** Defterin kendi "Son doğrulama: 2026-11-09" satırı (ilk 6000 karakter). */
function sonDogrulama(metin) {
  const m = /Son do[ğg]rulama\s*[:：]\s*\**\s*(\d{4}-\d{2}-\d{2})/i.exec(String(metin || '').slice(0, 6000))
  return m ? m[1] : null
}

function adTarihi(dosya) {
  const m = /(\d{4}-\d{2}-\d{2})/.exec(path.basename(String(dosya || '')))
  return m ? m[1] : null
}

function gitTarihiGercek(kok, dosya) {
  const r = spawnSync('git', ['-C', kok, 'log', '-1', '--format=%cs', '--', dosya], { encoding: 'utf8', timeout: 3000, windowsHide: true })
  if (r.status !== 0) return null
  const t = String(r.stdout || '').trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null
}

function gunFarki(tarih, simdi) {
  const t = Date.parse(`${tarih}T00:00:00Z`)
  return Number.isFinite(t) ? Math.floor((simdi - t) / GUN_MS) : null
}

/**
 * Tek defterin tazeliği: { ad, esik, gun, kaynak, tarih, bayat } ya da { ad, esik, olculemedi: sebep }.
 * `kaynak`: 'son-dogrulama' | 'dosya-adi' | 'git'.
 */
function tazelik(d, { kok, simdi, oku = varsayilanOku, gitTarihi = gitTarihiGercek }) {
  const esik = Number.isInteger(d.tazelikGun) && d.tazelikGun > 0 ? d.tazelikGun : VARSAYILAN_ESIK
  let metin
  try {
    metin = oku(path.join(kok, ...String(d.dosya).split('/')))
  } catch {
    return { ad: d.ad, esik, olculemedi: 'dosya okunamadı' }
  }
  let tarih = sonDogrulama(metin)
  let kaynak = 'son-dogrulama'
  if (!tarih) {
    tarih = adTarihi(d.dosya)
    kaynak = 'dosya-adi'
  }
  if (!tarih) {
    try {
      tarih = gitTarihi(kok, d.dosya)
    } catch {
      tarih = null
    }
    kaynak = 'git'
  }
  if (!tarih) return { ad: d.ad, esik, olculemedi: 'tarih bulunamadı' }
  const gun = gunFarki(tarih, simdi)
  if (gun === null) return { ad: d.ad, esik, olculemedi: 'tarih okunamadı' }
  if (gun < -1) return { ad: d.ad, esik, olculemedi: 'gelecek tarihli doğrulama' }
  const g = Math.max(0, gun)
  return { ad: d.ad, esik, gun: g, kaynak, tarih, bayat: g > esik }
}

/** Durumlar (HARİTA şeması): planli (dosya henüz yok) | pilot | aktif | kontrolsuz | emekli. İzlenmeyenler: planli, emekli. */
const IZLENMEZ = new Set(['planli', 'emekli'])

/** Rolün (sahip) defterleri; planlı (dosyası henüz yok) ve emekli olanlar hariç. */
function rolDefterleri(manifest, rol) {
  const r = rolKatla(rol)
  return (manifest.defterler || []).filter((d) => rolKatla(d.sahip) === r && !IZLENMEZ.has(d.durum))
}

const bayt = (s) => Buffer.byteLength(s, 'utf8')

/** Bayt tavanına kısaltır (karakter ortasında kesmez). */
function kirp(s, tavan) {
  if (bayt(s) <= tavan) return s
  const k = Array.from(s)
  while (k.length > 1 && bayt(k.join('') + '…') > tavan) k.pop()
  return k.join('') + '…'
}

/**
 * Saf satır kurucu. `sonuclar` tazelik() çıktıları; 
 * Hiçbiri bayat/ölçülemedi değilse ''.
 */
function satir(rol, sonuclar) {
  const sorunlu = sonuclar.filter((s) => s.olculemedi || s.bayat)
  if (!sorunlu.length) return ''
  sorunlu.sort((a, b) => (a.olculemedi ? 0 : 1) - (b.olculemedi ? 0 : 1) || (b.gun ?? 0) - b.esik - ((a.gun ?? 0) - a.esik))
  const e = sorunlu[0]
  const ek = sorunlu.length > 1 ? ` (+${sorunlu.length - 1} defter)` : ''
  const on = `⚠DEFTER (${rol}): `
  if (e.olculemedi) return kirp(`${on}${e.ad} ölçülemedi (${e.olculemedi})${ek}`, SATIR_TAVAN_BAYT)
  const temel = `${e.ad} ${e.gun} gün doğrulanmadı (eşik ${e.esik})`
  const kaynakNotu = e.kaynak === 'git' ? ' [git tarihi]' : e.kaynak === 'dosya-adi' ? ' [ad tarihi]' : ''
  for (const aday of [`${temel}${kaynakNotu}${ek}`, `${temel}${ek}`]) {
    const s = on + aday
    if (bayt(s) <= SATIR_TAVAN_BAYT) return s
  }
  return kirp(`${on}${temel}${ek}`, SATIR_TAVAN_BAYT)
}

/** Bir çalıştırmada en çok kaç defter için git çağrılır (her istemde koşar: gecikme tavanı, ~170 ms/çağrı). Aşan defter "tarih bulunamadı". */
const GIT_CAGRI_TAVANI = 3

/**
 * Kanca girişi: rol için tek satır ('' = sessiz). Fırlatmaz. `k`: { manifest, simdi, oku, gitTarihi } (testte verilir).
 * Açılış satırı yalnız TARİH okur (HARİTA §6.1, denetçi U1); "izlenen yolda N commit" PR kapısının işidir.
 */
function rolSatiri(rol, kok, k = {}) {
  try {
    if (!rol) return ''
    const manifest = k.manifest || manifestOku(kok, { oku: k.oku })
    if (manifest.durum === 'yok') return ''
    if (manifest.durum === 'bozuk') return kirp(`⚠DEFTER (${rol}): ölçülemedi (manifest bozuk: ${manifest.sebep})`, SATIR_TAVAN_BAYT)
    const defterler = rolDefterleri(manifest, rol)
    if (!defterler.length) return ''
    const simdi = k.simdi ?? Date.now()
    const gitGercek = k.gitTarihi || gitTarihiGercek
    let gitSayac = 0
    const gitTarihi = (kk, dosya) => (++gitSayac > GIT_CAGRI_TAVANI ? null : gitGercek(kk, dosya))
    return satir(rol, defterler.map((d) => tazelik(d, { kok, simdi, oku: k.oku, gitTarihi })))
  } catch {
    return ''
  }
}

/** Ölçüm/aday taraması için aranacak satırlar: tüm başlıklar + "Sırada"/"Envanter" bölümlerinin liste/tablo satırları. */
function aranacakSatirlar(metin) {
  const cikti = []
  let bolum = '(başlıksız)'
  let ozel = false
  for (const s of String(metin || '').split(/\r?\n/)) {
    if (cikti.length >= EN_FAZLA_SATIR) break
    const h = /^#{1,4}\s+(.*)$/.exec(s)
    if (h) {
      bolum = h[1].trim()
      ozel = /s[ıi]rada|envanter/i.test(bolum)
      cikti.push({ bolum, satir: bolum })
    } else if (ozel && s.trim() && /^\s*([-*|]|\d+\.)/.test(s)) {
      cikti.push({ bolum, satir: s.trim().slice(0, 300) })
    }
  }
  return cikti
}

/**
 * Tarama kaynağı: manifestteki defterlerin metinleri. durum: 'yok' (manifest yok) | 'bozuk' | 'olculemedi' (bir defter dosyası okunamadı)
 * | 'tamam'. Tek dosya okunamazsa HEPSİ ölçülemedi: eksik okuma "bulunamadı" kanıtı sayılmaz.
 */
function defterIcerikleri(kok, { oku = varsayilanOku } = {}) {
  const m = manifestOku(kok, { oku })
  if (m.durum === 'yok') return { durum: 'yok', defterler: [] }
  if (m.durum === 'bozuk') return { durum: 'bozuk', sebep: m.sebep, defterler: [] }
  const defterler = []
  for (const d of m.defterler) {
    if (IZLENMEZ.has(d.durum)) continue
    let metin
    try {
      metin = String(oku(path.join(kok, ...String(d.dosya).split('/')))).slice(0, OKUMA_TAVANI)
    } catch {
      return { durum: 'olculemedi', sebep: `defter dosyası okunamadı: ${d.ad}`, defterler: [] }
    }
    defterler.push({ ad: d.ad, dosya: d.dosya, sahip: d.sahip, metin })
  }
  return { durum: 'tamam', defterler }
}

return {
  MANIFEST_YOLU,
  VARSAYILAN_ESIK,
  SATIR_TAVAN_BAYT,
  rolKatla,
  manifestOku,
  sonDogrulama,
  adTarihi,
  tazelik,
  rolDefterleri,
  satir,
  rolSatiri,
  aranacakSatirlar,
  defterIcerikleri,
}
})()

// ───────────────────────── BÖLÜM: kartlari (eski defter-kartlari.cjs) ─────────────────────────
const kartlari = (() => {

/**
 * DEFTER KARTLARI — defterin iş bölümleri Kanban'dan üretilir (ARC-291, OPS emri).
 *
 * NİÇİN: defterlerin "1 Ne yaptık" ve "3 Sırada" bölümleri elle yazılınca Kanban'la ayrışıyordu (aynı iş iki yerde, biri bayat).
 * Tek kaynak Kanban: kartlar `defter:<ad>` etiketini taşır; bu betik etiketli kartlardan iki tabloyu üretir ve defterde
 * işaretli bir BLOK olarak durur. Elle kalan yalnız kapsam ve kararlar; eski elle yazılmış satırlara dokunulmaz (sahibi taşır/siler).
 *
 * Okuma: `scripts/board/kanban-anlik.cjs --label defter:<ad>` (salt-okuma, ana depodaki sqlite; yeni altyapı yok). Okunamazsa
 * "ölçülemedi" denir, tablo uydurulmaz, dosya yazılmaz.
 *
 * KULLANIM:
 *   node scripts/hijyen/defter-uret.cjs --bolum kartlari <ad>             # iki tabloyu stdout'a basar
 *   node scripts/hijyen/defter-uret.cjs --bolum kartlari <ad> --yaz       # defter dosyasındaki blokları günceller (yoksa bölüm başlığının altına ekler)
 *   node scripts/hijyen/defter-uret.cjs --bolum kartlari <ad> --kontrol   # defterdeki blok Kanban'la uyuşuyor mu (UYARI: çıkış hep 0; ölçülemedi ayrı satır)
 *   node scripts/hijyen/defter-uret.cjs --bolum kartlari --hepsi --kontrol
 *
 * CI Kanban'ı OKUYAMAZ (sqlite yerel, git dışı); bu yüzden uyuşmazlık uyarısı günlük "Sabah özeti" adımında ve elle koşar.
 * CI yalnız blokların biçimini ve `Üretildi:` damgasının varlığını ölçer (yaş eşiği yok; yaş `damgaYasi` ile okunur) (kanca-defter-kartlari.test.ts).
 */

const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const KOK = path.resolve(__dirname, '..', '..')
const BOLUMLER = {
  'ne-yaptik': { baslik: /^##\s*1[.\s]/, ad: '1 Ne yaptık' },
  sirada: { baslik: /^##\s*3[.\s]/, ad: '3 Sırada' },
}
const TAVAN = 30
const NO_RE = /^([A-Z]{2,5}-\d+)\s*[:·\-–—]?\s*/

/**
 * Kart başlığının KISA hâli (OPS, 9 Kasım): önek (kart no) atılır, ilk cümle/öbek (" — ", " - ", ". ", " (" ya da ":" öncesi)
 * alınır, ~80 karakterde sözcük sınırında "…" ile kesilir. Boş kalırsa tam başlık.
 */
function kisaBaslik(tam, sinir = 80) {
  const t = String(tam || '').replace(NO_RE, '').replace(/\s+/g, ' ').replace(/\|/g, '/').trim()
  const kesim = t.search(/\s[—–-]\s|\.\s|\s\(|:\s/)
  let k = kesim >= 12 ? t.slice(0, kesim) : t
  if (k.length > sinir) {
    const son = k.lastIndexOf(' ', sinir)
    k = k.slice(0, son > 20 ? son : sinir).replace(/[\s,;:(]+$/, '') + '…'
  }
  // Önekten başka bir şey yoksa kart no korunur (başlık tamamen kaybolmasın).
  return k || t.slice(0, sinir) || String(tam || '').trim()
}

function yaniKartlar(ham) {
  return (ham || []).map((e) => {
    const t = e.task || {}
    const m = NO_RE.exec(String(t.title || ''))
    const pano = String((e.board && e.board.title) || '').replace(/^VentHub\s+/i, '')
    return {
      no: m ? m[1] : String(t.id || '').slice(0, 8),
      baslik: kisaBaslik(t.title),
      durum: String(t.sutun || t.status || ''),
      bitti: t.columnId === 'done' || t.status === 'completed',
      sahip: t.assignee || pano || '',
      kapanis: t.completedAt ? String(t.completedAt).slice(0, 10) : '',
    }
  })
}

/** Kanban'dan `defter:<ad>` etiketli kartlar. { durum:'tamam', kartlar } ya da { durum:'olculemedi', sebep }. */
function kartlariOku(ad, kaynaklar = {}) {
  try {
    const ham = (kaynaklar.oku || etiketOku)(ad)
    if (!Array.isArray(ham)) return { durum: 'olculemedi', sebep: 'Kanban okunamadı' }
    return { durum: 'tamam', kartlar: yaniKartlar(ham) }
  } catch (e) {
    return { durum: 'olculemedi', sebep: String((e && e.message) || e).slice(0, 120) }
  }
}

function etiketOku(ad) {
  const r = spawnSync(process.execPath, [path.join(KOK, 'scripts', 'board', 'kanban-anlik.cjs'), '--label', `defter:${ad}`], {
    encoding: 'utf8',
    timeout: 15000,
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
  })
  if (r.error || r.status !== 0) return null
  const j = JSON.parse(r.stdout)
  return j && j.ok === true && Array.isArray(j.tasks) ? j.tasks : null
}

/** Bölüm gövdesi (başlık satırı hariç, ham tablo metni). */
/** Bölüme girecek kartlar, TABLO ve KONTROL için tek sıralama (tavan kesimi aynı kartları seçsin). */
function secim(kip, kartlar) {
  const bitenler = kartlar.filter((k) => k.bitti).sort((a, b) => (b.kapanis || '').localeCompare(a.kapanis || '') || b.no.localeCompare(a.no, 'en', { numeric: true }))
  const acik = kartlar.filter((k) => !k.bitti).sort((a, b) => a.no.localeCompare(b.no, 'en', { numeric: true }))
  return kip === 'ne-yaptik' ? bitenler : acik
}

/** Aynı numara iki kartta geçerse ikincisi "NO#2" anahtarı alır (ayrışma gizlenmesin). */
function anahtarla(harita, no) {
  let a = no
  for (let i = 2; a in harita; i += 1) a = `${no}#${i}`
  return a
}

function tablo(kip, kartlar) {
  const liste = secim(kip, kartlar)
  const gosterilen = liste.slice(0, TAVAN)
  const bas = kip === 'ne-yaptik' ? ['| Kapanış | Kart | İş | Sahip |', '|---|---|---|---|'] : ['| Kart | İş | Durum | Sahip |', '|---|---|---|---|']
  const satirlar = gosterilen.map((k) => (kip === 'ne-yaptik' ? `| ${k.kapanis || '?'} | ${k.no} | ${k.baslik} | ${k.sahip} |` : `| ${k.no} | ${k.baslik} | ${k.durum} | ${k.sahip} |`))
  if (liste.length === 0) satirlar.push(kip === 'ne-yaptik' ? '| — | (etiketli biten kart yok) | | |' : '| (etiketli açık kart yok) | | | |')
  if (liste.length > TAVAN) satirlar.push(`| … | +${liste.length - TAVAN} kart daha (Kanban'da \`defter:\` etiketiyle ara) | | |`)
  return [...bas, ...satirlar].join('\n')
}

const bas = (kip, ad, tarih) => `<!-- DEFTER-KANBAN:${kip} BASLA — Kanban'dan üretilir (defter:${ad} etiketi), elle düzenleme; node scripts/hijyen/defter-uret.cjs --bolum kartlari ${ad} --yaz · Üretildi: ${tarih} -->`
const son = (kip) => `<!-- DEFTER-KANBAN:${kip} BITIS -->`
const BLOK_RE = (kip) => new RegExp(`<!-- DEFTER-KANBAN:${kip} BASLA[^\\n]*-->\\n([\\s\\S]*?)\\n<!-- DEFTER-KANBAN:${kip} BITIS -->`)

function blok(kip, ad, kartlar, tarih) {
  return `${bas(kip, ad, tarih)}\n${tablo(kip, kartlar)}\n${son(kip)}`
}

/** Metni günceller: blok varsa yerinde değişir, yoksa bölüm başlığının altına eklenir; bölüm başlığı yoksa null. */
function metniYaz(metin, ad, kartlar, tarih) {
  const eol = metin.includes('\r\n') ? '\r\n' : '\n'
  let cikti = metin.replace(/\r\n/g, '\n')
  for (const kip of Object.keys(BOLUMLER)) {
    cikti = ortak.blokYaz(cikti, BLOK_RE(kip), BOLUMLER[kip].baslik, blok(kip, ad, kartlar, tarih))
    if (cikti === null) return null
  }
  return cikti.replace(/\n/g, eol)
}

/** Defterdeki blok satırları → { no: 'durum|kapanis' }; blok yoksa null. */
function blokSatirlari(metin, kip) {
  const m = BLOK_RE(kip).exec(metin.replace(/\r\n/g, '\n'))
  if (!m) return null
  const harita = {}
  for (const s of m[1].split('\n')) {
    const h = s.replace(/^\||\|$/g, '').split('|').map((x) => x.trim())
    const no = kip === 'ne-yaptik' ? h[1] : h[0]
    if (no && /^[A-Z]{2,5}-\d+$|^[0-9a-f]{8}$/.test(no)) harita[anahtarla(harita, no)] = kip === 'ne-yaptik' ? h[0] : h[2]
  }
  return harita
}

/** Uyuşma ölçümü. { durum:'uyumlu'|'ayrisik'|'blok-yok', ayrik: string[] }. */
function kontrol(metin, kartlar) {
  const ayrik = []
  let bulunan = 0
  for (const kip of Object.keys(BOLUMLER)) {
    const eldeki = blokSatirlari(metin, kip)
    if (!eldeki) continue
    bulunan += 1
    const taze = {}
    for (const k of secim(kip, kartlar).slice(0, TAVAN)) taze[anahtarla(taze, k.no)] = kip === 'ne-yaptik' ? k.kapanis || '?' : k.durum
    for (const no of Object.keys(taze)) {
      if (!(no in eldeki)) ayrik.push(`${BOLUMLER[kip].ad}: ${no} Kanban'da var, defterde yok`)
      else if (eldeki[no] !== taze[no]) ayrik.push(`${BOLUMLER[kip].ad}: ${no} defterde "${eldeki[no]}", Kanban'da "${taze[no]}"`)
    }
    for (const no of Object.keys(eldeki)) if (!(no in taze)) ayrik.push(`${BOLUMLER[kip].ad}: ${no} defterde var, Kanban'da etiketli değil ya da bölüm değiştirdi`)
  }
  if (bulunan === 0) return { durum: 'blok-yok', ayrik: [] }
  return { durum: ayrik.length ? 'ayrisik' : 'uyumlu', ayrik }
}

/** Damga yaşı (gün); blok/damga yoksa null. CI'ın ölçtüğü tek şey. */
function damgaYasi(metin, bugun = new Date()) {
  const t = [...metin.matchAll(/DEFTER-KANBAN:[a-z-]+ BASLA[^\n]*Üretildi: (\d{4}-\d{2}-\d{2})/g)].map((m) => Date.parse(m[1]))
  if (!t.length || t.some((x) => !Number.isFinite(x))) return null
  return Math.floor((bugun.getTime() - Math.min(...t)) / 86400000)
}

/** Manifest (doğrulamalı, ortak okuyucu). Bozuk/yok ise { durum, sebep } ile tek satırlık uyarı çağıranda basılır. */
function manifestAl() {
  return ortak.manifestOku(KOK)
}

function defterYolu(manifest, ad) {
  const d = manifest.defterler.find((x) => x.ad === ad)
  return d ? path.join(KOK, d.dosya) : null
}

function main(argv) {
  const manifest = manifestAl()
  if (manifest.durum !== 'tamam') {
    process.stdout.write(`⚠DEFTER-KANBAN: manifest ${manifest.durum === 'yok' ? 'yok' : 'bozuk (' + manifest.sebep + ')'}; yazılmadı\n`)
    return
  }
  const hepsi = argv.includes('--hepsi')
  const adlar = hepsi
    ? manifest.defterler.filter((d) => d.durum !== 'emekli').map((d) => d.ad)
    : argv.filter((a) => !a.startsWith('--'))
  if (!adlar.length) {
    process.stdout.write('Kullanım: defter-uret.cjs --bolum kartlari <ad>|--hepsi [--yaz|--kontrol]\n')
    return
  }
  const bugun = new Date().toISOString().slice(0, 10)
  for (const ad of adlar) {
    const yol = defterYolu(manifest, ad)
    const oku = kartlariOku(ad)
    if (oku.durum !== 'tamam') {
      process.stdout.write(`⚠DEFTER-KANBAN ${ad}: ölçülemedi (${oku.sebep}); dosya yazılmadı\n`)
      continue
    }
    if (argv.includes('--kontrol')) {
      if (!yol || !fs.existsSync(yol)) {
        process.stdout.write(`⚠DEFTER-KANBAN ${ad}: defter dosyası yok (planlı olabilir); ${oku.kartlar.length} etiketli kart\n`)
        continue
      }
      const k = kontrol(fs.readFileSync(yol, 'utf8'), oku.kartlar)
      if (k.durum === 'uyumlu') process.stdout.write(`DEFTER-KANBAN ${ad}: uyumlu (${oku.kartlar.length} kart)\n`)
      else if (k.durum === 'blok-yok') process.stdout.write(`⚠DEFTER-KANBAN ${ad}: üretilmiş blok yok, ${oku.kartlar.length} etiketli kart; --yaz ile üret\n`)
      else process.stdout.write(`⚠DEFTER-KANBAN ${ad}: ${k.ayrik.length} ayrışma\n${k.ayrik.slice(0, 8).map((s) => '  ' + s).join('\n')}\n`)
    } else if (argv.includes('--yaz')) {
      if (!yol || !fs.existsSync(yol)) {
        process.stdout.write(`⚠DEFTER-KANBAN ${ad}: defter dosyası yok; yazılmadı\n`)
        continue
      }
      if (!oku.kartlar.length) {
        process.stdout.write(`⚠DEFTER-KANBAN ${ad}: etiketli kart 0 (etiket yazımı?); mevcut blok korunsun diye yazılmadı\n`)
        continue
      }
      const yeni = metniYaz(fs.readFileSync(yol, 'utf8'), ad, oku.kartlar, bugun)
      if (yeni === null) process.stdout.write(`⚠DEFTER-KANBAN ${ad}: "1 Ne yaptık" ya da "3 Sırada" başlığı bulunamadı; yazılmadı\n`)
      else {
        fs.writeFileSync(yol, yeni)
        process.stdout.write(`DEFTER-KANBAN ${ad}: ${oku.kartlar.length} kart, bloklar yazıldı (${path.relative(KOK, yol)})\n`)
      }
    } else {
      process.stdout.write(`## ${ad}\n\n${blok('ne-yaptik', ad, oku.kartlar, bugun)}\n\n${blok('sirada', ad, oku.kartlar, bugun)}\n`)
    }
  }
}

return { main, kisaBaslik, yaniKartlar, kartlariOku, tablo, blok, metniYaz, blokSatirlari, kontrol, damgaYasi, TAVAN, BOLUMLER }
})()

// ───────────────────────── BÖLÜM: envanter (eski defter-envanter.cjs) ─────────────────────────
const envanter = (() => {
/**
 * DEFTER ENVANTER ÖLÇÜMÜ — yeni-site-gecis "2 Envanter" bölümü (ARC-291 PR 2, OPS emri + Recep düzeltmesi 9 Kasım).
 *
 * NİÇİN: Envanter sayıları (UnoPIM fark, görsel/fiyat doluluğu, adres kapsama, dizin) elle yazılıyordu ve bayatlıyordu. Ama her sabah
 * KÖR ölçüm de yanlış: kaynak değişmediyse ölçmek boşa iş. Bu betik önce ucuz KAYNAK İZİNE bakar (dosya/tablo parmak izi); iz
 * değişmediyse ölçüm koşmaz, bölüm "kaynak değişmedi, son ölçüm X" der ve BAYAT SAYILMAZ (tazelik takvime değil kaynağa bağlıdır).
 *
 * KURALLAR (sahte tazelik yasağı):
 *  - İz ÜRETİLEMEDİYSE durum `olculemedi`: asla "değişmedi" sayılmaz; son sonuç tarihiyle gösterilir, ⚠ işaretlenir.
 *  - İz değişti ama yeni sonuç henüz yoksa `degisti-bekliyor` (ölçüm koşulmalı); eski sonuç taze gösterilmez.
 *  - Yalnız yeni ölçüm sonucu görüldüğünde iz kaydı ilerler. Tarih yalnızca iz değiştiği için ilerletilmez.
 *  - Yeni ölçüm yazılmaz: sonuç okuyucular mevcut betik/belgelerin SON çıktısını okur (UnoPIM'e dokunmaz; Docker yoksa iz `olculemedi`).
 *
 * KULLANIM: node scripts/hijyen/defter-uret.cjs --bolum envanter yeni-site-gecis [--yaz | --iz | --kontrol]
 *   (varsayılan: bloğu yazdırır) · --yaz: docs/defter/yeni-site-gecis.md "2 Envanter" altına işaretli blok · --iz: manifest `kaynakIzi`
 *   (stdout tek satır; çıkış 0 en az bir iz üretildi, 2 hiçbiri) · çıkış hep 0 dışında yalnız --iz için 2.
 * DURUM dosyası depo dışı: ~/.claude/mod-durum/defter-envanter.json (VENTHUB_DEFTER_ENVANTER_DURUM ile değişir).
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawnSync } = require('node:child_process')

const KOK = path.resolve(__dirname, '..', '..')
const DEFTER = 'docs/defter/yeni-site-gecis.md'
const BASLIK = /^##\s+2[\s.]/
const BLOK_RE = /<!-- DEFTER-OLCUM:envanter BASLA[^\n]*-->\n([\s\S]*?)\n<!-- DEFTER-OLCUM:envanter BITIS -->/

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 12)
const gorselKok = () => process.env.KATALOG_GORUNTU_KOKU || path.join(os.homedir(), 'VentHub-Gorsel-Arsiv', '_liste')
const durumYolu = () => process.env.VENTHUB_DEFTER_ENVANTER_DURUM || path.join(os.homedir(), '.claude', 'mod-durum', 'defter-envanter.json')

function oku(yol) {
  try {
    return fs.readFileSync(yol, 'utf8')
  } catch {
    return null
  }
}

/** Design anlık görüntü dosyalarının birleşik izi (tasarim-unopim-fark.mjs'in okuduğu liste); biri eksikse null. */
function designIzi(kok = gorselKok()) {
  const d = [
    'ktl80-faz-b-2026-11-04/seri-metin-ozet.json',
    'ktl80-faz-b-2026-11-04/ad-tr.csv',
    'ktl80-faz-b-2026-11-04/eksik60.json',
    'ktl82-faz-c-2026-11-04/kuru-harita.json',
    'ktl82-faz-c-2026-11-04/aileler.json',
    'ops-foto-urun-listesi-2026-11-02.csv',
  ]
  try {
    return sha(d.map((f) => sha(fs.readFileSync(path.join(kok, f)))).join(','))
  } catch {
    return null
  }
}

/** UnoPIM ürün tablosunun son güncelleme damgası (yerel Docker, salt okuma); erişilemezse null. */
function unopimIzi() {
  try {
    const r = spawnSync(
      'docker',
      ['exec', 'pim-unopim-unopim-pgsql-1', 'psql', '-U', 'unopim', '-d', 'unopim', '-At', '-c', 'select max(updated_at)::text || \'|\' || count(*) from products'],
      { encoding: 'utf8', timeout: 15000, windowsHide: true },
    )
    const s = String(r.stdout || '').trim()
    return r.status === 0 && s ? sha(s) : null
  } catch {
    return null
  }
}

/** Eşleştirme taslağı (2 Kasım, 2402 satır, SEO-76; depo dışı, kalıcı kopya). URUN bildirdi, 9 Kasım (C:\tmp yolu kullanılmaz). */
const ADRES_VARSAYILAN = path.join(os.homedir(), 'VentHub-Gorsel-Arsiv', '_liste', 'seo76', 'yonlendirme-2026-11-02-tam.csv')

/** Adres eşleştirme taslağı dosya izi (depo dışı; VENTHUB_ADRES_ESLESTIRME ile değişir); dosya yoksa null (ölçülemedi). */
function adresIzi() {
  const y = process.env.VENTHUB_ADRES_ESLESTIRME || ADRES_VARSAYILAN
  if (!y) return null
  try {
    return sha(fs.readFileSync(y))
  } catch {
    return null
  }
}

/** Son fark raporu: { ozet, tarih } ya da null. */
function farkSonucu(kok = gorselKok()) {
  try {
    const d = path.join(kok, 'fark-raporu')
    const son = fs.readdirSync(d).filter((f) => /^fark-.*\.json$/.test(f)).sort().pop()
    if (!son) return null
    const j = JSON.parse(fs.readFileSync(path.join(d, son), 'utf8'))
    const toplam = Object.values(j.ozet || {}).reduce((t, x) => t + (Number(x && x.fark) || 0), 0)
    const t = j.ozet && j.ozet.teknik
    return {
      ozet: `${j.urun} üründe fark ${toplam}${t ? `; teknik değer: ${t.kontrol} kontrol, ${t.fark} fark` : ''}`,
      tarih: String(j.tarih || ''),
    }
  } catch {
    return null
  }
}

/** docs/olcum/pim-unopim.md: görsel ve fiyat doluluğu (metinden, tarihli); eşleşmezse null (uydurma yok). */
function pimSonucu(kok = KOK) {
  const m = oku(path.join(kok, 'docs', 'olcum', 'pim-unopim.md'))
  if (!m) return null
  // Sayılar bölümlerin KENDİ ölçüm tarihiyle okunur ("## Ölçüm YYYY-MM-DD"); "Son doğrulama" günü ölçüm tarihi değildir
  // (belge yalnız kayıttan doğrulanmış olabilir). Hiçbiri literal değil: metin değişirse eşleşme düşer, uydurma yok.
  const bolumler = m.split(/^## /m).map((b) => ({ gun: (/^Ölçüm (\d{4}-\d{2}-\d{2})/.exec(b) || [])[1], b })).filter((x) => x.gun)
  const bul = (re) => {
    for (const { gun, b } of bolumler) {
      const e = re.exec(b)
      if (e) return { e, gun }
    }
    return null
  }
  const gorsel = bul(/Ana görseli olan ürün (\d+)\/(\d+)/)
  const fiyat = bul(/EUR liste fiyatı[^:\n]*:\s*(\d+) ürün/)
  const csv = bul(/CSV'de tekil (\d+) SKU/)
  const kdv = bul(/vat_rate_percent` %(\d+),? (\d+)\/(\d+)/)
  if (!gorsel || !fiyat) return null
  const toplam = gorsel.e[2]
  const kisa = (g) => g.slice(5)
  const gunler = [gorsel.gun, fiyat.gun, kdv && kdv.gun].filter(Boolean).sort()
  return {
    ozet:
      `görsel ${gorsel.e[1]}/${toplam} (${kisa(gorsel.gun)}) · liste fiyatı ${fiyat.e[1]}/${toplam} yazıldı${csv ? `, kaynakta ${csv.e[1]}` : ''} (${kisa(fiyat.gun)})` +
      (kdv ? ` · KDV %${kdv.e[1]}: ${kdv.e[2]}/${kdv.e[3]} (${kisa(kdv.gun)})` : ''),
    tarih: gunler[gunler.length - 1],
  }
}

/** urun-adres defterindeki eşleştirme taslağı satırı (4 Kasım ölçümü); yoksa null. */
function adresSonucu(kok = KOK) {
  const m = oku(path.join(kok, 'docs', 'defter', 'urun-adres.md'))
  const s = m && /\|\s*Eşleştirme taslağı[^|]*\|([^|]+)\|/.exec(m)
  if (!s) return null
  const k = /kategori (\d+\/\d+), ürün (\d+\/\d+), marka (\d+\/\d+), bilgi merkezi yazısı (\d+\/\d+)/.exec(s[1])
  const n = /(\d+) satır/.exec(s[1])
  if (!k || !n) return null
  return { ozet: `taslak ${n[1]} satır; slug kapsamı kategori ${k[1]}, ürün ${k[2]}, marka ${k[3]}, bilgi merkezi ${k[4]}`, tarih: '2026-11-04' }
}

/** Dizin: günlük GSC kotası zaten ucuz kontrol; her koşuda arşivdeki son anlık görüntüyle karşılaştırır. */
function dizinSonucu(kok = KOK) {
  try {
    const r = spawnSync(process.execPath, [path.join(kok, 'scripts', 'seo', 'dizin-defter-kontrol.mjs')], { encoding: 'utf8', timeout: 30000, windowsHide: true, cwd: kok })
    // Tutarlıysa stdout, sapmada stderr yazar (dizin-defter-kontrol.mjs).
    const s = `${r.stdout || ''}\n${r.stderr || ''}`.split('\n').find((x) => x.trim())
    // Çıkış 1 = sapma bulundu (ölçüm başarılı, sonuç "sapma"); başka çıkış ya da çıktı yok = ölçülemedi.
    if (!s || (r.status !== 0 && r.status !== 1)) return null
    return { ozet: (r.status === 1 && !/^SAPMA/.test(s.trim()) ? 'SAPMA: ' : '') + s.trim().slice(0, 150), tarih: new Date().toISOString().slice(0, 10) }
  } catch {
    return null
  }
}

const KAYNAKLAR = [
  { ad: 'Design ↔ UnoPIM fark', iz: () => designIzi(), sonuc: () => farkSonucu(), komut: 'node scripts/icerik-hatti/tasarim-unopim-fark.mjs' },
  { ad: 'UnoPIM görsel / fiyat-KDV', iz: () => unopimIzi(), sonuc: () => pimSonucu(), komut: 'docs/olcum/pim-unopim.md (KATALOG ölçümü)' },
  { ad: 'Adres eşleştirme kapsama', iz: () => adresIzi(), sonuc: () => adresSonucu(), komut: 'docs/defter/urun-adres.md (SEO-76 ölçümü)' },
  { ad: 'Dizin', iz: null, sonuc: () => dizinSonucu(), komut: 'node scripts/seo/dizin-defter-kontrol.mjs' },
]

/**
 * Saf karar. durum: önceki kayıt ({iz, izZamani}) ya da undefined. Dönüş: { durum, ozet, tarih, yeniKayit }.
 * `simdi` ISO; test için verilir.
 */
function degerlendir(kaynak, onceki, simdi = new Date().toISOString()) {
  const iz = kaynak.iz ? kaynak.iz() : null
  const s = kaynak.sonuc()
  const gosterilen = s || { ozet: 'ölçülemedi (sonuç okunamadı)', tarih: '' }
  if (!kaynak.iz) {
    // İz kavramı yok (dizin: kota günlük); sonuç her koşuda okunur.
    return { durum: s ? 'olculdu' : 'olculemedi', ...gosterilen, yeniKayit: onceki }
  }
  if (iz === null) return { durum: 'olculemedi', ...gosterilen, yeniKayit: onceki }
  if (!onceki || !onceki.iz) return { durum: s ? 'olculdu' : 'olculemedi', ...gosterilen, yeniKayit: s ? { iz, izZamani: simdi } : onceki }
  if (onceki.iz === iz) return { durum: s ? 'degismedi' : 'olculemedi', ...gosterilen, yeniKayit: onceki }
  // İz değişti: yalnız DEĞİŞİMİN İLK GÖRÜLDÜĞÜ andan SONRA üretilmiş sonuç yeni ölçüm sayılır (denetçi E2: önceki ölçüm anı
  // değil, değişim anı referanstır). Değişim anı ilk görüldüğünde kaydedilir ve aynı iz sürdükçe sabit kalır.
  // Tam ISO tarih (fark raporu) kesin karşılaştırılır; yalnız gün olan (belge) için o günden SONRAKİ gün gerekir
  // (aynı günkü belge tarihi, ölçümün değişimden sonra yapıldığını kanıtlamaz: sahte tazelik olmasın).
  const degisim = onceki.gorulenIz === iz && onceki.degisimZamani ? onceki.degisimZamani : simdi
  const t = s && s.tarih ? String(s.tarih) : ''
  const yeni = t.length > 10 ? Date.parse(t) > Date.parse(degisim) : t !== '' && t > String(degisim).slice(0, 10)
  return yeni
    ? { durum: 'olculdu', ...gosterilen, yeniKayit: { iz, izZamani: simdi } }
    : { durum: 'degisti-bekliyor', ...gosterilen, yeniKayit: { ...onceki, gorulenIz: iz, degisimZamani: degisim } }
}

const ETIKET = {
  olculdu: 'ölçüldü',
  degismedi: 'kaynak değişmedi',
  'degisti-bekliyor': '⚠ kaynak DEĞİŞTİ, ölçüm bekliyor',
  olculemedi: '⚠ ölçülemedi (iz üretilemedi)',
}

function blok(satirlar, tarih) {
  const t = satirlar.map((x) => {
    const gun = x.tarih ? String(x.tarih).slice(0, 10) : '?'
    return `| ${x.ad} | ${x.ozet} | ${gun} | ${ETIKET[x.durum]}${x.durum === 'degismedi' ? ` — son ölçüm ${gun}` : ''} |`
  })
  return [
    `<!-- DEFTER-OLCUM:envanter BASLA — kaynak izi değişince ölçülür, değişmediyse bayat sayılmaz; node scripts/hijyen/defter-uret.cjs --bolum envanter yeni-site-gecis --yaz · Üretildi: ${tarih} -->`,
    '| Ölçüm | Son sonuç | Ölçüm tarihi | Kaynak izi |',
    '|---|---|---|---|',
    ...t,
    '<!-- DEFTER-OLCUM:envanter BITIS -->',
  ].join('\n')
}

/** Metne bloğu yazar (varsa yerinde, yoksa "## 2 …" başlığının altına); başlık yoksa null. CRLF korunur. */
function metniYaz(metin, yeni) {
  const eol = metin.includes('\r\n') ? '\r\n' : '\n'
  const c = ortak.blokYaz(metin.replace(/\r\n/g, '\n'), BLOK_RE, BASLIK, yeni)
  return c === null ? null : c.replace(/\n/g, eol)
}

/** Durum dosyası yoksa {} (ilk koşu); VAR ama çözümlenemiyorsa { __bozuk: true } (sahte "ölçüldü" üretilmez: denetçi U1). */
function durumOku(yol = durumYolu()) {
  let ham
  try {
    ham = fs.readFileSync(yol, 'utf8')
  } catch (e) {
    return e && e.code === 'ENOENT' ? {} : { __bozuk: true }
  }
  try {
    const d = JSON.parse(ham)
    return d && typeof d === 'object' && !Array.isArray(d) ? d : { __bozuk: true }
  } catch {
    return { __bozuk: true }
  }
}

/** Atomik yazım (geçici dosya + rename): yarım yazılmış durum dosyası kalmaz. */
function durumYaz(d, yol = durumYolu()) {
  try {
    fs.mkdirSync(path.dirname(yol), { recursive: true })
    const gecici = `${yol}.${process.pid}.tmp`
    fs.writeFileSync(gecici, JSON.stringify(d, null, 2))
    fs.renameSync(gecici, yol)
  } catch {
    // Durum yazılamadı: sonraki koşu iz kaydı bulamaz, ilk koşu gibi davranır (zararsız).
  }
}

function olc(kaynaklar = KAYNAKLAR, onceki = durumOku()) {
  if (onceki.__bozuk) {
    // Bozuk durum: iz kıyası yapılamaz → izli kaynaklar "ölçülemedi"; izsizler (dizin) olağan okunur. Dosya silinince ilk koşu taban kurar.
    const satirlar = kaynaklar.map((k) => {
      const s = k.sonuc()
      if (!k.iz) return { ad: k.ad, ozet: s ? s.ozet : 'ölçülemedi (sonuç okunamadı)', tarih: s ? s.tarih : '', durum: s ? 'olculdu' : 'olculemedi' }
      return { ad: k.ad, ozet: s ? s.ozet : 'ölçülemedi (sonuç okunamadı)', tarih: s ? s.tarih : '', durum: 'olculemedi' }
    })
    return { satirlar, yeni: null }
  }
  const yeni = { ...onceki }
  const satirlar = kaynaklar.map((k) => {
    const r = degerlendir(k, onceki[k.ad])
    if (r.yeniKayit) yeni[k.ad] = r.yeniKayit
    return { ad: k.ad, ozet: r.ozet, tarih: r.tarih, durum: r.durum }
  })
  return { satirlar, yeni }
}

function main(argv) {
  const ad = argv.find((a) => !a.startsWith('--'))
  if (ad !== 'yeni-site-gecis') {
    process.stdout.write('Kullanım: defter-uret.cjs --bolum envanter yeni-site-gecis [--yaz|--iz]\n')
    return 0
  }
  if (argv.includes('--iz')) {
    const izler = KAYNAKLAR.filter((k) => k.iz).map((k) => `${k.ad}=${k.iz() || 'yok'}`)
    process.stdout.write(izler.join(';') + '\n')
    return izler.some((x) => !x.endsWith('=yok')) ? 0 : 2
  }
  const { satirlar, yeni } = olc()
  const bugun = new Date().toISOString().slice(0, 10)
  const b = blok(satirlar, bugun)
  if (!argv.includes('--yaz')) {
    process.stdout.write(b + '\n')
    return 0
  }
  const yol = path.join(KOK, DEFTER)
  const m = oku(yol)
  const yz = m === null ? null : metniYaz(m, b)
  if (yz === null) {
    process.stdout.write(`⚠DEFTER-ENVANTER: ${DEFTER} ya da "2 Envanter" başlığı bulunamadı; yazılmadı\n`)
    return 0
  }
  fs.writeFileSync(yol, yz)
  if (yeni) durumYaz(yeni)
  else process.stdout.write('⚠DEFTER-ENVANTER: durum dosyası bozuk (çözümlenemedi); izli satırlar "ölçülemedi". Dosyayı sil, sonraki koşu taban kurar: ' + durumYolu() + '\n')
  const sorunlu = satirlar.filter((x) => x.durum === 'degisti-bekliyor' || x.durum === 'olculemedi').length
  process.stdout.write(`DEFTER-ENVANTER: ${satirlar.length} ölçüm satırı yazıldı${sorunlu ? `, ${sorunlu} tanesi dikkat ister` : ''}\n`)
  return 0
}

return { main, durumOku, durumYaz, degerlendir, blok, metniYaz, olc, designIzi, farkSonucu, pimSonucu, adresSonucu, KAYNAKLAR, ETIKET }
})()

const BOLUMLER = ['kartlari', 'envanter']

function cli(argv) {
  const i = argv.indexOf('--bolum')
  const ad = i !== -1 ? argv[i + 1] : undefined
  if (!BOLUMLER.includes(ad)) {
    process.stdout.write('Kullanım: defter-uret.cjs --bolum kartlari|envanter <ad> [--yaz|--kontrol|--iz]\n')
    return
  }
  const kalan = argv.filter((_, j) => j !== i && j !== i + 1)
  if (ad === 'kartlari') {
    try {
      kartlari.main(kalan)
    } catch (e) {
      process.stdout.write(`⚠DEFTER-KANBAN: ${String((e && e.message) || e).slice(0, 160)}\n`)
    }
    process.exit(0)
  }
  try {
    process.exitCode = envanter.main(kalan)
  } catch (e) {
    process.stdout.write(`⚠DEFTER-ENVANTER: ${String((e && e.message) || e).slice(0, 160)}\n`)
  }
}

module.exports = { tazelik, kartlari, envanter }

if (require.main === module) cli(process.argv.slice(2))
