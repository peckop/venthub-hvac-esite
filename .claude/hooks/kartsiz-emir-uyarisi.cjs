#!/usr/bin/env node
'use strict'

/**
 * PreToolUse hook (matcher SendMessage) — KARTSIZ EMİR UYARISI (ARC-79, ARC-109 satır 6).
 *
 * NİÇİN: OPS'un departmana verdiği iş emri SendMessage ile gidiyor; kart numarası taşımıyorsa kart ya sonradan
 * açılıyor ya hiç açılmıyor ("emir = kart, mesaj değil", 9 Ekim). ARC-43 kapısı Recep'e giden BEKLENTİYİ kartlar;
 * bu kanca departmana giden EMİRDE kart numarası arar. İkisi aynı ailedendir, kapsamları ayrıdır.
 *
 * NE YAPAR: gönderen OPS ise (mesaj "OPS" ile başlar) ve metin bir EMİR gibi okunuyorsa (emir fiili ya da "emri")
 * ama bir pano kart numarası (URN-/ALT-/SEO-… ya da REC-nn) yoksa modele TEK satırlık uyarı verir. Onay, hüküm ve
 * bilgi mesajları (uygun, okundu, kabul, not …) emir sayılmaz. v1: yalnız UYARI; çıkış her zaman 0, mesaj gider.
 * Kartsız emir uyarısı yalnız UYARIDIR. Tek istisna ARC-443 madde 3: `YÖNTEM:`/`KAYNAK/CETVEL:` satırlı iş emri içerikli
 * `ÖNCEKİ ÇALIŞMA:` satırı taşımıyorsa gönderim DURDURULUR (deny); `oncekiCalismaEksik`.
 *
 * SINIFLAMA bir sezgisel kuraldır, hüküm değildir: sınırı `siniflandir` testle sabitlenir (emir/onay/bilgi/kartlı).
 * Yanlış alarm pahalı değil (bir satır), kaçırılan emir de bloklanmaz; bu yüzden eşik cömert değil dardır.
 *
 * FAIL-OPEN VE SESSİZ: stdin bozuksa, mesaj metin değilse, her türlü hatada hiçbir şey basmaz.
 *
 * stdin: { tool_name, tool_input: { to, message, summary } }
 * Çıkış: DAİMA 0. Uyarı varsa stdout'a { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext } }.
 */

const fs = require('fs')

// docs/standards/is-kayit-duzeni-standard.md'deki departman önekleri + Linear'dan taşınan REC.
const KART_NO = require('../../scripts/board/kart-no.cjs').bilinenNo()
// Başında gönderen adı: "OPS → ARAÇ:", "OPS emri", "OPS ek", "OPS:"
const OPS_BASI = /^\s*OPS\b/
// Onay / hüküm / bilgi işaretleri: bunlar emir değildir. (küçük harf, tr)
const EMIR_DISI = [
  'uygun',
  'okundu',
  'onay',
  'kabul',
  'hüküm',
  'hukum',
  'bilgi',
  'denetçi notu',
  'denetci notu',
  'teşekkür',
  'tesekkur',
  'alındı',
  'alindi',
]
// Emir göstergeleri: emir kipi fiilleri. Kısa fiiller TAM sözcük (başında/sonunda harf olmamalı), uzun gövdeler
// sözcük BAŞINDA aranır (başla → başlayın). JS `\b` Türkçe harfleri tanımadığı için harf sınıfı elle yazıldı.
const HARF = 'a-zçğıöşüâîû'
const TAM_FIILLER = ['yaz', 'aç', 'ac', 'kur', 'sil', 'ilet', 'ölç', 'olc', 'et', 'ekle', 'kapat', 'al', 'dön', 'don']
const GOVDE_FIILLER = [
  'başla',
  'basla',
  'uygula',
  'birleştir',
  'birlestir',
  'düzelt',
  'duzelt',
  'hazırla',
  'hazirla',
  'devral',
  'tamamla',
  'yükselt',
  'yukselt',
  'çalıştır',
  'calistir',
  'güncelle',
  'guncelle',
  'devreye',
]
const FIIL_KALIBI = new RegExp(
  `(?<![${HARF}])(?:(?:${TAM_FIILLER.join('|')})(?![${HARF}])|(?:${GOVDE_FIILLER.join('|')}))`,
)

/**
 * @param {string} metin SendMessage gövdesi
 * @returns {'kartli' | 'gonderen-degil' | 'emir-degil' | 'emir'}
 */
function siniflandir(metin) {
  if (typeof metin !== 'string' || !metin.trim()) return 'emir-degil'
  if (!OPS_BASI.test(metin)) return 'gonderen-degil'
  if (KART_NO.test(metin)) return 'kartli'
  return emirMi(metin) ? 'emir' : 'emir-degil'
}

/** "OPS" ile başlayan ve emir gibi okunan mesaj (kart numarasına bakmaz; gonderim-takip-kapisi de kullanır, ARC-340). */
function emirMi(metin) {
  if (typeof metin !== 'string' || !OPS_BASI.test(metin)) return false
  const kucuk = metin.toLocaleLowerCase('tr')
  const acikEmir = /(?<![a-zçğıöşüâîû])emri(?![a-zçğıöşüâîû])|(?<![a-zçğıöşüâîû])emir:/.test(kucuk)
  if (acikEmir) return true
  if (EMIR_DISI.some((k) => kucuk.includes(k))) return false
  return FIIL_KALIBI.test(kucuk)
}

/** "OPS" ile başlayan mesajda emir fiili var mı (onay/bilgi süzgeci uygulanmaz). */
function emirFiiliVar(metin) {
  return typeof metin === 'string' && OPS_BASI.test(metin) && FIIL_KALIBI.test(metin.toLocaleLowerCase('tr'))
}

// ARC-443 madde 3: OPS'un departmana verdiği İŞ EMRİ (satır başında `YÖNTEM:` ya da `KAYNAK/CETVEL:` taşıyan "OPS" mesajı)
// dolu bir `ÖNCEKİ ÇALIŞMA:` satırı taşımıyorsa gönderim durur. Cevap/onay/hüküm mesajı bu satırları taşımadığından etkilenmez.
const IS_EMRI_ISARETI = /^[ \t>*-]*(?:YÖNTEM|YONTEM|KAYNAK\/CETVEL)[ \t]*:/im
// `i` bayrağı İ/i ve ı/I'yı eşlemez; Türkçe harfler sınıfla yazıldı. ASCII yazım da kabul.
const ONCEKI_CALISMA = /^[ \t>*-]*[ÖOöo]NCEK[İIiı][ \t]+[ÇCçc]AL[Iıİi][ŞSşs]MA[ \t]*:[ \t]*(\S[^\r\n]*)/im
// Değerin TAMAMI içeriksizse ("yok", "bulunamadı", "bakmadım", "-") satır yok sayılır; "yok, 5 yer arandı: ..." geçer.
// Tek niceleyici (isteğe bağlı sözcük + işaret/boşluk sınıfı): iç içe niceleyici yok, geri izleme doğrusal.
const ICERIKSIZ = /^(?:yok|bulunamad[ıi]|bakmad[ıi][mk]|n\/a|none)?[-–—.…!\s]*$/i

/** "OPS" ile başlayan, `YÖNTEM:`/`KAYNAK/CETVEL:` satırlı iş emri; dolu (içerikli) `ÖNCEKİ ÇALIŞMA:` satırı yoksa true. */
function oncekiCalismaEksik(metin) {
  if (typeof metin !== 'string' || !OPS_BASI.test(metin)) return false
  if (!IS_EMRI_ISARETI.test(metin)) return false
  const m = ONCEKI_CALISMA.exec(metin)
  return !m || ICERIKSIZ.test(m[1].trim())
}

// ARC-469 (OPS haftalık öz-değerlendirme, 1 Ocak 2027): prototip farkı düzeltme emri GEÇMİŞ taşımıyorsa UYARI (engel değil).
// NİÇİN: bu hafta #4062, #4202 ve duyuru şeridi "prototipte yok" emriyle yapıldı, sonra geri alındı; üçü de o farkın neden
// bilerek bırakıldığına (karar/geçmiş) bakılmadan verilmişti. Emir: prototip göstergesi + düzelt/kaldır fiili; GEÇMİŞ: satırı yoksa.
const HRF = 'a-zçğıöşüâîû'
// Türkçe küçültme `I`'yı `ı` yapar ("PROTOTIPTE" → "prototıpte"): karşılaştırma için ı→i de düzleştirilir.
const kucult = (m) => m.toLocaleLowerCase('tr').replace(/ı/g, 'i')
const PROTOTIP_GOSTERGE = /prototipte\s+(?:yok|olmayan)|prototipteki\s+gibi|prototip(?:ten|le)?\s+fark/
// Yalnız EMİR kipi (tam sözcük): "düzeltildi" / "kaldırma" emir değildir.
const PROTOTIP_FIIL = new RegExp(`(?<![${HRF}])(?:düzelt|duzelt|kaldır|kaldir|sil)(?:in)?(?![${HRF}])`)
// Olumsuz emir ya da bitmiş iş: "KALDIRMA, bilinçli", "fark kalmadı, düzeltildi" → uyarı yok.
const OLUMSUZ = new RegExp(`(?<![${HRF}])(?:kaldırma|kaldirma|düzeltme|duzeltme|silme)(?![${HRF}])|kalmad[ıi]`)
const GECMIS = /^[ \t>*-]*GE[ÇC][Mm][İIiı][ŞSşs][ \t]*:[ \t]*\S/im

/** "OPS" ile başlayan, prototip farkı düzeltme/kaldırma emri; dolu bir `GEÇMİŞ:` satırı yoksa true. */
function gecmisEksik(metin) {
  if (typeof metin !== 'string' || !OPS_BASI.test(metin)) return false
  const k = kucult(metin)
  if (!PROTOTIP_GOSTERGE.test(k) || !PROTOTIP_FIIL.test(k) || OLUMSUZ.test(k)) return false
  return !GECMIS.test(metin)
}

const GECMIS_UYARISI =
  'GEÇMİŞ EKSİK (ARC-469): bu mesaj prototip farkı düzeltme/kaldırma emri ama `GEÇMİŞ:` satırı yok. Farkı düzeltmeden önce ' +
  'o öğenin neden bu halde olduğuna bak (PR, Kanban, tasarım kararı); bulguyu ya da "baktım, bilinçli fark yok" sonucunu ' +
  '`GEÇMİŞ: ...` satırına yaz. Bu hafta #4062, #4202 ve duyuru şeridi geçmişe bakılmadan verilip geri alındı. Bu bir UYARI, mesaj gider.'

const DUR_MESAJI =
  'ÖNCEKİ ÇALIŞMA EKSİK (ARC-443): bu mesaj YÖNTEM/KAYNAK satırlı bir iş emri ama dolu bir `ÖNCEKİ ÇALIŞMA:` satırı yok. ' +
  'Beş yeri ara (Kanban, git geçmişi, docs/plans ve docs/audits, sage, Linear arşivi), bulguyu ya da aranan yerleri ' +
  '`ÖNCEKİ ÇALIŞMA: ...` satırına yaz ve yeniden gönder. Tek başına "yok", "bulunamadı", "bakmadım" ya da "-" kabul edilmez; ' +
  'aranan yerleri yaz ("yok, 5 yer arandı: ..."). Bu bir cevap/onay mesajıysa YÖNTEM ve ' +
  'KAYNAK/CETVEL satırlarını çıkar.'

const UYARI =
  'KARTSIZ EMİR: bu mesaj bir iş emri gibi okunuyor ama pano kart numarası yok. Emri göndermeden önce Kanban\'da ' +
  'kartı aç ve numarasını (ör. ARC-NN) mesaja yaz; kartı açan müdürdür ama numarasız emir kabul edilmiş sayılmaz ' +
  '(karar 219/220). Bu bir onay/hüküm/bilgi mesajıysa uyarıyı yok say.'

function calistir() {
  let girdi
  try {
    girdi = JSON.parse(fs.readFileSync(0, 'utf8') || '{}')
  } catch {
    return
  }
  if (girdi.tool_name !== 'SendMessage') return
  const mesaj = girdi.tool_input && girdi.tool_input.message
  if (process.env.VENTHUB_ONCEKI_CALISMA_KAPISI_KAPAT !== '1' && oncekiCalismaEksik(mesaj)) {
    fs.writeSync(
      1,
      JSON.stringify({
        hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: DUR_MESAJI },
      }) + '\n',
    )
    return
  }
  // ARC-469: iki uyarı (GEÇMİŞ eksik, kartsız emir) TEK additionalContext'te birleşir; biri diğerini susturmaz.
  const uyarilar = []
  const metin = String(mesaj).trim().slice(0, 600)
  // Süzme bozulursa (catch) uyarı basılır. `basilsin('<ad>'` biçimi kanca-kartsiz-uyari.test.ts tarafından kaynakta aranır: sabit kalmalı.
  if (process.env.VENTHUB_GECMIS_UYARISI_KAPAT !== '1' && gecmisEksik(mesaj)) {
    let yeni = true
    try {
      yeni = require('./bir-kez.cjs').basilsin('gecmis-eksik-uyarisi', girdi.session_id, GECMIS_UYARISI + '\n' + metin)
    } catch {
      /* süzme bozuldu: uyarı basılır */
    }
    if (yeni) uyarilar.push(GECMIS_UYARISI)
  }
  // ARC-328: aynı mesaj (yeniden deneme) oturumda ikinci kez uyarılmaz; farklı mesaj yeniden uyarılır.
  if (siniflandir(mesaj) === 'emir') {
    let yeni = true
    try {
      yeni = require('./bir-kez.cjs').basilsin('kartsiz-emir-uyarisi', girdi.session_id, UYARI + '\n' + metin)
    } catch {
      /* süzme bozuldu: uyarı basılır */
    }
    if (yeni) uyarilar.push(UYARI)
  }
  if (uyarilar.length === 0) return
  try {
    fs.writeSync(1, JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: uyarilar.join('\n') } }) + '\n')
  } catch {
    // stdout kapalı: uyarı verilemedi, mesaj yine gider
  }
}

if (require.main === module) {
  try {
    calistir()
  } catch {
    // fail-open
  }
  process.exit(0)
}

module.exports = { siniflandir, emirMi, emirFiiliVar, oncekiCalismaEksik, gecmisEksik, KART_NO, UYARI, GECMIS_UYARISI }
